// The dictionary lives in src/_data/i18n.json (also loaded as the `i18n`
// global data), so it can be edited as plain data and is watched in dev.
import i18n from '../../_data/i18n.json' with { type: 'json' };
import tagLabels from '../../_data/tagLabels.js';
import slugify from '../../_utils/slugify.js';
import { refpubMd } from '../../_utils/bibref.js';

// {{ "nav.home" | t(lang) }} — falls back to English, then to the key itself.
export const t = (key, lang) => i18n[lang]?.[key] ?? i18n.en[key] ?? key;

// {{ tag | tagLabel(lang) }} — display name of a tag in the given language,
// from src/tags/<slug>[-fr].md frontmatter; falls back to the raw tag.
export const tagLabel = (tag, lang) => {
  const entry = tagLabels[slugify(String(tag))];
  return entry?.[lang] ?? entry?.en ?? tag;
};

// {{ "2015-MM-Organisation-Closure-Constraints" | refpub }} — markdown link
// [title](/publications/.../key/) resolved from the bib key (folder slug).
export const refpub = (key) => refpubMd(String(key).trim());

// One filter for all version-prefixed URLs. Accepts a locale object
// ({ code, prefix }) or a plain prefix string:
//   {{ '/tags/' ~ tag.slug ~ '/' | vurl(locale) }}   URL → "/fr/tags/foo/"
//   {{ page.filePathStem | vurl(locale) }}            stem → "/fr/posts/foo/"
//   {{ (page.filePathStem ~ '.html') | vurl(locale) }} stem+ext → "/fr/about/x.html"
// Rules: a -fr twin suffix is stripped (so twins share the English URL shape),
// an extensionless stem is turned into a directory URL (/index dropped), and an
// already-prefixed path is returned unchanged.
export const vurl = (x, loc) => {
  const prefix = typeof loc === "string" ? loc : (loc?.prefix ?? "");
  if (typeof x !== "string" || !x.startsWith("/")) return x;
  let p = x.replace(/-fr(?=\.[a-z0-9]+$|$)/i, "");
  if (!p.endsWith("/") && !/\.[a-z0-9]+$/i.test(p)) p = p.replace(/\/index$/, "") + "/";
  if (prefix && (p === prefix || p.startsWith(prefix + "/"))) return p;
  return prefix + p;
};
