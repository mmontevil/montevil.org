#!/usr/bin/env node
// links-refs.mjs — link in-text citations in njk/md sources to the matching
// <li class="bibitem" id="key"> in the same file, assigning ids to bibitems
// that lack them and adding DOIs when the entry is found in the bibliography
// database (_cache/bibM.json / _cache/bibconf2.json).
//
//   node _scripts/links-refs.mjs [path] [--dry]
//
// path defaults to src/publications. Ids follow the site convention
// family+year+letter (e.g. amsterdamski1990, montvil2016a); the database is
// only used to validate the match and fetch the DOI. The script only edits
// text outside tags, links, front matter and the bibliography itself, and is
// idempotent. Run with --dry and review the diff.

import fs from "fs";
import path from "path";

const args = process.argv.slice(2);
const dry = args.includes("--dry");
const target = args.find((a) => !a.startsWith("--")) || "src/publications";

/* ---------- normalization ---------- */
const norm = (s) =>
  String(s)
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "");
const stripTags = (s) => s.replace(/<[^>]*>/g, " ");

/* ---------- database: _cache/bibM.json (CSL JSON) + _cache/bibconf2.json ---------- */
function loadDb() {
  const entries = [];
  try {
    for (const e of JSON.parse(fs.readFileSync("_cache/bibM.json", "utf8"))) {
      const fam = e.author?.[0]?.family || "";
      const year = e.issued?.["date-parts"]?.[0]?.[0];
      entries.push({
        key: e.id, family: fam, year: String(year || ""),
        title: e.title || "", doi: (e.DOI || e.doi || "").trim(), source: "bibM",
      });
    }
  } catch {}
  try {
    const d = JSON.parse(fs.readFileSync("_cache/bibconf2.json", "utf8"));
    for (const v of Object.values(d)) {
      const f = v.fields || {};
      const firstAuthor = String(f.author || "").split(/\s+and\s+/)[0];
      const fam = firstAuthor.includes(",")
        ? firstAuthor.split(",")[0]
        : firstAuthor.split(/\s+/).pop() || "";
      entries.push({
        key: v.entrykey, family: fam, year: String(f.year || "").slice(0, 4),
        title: f.title || "", doi: String(f.doi || "").trim(), source: "bibconf2",
      });
    }
  } catch {}
  const index = new Map(); // normFamily|year -> [entries]
  for (const e of entries) {
    if (!e.family || !e.year) continue;
    const k = norm(e.family) + "|" + e.year;
    if (!index.has(k)) index.set(k, []);
    index.get(k).push(e);
  }
  return { entries, index };
}
const db = loadDb();

/* ---------- dice over db titles (disambiguation) ---------- */
const pairsOf = (s) => {
  s = String(s).toLowerCase();
  if (s.length === 1) return [s];
  const out = [];
  for (let i = 0; i < s.length - 1; i++) out.push(s.slice(i, i + 2));
  return out;
};
const dbDice = db.entries.map((e) => {
  const ps = pairsOf(norm(e.title));
  const c = new Map();
  for (const p of ps) c.set(p, (c.get(p) || 0) + 1);
  return { counts: c, len: ps.length };
});
function diceBest(needle) {
  const np = pairsOf(needle);
  const nc = new Map();
  for (const p of np) nc.set(p, (nc.get(p) || 0) + 1);
  let best = 0, bi = -1;
  for (let i = 0; i < dbDice.length; i++) {
    let inter = 0;
    for (const [p, c] of nc) {
      const h = dbDice[i].counts.get(p);
      if (h) inter += Math.min(c, h);
    }
    const score = (2 * inter) / (np.length + dbDice[i].len);
    if (score > best) { best = score; bi = i; }
  }
  return { index: bi, score: best };
}

/* ---------- bibitem helpers ---------- */
// family = last word of the first segment ("Carhart-Harris, R." ->
// "Carhart-Harris"; "Jean-Luc Nancy, Corpus" -> "Nancy")
function familyOf(text, prevFamily) {
  const t = text.trim();
  if (/^[—–_]{3,}/.test(t)) return prevFamily; // dash entry inherits authors
  const m = t.match(/^([^,.;()]+)/);
  if (!m) return null;
  const words = m[1].trim().split(/\s+/);
  return words[words.length - 1] || null;
}
const yearsOf = (text) =>
  [...text.matchAll(/\b((?:1[5-9]|20)\d{2})([a-z])?\b/g)].map((m) => ({
    year: m[1], letter: m[2] || "",
  }));

