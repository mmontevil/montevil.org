// The dictionary lives in src/_data/i18n.json (also loaded as the `i18n`
// global data), so it can be edited as plain data and is watched in dev.
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import i18n from '../../_data/i18n.json' with { type: 'json' };
import tagLabels from '../../_data/tagLabels.js';
import slugify from '../../_utils/slugify.js';
import { refpubMd } from '../../_utils/bibref.js';
import { tagRefFor } from '../../_utils/tagref.js';

const i18nPath = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../_data/i18n.json",
);
const missingLogPath = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../../_sanitation/i18n-new-keys.log",
);
const missing = new Map(); // "lang:key" -> placeholder value, added during this build

// {{ "nav.home" | t(lang) }} — falls back to English, then to the key itself.
// A key missing in a non-en language is added to i18n.json (with the English
// value as placeholder) and saved at build end, so it shows up as work to do.
export const t = (key, lang) => {
  const l = lang === "fr" || lang === "en" ? lang : "en";
  if (!(key in i18n.en)) {
    i18n.en[key] = key;
    missing.set("en:" + key, key);
  }
  if (l !== "en" && i18n[l] && !(key in i18n[l])) {
    i18n[l][key] = i18n.en[key];
    missing.set(l + ":" + key, i18n[l][key]);
  }
  return i18n[l][key] ?? i18n.en[key] ?? key;
};

// Append the keys the build found missing to i18n.json, log each new entry
// to the console and to _sanitation/i18n-new-keys.log. Writes only when
// something was added, so the dev watcher does not loop.
export const saveMissingTranslations = () => {
  if (!missing.size) return;
  fs.writeFileSync(i18nPath, JSON.stringify(i18n, null, 1) + "\n");
  console.log(`i18n: added ${missing.size} untranslated key(s) to src/_data/i18n.json:`);
  const stamp = new Date().toISOString();
  const lines = [];
  for (const [lk, value] of missing) {
    const [lang, key] = [lk.slice(0, lk.indexOf(":")), lk.slice(lk.indexOf(":") + 1)];
    console.log(`  [${lang}] ${JSON.stringify(key)} = ${JSON.stringify(value)}`);
    lines.push(`${stamp}\t${lang}\t${key}\t${value}`);
  }
  try {
    fs.mkdirSync(path.dirname(missingLogPath), { recursive: true });
    fs.appendFileSync(missingLogPath, lines.join("\n") + "\n");
  } catch {}
  missing.clear();
};

// {{ tag | tagLabel(lang) }} — display name of a tag in the given language,
// from src/tags/<slug>[-fr].md frontmatter; falls back to the raw tag.
export const tagLabel = (tag, lang) => {
  const entry = tagLabels[slugify(String(tag))];
  return entry?.[lang] ?? entry?.en ?? tag;
};

// {{ tag | tagRef(lang) }} — { slug, url, label } for one language;
// url and label come from the same source (src/tags/<slug>[-fr].md).
export const tagRef = (tag, lang) => tagRefFor(tag, lang);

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

// {{ item | langTwin(locale, collections.all) }} — the same page rendered in
// the language of `locale`: on fr pages the /fr/… twin, otherwise the item
// itself. Falls back to the item when no twin exists.
export const langTwin = (item, loc, all) => {
  const url = item?.url ?? "";
  if (!url || !Array.isArray(all)) return item;
  const target =
    loc?.code === "fr" ? "/fr" + url : url.startsWith("/fr/") ? url.slice(3) || "/" : url;
  return all.find((p) => p.url === target) ?? item;
};
