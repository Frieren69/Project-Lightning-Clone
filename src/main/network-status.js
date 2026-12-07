const dns = require('dns');

class NetworkStatusService {
  constructor({ intervalMs = 15000, probeFn = null } = {}) {
    this.intervalMs = intervalMs;
    this.probeFn = probeFn || NetworkStatusService.defaultProbe;
    this.timer = null;
    this.lastOnline = true;
    this.listeners = new Set();
  }

  static defaultProbe() {
    return new Promise((resolve) => {
      dns.lookup('dns.google', (err) => {
        resolve(!err);
      });
    });
  }

  async check() {
    let online = false;
    try {
      online = Boolean(await this.probeFn());
    } catch {
      online = false;
    }

    const changed = online !== this.lastOnline;
    this.lastOnline = online;
    if (changed) {
      for (const listener of this.listeners) {
        listener({ online });
      }
    }
    return { online };
  }

  onChange(listener) {
    if (typeof listener !== 'function') return () => {};
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  startMonitoring() {
    if (this.timer) return;
    this.check();
    this.timer = setInterval(() => {
      this.check();
    }, this.intervalMs);
    if (typeof this.timer.unref === 'function') {
      this.timer.unref();
    }
  }

  stopMonitoring() {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }
}

module.exports = {
  NetworkStatusService
};
