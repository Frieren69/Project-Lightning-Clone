const { Worker, isMainThread, parentPort } = require('worker_threads');

const SONY_VENDOR_ID = 1356;
const POLL_INTERVAL_MS = 1500;

function isSonyControllerDevice(device) {
  return Boolean(
    device &&
      device.vendorId === SONY_VENDOR_ID &&
      device.usagePage !== 65280
  );
}

function startHidPollingLoop(hidModule, emit) {
  let activePath = null;
  let activeDevice = null;

  const closeActive = () => {
    if (activeDevice) {
      try {
        activeDevice.close();
      } catch {
        // Ignore close errors
      }
      activeDevice = null;
      activePath = null;
      emit({ type: 'status', connected: false });
    }
  };

  const poll = () => {
    try {
      const devices = hidModule.devices().filter(isSonyControllerDevice);
      if (devices.length === 0) {
        closeActive();
        return;
      }

      const target = devices[0];
      if (activePath === target.path && activeDevice) {
        return;
      }

      closeActive();
      const dev = new hidModule.HID(target.path);
      activeDevice = dev;
      activePath = target.path;

      emit({
        type: 'status',
        connected: true,
        product: target.product || 'Sony Controller',
        vendorId: target.vendorId,
        productId: target.productId
      });

      dev.on('data', (buf) => {
        emit({ type: 'input', buffer: Array.from(buf) });
      });

      dev.on('error', () => {
        closeActive();
      });
    } catch {
      closeActive();
    }
  };

  poll();
  const timer = setInterval(poll, POLL_INTERVAL_MS);
  if (typeof timer.unref === 'function') timer.unref();

  return () => {
    clearInterval(timer);
    closeActive();
  };
}

if (!isMainThread && parentPort) {
  let hidModule = null;
  try {
    // Optional native dependency (node-hid)
    hidModule = require('node-hid');
  } catch {
    parentPort.postMessage({ type: 'status', connected: false, unavailable: true });
  }

  if (hidModule) {
    startHidPollingLoop(hidModule, (msg) => parentPort.postMessage(msg));
  }
}

function startHidWorker({ onStatus, onInput }) {
  try {
    const worker = new Worker(__filename);
    worker.on('message', (msg) => {
      if (msg?.type === 'status' && onStatus) onStatus(msg);
      else if (msg?.type === 'input' && onInput) onInput(msg);
    });
    worker.on('error', () => {
      if (onStatus) onStatus({ type: 'status', connected: false, unavailable: true });
    });
    return worker;
  } catch {
    return null;
  }
}

module.exports = {
  SONY_VENDOR_ID,
  isSonyControllerDevice,
  startHidPollingLoop,
  startHidWorker
};
