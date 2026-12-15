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
// - body: wrapped block by block (paragraphs, headings, list items, md
//   blocks; container tags hoisted out of the wrapper), fr branch =
//   placeholder per block. --whole-body keeps the old single-wrap behavior.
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

// --- body: wrap block by block (paragraphs, headings, list items, md
// blocks), not the whole body. Container tags (div, ul, …) are hoisted out
// of the wrapper so the HTML structure is preserved in both languages.
const CONTENT_TAGS = [
  "p", "h1", "h2", "h3", "h4", "h5", "h6", "li", "blockquote", "pre",
  "figcaption", "hr", "dt", "dd", "tr",
];
const CONTAINER_TAGS = [
  "div", "section", "article", "ul", "ol", "table", "thead", "tbody", "dl",
  "main", "nav", "aside", "header", "footer", "figure", "form", "fieldset",
];
const tagOf = (line) => {
  const m = line.trim().match(/^<\/?([a-zA-Z][\w-]*)/);
  return m ? m[1].toLowerCase() : null;
};
const isContainerLine = (line, closing = false) => {
  const t = line.trim();
  const m = t.match(/^<\/?([a-zA-Z][\w-]*)/);
  return (
    !!m &&
    CONTAINER_TAGS.includes(m[1].toLowerCase()) &&
    t.endsWith(">") &&
    t.startsWith(closing ? "</" : "<")
  );
};
const isContentStart = (line, isMd) => {
  const t = line.trim();
  const tag = tagOf(line);
  if (tag && CONTENT_TAGS.includes(tag) && t.startsWith("<") && !t.startsWith("</")) return true;
  if (isMd && /^(#{1,6}\s|[-*+]\s|\d+\.\s|>)/.test(t)) return true;
  return false;
};

// Split the body into chunks, preserving every byte (chunks joined with ""
// reproduce the original). md: one chunk per paragraph (blank-line separated).
// njk/html: additionally split at content block-tag lines, but never inside
// a {% for %}/{% if %}/… block.
function splitBlocks(body, isMd) {
  const parts = body.split(/(\n[ \t]*\n)/); // keep blank-line separators
  const chunks = [];
  const push = (s) => chunks.push(s);
  for (let i = 0; i < parts.length; i++) {
    const part = parts[i];
    if (i % 2 === 1) {
      // blank separator: attach to the previous chunk (or standalone)
      if (chunks.length) chunks[chunks.length - 1] += part;
      else push(part);
      continue;
    }
    if (!part) continue;
    if (isMd) {
      push(part);
      continue;
    }
    const lines = part.split(/(?<=\n)/);
    let cur = "";
    let depth = 0;
    for (const line of lines) {
      const opens = (
        line.match(/{%[-+]?\s*(if|for|macro|block|filter|raw|call)\b/g) || []
      ).length;
      const closes = (
        line.match(/{%[-+]?\s*end(if|for|macro|block|filter|raw|call)\b/g) || []
      ).length;
      if (depth === 0 && cur && isContentStart(line, false)) {
        push(cur);
        cur = "";
      }
      cur += line;
      depth += opens - closes;
    }
    push(cur);
  }
  return chunks;
}

// Wrap one chunk. Leading container-open / trailing container-close lines
// stay outside the if/else so the HTML structure survives in the fr version.
// The wrapper tags use whitespace control, so the en branch renders to the
// chunk byte-identically.
const wrapChunk = (chunk) => {
  const lines = chunk.split(/(?<=\n)/);
  let start = 0;
  while (start < lines.length && isContainerLine(lines[start])) start++;
  let end = lines.length;
  while (end > start && isContainerLine(lines[end - 1], true)) end--;
  const before = lines.slice(0, start).join("");
  const middle = lines.slice(start, end).join("");
  const after = lines.slice(end).join("");
  if (!middle.trim()) return chunk; // blank or container-only chunk
  return `${before}{% if locale.code == 'fr' -%}${PLACEHOLDER}{% else %}${middle}{% endif %}${after}`;
};

let bodyOut;
if (args.includes("--whole-body") || body.includes(PLACEHOLDER)) {
  bodyOut = `{% if locale.code == 'fr' %}\n${PLACEHOLDER}\n{% else %}\n${body}{% endif %}\n`;
} else {
  const isMd = /\.md$/i.test(file);
  bodyOut = splitBlocks(body, isMd).map(wrapChunk).join("");
}

const out = `---\n${fm}\n---\n${bodyOut}`;

if (inPlace) {
  fs.writeFileSync(file, out);
} else {
  process.stdout.write(out);
}
console.error(
  `${file}: translated keys: ${changed.join(", ") || "(none found)"}` +
    (skipped.length ? `, skipped: ${skipped.join(", ")}` : "") +
    (addedPagination ? ", added locales pagination" : "") +
    (bodyOut.includes(PLACEHOLDER) && !body.includes(PLACEHOLDER)
      ? `, ${bodyOut.split(PLACEHOLDER).length - 1} body blocks wrapped`
      : "") +
    (!permalinkOk ? ", WARNING: permalink is not locale-aware (use vurl/vpath)" : ""),
);
