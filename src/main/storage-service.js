const fs = require('fs');
const path = require('path');

const DEFAULT_CONFIG = {
  language: 'en',
  downloadPath: '',
  minimizeToTray: true,
  autoCheckUpdates: true
};

class StorageService {
  constructor(configFilePath) {
    this.configFilePath = configFilePath;
    this.cache = null;
  }

  _ensureLoaded() {
    if (this.cache !== null) return this.cache;
    try {
      if (fs.existsSync(this.configFilePath)) {
        const raw = fs.readFileSync(this.configFilePath, 'utf8');
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
          this.cache = { ...DEFAULT_CONFIG, ...parsed };
          return this.cache;
        }
      }
    } catch {
      // Fall back to defaults if config.json is missing or corrupted
    }
    this.cache = { ...DEFAULT_CONFIG };
    return this.cache;
  }

  _persist() {
    const dir = path.dirname(this.configFilePath);
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(this.configFilePath, JSON.stringify(this.cache, null, 2), 'utf8');
  }

  load(key) {
    const data = this._ensureLoaded();
    if (typeof key === 'string' && key.length > 0) {
      return Object.prototype.hasOwnProperty.call(data, key) ? data[key] : undefined;
    }
    return { ...data };
  }

  save(key, value) {
    const data = this._ensureLoaded();
    if (typeof key === 'string' && key.length > 0) {
      data[key] = value;
    } else if (key && typeof key === 'object' && !Array.isArray(key)) {
      Object.assign(data, key);
    }
    this._persist();
    return { ...data };
  }
}

module.exports = {
  StorageService,
  DEFAULT_CONFIG
};
