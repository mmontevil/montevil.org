#!/usr/bin/env node
// tags-llm.mjs — use a local Ollama model to curate tag suggestions by TOPIC,
// not word overlap. For each publication page it asks the model to keep/drop
// the word-overlap candidates from tags-extract.json, propose better-fitting
// tags from the existing vocabulary, and optionally suggest new topic phrases.
// It also asks once for merge proposals over the whole tag vocabulary.
//   node _scripts/tags-llm.mjs [--model qwen3.5:4b] [--limit 10] [--concurrency 4] [--from-partial]
// --from-partial reuses pages from _sanitation/tags-llm-partial.json (skips re-querying)
// Writes _sanitation/tags-llm.json. Modifies nothing — manual review only.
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
const limit = Number(arg("limit", "0")) || 0; // 0 = all publication pages
const concurrency = Number(arg("concurrency", "4"));
const extract = JSON.parse(fs.readFileSync("_sanitation/tags-extract.json", "utf8"));

// existing vocabulary with document frequency, from the report's pages? rebuild from src like tags-extract
const tagDf = new Map();
function* walk(p) {
  const st = fs.statSync(p);
  if (st.isDirectory()) for (const e of fs.readdirSync(p, { withFileTypes: true })) {
    const q = path.join(p, e.name);
    if (e.isDirectory()) { if (!e.name.startsWith("_") && e.name !== "assets") yield* walk(q); }
    else if (/\.(njk|md)$/.test(e.name)) yield q;
  } else if (/\.(njk|md)$/.test(p)) yield p;
}
const pageInfo = new Map(); // file -> {title, abstract, tags}
for (const f of walk("src")) {
  const s = fs.readFileSync(f, "utf8");
  const m = s.match(/^---\n([\s\S]*?)\n---\n?([\s\S]*)$/);
  if (!m) continue;
  const get = (k) => (m[1].match(new RegExp(`^${k}:\\s*(.*)$`, "m")) || [])[1] || "";
  const tagsBlock = m[1].match(/^tags:\s*\n((?:\s*-\s*.*\n?)*)/m);
  const tags = tagsBlock ? tagsBlock[1].split("\n").map((l) => l.replace(/^\s*-\s*/, "").replace(/^["']|["']$/g, "").trim()).filter(Boolean) : [];
  pageInfo.set(f, { title: get("title").replace(/^["']|["']$/g, ""), abstract: get("abstract").replace(/^["']|["']$/g, ""), tags });
  for (const t of tagFilter(tags)) tagDf.set(t, (tagDf.get(t) || 0) + 1);
}
// bibM fallback for publication abstracts
const bibM = new Map();
try {
  const arr = JSON.parse(fs.readFileSync("_cache/bibM.json", "utf8"));
  for (const e of Array.isArray(arr) ? arr : Object.values(arr)) bibM.set(e.id, e);
} catch {}
for (const [f, info] of pageInfo) {
  if ((!info.title || !info.abstract) && f.startsWith("src/publications/")) {
    const slug = f.replace(/^src\/publications\/[^/]+\//, "").replace(/\/index\.(njk|md)$/, "");
    const bib = bibM.get(slug);
    if (bib) { info.title = info.title || bib.title || ""; info.abstract = info.abstract || bib.abstract || ""; }
  }
}

const vocab = [...tagDf.entries()].sort((a, b) => b[1] - a[1]).map(([t, df]) => `${t} (${df})`);

async function ask(messages) {
  const res = await fetch(`${OLLAMA}/api/chat`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ model, messages, stream: false, format: "json", think: false, options: { temperature: 0, num_predict: 300 } }),
  });
  if (!res.ok) throw new Error(`ollama ${res.status}: ${await res.text()}`);
  const j = await res.json();
  let out = j.message?.content || "";
  // strip possible code fences
  out = out.replace(/^```(?:json)?/i, "").replace(/```$/i, "").trim();
  return JSON.parse(out);
}

const sys = `You curate topic tags for a theoretical-biology researcher's website. Tags are TOPICS, not keywords: judge the topical relevance of the publication as a whole, not word overlap.
Reply ONLY with a JSON object (no prose, no markdown), exactly these keys:
{"keep":[...],"drop":[...],"better":[...],"newTopics":[...],"questionableCurrent":[...]}
- keep/drop: your verdict for EACH tag listed under "word-overlap candidates" (copy the names exactly); "keep" = topically relevant, "drop" = irrelevant.
- better: up to 3 tags FROM THE VOCABULARY that fit the topic even without word overlap (not already in current tags).
- newTopics: up to 2 short topic phrases (2-4 words) if no existing tag fits well.
- questionableCurrent: current tags that seem off-topic (flag only, never remove).`;

async function onePage(entry) {
  const info = pageInfo.get(entry.file) || {};
  const abstract = (info.abstract || "").replace(/\s+/g, " ").slice(0, 1000);
  const cands = entry.suggestions.map((s) => `${s.v} (used on ${s.df} pages, score ${s.score})`);
  const user = `VOCABULARY:\n${vocab.join(", ")}\n\nPUBLICATION:\ntitle: ${entry.title || info.title}\nabstract: ${abstract || "(none)"}\ncurrent tags: ${(info.tags || []).join(", ") || "(none)"}\nword-overlap candidates: ${cands.join(", ")}`;
  try {
    const r = await ask([{ role: "system", content: sys }, { role: "user", content: user }]);
    const clean = (a) => (Array.isArray(a) ? a.map((x) => String(x).trim()).filter(Boolean) : []);
    return { file: entry.file, title: (entry.title || info.title || "").slice(0, 90), keep: clean(r.keep), drop: clean(r.drop), better: clean(r.better), newTopics: clean(r.newTopics), questionableCurrent: clean(r.questionableCurrent) };
  } catch (e) {
    return { file: entry.file, title: (entry.title || info.title || "").slice(0, 90), error: String(e.message || e) };
  }
}

// global vocabulary merge pass
const vocabJson = JSON.stringify([...tagDf.keys()].sort());
const countsJson = JSON.stringify(Object.fromEntries([...tagDf.entries()].sort((a, b) => b[1] - a[1])));
const merges = await ask([
  { role: "system", content: "You merge near-duplicate TOPIC tags. Reply ONLY with a JSON object with exactly one key: {\"merges\":[[\"tagA\",\"tagB\"]]}. No other keys, no prose." },
  { role: "user", content: `Here is the site's tag VOCABULARY as a JSON array of strings:\n${vocabJson}\nwith page counts: ${countsJson}\nPropose merges of near-duplicate TOPICS (same concept in two languages, singular/plural, or rephrasings that tagFilter does not catch). Use the exact strings from the array. Only merge tags you are confident about. Reply ONLY: {"merges":[["tagA","tagB"],...]}` },
]).catch((e) => ({ error: String(e.message || e) }));

// --from-partial: reuse completed pages from a previous run, skip re-querying
const fromPartial = process.argv.includes("--from-partial");
// pool over pages
const entries = fromPartial ? [] : extract.tagSuggestions.slice(0, limit || undefined);
const results = [];
let i = 0;
const t0 = Date.now();
async function worker() {
  while (i < entries.length) {
    const e = entries[i++];
    const r = await onePage(e);
    results.push(r);
    // incremental write so a kill does not lose completed pages
    fs.writeFileSync("_sanitation/tags-llm-partial.json", JSON.stringify({ model, done: results.length, pages: results }, null, 1));
    console.log(`  ${results.length}/${entries.length} ${((Date.now() - t0) / 1000 / results.length).toFixed(0)}s/page ${r.error ? "ERROR " + r.error : e.file.split("/").slice(-2).join("/")}`);
  }
}
if (fromPartial) {
  const prev = JSON.parse(fs.readFileSync("_sanitation/tags-llm-partial.json", "utf8"));
  results.push(...prev.pages);
  console.log(`--from-partial: reusing ${results.length} pages from tags-llm-partial.json`);
} else {
  await Promise.all(Array.from({ length: Math.min(concurrency, entries.length) }, worker));
}
results.sort((a, b) => a.file.localeCompare(b.file));

// post-process: verify better/keep against the vocabulary, normalize newTopics
// (lowercase, dedupe, reclassify to vocab when they match an existing tag)
const vocabSet = new Set(tagDf.keys());
const vocabStems = new Set([...vocabSet].flatMap((v) => v.split(/\s+/)).map((w) => w.slice(0, 6)));
const normTopic = (t) => String(t).toLowerCase().trim().replace(/\s+/g, " ");
const isVocab = (t) => vocabSet.has(normTopic(t)) || normTopic(t).split(/\s+/).some((w) => vocabStems.has(w.slice(0, 6)));
const cleanArr = (a) => [...new Set((a || []).map(normTopic).filter(Boolean))];
for (const r of results) {
  if (r.error) continue;
  const keep = cleanArr(r.keep);
  const better = cleanArr(r.better).filter(isVocab);
  const newTopics = cleanArr(r.newTopics).filter((t) => !isVocab(t));
  const drop = cleanArr(r.drop).filter((t) => !keep.includes(t));
  r.keep = keep; r.drop = drop; r.better = better; r.newTopics = newTopics;
  r.questionableCurrent = cleanArr(r.questionableCurrent);
}
const allNewTopics = [...new Set(results.filter((r) => !r.error).flatMap((r) => r.newTopics))].sort();

const out = { model, ollama: OLLAMA, generatedAt: new Date().toISOString(), vocabSize: tagDf.size, vocabMerges: merges, newTopicCandidates: allNewTopics, pages: results };
fs.mkdirSync("_sanitation", { recursive: true });
fs.writeFileSync("_sanitation/tags-llm.json", JSON.stringify(out, null, 1));

const ok = results.filter((r) => !r.error);
console.log(`\nmodel ${model}: ${ok.length}/${results.length} pages answered -> _sanitation/tags-llm.json`);
console.log(`keep: ${ok.reduce((n, r) => n + r.keep.length, 0)}, drop: ${ok.reduce((n, r) => n + r.drop.length, 0)}, better(vocab): ${ok.reduce((n, r) => n + r.better.length, 0)}, newTopics: ${ok.reduce((n, r) => n + r.newTopics.length, 0)} (${allNewTopics.length} distinct), flagged current: ${ok.reduce((n, r) => n + r.questionableCurrent.length, 0)}`);
console.log("vocab merges proposed:", JSON.stringify(merges.merges || merges.error || merges));
console.log("distinct new topic candidates:", allNewTopics.join(" | "));
