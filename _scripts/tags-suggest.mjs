#!/usr/bin/env node
// tags-suggest.mjs — report-only helper for tag generation.
//   node _scripts/tags-suggest.mjs [--json]
// Reports:
//  1. current tag vocabulary with counts (from frontmatter tags + keyword)
//  2. near-duplicate tags (same slug after normalization, e.g. plurals)
//  3. keywords passing through tagFilter unchanged (candidates for the
//     substitution map in src/_utils/tagfilter.js)
//  4. pages with NO tags: suggested tags by matching title+abstract words
//     against the existing vocabulary
// Writes _sanitation/tags-report.json. Modifies nothing.
import fs from "fs";
import path from "path";
import tagFilter from "../src/_utils/tagfilter.js";

const STOP = new Set(("a,an,the,and,or,of,to,in,on,for,with,without,from,by,at,as,is,are,be,been,was,were,it,this,that,these,those,we,our,you,your,they,their,he,she,his,her,not,no,but,if,then,than,so,such,into,over,under,between,through,during,before,after,up,down,out,off,again,further,once,here,there,when,where,why,how,all,any,both,each,few,more,most,other,some,only,own,same,too,very,can,will,just,should,now,dans,le,la,les,un,une,des,du,de,et,ou,au,aux,ce,cette,ces,que,qui,que,sur,par,pour,pas,plus,son,sa,ses,leur,leurs,nous,vous,il,elle,ils,elles,est,sont,été,être,avoir,fait,faites").split(","));

function* walk(p) {
  const st = fs.statSync(p);
  if (st.isDirectory()) for (const e of fs.readdirSync(p, { withFileTypes: true })) {
    const q = path.join(p, e.name);
    if (e.isDirectory()) { if (!e.name.startsWith("_") && e.name !== "assets") yield* walk(q); }
    else if (/\.(njk|md)$/.test(e.name)) yield q;
  } else if (/\.(njk|md)$/.test(p)) yield p;
}

const pages = [];
for (const f of walk("src")) {
  const s = fs.readFileSync(f, "utf8");
  const m = s.match(/^---\n([\s\S]*?)\n---\n?([\s\S]*)$/);
  if (!m) continue;
  const fm = m[1];
  const get = (k) => { const mm = fm.match(new RegExp(`^${k}:\\s*(.*)$`, "m")); return mm ? mm[1] : ""; };
  const tagsRaw = [...fm.matchAll(/^\s*-\s*"?([^"\n]+)"?\s*$/gm)].map((x) => x[1].trim()).filter((t) => !t.includes(":"));
  // proper tags list parse
  const tagsBlock = fm.match(/^tags:\s*\n((?:\s*-\s*.*\n?)*)/m);
  const tags = tagsBlock ? tagsBlock[1].split("\n").map((l) => l.replace(/^\s*-\s*/, "").replace(/^["']|["']$/g, "").trim()).filter(Boolean) : (get("tags") ? [get("tags")] : []);
  const keyword = get("keyword");
  const title = get("title").replace(/^["']|["']$/g, "");
  const abstract = (get("abstract") || "").replace(/^["']|["']$/g, "");
  pages.push({ file: f, tags, keyword, title, abstract, body: m[2] });
}

// vocabulary with counts (after tagFilter, like collections/tags.js)
const counts = new Map();
const rawSeen = new Set();
for (const p of pages) {
  const all = [...p.tags, ...(p.keyword ? p.keyword.split(",").map((x) => x.trim()) : [])];
  for (const t of all) rawSeen.add(t.toLowerCase().trim());
  for (const t of tagFilter(all)) counts.set(t, (counts.get(t) || 0) + 1);
}
const vocab = [...counts.keys()];
const vocabTokens = new Map(vocab.map((v) => [v, new Set(v.split(/[^a-z0-9]+/).filter((w) => w.length > 3 && !STOP.has(w))) ]));

// 2. near-duplicates: same normalized form
const norm = (t) => t.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/-s$/, "");
const byNorm = new Map();
for (const t of vocab) { const n = norm(t); if (!byNorm.has(n)) byNorm.set(n, []); byNorm.get(n).push(t); }
const dupes = [...byNorm.values()].filter((g) => g.length > 1);

// 3. raw keywords that pass through unmapped (len>3, not already a tag)
const unmapped = [...rawSeen].filter((r) => r.length > 3 && !vocab.includes(r) && !STOP.has(r) && tagFilter([r])[0] === r);

// 4. suggestions for pages without tags
const suggestions = [];
for (const p of pages) {
  if (p.tags.length || !p.title) continue;
  const words = new Set((p.title + " " + p.abstract + " " + p.body.slice(0, 2000)).toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").split(/[^a-z0-9]+/).filter((w) => w.length > 3 && !STOP.has(w)));
  const scored = vocab.map((v) => ({ v, s: [...vocabTokens.get(v)].filter((w) => words.has(w)).length })).filter((x) => x.s > 0).sort((a, b) => b.s - a.s).slice(0, 5).map((x) => x.v);
  if (scored.length) suggestions.push({ file: p.file, title: p.title.slice(0, 80), suggest: scored });
}

const report = {
  tagCount: vocab.length,
  counts: Object.fromEntries([...counts.entries()].sort((a, b) => b[1] - a[1])),
  nearDuplicates: dupes,
  unmappedKeywords: unmapped.sort(),
  pagesWithoutTags: suggestions,
};
fs.mkdirSync("_sanitation", { recursive: true });
fs.writeFileSync("_sanitation/tags-report.json", JSON.stringify(report, null, 1));
console.log(`tags: ${vocab.length} | near-duplicates: ${dupes.length} | unmapped keywords: ${unmapped.length} | pages without tags w/ suggestions: ${suggestions.length}`);
console.log("\nnear-duplicates:", dupes.map((g) => g.join(" = ")).join("; ") || "none");
console.log("\nunmapped keywords (add to substitution map?):", unmapped.slice(0, 30).join(", "));
console.log("\nsample suggestions:");
for (const s of suggestions.slice(0, 10)) console.log(`  ${s.file.split("/").slice(-2).join("/")} — ${s.title}\n    -> ${s.suggest.join(", ")}`);
console.log("\nfull report: _sanitation/tags-report.json");
