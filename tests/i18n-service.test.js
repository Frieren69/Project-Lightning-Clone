const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { I18nService, SUPPORTED_LANGUAGES } = require('../src/main/i18n-service');

const LOCALES_DIR = path.resolve(__dirname, '../src/locales');

test('I18nService loads all 7 supported locales with required keys', () => {
  const i18n = new I18nService(LOCALES_DIR, 'en');
  const enState = i18n.getState();
  const enKeys = Object.keys(enState.dictionary);
  assert.ok(enKeys.length > 0);

  for (const lang of SUPPORTED_LANGUAGES) {
    const state = i18n.setLanguage(lang);
    assert.equal(state.language, lang);
    assert.equal(state.rtl, lang === 'ar');
    for (const key of enKeys) {
      assert.ok(state.dictionary[key], `Missing key "${key}" in locale "${lang}"`);
    }
  }
});

test('I18nService falls back to English for unsupported language codes', () => {
  const i18n = new I18nService(LOCALES_DIR, 'xx');
  const state = i18n.getState();
  assert.equal(state.language, 'en');
  assert.equal(state.rtl, false);
  assert.equal(i18n.t('nav.settings'), 'Settings');
  assert.equal(i18n.t('missing.key', 'Fallback'), 'Fallback');
});
