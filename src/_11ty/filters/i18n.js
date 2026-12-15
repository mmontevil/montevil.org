import i18n from '../../_utils/i18n.js';

// {{ "nav.home" | t(lang) }} — falls back to English, then to the key itself.
export const t = (key, lang) => i18n[lang]?.[key] ?? i18n.en[key] ?? key;

// Prefix an internal URL with the current site version ("/fr/..." pages).
export const vurl = (url, vprefix = '') =>
  typeof url === 'string' && url.startsWith('/') ? vprefix + url : url;

// Directory-style permalink for a paginated page, version-prefixed:
// {{ page.filePathStem | vpath(locale) }} → "/fr/posts/foo/" on the fr version.
export const vpath = (stem, locale) => {
  const s = stem === '/index' ? '' : String(stem).replace(/\/index$/, '');
  return `${locale?.prefix ?? ''}${s}/`;
};
