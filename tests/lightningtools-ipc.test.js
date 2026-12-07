const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {
  verifySteamPath,
  addAppId,
  listInstalledAppIds,
  removeAppId,
  clearPlugins
} = require('../src/main/lightningtools-ipc');

test('LightningTools manages Steam AppIDs and plugins directory', () => {
  const steamDir = fs.mkdtempSync(path.join(os.tmpdir(), 'lightning-steam-'));
  try {
    fs.mkdirSync(path.join(steamDir, 'config'), { recursive: true });
    const check = verifySteamPath(steamDir);
    assert.equal(check.valid, true);
    assert.equal(check.hasConfigDir, true);

    addAppId(steamDir, '1091500');
    addAppId(steamDir, '1245620');
    assert.deepEqual(listInstalledAppIds(steamDir).sort(), ['1091500', '1245620']);

    assert.deepEqual(removeAppId(steamDir, '1091500'), { removed: true });
    assert.deepEqual(listInstalledAppIds(steamDir), ['1245620']);

    assert.deepEqual(clearPlugins(steamDir), { cleared: 1 });
    assert.deepEqual(listInstalledAppIds(steamDir), []);
  } finally {
    fs.rmSync(steamDir, { recursive: true, force: true });
  }
});
