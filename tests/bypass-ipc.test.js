const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { getCoversRoot, cacheGameCover, getGameCover } = require('../src/main/bypass-ipc');

test('getCoversRoot resolves platform-specific cover cache paths', () => {
  const winPath = getCoversRoot({
    platform: 'win32',
    localAppData: 'C:\\Users\\Test\\AppData\\Local',
    userData: 'C:\\Users\\Test\\AppData\\Roaming\\App'
  });
  assert.equal(winPath, path.join('C:\\Users\\Test\\AppData\\Local', 'Project_Lightning', 'gamesImages'));

  const linuxPath = getCoversRoot({
    platform: 'linux',
    localAppData: '',
    userData: '/home/test/.config/app'
  });
  assert.equal(linuxPath, path.join('/home/test/.config/app', 'gamesImages'));
});

test('cacheGameCover writes cover art and getGameCover locates it', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'lightning-covers-'));
  try {
    assert.equal(getGameCover(tmpDir, 'game-1'), null);
    const saved = await cacheGameCover(tmpDir, {
      gameId: 'game-1',
      filename: 'nexus_cover.png',
      buffer: Buffer.from([0x89, 0x50, 0x4e, 0x47])
    });
    assert.equal(fs.existsSync(saved), true);
    assert.equal(getGameCover(tmpDir, 'game-1'), saved);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
