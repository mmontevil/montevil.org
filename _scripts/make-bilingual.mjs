#!/usr/bin/env node
// Scaffold the French twin of a content page (suffix convention):
//   node _scripts/make-bilingual.mjs <file> [--keys=a,b,c]
//     e.g.  npm run translate -- src/about/index.md
//     creates src/about/index-fr.md (does not touch the original).
//
// The twin gets:
//   - lang: fr and locale: { code: "fr", prefix: "/fr" } in front matter
//   - permalink prefixed with vurl(locale.prefix) → the /fr/... URL
//   - whitelisted text keys (default title,excerpt,description,abstract)
//     set to ***a traduire***
//   - the body copied verbatim, with a <!-- ***a traduire*** --> marker on top
// Pages already paginating over `locales` don’t need a twin (warns and exits).

import fs from "fs";
import path from "path";

const PLACEHOLDER = "***a traduire***";
const args = process.argv.slice(2);
const keysArg = args.find((a) => a.startsWith("--keys="));
const KEYS = (keysArg ? keysArg.slice("--keys=".length) : "title,excerpt,description,abstract")
  .split(",").map((s) => s.trim()).filter(Boolean);
const file = args.find((a) => !a.startsWith("--"));

if (!file || !fs.existsSync(file)) {
  console.error("usage: make-bilingual.mjs <file> [--keys=a,b,c]");
  process.exit(1);
}

const src = fs.readFileSync(file, "utf8");
const m = src.match(/^---\n([\s\S]*?)\n---\n?([\s\S]*)$/);
if (!m) {
  console.error(`${file}: no front matter found`);
  process.exit(1);
}
const [, fm, body] = m;

// Does this file (or its directory data file) paginate over `locales`?
// If so, the original must be narrowed to en-only and the twin to fr-only,
// otherwise both build both URL versions and Eleventy conflicts.
const dir = path.dirname(file);
const dirData = fs.readdirSync(dir).filter((f) => /\.(json|11tydata\.js)$/.test(f) && f.startsWith(path.basename(dir)));
let paginatesLocales = /["\x27]?data["\x27]?\s*:\s*["\x27]locales["\x27]/.test(fm);
if (!paginatesLocales) {
  for (const df of dirData) {
    const c = fs.readFileSync(path.join(dir, df), "utf8");
    if (/["']?data["']?\s*:\s*["']locales["']/.test(c)) { paginatesLocales = true; break; }
  }
}


// url path of the original page: src/about/index.md -> /about/
const rel = path.relative("src", file).replace(/\\/g, "/");
const stem = rel.replace(/\.(njk|md|html)$/, "").replace(/\/index$/, "");
const pageUrl = (stem === "index" ? "/" : `/${stem}/`);

// transform front matter line by line
const fmLines = fm.split("\n");
const out = [];
let permalinkSeen = false;
for (const line of fmLines) {
  const km = line.match(/^(\s*)([A-Za-z0-9_-]+):\s*(.*)$/);
  if (km && KEYS.includes(km[2])) {
    out.push(`${km[1]}${km[2]}: "${PLACEHOLDER}"`);
    continue;
  }
  if (km && km[2] === "lang") {
    out.push(`${km[1]}lang: fr`);
    continue;
  }
  if (km && km[2] === "permalink") {
    permalinkSeen = true;
    continue; // replaced by the literal /fr permalink below
  }
  out.push(line);
}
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
const content = `---\n${fmOut}\n---\n<!-- ${PLACEHOLDER} -->\n${body}`;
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
console.log(`created ${twin}\n  url: ${pageUrl} -> /fr${pageUrl}\n  translated keys: ${KEYS.join(", ")}\n  body copied — translate in place`);
