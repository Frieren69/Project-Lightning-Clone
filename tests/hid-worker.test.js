const test = require('node:test');
const assert = require('node:assert/strict');
const { isSonyControllerDevice, startHidPollingLoop } = require('../src/main/hid-input-worker');

test('isSonyControllerDevice filters Sony vendorId 1356 and excludes usagePage 65280', () => {
  assert.equal(isSonyControllerDevice({ vendorId: 1356, usagePage: 1 }), true);
  assert.equal(isSonyControllerDevice({ vendorId: 1356, usagePage: 65280 }), false);
  assert.equal(isSonyControllerDevice({ vendorId: 1118, usagePage: 1 }), false);
  assert.equal(isSonyControllerDevice(null), false);
});

test('startHidPollingLoop connects and emits input reports for Sony devices', () => {
  const events = [];
  let dataCb = null;

  const fakeHid = {
    devices: () => [{ vendorId: 1356, productId: 3302, usagePage: 1, path: 'hid://sony-1', product: 'DualSense' }],
    HID: class {
      on(ev, cb) {
        if (ev === 'data') dataCb = cb;
      }
      close() {}
    }
  };

  const stop = startHidPollingLoop(fakeHid, (msg) => events.push(msg));
  try {
    assert.equal(events.length, 1);
    assert.equal(events[0].type, 'status');
    assert.equal(events[0].connected, true);
    assert.equal(events[0].product, 'DualSense');

    dataCb(Buffer.from([1, 2, 3, 4]));
    assert.equal(events.length, 2);
    assert.deepEqual(events[1], { type: 'input', buffer: [1, 2, 3, 4] });
  } finally {
    stop();
  }
});
