#!/usr/bin/env node
// tags-sanitize.mjs — sanitize the tag vocabulary and per-page tag assignments
// using a local Ollama model, with a LONGER text excerpt than tags-llm (abstract
// + body, not just the abstract). Rules given to the model:
//   - tags on <= 2 pages are too specific: merge into a broader existing tag
//     or drop them
//   - tags on >= 20 pages are too generic: flag them
//   - irrelevant tags: drop
// Per tagged page it judges the CURRENT tags (keep/remove) and may add up to 3
// vocabulary tags. Report-only -> _sanitation/tags-sanitize.json (partial in
// tags-sanitize-partial.json).
//   node _scripts/tags-sanitize.mjs [--model qwen3.5:4b] [--limit 10] [--from-partial]
import fs from "fs";
import path from "path";
import fetch from "node-fetch";
import tagFilter from "../src/_utils/tagfilter.js";

const OLLAMA = process.env.OLLAMA_HOST || "http://localhost:11434";
const arg = (name, dflt) => {
  const a = process.argv.find((x) => x.startsWith(`--${name}=`));
  return a ? a.split("=").slice(1).join("=") : dflt;
};
const model = arg("model", "qwen3.5:4b");
const limit = Number(arg("limit", "0")) || 0;
const concurrency = Number(arg("concurrency", "3"));
const EXCERPT = Number(arg("excerpt", "4000"));

function* walk(p) {
  const st = fs.statSync(p);
  if (st.isDirectory()) for (const e of fs.readdirSync(p, { withFileTypes: true })) {
    const q = path.join(p, e.name);
    if (e.isDirectory()) { if (!e.name.startsWith("_") && e.name !== "assets") yield* walk(q); }
    else if (/\.(njk|md)$/.test(e.name)) yield q;
  } else if (/\.(njk|md)$/.test(p)) yield p;
}

