const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

test('updateChecker compares semver and parses GitHub release response', async () => {
  const mod = await import(pathToFileURL(path.resolve(__dirname, '../src/renderer/scripts/updateChecker.js')).href);
  assert.equal(mod.isNewerVersion('5.2.0', '5.1.0'), true);
  assert.equal(mod.isNewerVersion('v5.1.1', '5.1.0'), true);
  assert.equal(mod.isNewerVersion('5.1.0', '5.1.0'), false);
  assert.equal(mod.isNewerVersion('5.0.9', '5.1.0'), false);

  const result = await mod.checkForUpdates('5.1.0', async () => ({
    ok: true,
    json: async () => ({
      tag_name: 'v5.2.0',
      html_url: 'https://github.com/example/releases/v5.2.0',
      assets: [{ name: 'app.AppImage', browser_download_url: 'https://example.com/app.AppImage' }]
    })
  }));
  assert.equal(result.updateAvailable, true);
  assert.equal(result.latestVersion, 'v5.2.0');
  assert.equal(result.assets.length, 1);
});

test('controllerLayout maps PlayStation DualSense vs Xbox labels', async () => {
  const mod = await import(pathToFileURL(path.resolve(__dirname, '../src/renderer/scripts/controllerLayout.js')).href);
  const ps = mod.getControllerLayout('DualSense Wireless Controller (054c)');
  assert.equal(ps.type, 'playstation');
  assert.equal(ps.labels.prevTab, 'L1');

  const xbox = mod.getControllerLayout('Xbox Wireless Controller');
  assert.equal(xbox.type, 'xbox');
  assert.equal(xbox.labels.prevTab, 'LB');
});

test('supabaseClient reads config and queries PostgREST endpoint', async () => {
  const mod = await import(pathToFileURL(path.resolve(__dirname, '../src/renderer/scripts/supabaseClient.js')).href);
  const store = new Map([
    ['supabase-credentials', JSON.stringify({ url: 'https://demo.supabase.co/', anonKey: 'anon-123' })]
  ]);
  const fakeStorage = { getItem: (k) => store.get(k) || null };

  assert.equal(mod.isSupabaseConfigured(fakeStorage), true);
  assert.deepEqual(mod.getSupabaseConfig(fakeStorage), {
    url: 'https://demo.supabase.co',
    anonKey: 'anon-123'
  });

  const rows = await mod.querySupabaseTable('games', {
    storage: fakeStorage,
    fetchFn: async (url, opts) => {
      assert.match(url, /^https:\/\/demo\.supabase\.co\/rest\/v1\/games\?/);
      assert.equal(opts.headers.apikey, 'anon-123');
      return { ok: true, json: async () => [{ id: 1, title: 'Demo' }] };
    }
  });
  assert.equal(rows.length, 1);
});
