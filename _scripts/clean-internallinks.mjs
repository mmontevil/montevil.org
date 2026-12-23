// Gives headings readable ids, removes spans and empty anchors inside them and updates the links to them. Link text is never changed.
//   node clean-links.mjs <folder>          preview only
//   node clean-links.mjs <folder> --write  apply the changes
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(process.argv[2] ?? '.');
const write = process.argv.includes('--write');
const files = fs.readdirSync(root, { recursive: true })
  .filter(f => /\.(njk|nunjucks|html)$/i.test(f) && !/(^|[\\/])(node_modules|_site|dist)[\\/]/.test(f))
  .map(f => path.join(root, f));
const src = new Map(files.map(f => [f, fs.readFileSync(f, 'utf8')]));

const clean = s => s.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
const field = (s, key) => s.match(/^---\r?\n([\s\S]*?)\r?\n---/)?.[1]
  .match(new RegExp(`^${key}:[ \\t]*(.+?)[ \\t\\r]*$`, 'm'))?.[1].replace(/^(["'])(.*)\1$/, '$2');
const usable = s => (s && !/\{[{%#]/.test(s) ? s : '');

// href -> source file (by permalink first, then by file path)
const norm = u => u.replace(/(index)?\.(njk|nunjucks|html)$/i, '').replace(/(^|\/)index$/, '$1').replace(/^\/+|\/+$/g, '');
const permalinks = new Map();
for (const [f, s] of src) {
  const p = field(s, 'permalink');
  if (usable(p)) permalinks.set(norm(p), f);
}
function resolve(from, url) {
  if (!url) return from;
  const dir = path.relative(root, path.dirname(from)).split(path.sep).join('/');
  const key = norm(url.startsWith('/') ? url : path.posix.join(dir, url));
  return permalinks.get(key) ?? files.find(f => norm(path.relative(root, f).split(path.sep).join('/')) === key);
}

// Remove <span> wrappers and <a> anchors inside a heading, keeping their text.
// Real links (href) and tags with other attributes (style, lang...) are left in place.
function unwrapSpans(inner) {
  const stack = { span: [], a: [] }, removed = [];
  const out = inner.replace(/<(\/?)(span|a)\b([^>]*)>/gi, (tag, end, name, attrs) => {
    const open = stack[name.toLowerCase()];
    if (end) return open.pop() ? '' : tag;
    const plain = !attrs.replace(/\s(id|class|name)\s*=\s*(["'])[^"'{}]*\2/gi, '').trim();
    open.push(plain);
    if (plain) removed.push(tag);
    return plain ? '' : tag;
  });
  const balanced = !stack.span.length && !stack.a.length;
  return removed.length && balanced ? { out: out.replace(/(\S)[ \t]{2,}/g, '$1 '), removed } : { out: inner, removed: [] };
}

// Give every heading an id made from its text (replacing ids like "sect0025")
const slug = t => t
  .replace(/&[#\w]+;/g, ' ').normalize('NFKD').replace(/\p{M}/gu, '')
  .toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-+|-+$/g, '');
const HEADING = /<(h[1-6])\b([^>]*)>([\s\S]*?)<\/\1\s*>/gi;
const ID = /(^|\s)id\s*=\s*(["'])(.*?)\2/i;
const original = new Map(src);
const renames = new Map();   // file -> Map(old id -> new id)
for (const [file, s] of src) {
  const rel = path.relative(root, file);
  const newId = inner => slug(usable(clean(inner)));
  // ids that stay: those on other elements, and on headings we cannot name
  const rest = s.replace(HEADING, (all, tag, attrs, inner) => (newId(inner) ? '' : all));
  const used = new Set([...rest.matchAll(/\sid\s*=\s*(["'])(.*?)\1/gi)].map(m => m[2]));
  const map = new Map();
  renames.set(file, map);
  src.set(file, s.replace(HEADING, (all, tag, attrs, inner) => {
    const old = attrs.match(ID)?.[3];
    const base = newId(inner);
    if (!base || (old && !usable(old))) {
      console.log(`${rel}: SKIPPED <${tag}> "${clean(inner)}" (empty or template code)`);
      return all;
    }
    let id = base;
    for (let n = 2; used.has(id); n++) id = `${base}-${n}`;
    used.add(id);
    // links to an anchor inside the heading (like a numbered <span>) go to the heading too
    for (const m of inner.matchAll(/\s(?:id|name)\s*=\s*(["'])(.*?)\1/gi)) if (usable(m[2])) map.set(m[2], id);
    const spans = unwrapSpans(inner);
    if (spans.removed.length) console.log(`${rel}: <${tag}> "${id}": removed ${spans.removed.join(' ')}`);
    if (old === id && !spans.removed.length) return all;
    if (old && old !== id) map.set(old, id);
    if (old !== id) console.log(`${rel}: <${tag}> id ${old ? `"${old}" -> ` : 'added '}"${id}"`);
    const newAttrs = old ? attrs.replace(ID, `$1id="${id}"`) : ` id="${id}"${attrs}`;
    return `<${tag}${newAttrs}>${spans.out}${all.slice(tag.length + attrs.length + 2 + inner.length)}`;
  }));

}

// Point existing links at the new ids
for (const [file, s] of src) {
  const out = s.replace(/(\shref\s*=\s*(["']))([^"'#]*)#([^"']+)\2/gi, (all, start, q, url, id) => {
    if (/^\s*([a-z][\w+.-]*:|\/\/)/i.test(url)) return all;
    const target = resolve(file, url.split('?')[0]);
    let next = renames.get(target)?.get(id);
    const inTarget = target && new RegExp(`\\sid\\s*=\\s*["']${id.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}["']`).test(original.get(target));
    if (!next && !inTarget) {   // id from an include or layout: use it only if unambiguous
      const found = [...renames.values()].filter(m => m.has(id));
      if (found.length === 1) next = found[0].get(id);
      else if (found.length) console.log(`${path.relative(root, file)}: CHECK ${url}#${id} (id renamed in several files)`);
    }
    if (!next || next === id) return all;
    console.log(`${path.relative(root, file)}: link ${url}#${id} -> ${url}#${next}`);
    return `${start}${url}#${next}${q}`;
  });
  src.set(file, out);
}
if (write) for (const [file, s] of src) if (s !== original.get(file)) fs.writeFileSync(file, s);

console.log(write ? 'Done.' : 'Preview only. Add --write to apply.');
