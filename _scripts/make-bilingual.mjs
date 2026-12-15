#!/usr/bin/env node
// Turn an njk/md file into a bilingual one: the French site version
// (/fr/... pages, where `locale.code == "fr"`) shows a ***a traduire***
// placeholder; the English version keeps the original text.
//
// - front matter: whitelisted scalar keys (default: title,excerpt,
//   description,abstract) get an eleventyComputed override (front-matter
//   strings are not template-rendered, computed ones are):
//     eleventyComputed:
//       key: "{% if locale.code == 'fr' %}***a traduire***{% else %}<original>{% endif %}"
// - body: wrapped in the same if/else, fr branch = placeholder
// - if the file is not paginated (no pagination in its front matter and
//   none in its directory data file), the standard locales pagination is
//   added; a permalink without vurl/vpath is reported as needing one.
//
// Usage:
//   node _scripts/make-bilingual.mjs <file> [--keys=a,b,c] [--in-place]
// Without --in-place the result is printed to stdout.

import fs from "fs";
import path from "path";

const PLACEHOLDER = "***a traduire***";
const args = process.argv.slice(2);
const inPlace = args.includes("--in-place");
const keysArg = args.find((a) => a.startsWith("--keys="));
const KEYS = (
  keysArg ? keysArg.slice("--keys=".length) : "title,excerpt,description,abstract"
)
  .split(",")
  .map((s) => s.trim())
  .filter(Boolean);
const file = args.find((a) => !a.startsWith("--"));

if (!file) {
  console.error(
    "usage: make-bilingual.mjs <file> [--keys=a,b,c] [--in-place]",
  );
  process.exit(1);
}

const src = fs.readFileSync(file, "utf8");
const m = src.match(/^---\r?\n([\s\S]*?)\r?\n---(\r?\n|$)/);
if (!m) {
  console.error(`${file}: no YAML front matter found`);
  process.exit(1);
}
if (/^---js/.test(src)) {
  console.error(`${file}: ---js front matter not supported, convert manually`);
  process.exit(1);
}
let fm = m[1];
const body = src.slice(m[0].length);

const njk = (en) =>
  `{% if locale.code == 'fr' %}${PLACEHOLDER}{% else %}${en}{% endif %}`;

const changed = [];
const skipped = [];
const computed = {};
for (const key of KEYS) {
  const re = new RegExp(`^(${key}:\\s*)(.*)$`, "m"); // top-level keys only
  const km = fm.match(re);
  if (!km) continue;
  let val = km[2].trim();
  if (
    val.includes(PLACEHOLDER) ||
    val.includes("{%") ||
    val.includes("{{") ||
    val === ">" ||
    val === "|" ||
    val === "<"
  ) {
    skipped.push(key);
    continue;
  }
  if (
    (val.startsWith('"') && val.endsWith('"') && !val.slice(1, -1).includes('"')) ||
    (val.startsWith("'") && val.endsWith("'"))
  ) {
    val = val.slice(1, -1);
  }
  if (!val) {
    skipped.push(key);
    continue;
  }
  computed[key] = JSON.stringify(njk(val));
  changed.push(key);
}

// merge the computed overrides into the front matter's eleventyComputed block
if (changed.length) {
  const lines = [];
  for (const key of changed) lines.push(`  ${key}: ${computed[key]}`);
  const ecRe = /^eleventyComputed:\s*$/m;
  if (ecRe.test(fm)) {
    // reuse the indentation of the first existing entry, if any
    const after = fm.slice(fm.search(ecRe) + fm.match(ecRe)[0].length);
    const indentMatch = after.match(/\n(\s+)\S/);
    const indent = indentMatch ? indentMatch[1] : "  ";
    const block = lines.map((l) => l.replace(/^  /, indent)).join("\n");
    fm = fm.replace(ecRe, (m0) => `${m0}\n${block}`);
  } else {
    fm = `${fm.replace(/\n+$/, "")}\neleventyComputed:\n${lines.join("\n")}\n`;
  }
}

// pagination: does this file or any ancestor directory's data file paginate
// over locales? (directory data files apply recursively)
const dirDataPaginates = (() => {
  let dir = path.resolve(path.dirname(file));
  while (true) {
    const base = path.basename(dir);
    for (const ext of ["json", "js", "11tydata.js", "11tydata.json"]) {
      const p = path.join(dir, `${base}.${ext}`);
      if (fs.existsSync(p) && fs.readFileSync(p, "utf8").includes("pagination")) {
        return true;
      }
    }
    const parent = path.dirname(dir);
    if (parent === dir) return false;
    dir = parent;
  }
})();
const hasPagination = /^\s*pagination:/m.test(fm);
let addedPagination = false;
if (!hasPagination && !dirDataPaginates) {
  fm = fm.replace(/^/, "") + `\npagination:\n  data: locales\n  size: 1\n  alias: locale\n`;
  addedPagination = true;
}

const permalinkOk = !/^\s*permalink:/m.test(fm) || /vurl|vpath/.test(fm);

const out = `---\n${fm}\n---\n{% if locale.code == 'fr' %}\n${PLACEHOLDER}\n{% else %}\n${body}{% endif %}\n`;

if (inPlace) {
  fs.writeFileSync(file, out);
} else {
  process.stdout.write(out);
}
console.error(
  `${file}: translated keys: ${changed.join(", ") || "(none found)"}` +
    (skipped.length ? `, skipped: ${skipped.join(", ")}` : "") +
    (addedPagination ? ", added locales pagination" : "") +
    (!permalinkOk ? ", WARNING: permalink is not locale-aware (use vurl/vpath)" : ""),
);
