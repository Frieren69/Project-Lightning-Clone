const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const {
  extractArchive,
  detectArchiveTypeByMagic,
  scanInstallFolder
} = require('../src/main/extract-worker');

test('extractArchive extracts a ZIP in a worker thread and scanInstallFolder ranks game exe first', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'lightning-extract-'));
  const srcDir = path.join(tmpDir, 'src');
  const zipPath = path.join(tmpDir, 'game.zip');
  const outDir = path.join(tmpDir, 'out');

  try {
    fs.mkdirSync(srcDir, { recursive: true });
    fs.writeFileSync(path.join(srcDir, 'GameLauncher.exe'), Buffer.alloc(4096, 0x4d));
    fs.writeFileSync(path.join(srcDir, 'unins000.exe'), Buffer.alloc(8192, 0x4d));
    fs.writeFileSync(path.join(srcDir, 'readme.txt'), 'ok', 'utf8');

    execFileSync('powershell', [
      '-NoProfile',
      '-Command',
      `Compress-Archive -Path "${srcDir}\\*" -DestinationPath "${zipPath}" -Force`
    ]);

    assert.equal(detectArchiveTypeByMagic(zipPath), 'zip');

    const result = await extractArchive(zipPath, outDir);
    assert.equal(result.ok, true);
    assert.equal(result.kind, 'zip');
    assert.equal(fs.readFileSync(path.join(outDir, 'readme.txt'), 'utf8'), 'ok');

    const exes = scanInstallFolder(outDir);
    assert.equal(exes.length, 2);
    assert.equal(exes[0].name, 'GameLauncher.exe');
    assert.equal(exes[0].isUtility, false);
    assert.equal(exes[1].name, 'unins000.exe');
    assert.equal(exes[1].isUtility, true);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