// Match a bibitem to a database entry. Conservative: with several candidates
// for the same family+year, the title dice score must be high AND clearly
// ahead of the runner-up — a wrong DOI is worse than no DOI.
function matchDb(family, years, title) {
  const nf = norm(family || "");
  let cands = [];
  for (const { year } of years) {
    for (const e of db.index.get(nf + "|" + year) || []) cands.push(e);
  }
  if (!cands.length && title) {
    const { index, score } = diceBest(norm(title));
    if (index >= 0 && score >= 0.75) cands.push(db.entries[index]);
  }
  if (!cands.length) return null;
  if (cands.length === 1) return cands[0];
  const scored = cands
    .map((c) => ({ c, score: diceBest(norm(title || "") + " " + norm(c.title)).score }))
    .sort((a, b) => b.score - a.score);
  if (scored[0].score >= 0.75 && scored[0].score - (scored[1]?.score || 0) >= 0.05)
    return scored[0].c;
  return null; // ambiguous
}

function titleOf(inner) {
  const t = stripTags(inner).replace(/\s+/g, " ");
  const q = t.match(/[“"]([^”"]{10,})[”"]/);
  if (q) return q[1];
  const em = inner.match(/<em[^>]*>([\s\S]*?)<\/em>/);
  if (em) return stripTags(em[1]);
  return "";
}

/* ---------- file processing ---------- */
const liRe = /<li\b([^>]*)>([\s\S]*?)<\/li>/g;

function processFile(file) {
  let src = fs.readFileSync(file, "utf8");
  const stats = { ids: 0, dois: 0, links: 0, unfound: 0, skipped: [] };
  const bibSpans = [];

  /* pass 1: bibitems — assign ids, add dois */
  const items = [];
  let m;
  liRe.lastIndex = 0;
  while ((m = liRe.exec(src))) {
    const attrs = m[1];
    const cm = attrs.match(/class\s*=\s*(["'])bibitem\1/);
    if (!cm) continue; // not a bibitem (real list item)
    items.push({
      start: m.index, end: liRe.lastIndex,
      attrs, inner: m[2], q: cm[1],
      id: (attrs.match(/\sid\s*=\s*(["'])([^"']*)\1/) || [])[2] || null,
    });
  }
  let prevFamily = null;
  const usedIds = new Set(items.filter((i) => i.id).map((i) => i.id));
  const groups = new Map();
  for (const it of items) {
    const text = stripTags(it.inner);
    it.family = familyOf(text, prevFamily);
    if (it.family && !/^[—–_]/.test(text.trim())) prevFamily = it.family;
    const ys = yearsOf(text.slice(0, 160));
    it.year = ys[0]?.year || null;
    it.letter = ys.find((y) => y.letter)?.letter ||
      (it.id ? (it.id.match(/((?:1[5-9]|20)\d{2})([a-z])/)?.[2] || "") : "");
    it.dbEntry = it.family && it.year ? matchDb(it.family, ys, titleOf(it.inner)) : null;
    if (!it.id && it.family && it.year) {
      const k = norm(it.family) + "|" + it.year;
      if (!groups.has(k)) groups.set(k, []);
      groups.get(k).push(it);
    }
  }
  for (const g of groups.values()) {
    g.forEach((it, i) => {
      if (!it.letter && g.length > 1) it.letter = String.fromCharCode(97 + i);
      if (!it.id) {
        const id = norm(it.family) + it.year + it.letter;
        if (usedIds.has(id)) { stats.skipped.push(`id collision ${id}`); return; }
        it.id = id;
        usedIds.add(id);
        stats.ids++;
      }
    });
  }
  for (let i = items.length - 1; i >= 0; i--) {
    const it = items[i];
    let open = `<li${it.attrs}>`;
    let inner = it.inner;
    if (it.id && !/\sid\s*=/.test(it.attrs))
      open = `<li${it.attrs} id=${it.q}${it.id}${it.q}>`;
    const doi = it.dbEntry?.doi;
    const hasDoiAlready = /doi\s*:/i.test(inner) || /doi\.org\//i.test(inner);
    if (it.id && doi && !hasDoiAlready && !stripTags(inner).includes(doi)) {
      const link = ` doi: <a href="https://doi.org/${doi}">${doi}</a>`;
      if (/^(.*)(<\/p>)\s*$/s.test(inner)) {
        inner = inner.replace(/^(.*)(<\/p>)\s*$/s, (all, body, close) =>
          body.replace(/\.\s*$/, "") + link + "." + close);
      } else {
        inner = inner.replace(/\.\s*$/, "") + link + ".";
      }
      stats.dois++;
    }
    if (open !== `<li${it.attrs}>` || inner !== it.inner) {
      src = src.slice(0, it.start) + open + inner + "</li>" + src.slice(it.end);
    }
  }
  // re-scan the edited source so spans match the final positions
  liRe.lastIndex = 0;
  while ((m = liRe.exec(src))) bibSpans.push([m.index, liRe.lastIndex]);

  /* pass 2: link in-text citations to #id */
  // cite: normFamily|year -> [{id, letter, fams}] where fams = all author
  // family names of the bibitem (for disambiguation by co-author overlap)
  const famsOf = (text, yearPos) => {
    const head = yearPos >= 0 ? text.slice(0, yearPos) : text;
    return head
      .split(/,|;|\band\b|\bet\b|&/i)
      .map((s) => norm(s.trim().split(/\s+/).pop() || ""))
      .filter((f) => f.length >= 3);
  };
  const cite = new Map();
  for (const it of items) {
    if (!it.id || !it.family || !it.year) continue;
    const text = stripTags(it.inner);
    const yp = text.indexOf(it.year);
    const k = norm(it.family) + "|" + it.year;
    if (!cite.has(k)) cite.set(k, []);
    cite.get(k).push({ id: it.id, letter: it.letter || "", fams: famsOf(text, yp) });
  }
  // returns { id, ambiguous } or null. Ambiguous (no letter, several
  // candidates): pick the candidate with the most co-authors in common with
  // the citation phrase, first in bibliography order on ties — the caller
  // marks it <!-- ***tocheck*** --> for review.
  const resolve = (famPhrase, year, letter) => {
    const firstSeg = famPhrase.split(/,|;|\band\b|\bet\b|&/)[0];
    const fam = firstSeg.trim().split(/\s+/).pop();
    const cands = cite.get(norm(fam) + "|" + year);
    if (!cands) return null;
    if (letter) {
      const c = cands.find((c) => c.letter === letter);
      return c ? { id: c.id, ambiguous: false } : null;
    }
    if (cands.length === 1) return { id: cands[0].id, ambiguous: false };
    const phraseFams = new Set(
      famPhrase.split(/[\s,;&]+/).map(norm).filter((f) => f.length >= 3 && !"etal".includes(f)),
    );
    let best = null, bestOverlap = -1;
    for (const c of cands) {
      const overlap = c.fams.filter((f) => phraseFams.has(f)).length;
      if (overlap > bestOverlap) { bestOverlap = overlap; best = c; }
    }
    return best ? { id: best.id, ambiguous: true } : null;
  };

  let fmEnd = 0;
  if (src.startsWith("---")) {
    const close = src.indexOf("\n---", 3);
    fmEnd = close < 0 ? 0 : close + 4;
  }

  const tokenRe = /(<[^>]+>|\{%[\s\S]*?%\}|\{\{[\s\S]*?\}\}|\{#[\s\S]*?#\})/g;
  const tokens = [];
  let last = 0, tm;
  tokenRe.lastIndex = 0;
  while ((tm = tokenRe.exec(src))) {
    if (tm.index > last) tokens.push({ text: src.slice(last, tm.index), start: last });
    tokens.push({ tag: tm[0], start: tm.index });
    last = tokenRe.lastIndex;
  }
  if (last < src.length) tokens.push({ text: src.slice(last), start: last });

  // spans of existing <a ...>...</a> to skip
  const aSpans = [];
  {
    const stack = [];
    for (const t of tokens) {
      if (!t.tag) continue;
      const m2 = t.tag.match(/^<(\/?)([a-zA-Z][\w-]*)/);
      if (!m2) continue;
      if (!m2[1]) stack.push({ tag: m2[2].toLowerCase(), start: t.start });
      else {
        for (let i = stack.length - 1; i >= 0; i--) {
          if (stack[i].tag === m2[2].toLowerCase()) {
            if (stack[i].tag === "a") aSpans.push([stack[i].start, t.start + t.tag.length]);
            stack.length = i;
            break;
          }
        }
      }
    }
  }
  const inSpan = (pos, spans) => spans.some(([a, b]) => pos >= a && pos < b);

  // pass B: long form "Family, Given. 2019a." (more specific, run first)
  const reB = /([A-ZÀ-Þ][\p{L}'’.\-]+),\s+(?:[\p{L}]\.?\s*)+?((?:1[5-9]|20)\d{2})([a-z])?\./gu;
  // pass A: year-anchored. Find each year, scan back over the author phrase
  // (letters, spaces, commas, and/et/&, hyphens — newlines included), then
  // resolve first-family + year (+ letter) against the file's bibitems.
  const reYear = /((?:1[5-9]|20)\d{2})([a-z]?)(?![\d\p{L}])/gu;

  const MARK = "<!-- ***tocheck*** -->";
  const edits = [];
  let prevTag = null;
  for (const t of tokens) {
    if (!t.text || t.start < fmEnd) { prevTag = t.tag || prevTag; continue; }
    if (inSpan(t.start, bibSpans) || inSpan(t.start, aSpans)) { prevTag = t.tag || prevTag; continue; }
    const text = t.text, base = t.start;
    const consumed = [];
    const overlap = (a, b) => consumed.some(([x, y]) => a < y && b > x);
    // long forms first
    reB.lastIndex = 0;
    let mm;
    while ((mm = reB.exec(text))) {
      if (overlap(mm.index, mm.index + mm[0].length)) continue;
      const prev = mm.index > 0 ? text[mm.index - 1] : " ";
      if (/[\p{L}\d/=@]/.test(prev)) continue;
      const r = resolve(mm[1], mm[2], mm[3]);
      if (r) {
        const mark = r.ambiguous ? MARK : "";
        edits.push([base + mm.index, base + mm.index + mm[0].length,
          `${mark}<a href="#${r.id}">${mm[0]}</a>`]);
        consumed.push([mm.index, mm.index + mm[0].length]);
        stats.links++;
      } else if (prevTag !== MARK) {
        // unfound long-form reference: mark it
        edits.push([base + mm.index, base + mm.index, MARK]);
        consumed.push([mm.index, mm.index + mm[0].length]);
        stats.unfound++;
      }
    }
    // short forms, year-anchored
    reYear.lastIndex = 0;
    let lastAuthorStart = -1, lastFamily = null, lastPhrase = null;
    while ((mm = reYear.exec(text))) {
      const yearStart = mm.index, year = mm[1], letter = mm[2] || "";
      const yearEnd = yearStart + mm[0].length;
      if (overlap(yearStart, yearEnd)) continue;
      const prevChar = yearStart > 0 ? text[yearStart - 1] : " ";
      if (/[\p{L}\d/=@]/.test(prevChar)) continue;
      // narrative form "Stiegler (2021)": author before an open paren
      let scanFrom = yearStart;
      let wrapEnd = yearEnd;
      if (text[yearStart - 1] === "(") {
        scanFrom = yearStart - 1;
        if (text[yearEnd] === ")") wrapEnd = yearEnd + 1;
      }
      // scan back word-wise over a name list: capitalized names, initials,
      // particles (and/et/al/de/van/...), separators — stops at prose words
      // like "also"/"see", so "See also Smith 2020" only considers "Smith"
      // a name word: optional leading open-paren/quote, capitalized name,
      // optional trailing comma — anything else (e.g. 'Evolution”') stops
      // the scan so we don't swallow the previous sentence
      const NAMEISH = /^(?:[(\["'“‘]*[A-ZÀ-Þ][\p{L}'’.\-]*[,;)]?|[(\["'“‘]*[A-ZÀ-Þ]\.|[,;&]|and|And|et|Et|al\.?|Al\.?|de|van|von|der|den|di|du|la|le)$/u;
      const before = text.slice(0, scanFrom);
      const words = before.match(/\S+\s*/g) || [];
      let pos = before.length, wrapStart = scanFrom, firstTok = null;
      for (let k = words.length - 1; k >= 0; k--) {
        const w = words[k].trim();
        if (!w) continue;
        if (!NAMEISH.test(w)) break;
        wrapStart = pos - words[k].length;
        pos = wrapStart;
        if (scanFrom - wrapStart > 80) break;
      }
      while (/^[(\["'“‘]$/.test(text[wrapStart] || "")) wrapStart++;
      let phrase = text.slice(wrapStart, scanFrom);
      const lead = phrase.match(/^(?:(?:and|et|al\.?|[,;&])\s*)+/i);
      if (lead) { wrapStart += lead[0].length; phrase = text.slice(wrapStart, scanFrom); }
      if (phrase.trim()) {
        firstTok = phrase.trim().split(/[\s,;&]+/u)[0] || "";
        lastAuthorStart = wrapStart;
        lastFamily = firstTok;
        lastPhrase = phrase;
      } else if (lastAuthorStart >= 0 && yearStart - lastAuthorStart < 90) {
        // "(2019a, 2019b)": link just this year, reusing the previous family
        wrapStart = yearStart;
        firstTok = lastFamily;
      } else continue;
      const phraseForResolve = wrapStart === yearStart ? lastPhrase : text.slice(wrapStart, scanFrom);
      const r = resolve(phraseForResolve || firstTok, year, letter);
      if (r) {
        const mark = r.ambiguous ? MARK : "";
        edits.push([base + wrapStart, base + wrapEnd,
          `${mark}<a href="#${r.id}">${text.slice(wrapStart, wrapEnd)}</a>`]);
        consumed.push([wrapStart, wrapEnd]);
        stats.links++;
      } else {
        // unfound citation: mark it if clearly citation-like — letter
        // suffix, parenthesized year, or multi-author phrase (avoids
        // flagging prose like "In 2020, ...")
        const parenthesized = text[yearStart - 1] === "(" || text[yearEnd] === ")";
        const multiAuthor = /[\s,;&]|\b(and|et|al)\b/i.test(text.slice(wrapStart, scanFrom).trim());
        if ((letter || parenthesized || multiAuthor) && prevTag !== MARK) {
          edits.push([base + wrapStart, base + wrapStart, MARK]);
          consumed.push([wrapStart, wrapEnd]);
          stats.unfound++;
        }
      }
    }
    prevTag = t.tag || prevTag;
  }
  edits.sort((a, b) => b[0] - a[0]);
  for (const [a, b, r] of edits) src = src.slice(0, a) + r + src.slice(b);

  return { src, stats };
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

let files = 0, tot = { ids: 0, dois: 0, links: 0, unfound: 0 };
for (const f of walk(target)) {
  const { src, stats } = processFile(f);
  if (stats.ids || stats.dois || stats.links || stats.unfound || stats.skipped.length) {
    files++;
    tot.ids += stats.ids; tot.dois += stats.dois; tot.links += stats.links; tot.unfound += stats.unfound;
    console.log(`${dry ? "[dry] " : ""}${f}: +${stats.ids} id, +${stats.dois} doi, +${stats.links} link, ${stats.unfound} unfound` +
      (stats.skipped.length ? `, skipped: ${stats.skipped.slice(0, 3).join("; ")}` : ""));
    if (!dry && (stats.ids || stats.dois || stats.links || stats.unfound)) {
      const orig = fs.readFileSync(f, "utf8");
      if (orig !== src) fs.writeFileSync(f, src);
    }
  }
}
console.log(`${dry ? "[dry] would update" : "updated"} ${files} file(s): ${tot.ids} ids, ${tot.dois} dois, ${tot.links} links, ${tot.unfound} unfound-marked under ${target}`);
