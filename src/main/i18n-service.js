const fs = require('fs');
const path = require('path');

const SUPPORTED_LANGUAGES = ['en', 'es', 'fr', 'de', 'pt', 'ru', 'ar'];

class I18nService {
  constructor(localesDir, defaultLanguage = 'en') {
    this.localesDir = localesDir;
    this.fallbackLanguage = 'en';
    this.currentLanguage = SUPPORTED_LANGUAGES.includes(defaultLanguage)
      ? defaultLanguage
      : this.fallbackLanguage;
    this.dictionaries = new Map();
  }

  loadDictionary(lang) {
    const normalized = SUPPORTED_LANGUAGES.includes(lang) ? lang : this.fallbackLanguage;
    if (this.dictionaries.has(normalized)) {
      return this.dictionaries.get(normalized);
    }

    const filePath = path.join(this.localesDir, `${normalized}.json`);
    try {
      const raw = fs.readFileSync(filePath, 'utf8');
      const parsed = JSON.parse(raw);
      this.dictionaries.set(normalized, parsed);
      return parsed;
    } catch {
      if (normalized !== this.fallbackLanguage) {
        return this.loadDictionary(this.fallbackLanguage);
      }
      return {};
    }
  }

  setLanguage(lang) {
    this.currentLanguage = SUPPORTED_LANGUAGES.includes(lang) ? lang : this.fallbackLanguage;
    return this.getState();
  }

  getState() {
    const fallback = this.loadDictionary(this.fallbackLanguage);
    const active = this.loadDictionary(this.currentLanguage);
    return {
      language: this.currentLanguage,
      supportedLanguages: [...SUPPORTED_LANGUAGES],
      rtl: this.currentLanguage === 'ar',
      dictionary: { ...fallback, ...active }
    };
  }

  t(key, fallbackText = key) {
    const dict = this.getState().dictionary;
    return Object.prototype.hasOwnProperty.call(dict, key) ? dict[key] : fallbackText;
  }
}

module.exports = {
  I18nService,
  SUPPORTED_LANGUAGES
};
