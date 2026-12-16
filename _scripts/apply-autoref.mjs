// apply-autoref.mjs — write learned citation matches back into the source files.
//
// Reads _cache/autoref.json (written by every build; see addAutoref.js) and, for
// each bibliography <li class="bibitem"> whose cleaned text has a learned
// match with a DOI, inserts `doi: <a href="https://doi.org/...">...</a>` into
// the source if not already present. Idempotent. Run manually and review the
// git diff — never run automatically during a build.
//
// Usage: npm run autoref:apply [-- --dry]

import fs from "fs";
import path from "path";
import { clean } from "../src/_11ty/shortcodes/addAutoref.js";

const dry = process.argv.includes("--dry");
const cacheFile = "_cache/autoref.json";
const raw = JSON.parse(fs.readFileSync(cacheFile, "utf8"));
const matches = raw.matches || {};

const liRe = /(<li class="(?:bibitem|citedbyitem)"[^>]*>)([\s\S]*?)(<\/li>)/g;

function* walk(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) {
      if (!e.name.startsWith("_") && e.name !== "assets") yield* walk(p);
    } else if (/\.(njk|md|html)$/.test(e.name)) {
      yield p;
    }
  }
}

let changedFiles = 0;
let added = 0;
for (const file of walk("src")) {
  const html = fs.readFileSync(file, "utf8");
  let changed = false;
  const out = html.replace(liRe, (full, open, inner, close) => {
    const m = matches[clean(inner)];
    if (!m?.doi || inner.includes(m.doi)) return full;
    added++;
    changed = true;
    // match the existing style: "... doi: <a ...>DOI</a>.</li>" (doi before the final period)
    const body = inner.replace(/\.\s*$/, "");
    return `${open}${body} doi: <a href="https://doi.org/${m.doi}">${m.doi}</a>.${close}`;
  });
  if (changed) {
    changedFiles++;
    console.log(`${dry ? "[dry] " : ""}${file}`);
    if (!dry) fs.writeFileSync(file, out);
  }
}
console.log(`${dry ? "[dry] would add" : "added"} ${added} DOI link(s) in ${changedFiles} file(s)`);
