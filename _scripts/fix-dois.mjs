#!/usr/bin/env node
// fix-dois.mjs — clean up doi links in publication sources.
//
// For every doi.org/<doi> occurrence in src/publications:
//   1. normalize the DOI (strip embedded http://dx.doi.org/ prefixes, unicode
//      hyphens) and check it resolves via the doi.org handle API
//   2. if it resolves, rewrite the link to the clean https://doi.org/<doi>
//   3. if it does not resolve, try a Crossref match by the bibitem title;
//      use the candidate only if it resolves AND the title matches closely
//   4. otherwise LEAVE the DOI untouched (dead links are kept, only reported)
//
//   node _scripts/fix-dois.mjs [path] [--dry]
import fs from "fs";
import path from "path";

const args = process.argv.slice(2);
const dry = args.includes("--dry");
const target = args.find((a) => !a.startsWith("--")) || "src/publications";

const normDoi = (d) =>
  d.replace(/&lt;/gi, "<").replace(/&gt;/gi, ">").replace(/&amp;/gi, "&")
   .replace(/\u2011/g, "-").replace(/^[\s,;.]+|[\s,;.]+$/g, "").replace(/^https?:\/\/(dx\.)?doi\.org\//i, "").replace(/^doi:\s*/i, "");

/* ---------- resolution checks ---------- */
const handleCache = new Map();
async function resolves(doi) {
  if (handleCache.has(doi)) return handleCache.get(doi);
  let ok = false;
  for (let attempt = 0; attempt < 3 && !ok; attempt++) {
    try {
      const r = await fetch(`https://doi.org/api/handles/${encodeURIComponent(doi)}`, {
        headers: { accept: "application/json" },
      });
      ok = r.status === 200; // 404 twice+ = really dead; network errors retried
    } catch {}
    if (!ok) await sleep(400);
  }
  handleCache.set(doi, ok);
  return ok;
}

const titleCache = new Map();
// `query` is the full cleaned bibitem text (authors + year + title + journal):
// query.bibliographic ranks the right work first. The candidate is accepted
// only if its title shares enough words with the extracted article title.
async function crossrefDoi(query, title) {
  if (!query || query.length < 15) return null;
  const key = query;
  if (titleCache.has(key)) return titleCache.get(key);
  let out = null;
  try {
    const q = new URLSearchParams({ "query.bibliographic": query, rows: "8", select: "DOI,title,score" });
    const r = await fetch(`https://api.crossref.org/works?${q}`);
    const j = await r.json();
    const norm = (s) => String(s || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
    const wa = new Set(norm(title || query).split(" ").filter((w) => w.length > 3));
    for (const it of j.message?.items || []) {
      const b = norm(it.title?.[0]);
      if (!b) continue;
      const wb = new Set(b.split(" "));
      const inter = [...wa].filter((w) => wb.has(w)).length;
      const sim = wa.size ? (2 * inter) / (wa.size + wb.size) : 0;
      if (sim >= 0.5 && it.DOI && (await resolves(it.DOI.toLowerCase()))) {
        out = it.DOI.toLowerCase();
        break;
      }
    }
  } catch {}
  titleCache.set(key, out);
  return out;
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function pool(items, fn, size = 8) {
  const out = new Map();
  let i = 0;
  await Promise.all(Array.from({ length: size }, async () => {
    while (i < items.length) {
      const it = items[i++];
      out.set(it, await fn(it));
      await sleep(60);
    }
  }));
  return out;
}

/* ---------- walk ---------- */
function* walk(p) {
  const st = fs.statSync(p);
  if (st.isDirectory()) {
    for (const e of fs.readdirSync(p, { withFileTypes: true })) {
      const q = path.join(p, e.name);
      if (e.isDirectory()) { if (!e.name.startsWith("_")) yield* walk(q); }
      else if (/\.(njk|md|html)$/.test(e.name)) yield q;
    }
  } else if (/\.(njk|md|html)$/.test(p)) yield p;
}

// quoted attribute (href="…"): capture up to the closing quote, <> allowed inside
// bare text: stop at whitespace/quote/angle bracket
const doiRe = /doi\.org\/([^\s"]+)"|doi\.org\/([^\s"'<>]+)/gi;
const rawOf = (m) => m[1] ?? m[2];

for (const file of walk(target)) {
  let src = fs.readFileSync(file, "utf8");
  const raws = new Set();
  for (const m of src.matchAll(doiRe)) raws.add(rawOf(m));
  if (!raws.size) continue;

  // normalize + resolve all unique DOIs in this file
  const decision = await pool([...raws], async (raw) => {
    const clean = normDoi(raw);
    if (await resolves(clean)) return { raw, clean, action: "clean" };
    return { raw, clean, action: "broken" };
  });

  // for broken ones, try crossref by the enclosing bibitem title
  const broken = [...decision.values()].filter((d) => d.action === "broken");
  if (broken.length) {
    // map each broken raw occurrence to the title of its enclosing li
    const liRe = /<li\b([^>]*)>([\s\S]*?)<\/li>/g;
    const titleByRaw = new Map();
    let m;
    while ((m = liRe.exec(src))) {
      if (!/class\s*=\s*(["'])bibitem\1/.test(m[1])) continue;
      const inner = m[2];
      const text = inner.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
      // article title: text after the year, before the first <em> (journal);
      // fall back to quoted text, else the whole cleaned entry
      const ym = text.match(/\b(?:1[5-9]|20)\d{2}[a-z]?\b/);
      let title = "";
      if (ym) {
        const after = text.slice(ym.index + ym[0].length).replace(/^[.:\s]+/, "");
        const emIdx = inner.indexOf("<em");
        title = emIdx >= 0 ? after : after;
        // cut at the journal: if the plain-text part before <em> contains the title
        const plainBeforeEm = inner.slice(0, emIdx).replace(/<[^>]*>/g, " ").replace(/\s+/g, " ");
        const t2 = plainBeforeEm.slice(plainBeforeEm.indexOf(ym[0]) + ym[0].length).replace(/^[.:\s]+/, "").trim();
        if (t2.length >= 15) title = t2;
      }
      if (!title || title.length < 15) {
        const q = text.match(/[“"]([^”"]{15,})[”"]/);
        if (q) title = q[1];
      }
      if (!title || title.length < 15) title = text;
      for (const bm of inner.matchAll(doiRe)) {
        const r = rawOf(bm);
        if (!titleByRaw.has(r)) titleByRaw.set(r, { query: text, title });
      }
    }
    await pool(broken.map((b) => b.raw), async (raw) => {
      const t = titleByRaw.get(raw) || { query: "", title: "" };
      const cand = await crossrefDoi(t.query, t.title);
      if (cand) decision.get(raw).crossref = cand;
      return cand;
    });
  }

  // apply replacements
  let out = src;
  const stats = { cleaned: 0, crossref: 0, unlinked: 0 };
  for (const [raw, d] of decision) {
    const esc = raw.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    if (d.action === "clean" || d.crossref) {
      const newDoi = d.crossref || d.clean;
      const escHtml = raw.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
      for (const v of new Set([raw, escHtml])) {
        out = out.split(`doi.org/${v}`).join(`doi.org/${newDoi}`);
        out = out.split(`>${v}<`).join(`>${newDoi}<`);
      }
      if (d.crossref) { stats.crossref++; console.log(`  crossref ${raw} -> ${newDoi}`); }
      else if (d.clean !== raw) { stats.cleaned++; console.log(`  clean    ${raw} -> ${d.clean}`); }
    } else {
      // no verified replacement: keep the DOI exactly as-is (only reported)
      stats.unlinked++;
      console.log(`  KEEP(dead) ${raw}`);
    }
  }

  if (out !== src) {
    console.log(`${dry ? "[dry] " : ""}${file}: ${stats.cleaned} cleaned, ${stats.crossref} crossref-fixed, ${stats.unlinked} unlinked`);
    if (!dry) fs.writeFileSync(file, out);
  }
}
console.log("done.");
