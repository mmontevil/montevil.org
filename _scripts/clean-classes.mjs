#!/usr/bin/env node
// Strip converter-junk classes from publication njk files, keeping the site
// convention: classes that have a CSS rule (build-assets/sass) or are used
// by JS (build-assets/js) or elsewhere in src. Pure font classes/inline
// styles become HTML tags (cmti-10/font-style:italic -> em, textbf/
// font-weight:bold -> strong, textsuperscript/vertical-align:super -> sup,
// text-decoration:underline -> u; no-op declarations dropped, layout
// declarations kept). Attribute-less spans are unwrapped. Stack-based tag
// rewriting, so the rest of each file is byte-identical.
//
//   node _scripts/clean-classes.mjs [dir]     (default src/publications)
import fs from "fs";
import path from "path";

// when imported as a module (e.g. by from-doc.mjs) argv[2] is not a directory
const dirArg = process.argv[2] || "src/publications";
const dir = fs.existsSync(dirArg) && fs.statSync(dirArg).isDirectory() ? dirArg : "src/publications";

function walk(d, out = []) {
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    const p = path.join(d, e.name);
    if (e.isDirectory()) walk(p, out);
    else out.push(p);
  }
  return out;
}

/* ---- keep set: CSS classes + JS classes + classes used outside `dir` ---- */
const cssClasses = new Set();
for (const f of walk("build-assets/sass")) {
  if (!f.endsWith(".scss")) continue;
  for (const m of fs.readFileSync(f, "utf8").matchAll(/\.([a-zA-Z_][\w-]*)/g))
    cssClasses.add(m[1]);
}
const jsClasses = new Set();
for (const f of walk("build-assets/js")) {
  if (!f.endsWith(".js")) continue;
  for (const m of fs
    .readFileSync(f, "utf8")
    .matchAll(/["'`]([a-zA-Z][\w-]*|[^"'`]*\s[a-zA-Z][\w-]*)["'`]/g))
    for (const c of m[1].split(/\s+/)) jsClasses.add(c);
}
const outside = new Set();
for (const f of walk("src")) {
  if (f.startsWith(dir) || !f.endsWith(".njk")) continue;
  for (const m of fs.readFileSync(f, "utf8").matchAll(/class=["']([^"']*)["']/g))
    for (const c of m[1].split(/\s+/)) outside.add(c);
}
const keep = (c) => cssClasses.has(c) || jsClasses.has(c) || outside.has(c);

// pure font semantics -> HTML tags (same rendering as their CSS/inline rules)
const FONT_TAG = {
  "cmti-10": "em",
  "cmti-10x-x-109": "em",
  "ecti-1000": "em",
  textbf: "strong",
  StrongEmphasis: "strong",
  textsuperscript: "sup",
};
const STYLE_TAG = {
  "font-style:italic": "em",
  "font-weight:bold": "strong",
  "vertical-align:super": "sup",
  "vertical-align:sub": "sub",
  "text-decoration:underline": "u",
};
const STYLE_NOOP = new Set(["font-style:normal", "vertical-align:baseline"]);

// Parse a span's attribute string into { classes, style, rest }.
// Quoted values may contain spaces (e.g. font-family:'Times New Roman').
function parseAttrs(attrs) {
  let classes = null;
  let style = null;
  const rest = [];
  const re = /([a-zA-Z-]+)=("[^"]*"|'[^']*')|(\S+)/g;
  let m;
  while ((m = re.exec(attrs))) {
    if (m[3]) rest.push(m[3]);
    else if (m[1] === "class") classes = m[2].slice(1, -1);
    else if (m[1] === "style") style = m[2].slice(1, -1);
    else rest.push(m[0]);
  }
  return { classes, style, rest };
}

// Decide the replacement for one <span ...> open tag.
// Returns { opens, tags } (replacement open string + stack tags) or null to unwrap.
export function spanReplacement(attrs) {
  const { classes, style, rest } = parseAttrs(attrs);
  const tags = [];
  const keptClasses = [];
  if (classes)
    for (const c of classes.split(/\s+/).filter(Boolean)) {
      if (FONT_TAG[c]) tags.push(FONT_TAG[c]);
      else if (keep(c)) keptClasses.push(c);
    }
  const restStyle = [];
  if (style)
    for (const decl of style.split(";")) {
      const d = decl.trim().replace(/\s*:\s*/, ":");
      if (!d) continue;
      if (STYLE_TAG[d]) tags.push(STYLE_TAG[d]);
      else if (!STYLE_NOOP.has(d)) restStyle.push(d);
    }
  if (!tags.length && !keptClasses.length && !restStyle.length && !rest.length)
    return null; // bare span: unwrap
  const tag = tags.pop() || "span";
  let openAttrs = "";
  if (keptClasses.length) openAttrs += ` class="${keptClasses.join(" ")}"`;
  if (restStyle.length) openAttrs += ` style="${restStyle.join(";")}"`;
  if (rest.length) openAttrs += " " + rest.join(" ");
  let opens = "";
  for (const t of tags) opens += `<${t}>`;
  opens += `<${tag}${openAttrs}>`;
  return { opens, tags: [...tags, tag] };
}

// Stack-based <span> rewriter; closes follow the opens (nested wrappers ok).
export function rewriteSpans(s, fn) {
  const stack = [];
  const edits = [];
  const re = /<span\b[^>]*>|<\/span>/g;
  let m;
  while ((m = re.exec(s))) {
    const tok = m[0];
    if (tok.startsWith("</")) {
      const open = stack.pop();
      if (!open) continue;
      if (open.remove) {
        edits.push([m.index, m.index + tok.length, ""]);
      } else {
        const closes = [...open.tags].reverse().map((t) => `</${t}>`).join("");
        if (closes !== "</span>")
          edits.push([m.index, m.index + tok.length, closes]);
      }
    } else {
      const r = fn(tok.slice(5, -1));
      if (r === null) {
        stack.push({ remove: true, start: m.index, end: m.index + tok.length });
        edits.push([m.index, m.index + tok.length, ""]);
      } else {
        stack.push({ tags: r.tags, start: m.index, end: m.index + tok.length });
        if (r.opens !== tok) edits.push([m.index, m.index + tok.length, r.opens]);
      }
    }
  }
  for (const open of stack)
    if (open.remove) edits.push([open.start, open.end, ""]);
  edits.sort((a, b) => b[0] - a[0]);
  for (const [a, b, r] of edits) s = s.slice(0, a) + r + s.slice(b);
  return s;
}

// Full cleaning pipeline for one HTML fragment: span rewriting, class-list
// filtering on all elements, no-op style removal, cosmetic whitespace.
export function cleanHtml(s) {
  s = rewriteSpans(s, spanReplacement);
  // filter class lists on non-span elements too
  s = s.replace(/\sclass=(["'])([^"']*)\1/g, (all, q, list) => {
    const kept = list
      .split(/\s+/)
      .filter((c) => c && keep(c) && !FONT_TAG[c]);
    return kept.length ? ` class=${q}${kept.join(" ")}${q}` : "";
  });
  // drop no-op style declarations (font-style:normal, ...) on any element
  s = s.replace(/\sstyle=(["'])([^"']*)\1/g, (all, q, css) => {
    const kept = css
      .split(";")
      .map((d) => d.trim().replace(/\s*:\s*/, ":"))
      .filter((d) => d && !STYLE_NOOP.has(d));
    return kept.length ? ` style=${q}${kept.join(";")}${q}` : "";
  });
  // cosmetic: collapse "<p >" left by removed class/style attributes
  s = s.replace(/<([a-zA-Z][\w-]*)\s+>/g, "<$1>");
  return s;
}

const isMain = process.argv[1] && import.meta.url === new URL("file://" + process.argv[1]).href;
if (isMain) {
  let filesChanged = 0;
  for (const f of walk(dir)) {
    if (!f.endsWith(".njk")) continue;
    const s = fs.readFileSync(f, "utf8");
    const cleaned = cleanHtml(s);
    if (cleaned !== s) {
      fs.writeFileSync(f, cleaned);
      filesChanged++;
    }
  }
  console.log(`cleaned ${filesChanged} files under ${dir}`);
}
