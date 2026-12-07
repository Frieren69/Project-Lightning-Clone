const test = require('node:test');
const assert = require('node:assert/strict');
const { resolveCatbox } = require('../src/main/downloads/managers/catbox-manager');
const { resolveGofile } = require('../src/main/downloads/managers/gofile-manager');
const { resolveBuzzheavier } = require('../src/main/downloads/managers/buzzheavier-manager');
const { parseMagnetUri } = require('../src/main/downloads/managers/torrent-manager');
const { resolveRootz, resolveMegadb } = require('../src/main/downloads/managers/hoster-fallbacks');

test('resolveCatbox returns direct URL and filename', async () => {
  const res = await resolveCatbox('https://files.catbox.moe/sample.zip');
  assert.equal(res.provider, 'catbox');
  assert.equal(res.directUrl, 'https://files.catbox.moe/sample.zip');
  assert.equal(res.filename, 'sample.zip');
});

test('resolveGofile resolves guest token and file link via Gofile API', async () => {
  const fakeFetch = async (url) => {
    if (url.endsWith('/accounts')) {
      return { ok: true, json: async () => ({ data: { token: 'tok123' } }) };
    }
    return {
      ok: true,
      json: async () => ({
        data: {
          children: {
            f1: { name: 'patch.zip', link: 'https://store1.gofile.io/download/patch.zip' }
          }
        }
      })
    };
  };

  const res = await resolveGofile('https://gofile.io/d/abc123', { fetchFn: fakeFetch });
  assert.equal(res.provider, 'gofile');
  assert.equal(res.filename, 'patch.zip');
  assert.equal(res.directUrl, 'https://store1.gofile.io/download/patch.zip');
});

test('resolveBuzzheavier reads HX-Redirect header', async () => {
  const fakeFetch = async () => ({
    headers: new Map([['hx-redirect', 'https://dl.buzzheavier.com/file.zip']]),
    ok: true
  });
  const res = await resolveBuzzheavier('https://buzzheavier.com/f/xyz', { fetchFn: fakeFetch });
  assert.equal(res.provider, 'buzzheavier');
  assert.equal(res.directUrl, 'https://dl.buzzheavier.com/file.zip');
  assert.equal(res.filename, 'file.zip');
});

test('parseMagnetUri extracts infoHash and displayName', () => {
  const parsed = parseMagnetUri('magnet:?xt=urn:btih:ABCDEF1234567890&dn=MyGame');
  assert.equal(parsed.infoHash, 'abcdef1234567890');
  assert.equal(parsed.displayName, 'MyGame');
});

test('resolveRootz and resolveMegadb extract Content-Disposition and follow redirects', async () => {
  const fakeApiFetch = async (url) => {
    if (url.includes('/api/files/download-by-short/123')) {
      return {
        ok: true,
        json: async () => ({
          success: true,
          data: { url: 'https://cdn.rootz.so/files/actual-build.zip', fileName: 'GameBuild_v1.zip' }
        })
      };
    }
    return {
      url: 'https://cdn.rootz.so/files/actual-build.zip',
      headers: new Map([['content-disposition', 'attachment; filename="GameBuild_v1.zip"']])
    };
  };
  const rootz = await resolveRootz('https://rootz.so/d/123', fakeApiFetch);
  assert.equal(rootz.provider, 'rootz');
  assert.equal(rootz.directUrl, 'https://cdn.rootz.so/files/actual-build.zip');
  assert.equal(rootz.filename, 'GameBuild_v1.zip');

  const megadb = await resolveMegadb('https://megadb.net/file.bin', async () => {
    throw new Error('network blocked');
  });
  assert.equal(megadb.provider, 'megadb');
  assert.equal(megadb.directUrl, 'https://megadb.net/file.bin');
  assert.equal(megadb.filename, 'file.bin');
});
