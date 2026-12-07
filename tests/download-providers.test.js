const test = require('node:test');
const assert = require('node:assert/strict');
const { detectDownloadProvider } = require('../src/main/download-providers');

test('detectDownloadProvider classifies all SPEC.md provider families', () => {
  assert.equal(detectDownloadProvider('magnet:?xt=urn:btih:123456'), 'torrent');
  assert.equal(detectDownloadProvider('https://example.com/game.torrent'), 'torrent');
  assert.equal(detectDownloadProvider('https://rootz.so/d/abc123'), 'rootz');
  assert.equal(detectDownloadProvider('https://buzzheavier.com/f/xyz'), 'buzzheavier');
  assert.equal(detectDownloadProvider('https://bzzhr.co/f/xyz'), 'buzzheavier');
  assert.equal(detectDownloadProvider('https://bzzhr.to/f/xyz'), 'buzzheavier');
  assert.equal(detectDownloadProvider('https://fuckingfast.net/abc'), 'buzzheavier');
  assert.equal(detectDownloadProvider('https://megadb.net/123'), 'megadb');
  assert.equal(detectDownloadProvider('https://megadb.xyz/123'), 'megadb');
  assert.equal(detectDownloadProvider('https://ankergames.net/download/1'), 'ankergames');
  assert.equal(detectDownloadProvider('https://files.catbox.moe/sample.zip'), 'catbox');
  assert.equal(detectDownloadProvider('https://catbox.moe/sample.zip'), 'catbox');
  assert.equal(detectDownloadProvider('https://gofile.io/d/abc'), 'gofile');
  assert.equal(detectDownloadProvider('https://unknown-host.example/file.bin'), 'gofile');
});
