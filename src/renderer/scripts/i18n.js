let state = {
  language: 'en',
  supportedLanguages: ['en', 'es', 'fr', 'de', 'pt', 'ru', 'ar'],
  rtl: false,
  dictionary: {}
};

export function t(key, fallback = key) {
  return Object.prototype.hasOwnProperty.call(state.dictionary, key)
    ? state.dictionary[key]
    : fallback;
}

export function getI18nState() {
  return state;
}

export function applyTranslations(root = document) {
  document.documentElement.lang = state.language;
  document.documentElement.dir = state.rtl ? 'rtl' : 'ltr';

  root.querySelectorAll('[data-i18n]').forEach((el) => {
    const key = el.getAttribute('data-i18n');
    if (key) {
      el.textContent = t(key, el.textContent);
    }
  });

  root.querySelectorAll('[data-i18n-placeholder]').forEach((el) => {
    const key = el.getAttribute('data-i18n-placeholder');
    if (key) {
      el.setAttribute('placeholder', t(key, el.getAttribute('placeholder') || ''));
    }
  });
}

export async function initI18n() {
  try {
    const nextState = await window.api.ejecutarAsync('i18n:get-state');
    if (nextState && nextState.dictionary) {
      state = nextState;
      applyTranslations();
    }
  } catch {
    // Keep defaults if IPC unavailable
  }
  return state;
}

export async function changeLanguage(language) {
  const nextState = await window.api.ejecutarAsync('i18n:change-language', { language });
  if (nextState && nextState.dictionary) {
    state = nextState;
    applyTranslations();
  }
  return state;
}
