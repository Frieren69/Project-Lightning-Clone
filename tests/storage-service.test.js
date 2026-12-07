const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { StorageService, DEFAULT_CONFIG } = require('../src/main/storage-service');

function makeTempConfigPath() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lightning-storage-'));
  return { dir, file: path.join(dir, 'config.json') };
}

test('StorageService returns defaults when config file does not exist', () => {
  const { dir, file } = makeTempConfigPath();
  try {
    const storage = new StorageService(file);
    assert.deepEqual(storage.load(), DEFAULT_CONFIG);
    assert.equal(storage.load('language'), 'en');
    assert.equal(storage.load('nonexistent'), undefined);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('StorageService persists key-value and object updates to disk', () => {
  const { dir, file } = makeTempConfigPath();
  try {
    const storage1 = new StorageService(file);
    storage1.save('language', 'es');
    storage1.save({ downloadPath: 'D:\\Games', minimizeToTray: false });

    const storage2 = new StorageService(file);
    assert.equal(storage2.load('language'), 'es');
    assert.equal(storage2.load('downloadPath'), 'D:\\Games');
    assert.equal(storage2.load('minimizeToTray'), false);
    assert.equal(storage2.load('autoCheckUpdates'), true);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('StorageService recovers gracefully from corrupt JSON', () => {
  const { dir, file } = makeTempConfigPath();
  try {
    fs.writeFileSync(file, '{not valid json', 'utf8');
    const storage = new StorageService(file);
    assert.deepEqual(storage.load(), DEFAULT_CONFIG);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
