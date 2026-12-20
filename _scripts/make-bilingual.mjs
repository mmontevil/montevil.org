#!/usr/bin/env node
// Scaffold the French twin of a content page (suffix convention):
//   node _scripts/make-bilingual.mjs <file>
//     e.g.  npm run translate -- src/about/index.md
//     creates src/about/index-fr.md (does not touch the original).
//
// The twin is a verbatim copy of the original (front matter and body) with:
//   - lang: fr and locale: { code: "fr", prefix: "/fr" } in front matter
//   - permalink set to the /fr/... URL
// Translate the twin in place afterwards.
// Pages paginating over `locales` (own front matter or an ancestor directory
// data file) are narrowed: original to en-only, twin to fr-only, otherwise
// both build both URL versions and Eleventy conflicts.

import fs from "fs";
import path from "path";

const args = process.argv.slice(2);
const file = args.find((a) => !a.startsWith("--"));

if (!file || !fs.existsSync(file)) {
  console.error("usage: make-bilingual.mjs <file>");
  process.exit(1);
}

const src = fs.readFileSync(file, "utf8");
const m = src.match(/^---\n([\s\S]*?)\n---\n?([\s\S]*)$/);
if (!m) {
  console.error(`${file}: no front matter found`);
  process.exit(1);
}
const [, fm, body] = m;

// Does this file paginate over `locales`, via its own front matter or a
// directory data file in its directory or any ancestor up to src/ (directory
// data files cascade)? If so, the original must be narrowed to en-only and
// the twin to fr-only, otherwise both build both URL versions and conflict.
const LOCALES_RE = /["']?data["']?\s*:\s*["']locales["']/;
let paginatesLocales = LOCALES_RE.test(fm);
if (!paginatesLocales) {
  let dir = path.dirname(path.resolve(file));
  const srcRoot = path.resolve("src");
  while (!paginatesLocales && dir.startsWith(srcRoot) && dir.length >= srcRoot.length) {
    for (const f of fs.readdirSync(dir)) {
      if (/\.(json|11tydata\.js)$/.test(f) && f.startsWith(path.basename(dir))) {
        if (LOCALES_RE.test(fs.readFileSync(path.join(dir, f), "utf8"))) { paginatesLocales = true; break; }
      }
    }
    if (dir === srcRoot) break;
    dir = path.dirname(dir);
  }
}


// url path of the original page: src/about/index.md -> /about/
const rel = path.relative("src", file).replace(/\\/g, "/");
const stem = rel.replace(/\.(njk|md|html)$/, "").replace(/\/index$/, "");
const pageUrl = (stem === "index" ? "/" : `/${stem}/`);

// transform front matter line by line
const fmLines = fm.split("\n");
const out = [];
for (const line of fmLines) {
  const km = line.match(/^(\s*)([A-Za-z0-9_-]+):\s*(.*)$/);
  if (km && km[2] === "lang") {
    out.push(`${km[1]}lang: fr`);
    continue;
  }
  if (km && km[2] === "permalink") {
    continue; // replaced by the literal /fr permalink below
  }
  out.push(line);
}
if (!/^\s*lang\s*:/m.test(fm)) out.push(`lang: fr`);
if (!/\blocale\s*:/.test(fm)) out.push(`locale: { code: "fr", prefix: "/fr" }`);
out.push(`permalink: "/fr${pageUrl}"`);
let fmOut = out.join("\n");
if (paginatesLocales) {
  if (/^pagination:\n/m.test(fmOut)) fmOut = fmOut.replace(/^pagination:\n(?:[ \t]+.*\n)*/m, `pagination: { data: "localesFr", size: 1, alias: "locale" }\n`);
  else fmOut += `\npagination: { data: "localesFr", size: 1, alias: "locale" }`;
}

const twin = file.replace(/(\.[^.]+)$/, "-fr$1");
if (fs.existsSync(twin)) {
  console.error(`${twin} already exists — not overwriting`);
  process.exit(1);
}
const content = `---\n${fmOut}\n---\n${body}`;
fs.writeFileSync(twin, content);

// narrow the original to the en version when locales-pagination applies
if (paginatesLocales) {
  let origFm = fm;
  if (/^pagination:\n/m.test(fm)) {
    // replace the whole pagination block with a one-line en-only override
    origFm = fm.replace(/^pagination:\n(?:[ \t]+.*\n)*/m, `pagination: { data: "localesEn", size: 1, alias: "locale" }\n`);
  } else {
    origFm = fm + `\npagination: { data: "localesEn", size: 1, alias: "locale" }`;
  }
  fs.writeFileSync(file, `---\n${origFm}\n---\n${body}`);
  console.log(`narrowed ${file} to en-only pagination`);
}
console.log(`created ${twin}\n  url: ${pageUrl} -> /fr${pageUrl}\n  content copied verbatim — translate in place`);
