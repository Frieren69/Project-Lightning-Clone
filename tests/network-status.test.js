const test = require('node:test');
const assert = require('node:assert/strict');
const { NetworkStatusService } = require('../src/main/network-status');

test('NetworkStatusService emits change events only on status transitions', async () => {
  let probeResult = true;
  const service = new NetworkStatusService({
    intervalMs: 60000,
    probeFn: async () => probeResult
  });

  const events = [];
  const unsubscribe = service.onChange((status) => events.push(status));

  // Initial state is online=true, so checking true emits nothing
  assert.deepEqual(await service.check(), { online: true });
  assert.equal(events.length, 0);

  // Transition to offline
  probeResult = false;
  assert.deepEqual(await service.check(), { online: false });
  assert.deepEqual(events, [{ online: false }]);

  // Staying offline emits nothing
  assert.deepEqual(await service.check(), { online: false });
  assert.equal(events.length, 1);

  // Transition back online
  probeResult = true;
  assert.deepEqual(await service.check(), { online: true });
  assert.deepEqual(events, [{ online: false }, { online: true }]);

  unsubscribe();
});

test('NetworkStatusService handles probe errors as offline', async () => {
  const service = new NetworkStatusService({
    probeFn: async () => {
      throw new Error('DNS failed');
    }
  });

  const result = await service.check();
  assert.deepEqual(result, { online: false });
});
