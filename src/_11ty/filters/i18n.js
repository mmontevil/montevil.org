import i18n from '../../_utils/i18n.js';

// {{ "nav.home" | t(lang) }} — falls back to English, then to the key itself.
export const t = (key, lang) => i18n[lang]?.[key] ?? i18n.en[key] ?? key;

// Prefix an internal URL with the current site version ("/fr/..." pages).
export const vurl = (url, vprefix = '') =>
  typeof url === 'string' && url.startsWith('/') ? vprefix + url : url;
