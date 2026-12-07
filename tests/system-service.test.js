const test = require('node:test');
const assert = require('node:assert/strict');
const { SystemService } = require('../src/services/SystemService');

test('SystemService validates external URLs and blocks unsafe protocols', () => {
  const opened = [];
  const svc = new SystemService({
    shell: {
      openExternal: (url) => opened.push(url),
      showItemInFolder: () => {},
      openPath: async () => ''
    },
    getMainWindow: () => null
  });

  assert.deepEqual(svc.dispatch('abrirLink', 'https://example.com'), { ok: true });
  assert.deepEqual(opened, ['https://example.com']);

  const blocked = svc.dispatch('abrirLink', 'file:///C:/Windows/System32/cmd.exe');
  assert.equal(blocked.ok, false);
  assert.match(blocked.error, /Blocked protocol/);

  const uriAllowed = svc.dispatch('abrirURI', 'steam://run/12345');
  assert.deepEqual(uriAllowed, { ok: true });
});

test('SystemService reports missing executables cleanly', () => {
  const svc = new SystemService({
    shell: { openExternal: () => {} },
    getMainWindow: () => null
  });

  const missing = svc.dispatch('abrirEjecutable', 'C:\\nonexistent\\game.exe');
  assert.equal(missing.ok, false);
  assert.match(missing.error, /Executable not found/);
});

test('SystemService.launchExecutable invokes onExit when process exits', async () => {
  const svc = new SystemService({
    shell: { openExternal: () => {} },
    getMainWindow: () => null
  });

  const exitEvent = await new Promise((resolve) => {
    const res = svc.launchExecutable(process.execPath, undefined, {
      onExit: (info) => resolve(info)
    });
    assert.equal(res.ok, true);
    assert.ok(res.pid > 0);
  });

  assert.equal(typeof exitEvent.durationSeconds, 'number');
});
