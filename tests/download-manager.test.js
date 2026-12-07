const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const { DownloadManager } = require('../src/main/download-manager');

test('DownloadManager downloads a file from HTTP and reports completion', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'lightning-dl-'));
  const payload = Buffer.from('Hello Project Lightning Download Engine! '.repeat(200));

  const server = http.createServer((req, res) => {
    if (req.url === '/test-file.bin') {
      res.writeHead(200, {
        'Content-Type': 'application/octet-stream',
        'Content-Length': payload.length
      });
      res.end(payload);
    } else {
      res.writeHead(404);
      res.end('Not found');
    }
  });

  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const port = server.address().port;

  try {
    const events = [];
    let resolveDone;
    const donePromise = new Promise((resolve) => {
      resolveDone = resolve;
    });

    const manager = new DownloadManager({
      defaultDownloadDir: tmpDir,
      onProgress: (snapshot) => {
        events.push(snapshot.job.status);
        if (snapshot.job.status === 'completed' || snapshot.job.status === 'error') {
          resolveDone(snapshot.job);
        }
      }
    });

    const valid = manager.validate(`http://127.0.0.1:${port}/test-file.bin`);
    assert.equal(valid.valid, true);

    await manager.start({
      url: `http://127.0.0.1:${port}/test-file.bin`,
      title: 'Test Binary',
      autoExtract: false
    });

    const finalJob = await donePromise;
    assert.equal(finalJob.status, 'completed');
    assert.equal(finalJob.progress, 100);
    assert.equal(finalJob.downloadedBytes, payload.length);
    assert.equal(fs.readFileSync(finalJob.filePath).equals(payload), true);
  } finally {
    server.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('DownloadManager rejects invalid URLs', () => {
  const manager = new DownloadManager({ defaultDownloadDir: os.tmpdir() });
  assert.equal(manager.validate('').valid, false);
  assert.equal(manager.validate('ftp://example.com/file.zip').valid, false);
  assert.equal(manager.validate('not a url').valid, false);
});