const cleanText = (s) =>
  s
    .replace(/^---\n[\s\S]*?\n---\n?/, "") // frontmatter
    .replace(/\{%[\s\S]*?%\}/g, " ")
    .replace(/\{\{[\s\S]*?\}\}/g, " ")
    .replace(/\{#\s[\s\S]*?#\}/g, " ")
    .replace(/!\[[^\]]*\]\([^)]*\)/g, " ")
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/<[^>]+>/g, " ")
    .replace(/[#>*`|-]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

// bibM fallback for publication abstracts
const bibM = new Map();
try {
  const arr = JSON.parse(fs.readFileSync("_cache/bibM.json", "utf8"));
  for (const e of Array.isArray(arr) ? arr : Object.values(arr)) bibM.set(e.id, e);
} catch {}

const pages = [];
for (const f of walk("src")) {
  const s = fs.readFileSync(f, "utf8");
  const m = s.match(/^---\n([\s\S]*?)\n---\n?([\s\S]*)$/);
  if (!m) continue;
  const get = (k) => (m[1].match(new RegExp(`^${k}:\\s*(.*)$`, "m")) || [])[1] || "";
  const tagsBlock = m[1].match(/^tags:\s*\n((?:\s*-\s*.*\n?)*)/m);
  const tags = tagsBlock ? tagsBlock[1].split("\n").map((l) => l.replace(/^\s*-\s*/, "").replace(/^["']|["']$/g, "").trim()).filter(Boolean) : [];
  let title = get("title").replace(/^["']|["']$/g, "");
  let abstract = get("abstract").replace(/^["']|["']$/g, "");
  if ((!title || !abstract) && f.startsWith("src/publications/")) {
    const slug = f.replace(/^src\/publications\/[^/]+\//, "").replace(/\/index\.(njk|md)$/, "");
    const bib = bibM.get(slug);
    if (bib) { title = title || bib.title || ""; abstract = abstract || bib.abstract || ""; }
  }
  const body = cleanText(m[2]);
  // longer excerpt: abstract first (most signal-dense), then body
  const excerpt = ((abstract ? abstract + " " : "") + body).slice(0, EXCERPT);
  if (tags.length) pages.push({ file: f, title, tags, excerpt });
}

// document frequency over tagged pages (raw tags, as written in frontmatter)
const tagDf = new Map();
for (const p of pages) for (const t of p.tags) tagDf.set(t, (tagDf.get(t) || 0) + 1);
const vocabList = [...tagDf.entries()].sort((a, b) => b[1] - a[1]);
const vocab = vocabList.map(([t, d]) => `${t} (${d})`).join(", ");

async function ask(messages, numPredict = 400) {
  const res = await fetch(`${OLLAMA}/api/chat`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ model, messages, stream: false, format: "json", think: false, options: { temperature: 0, num_predict: numPredict } }),
  });
  if (!res.ok) throw new Error(`ollama ${res.status}: ${await res.text()}`);
  const j = await res.json();
  let out = (j.message?.content || "").replace(/^```(?:json)?/i, "").replace(/```$/i, "").trim();
  return JSON.parse(out);
}

// ---- global vocabulary sanitization pass ----
// Local triage first (deterministic): case-variant duplicates merge by
// lowercasing; df <= 2 tags are "rare"; df >= 20 would be "generic".
const lowerMap = new Map();
for (const t of tagDf.keys()) {
  const l = t.toLowerCase();
  if (!lowerMap.has(l)) lowerMap.set(l, []);
  lowerMap.get(l).push(t);
}
const caseMerges = [...lowerMap.values()].filter((g) => g.length > 1).map((g) => g.sort());
const rare = vocabList.filter(([, d]) => d <= 2).map(([t]) => t);
const generic = vocabList.filter(([, d]) => d >= 20).map(([t]) => t);
// The LLM only proposes merge targets for the rare tags (small output).
const rareTargets = vocabList.filter(([, d]) => d > 2).map(([t]) => t);
const vocabSys = `You sanitize a website's tag vocabulary. Tags are TOPICS.
Only tags used on <= 2 pages (RARE, too specific) need action: for each, either merge it into ONE broader tag from TARGETS, or drop it. Never touch TARGETS themselves.
Use exact strings. Reply ONLY JSON with exactly these keys:
{"merges":[["rareTag","targetTag"]],"drop":["rareTag",...]}`;
const vocabRes = await ask(
  [
    { role: "system", content: vocabSys },
    { role: "user", content: `RARE TAGS (df <= 2):\n${rare.join(", ")}\n\nTARGETS (broader existing tags, df > 2):\n${rareTargets.join(", ")}` },
  ],
  1200
).catch((e) => ({ error: String(e.message || e) }));
vocabRes.caseMerges = caseMerges;
vocabRes.tooGeneric = generic;

// ---- per-page pass with the longer excerpt ----
const pageSys = `You curate topic tags for one publication of a theoretical-biology researcher. Tags are TOPICS.
You receive: title, a long excerpt (abstract + body), the page's CURRENT tags, and the site VOCABULARY.
Decide: which current tags to KEEP or REMOVE (topical relevance only), and up to 3 tags from the VOCABULARY to ADD.
Reply ONLY JSON with exactly: {"keep":[...],"remove":[...],"add":[...]}
keep/remove must be exact strings from CURRENT tags; add must be exact strings from VOCABULARY.`;

async function onePage(p) {
  const user = `TITLE: ${p.title}\n\nEXCERPT:\n${p.excerpt}\n\nCURRENT TAGS: ${p.tags.join(", ")}\n\nVOCABULARY: ${vocab}`;
  try {
    const r = await ask([{ role: "system", content: pageSys }, { role: "user", content: user }]);
    const clean = (a, universe) => (Array.isArray(a) ? [...new Set(a.map((x) => String(x).trim()).filter((x) => !universe || universe.includes(x)))] : []);
    const current = p.tags;
    const keep = clean(r.keep, current);
    const remove = clean(r.remove, current).filter((t) => !keep.includes(t));
    const add = clean(r.add, [...tagDf.keys()]).filter((t) => !current.includes(t)).slice(0, 3);
    return { file: p.file, title: (p.title || "").slice(0, 90), current, keep, remove, add };
  } catch (e) {
    return { file: p.file, title: (p.title || "").slice(0, 90), current: p.tags, error: String(e.message || e) };
  }
}

const fromPartial = process.argv.includes("--from-partial");
const entries = pages.slice(0, limit || undefined);
const results = [];
let i = 0;
const t0 = Date.now();
async function worker() {
  while (i < entries.length) {
    const p = entries[i++];
    const r = await onePage(p);
    results.push(r);
    fs.writeFileSync("_sanitation/tags-sanitize-partial.json", JSON.stringify({ model, done: results.length, pages: results }, null, 1));
    console.log(`  ${results.length}/${entries.length} ${((Date.now() - t0) / 1000 / results.length).toFixed(0)}s/page ${r.error ? "ERROR" : p.file.split("/").slice(-2).join("/")}`);
  }
}
if (fromPartial) {
  results.push(...JSON.parse(fs.readFileSync("_sanitation/tags-sanitize-partial.json", "utf8")).pages);
  console.log(`--from-partial: reusing ${results.length} pages`);
} else {
  await Promise.all(Array.from({ length: Math.min(concurrency, entries.length) }, worker));
}
results.sort((a, b) => a.file.localeCompare(b.file));

// summary: proposed removals/additions aggregated
const removeCount = new Map(), addCount = new Map();
for (const r of results) {
  if (r.error) continue;
  for (const t of r.remove) removeCount.set(t, (removeCount.get(t) || 0) + 1);
  for (const t of r.add) addCount.set(t, (addCount.get(t) || 0) + 1);
}
const out = { model, excerptChars: EXCERPT, taggedPages: pages.length, vocabSize: tagDf.size, vocabSanitization: vocabRes, mostRemoved: [...removeCount.entries()].sort((a, b) => b[1] - a[1]).slice(0, 15), mostAdded: [...addCount.entries()].sort((a, b) => b[1] - a[1]).slice(0, 15), pages: results };
fs.mkdirSync("_sanitation", { recursive: true });
fs.writeFileSync("_sanitation/tags-sanitize.json", JSON.stringify(out, null, 1));
const ok = results.filter((r) => !r.error);
console.log(`\nmodel ${model}: ${ok.length}/${results.length} tagged pages judged -> _sanitation/tags-sanitize.json`);
console.log("vocab pass:", JSON.stringify(vocabRes).slice(0, 500));
console.log("most often removed:", [...removeCount.entries()].sort((a, b) => b[1] - a[1]).slice(0, 10).map(([t, n]) => `${t}×${n}`).join(", "));
console.log("most often added:", [...addCount.entries()].sort((a, b) => b[1] - a[1]).slice(0, 10).map(([t, n]) => `${t}×${n}`).join(", "));
