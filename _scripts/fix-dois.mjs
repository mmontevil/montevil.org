#!/usr/bin/env node
// fix-dois.mjs — clean up doi links in publication sources.
//
// For every doi.org/<doi> occurrence in src/publications:
//   1. normalize the DOI (strip embedded http://dx.doi.org/ prefixes, unicode
//      hyphens) and check it resolves via the doi.org handle API
//   2. if it resolves, rewrite the link to the clean https://doi.org/<doi>
//   3. if it does not resolve, try a Crossref match by the bibitem title;
//      use the candidate only if it resolves AND the title matches closely
//   4. otherwise remove the dead link (keep the DOI as plain text)
//
//   node _scripts/fix-dois.mjs [path] [--dry]
import fs from "fs";
import path from "path";

const args = process.argv.slice(2);
const dry = args.includes("--dry");
const target = args.find((a) => !a.startsWith("--")) || "src/publications";

const normDoi = (d) =>
  d.replace(/\u2011/g, "-").replace(/^[\s,;.]+|[\s,;.]+$/g, "").replace(/^https?:\/\/(dx\.)?doi\.org\//i, "").replace(/^doi:\s*/i, "");

/* ---------- resolution checks ---------- */
const handleCache = new Map();
async function resolves(doi) {
  if (handleCache.has(doi)) return handleCache.get(doi);
  let ok = false;
  try {
    const r = await fetch(`https://doi.org/api/handles/${encodeURIComponent(doi)}`, {
      headers: { accept: "application/json" },
    });
    ok = r.status === 200;
  } catch {}
  handleCache.set(doi, ok);
  return ok;
}

const titleCache = new Map();
async function crossrefDoi(title) {
  if (!title || title.length < 15) return null;
  if (titleCache.has(title)) return titleCache.get(title);
  let out = null;
  try {
    const q = new URLSearchParams({ "query.bibliographic": title, rows: "5", select: "DOI,title,score" });
    const r = await fetch(`https://api.crossref.org/works?${q}`);
    const j = await r.json();
    const norm = (s) => String(s || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
    const a = norm(title);
    for (const it of j.message?.items || []) {
      const b = norm(it.title?.[0]);
      if (!b) continue;
      // containment or high word overlap
      const wa = new Set(a.split(" ")), wb = new Set(b.split(" "));
      const inter = [...wa].filter((w) => wb.has(w)).length;
      const sim = (2 * inter) / (wa.size + wb.size);
      if (sim >= 0.75 && it.DOI && (await resolves(it.DOI.toLowerCase()))) {
        out = it.DOI.toLowerCase();
        break;
      }
    }
  } catch {}
  titleCache.set(title, out);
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

const doiRe = /doi\.org\/([^\s"<>]+)/gi;

for (const file of walk(target)) {
  let src = fs.readFileSync(file, "utf8");
  const raws = new Set();
  for (const m of src.matchAll(doiRe)) raws.add(m[1]);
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
      const text = inner.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ");
      const q = text.match(/[“"]([^”"]{15,})[”"]/) || inner.match(/<em[^>]*>([\s\S]{15,200}?)<\/em>/);
      const title = q ? q[1].replace(/<[^>]*>/g, "") : "";
      for (const bm of inner.matchAll(doiRe)) {
        if (!titleByRaw.has(bm[1])) titleByRaw.set(bm[1], title);
      }
    }
    await pool(broken.map((b) => b.raw), async (raw) => {
      const title = titleByRaw.get(raw) || "";
      const cand = await crossrefDoi(title);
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
      out = out.split(`doi.org/${raw}`).join(`doi.org/${newDoi}`);
      if (d.crossref) { stats.crossref++; console.log(`  crossref ${raw} -> ${newDoi}`); }
      else if (d.clean !== raw) { stats.cleaned++; console.log(`  clean    ${raw} -> ${d.clean}`); }
    } else {
      // unlink: <a href="...doi.org/RAW"...>TEXT</a> -> TEXT, bare text -> clean DOI
      out = out.replace(new RegExp(`<a\\s[^>]*href="[^"]*doi\\.org/${esc}"[^>]*>([^<]*)</a>`, "gi"), "$1");
      out = out.replace(new RegExp(`doi\\.org/${esc}`, "gi"), d.clean);
      stats.unlinked++;
      console.log(`  UNLINK   ${raw}`);
    }
  }

  if (out !== src) {
    console.log(`${dry ? "[dry] " : ""}${file}: ${stats.cleaned} cleaned, ${stats.crossref} crossref-fixed, ${stats.unlinked} unlinked`);
    if (!dry) fs.writeFileSync(file, out);
  }
}
console.log("done.");
