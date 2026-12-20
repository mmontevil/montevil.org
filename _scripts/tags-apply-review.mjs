#!/usr/bin/env node
// tags-apply-review.mjs — apply _sanitation/tags-review.json to src/:
// rewrite each page's frontmatter tags to the proposed list (pages not in the
// JSON get their on-disk tags normalized through the vocab merges/case/drops).
import fs from "fs";
import path from "path";

const rev = JSON.parse(fs.readFileSync("_sanitation/tags-review.json", "utf8"));
const V = rev.vocab;
const canon = new Map(V.caseCanonical);
const merge = new Map(V.merges);
const drop = new Set(V.drop);
const mapTag = (t) => { let x = canon.get(t) || t; let g = 0; while (merge.has(x) && g++ < 5) x = merge.get(x); return x; };

function* walk(p) {
  for (const e of fs.readdirSync(p, { withFileTypes: true })) {
    const q = path.join(p, e.name);
    if (e.isDirectory()) { if (!e.name.startsWith("_") && e.name !== "assets") yield* walk(q); }
    else if (/\.(njk|md)$/.test(e.name)) yield q;
  }
}

const prop = new Map(rev.pages.map((p) => [p.file, p.tags]));
let written = 0, unchanged = 0;
for (const f of walk("src")) {
  const s = fs.readFileSync(f, "utf8");
  const m = s.match(/^---\n([\s\S]*?)\n---\n?([\s\S]*)$/);
  if (!m) continue;
  const fm = m[1];
  const tb = fm.match(/^tags:[ \t]*\n((?:[ \t]*-[^\n]*\n?)*)/m);
  const onDisk = tb ? tb[1].split("\n").map(l => l.replace(/^[ \t]*-[ \t]*/, "").replace(/^["']|["']$/g, "").trim()).filter(Boolean) : [];
  let final;
  if (prop.has(f)) final = prop.get(f);
  else if (!onDisk.length) continue;
  else final = [...new Set(onDisk.map(mapTag).filter((t) => !drop.has(t)))];
  const ind = (tb && tb[1].match(/^([ \t]*)-/m)) ? tb[1].match(/^([ \t]*)-/m)[1] : "  ";
  const block = "tags:\n" + final.map((t) => `${ind}- ${t}`).join("\n") + (final.length ? "\n" : "");
  let fm2;
  if (tb) fm2 = fm.replace(/^tags:[ \t]*\n(?:[ \t]*-[^\n]*\n?)*/m, block);
  else fm2 = fm.replace(/\n*$/, "\n") + block;
  if (final.join("|") === onDisk.join("|") && fm2 === fm) { unchanged++; continue; }
  fs.writeFileSync(f, "---\n" + fm2.replace(/\n*$/, "\n") + "---\n" + m[2]);
  written++;
}
console.log(`tags applied: ${written} files rewritten, ${unchanged} already matching`);
