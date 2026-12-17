#!/usr/bin/env node
// Strip converter-junk classes from publication njk files, keeping the site
// convention: classes that have a CSS rule (build-assets/sass) or are used by
// JS (build-assets/js) or elsewhere in src. Pure font classes become HTML
// tags (em/strong/sup). Everything else is removed; spans left without any
// attribute are unwrapped. Regex-based, so the rest of the file is untouched.
//
//   node _scripts/clean-classes.mjs [dir]     (default src/publications)
import fs from "fs";
import path from "path";

const dir = process.argv[2] || "src/publications";

/* ---- keep set: CSS classes + JS classes + classes used outside `dir` ---- */
function walk(d, out = []) {
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    const p = path.join(d, e.name);
    if (e.isDirectory()) walk(p, out);
    else out.push(p);
  }
  return out;
}
const cssClasses = new Set();
for (const f of walk("build-assets/sass")) {
  if (!f.endsWith(".scss")) continue;
  for (const m of fs.readFileSync(f, "utf8").matchAll(/\.([a-zA-Z_][\w-]*)/g))
    cssClasses.add(m[1]);
}
const jsClasses = new Set();
for (const f of walk("build-assets/js")) {
  if (!f.endsWith(".js")) continue;
  for (const m of fs.readFileSync(f, "utf8").matchAll(/["'`]([a-zA-Z][\w-]*|[^"'`]*\s[a-zA-Z][\w-]*)["'`]/g))
    for (const c of m[1].split(/\s+/)) jsClasses.add(c);
}
const outside = new Set();
for (const f of walk("src")) {
  if (f.startsWith(dir) || !f.endsWith(".njk")) continue;
  for (const m of fs.readFileSync(f, "utf8").matchAll(/class=["']([^"']*)["']/g))
    for (const c of m[1].split(/\s+/)) outside.add(c);
}
const keep = (c) => cssClasses.has(c) || jsClasses.has(c) || outside.has(c);

// pure font-style classes -> HTML tags (same rendering as their CSS rules)
const FONT_TAG = {
  "cmti-10": "em",
  "cmti-10x-x-109": "em",
  "ecti-1000": "em",
  textbf: "strong",
  StrongEmphasis: "strong",
  textsuperscript: "sup",
};

// Remove <span> tags that have no attributes, keeping their content.
// A stack matches each bare open tag with its close, so nesting is safe.
function unwrapBareSpans(s) {
  const stack = [];
  const cuts = [];
  const re = /<span\b[^>]*>|<\/span>/g;
  let m;
  while ((m = re.exec(s))) {
    const tok = m[0];
    if (tok.startsWith("</")) {
      const open = stack.pop();
      if (open && open.bare)
        cuts.push([open.start, open.end], [m.index, m.index + tok.length]);
    } else {
      stack.push({
        bare: /^<span\s*>$/.test(tok),
        start: m.index,
        end: m.index + tok.length,
      });
    }
  }
  // unclosed bare <span> (malformed source): drop just the open tag
  for (const open of stack)
    if (open.bare) cuts.push([open.start, open.end]);
  cuts.sort((a, b) => b[0] - a[0]);
  for (const [a, b] of cuts) s = s.slice(0, a) + s.slice(b);
  return s;
}

let filesChanged = 0;
for (const f of walk(dir)) {
  if (!f.endsWith(".njk")) continue;
  let s = fs.readFileSync(f, "utf8");
  const orig = s;

  // 1. font-class spans -> <em>/<strong>/<sup> (innermost first, repeat)
  for (const [cls, tag] of Object.entries(FONT_TAG)) {
    const re = new RegExp(
      `<span class=["']${cls}["']>((?:(?!</?span[ >]).)*)</span>`,
      "gs",
    );
    let prev;
    do {
      prev = s;
      s = s.replace(re, `<${tag}>$1</${tag}>`);
    } while (s !== prev);
  }

  // 2. filter class lists: drop classes with no CSS/JS/other-src usage
  s = s.replace(/\sclass=(["'])([^"']*)\1/g, (all, q, list) => {
    const kept = list
      .split(/\s+/)
      .filter((c) => c && keep(c) && !FONT_TAG[c]);
    return kept.length ? ` class=${q}${kept.join(" ")}${q}` : "";
  });

  // 3. unwrap attribute-less <span>...</span> (stack-based, nesting-safe)
  s = unwrapBareSpans(s);
  // cosmetic: collapse "<p >" left by removed class attributes
  s = s.replace(/<([a-zA-Z][\w-]*)\s+>/g, "<$1>");

  if (s !== orig) {
    fs.writeFileSync(f, s);
    filesChanged++;
  }
}
console.log(`cleaned ${filesChanged} files under ${dir}`);
