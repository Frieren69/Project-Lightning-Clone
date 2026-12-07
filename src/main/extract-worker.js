const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');
const { Worker, isMainThread, parentPort, workerData } = require('worker_threads');
const extractZip = require('extract-zip');

function detectArchiveTypeByMagic(filePath) {
  try {
    const fd = fs.openSync(filePath, 'r');
    const buf = Buffer.alloc(8);
    const bytesRead = fs.readSync(fd, buf, 0, 8, 0);
    fs.closeSync(fd);
    if (bytesRead >= 2 && buf[0] === 0x50 && buf[1] === 0x4b) return 'zip';
    if (bytesRead >= 4 && buf[0] === 0x52 && buf[1] === 0x61 && buf[2] === 0x72 && buf[3] === 0x21) return 'rar';
    if (bytesRead >= 6 && buf[0] === 0x37 && buf[1] === 0x7a && buf[2] === 0xbc && buf[3] === 0xaf) return '7z';
  } catch {
    // Fall back to extension
  }
  const ext = path.extname(filePath).toLowerCase();
  if (ext === '.zip') return 'zip';
  if (ext === '.rar') return 'rar';
  if (ext === '.7z') return '7z';
  return 'unknown';
}

function find7zBinary() {
  const candidates = [];
  if (typeof process.resourcesPath === 'string' && process.resourcesPath) {
    const dir = process.platform === 'win32' ? 'win' : process.platform === 'darwin' ? 'mac' : 'linux';
    const bin = process.platform === 'win32' ? '7z.exe' : '7zz';
    candidates.push(path.join(process.resourcesPath, 'binaries', dir, bin));
  }
  if (process.platform === 'win32') {
    candidates.push('C:\\Program Files\\7-Zip\\7z.exe', 'C:\\Program Files (x86)\\7-Zip\\7z.exe', '7z.exe');
  } else {
    candidates.push('7zz', '7z', '7za');
  }
  for (const candidate of candidates) {
    if (!candidate.includes(path.sep) || fs.existsSync(candidate)) {
      return candidate;
    }
  }
  return null;
}

function run7zArchiveExtraction(archivePath, destDir, password = null) {
  return new Promise((resolve, reject) => {
    const bin = find7zBinary();
    if (!bin) {
      return reject(new Error('7-Zip binary not found for .rar/.7z extraction'));
    }
    const args = ['x', archivePath, `-o${path.resolve(destDir)}`, '-y', '-aoa', '-mmt=on'];
    if (password) {
      args.splice(2, 0, `-p${password}`);
    }
    const proc = spawn(bin, args, {
      windowsHide: true
    });
    let stderr = '';
    proc.stderr?.on('data', (chunk) => { stderr += chunk.toString(); });
    proc.on('error', (err) => reject(new Error(`7-Zip failed to start (${err.message})`)));
    proc.on('close', (code) => {
      if (code === 0 || code === 1) resolve();
      else reject(new Error(`7-Zip exited with code ${code}: ${stderr.trim()}`));
    });
  });
}

async function runExtraction({ archivePath, destDir, password = null }) {
  fs.mkdirSync(destDir, { recursive: true });
  const kind = detectArchiveTypeByMagic(archivePath);

  if (kind === 'zip') {
    await extractZip(archivePath, { dir: path.resolve(destDir) });
    return { ok: true, kind, destDir };
  }

  if (kind === 'rar' || kind === '7z') {
    await run7zArchiveExtraction(archivePath, destDir, password);
    return { ok: true, kind, destDir };
  }

  throw new Error(`Unsupported archive format (${kind}) for clean-room extractor: ${path.basename(archivePath)}`);
}

if (!isMainThread && parentPort) {
  runExtraction(workerData)
    .then((result) => parentPort.postMessage({ type: 'done', result }))
    .catch((err) => parentPort.postMessage({ type: 'error', error: err.message || String(err) }));
}

function extractArchive(archivePath, destDir, { password = null } = {}) {
  return new Promise((resolve, reject) => {
    const worker = new Worker(__filename, {
      workerData: { archivePath, destDir, password }
    });
    worker.on('message', (msg) => {
      if (msg?.type === 'done') resolve(msg.result);
      else if (msg?.type === 'error') reject(new Error(msg.error));
    });
    worker.on('error', reject);
    worker.on('exit', (code) => {
      if (code !== 0) {
        reject(new Error(`Extraction worker exited with code ${code}`));
      }
    });
  });
}

const LOW_PRIORITY_EXES = /^(unins\d*|setup|vc_redist|dxsetup|crashreporter|unitycrashhandler)/i;

function scanInstallFolder(folderPath) {
  if (!folderPath || !fs.existsSync(folderPath)) return [];
  const results = [];

  function walk(dir, depth = 0) {
    if (depth > 4) return;
    let entries = [];
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      const fullPath = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(fullPath, depth + 1);
      } else if (entry.isFile() && entry.name.toLowerCase().endsWith('.exe')) {
        const stat = fs.statSync(fullPath);
        results.push({
          name: entry.name,
          path: fullPath,
          size: stat.size,
          isUtility: LOW_PRIORITY_EXES.test(entry.name)
        });
      }
    }
  }

  walk(folderPath);
  results.sort((a, b) => {
    if (a.isUtility !== b.isUtility) return a.isUtility ? 1 : -1;
    return b.size - a.size;
  });
  return results;
}

module.exports = {
  extractArchive,
  detectArchiveTypeByMagic,
  scanInstallFolder
};
