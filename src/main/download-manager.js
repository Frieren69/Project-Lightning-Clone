const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { resolveDownloadTarget } = require('./downloads/managers');
const { detectDownloadProvider } = require('./download-providers');
const { extractArchive, detectArchiveTypeByMagic, scanInstallFolder } = require('./extract-worker');

class DownloadManager {
  constructor({ defaultDownloadDir, onProgress }) {
    this.defaultDownloadDir = defaultDownloadDir;
    this.onProgress = onProgress || (() => {});
    this.jobs = new Map();
    this.controllers = new Map();
  }

  list() {
    return Array.from(this.jobs.values()).map((j) => ({ ...j }));
  }

  validate(rawUrl) {
    if (typeof rawUrl !== 'string' || !rawUrl.trim()) {
      return { valid: false, error: 'URL is required' };
    }
    const trimmed = rawUrl.trim();
    const provider = detectDownloadProvider(trimmed);
    if (provider === 'torrent') {
      return { valid: true, provider };
    }
    try {
      const parsed = new URL(trimmed);
      if (!['http:', 'https:'].includes(parsed.protocol)) {
        return { valid: false, error: 'Only HTTP/HTTPS or magnet URLs are supported' };
      }
      return { valid: true, provider };
    } catch {
      return { valid: false, error: 'Invalid URL format' };
    }
  }

  _emit(job) {
    this.onProgress({
      job: { ...job },
      jobs: this.list()
    });
  }

  async start({ url, title = '', destDir = '', autoExtract = true, gameId = null }) {
    const check = this.validate(url);
    if (!check.valid) {
      throw new Error(check.error);
    }

    const targetDir = destDir && destDir.trim() ? destDir.trim() : this.defaultDownloadDir;
    fs.mkdirSync(targetDir, { recursive: true });

    const resolved = await resolveDownloadTarget(url.trim());
    const id = crypto.randomUUID();
    const safeName = resolved.filename.replace(/[<>:"/\\|?*]/g, '_');
    const filePath = path.join(targetDir, safeName);

    const job = {
      id,
      url: url.trim(),
      directUrl: resolved.directUrl,
      provider: resolved.provider,
      title: title.trim() || safeName,
      filename: safeName,
      destDir: targetDir,
      filePath,
      extractDir: null,
      executables: [],
      autoExtract: Boolean(autoExtract),
      gameId,
      downloadedBytes: 0,
      totalBytes: 0,
      speedBytesPerSec: 0,
      progress: 0,
      status: 'queued',
      error: null,
      createdAt: new Date().toISOString()
    };

    this.jobs.set(id, job);
    this._emit(job);
    this._runJob(id, false);
    return { ...job };
  }

  async _runJob(id, isResume) {
    const job = this.jobs.get(id);
    if (!job) return;

    const controller = new AbortController();
    this.controllers.set(id, controller);

    job.status = 'downloading';
    job.error = null;
    this._emit(job);

    let fileStream = null;
    try {
      let existingBytes = 0;
      if (isResume && fs.existsSync(job.filePath)) {
        existingBytes = fs.statSync(job.filePath).size;
      } else if (!isResume && fs.existsSync(job.filePath)) {
        fs.unlinkSync(job.filePath);
      }

      const headers = {};
      if (existingBytes > 0) {
        headers.Range = `bytes=${existingBytes}-`;
      }

      const response = await fetch(job.directUrl, {
        headers,
        signal: controller.signal
      });

      if (!response.ok && response.status !== 206) {
        throw new Error(`HTTP ${response.status} ${response.statusText}`);
      }

      const isPartial = response.status === 206;
      const contentLength = Number(response.headers.get('content-length') || 0);
      if (isPartial) {
        job.downloadedBytes = existingBytes;
        job.totalBytes = existingBytes + contentLength;
      } else {
        job.downloadedBytes = 0;
        job.totalBytes = contentLength;
      }

      fileStream = fs.createWriteStream(job.filePath, {
        flags: isPartial ? 'a' : 'w'
      });

      const reader = response.body.getReader();
      let lastTick = Date.now();
      let bytesSinceTick = 0;

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        if (!fileStream.write(value)) {
          await new Promise((resolve) => fileStream.once('drain', resolve));
        }

        job.downloadedBytes += value.byteLength;
        bytesSinceTick += value.byteLength;

        const now = Date.now();
        const elapsedMs = now - lastTick;
        if (elapsedMs >= 250) {
          job.speedBytesPerSec = Math.round((bytesSinceTick * 1000) / elapsedMs);
          job.progress =
            job.totalBytes > 0
              ? Math.min(100, Math.round((job.downloadedBytes / job.totalBytes) * 100))
              : 0;
          lastTick = now;
          bytesSinceTick = 0;
          this._emit(job);
        }
      }

      await new Promise((resolve, reject) => {
        fileStream.end((err) => (err ? reject(err) : resolve()));
      });
      fileStream = null;

      job.progress = 100;
      job.speedBytesPerSec = 0;

      const archiveKind = detectArchiveTypeByMagic(job.filePath);
      if (job.autoExtract && archiveKind === 'zip') {
        job.status = 'extracting';
        this._emit(job);

        const baseFolder = path.basename(job.filePath, path.extname(job.filePath));
        const extractDir = path.join(job.destDir, baseFolder);
        await extractArchive(job.filePath, extractDir);
        job.extractDir = extractDir;
        job.executables = scanInstallFolder(extractDir);
      }

      job.status = 'completed';
      this._emit(job);
    } catch (err) {
      if (fileStream) {
        fileStream.destroy();
      }
      job.speedBytesPerSec = 0;
      if (err.name === 'AbortError') {
        if (job.status !== 'stopped') {
          job.status = 'paused';
        }
      } else {
        job.status = 'error';
        job.error = err.message || String(err);
      }
      this._emit(job);
    } finally {
      this.controllers.delete(id);
    }
  }

  pause(id) {
    const job = this.jobs.get(id);
    if (!job || job.status !== 'downloading') return null;
    job.status = 'paused';
    const controller = this.controllers.get(id);
    if (controller) controller.abort();
    return { ...job };
  }

  resume(id) {
    const job = this.jobs.get(id);
    if (!job || job.status !== 'paused') return null;
    this._runJob(id, true);
    return { ...job };
  }

  stop(id) {
    const job = this.jobs.get(id);
    if (!job) return false;
    job.status = 'stopped';
    const controller = this.controllers.get(id);
    if (controller) controller.abort();
    this._emit(job);
    return true;
  }
}

module.exports = {
  DownloadManager
};
