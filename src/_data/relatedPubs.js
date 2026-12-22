// Internal citation graph of the publications: which bibitems each
// publication cites in its text (the References section itself is excluded,
// and footnote anchors are filtered out by only keeping known bibitem ids).
// Related publications = bibliographic coupling, weighted by reference rarity
// (idf), so ubiquitous textbooks count less than distinctive sources.
// Keyed by publication slug (= bib id = page.fileSlug); value: top 5
// [{ slug, score }], best first.
import fs from "fs";
import path from "path";

const PUB_DIR = "src/publications";

function* walk(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) yield* walk(p);
    else if (/index\.(njk|md)$/.test(e.name)) yield p;
  }
}

// bib titles for the related list (same lookup as eleventyComputed bibentry)
const bibM = new Map();
try {
  const arr = JSON.parse(fs.readFileSync("_cache/bibM.json", "utf8"));
  for (const e of Array.isArray(arr) ? arr : Object.values(arr)) bibM.set(e.id, e);
} catch {}

const sources = new Map(); // slug -> { source, path }
const bibIds = new Set(); // every bibitem id on the site
for (const f of walk(PUB_DIR)) {
  const s = fs.readFileSync(f, "utf8");
  const slug = f
    .replace(/^src\/publications\/[^/]+\//, "")
    .replace(/\/index\.(njk|md)$/, "");
  // same permalink as publications.json: filePathStem | vurl(locale)
  const path = f.replace(/^src/, "").replace(/\/index\.(njk|md)$/, "/");
  sources.set(slug, { source: s, path });
  // quote-agnostic: LaTeX output uses single quotes (<li class='bibitem' id="bib1">)
  for (const m of s.matchAll(/id=["']([^"']+)["'][^>]*class=["']bibitem["']/g)) bibIds.add(m[1]);
  for (const m of s.matchAll(/class=["']bibitem["'][^>]*id=["']([^"']+)["']/g)) bibIds.add(m[1]);
}

// Reference identity = DOI when present (same external work, even with
// different local bibitem ids), else the local bibitem id.
const refKey = (id, body) => {
  const d = body.match(/doi\.org\/([^\s"<>]+)/i);
  return d ? "doi:" + d[1].toLowerCase().replace(/^https?:\/\//, "") : "id:" + id;
};

const refs = new Map(); // slug -> Set of reference keys from its bibliography
for (const [slug, { source: s }] of sources) {
  // everything after the References/Bibliographie heading is the biblio
  // (handles both <h2 id="references"> and LaTeX-style <h2 id='x1-40004'>4 References</h2>)
  const m = s.match(/<h2[^>]*>[^<]*(references|bibliographie|bibliography)[^<]*<\/h2>|<ol class=["']thebibliography["']/i);
  const biblio = m ? s.slice(m.index + m[0].length) : s;
  const set = new Set();
  for (const mm of biblio.matchAll(/<li\b([^>]*)>([\s\S]*?)<\/li>/g)) {
    if (!/class=["']bibitem["']/.test(mm[1])) continue;
    const id = (mm[1].match(/id=["']([^"']+)["']/) || [])[1];
    if (id) set.add(refKey(id, mm[2]));
  }
  refs.set(slug, set);
}

const N = refs.size;
const df = new Map();
for (const set of refs.values())
  for (const id of set) df.set(id, (df.get(id) || 0) + 1);
const idf = (id) => Math.log(1 + N / (1 + (df.get(id) || 0)));

const dateOf = (e) => e?.issued?.["date-parts"]?.[0]?.[0] || 0;

// CSS class used for the colored type label in meta (see components/_meta.scss)
const TYPE_CLASS = {
  articles: "publink2",
  chapters: "publinkchap2",
  books: "publinkBook2",
  varia: "publinkSoftware2",
};

const related = {};
for (const [a, ra] of refs) {
  const scores = [];
  for (const [b, rb] of refs) {
    if (a === b) continue;
    let score = 0;
    for (const id of ra) if (rb.has(id)) score += idf(id);
    if (score > 0) {
      const bib = bibM.get(b) || null;
      const path = sources.get(b).path;
      scores.push({
        slug: b,
        path,
        title: bib?.title || b,
        year: dateOf(bib) || "",
        type: path.split("/")[2] || "", // /publications/<type>/<slug>/
        typeClass: TYPE_CLASS[path.split("/")[2]] || "publink2",
        score: Math.round(score * 100) / 100,
      });
    }
  }
  // most recent first (fall back to coupling score for undated entries)
  scores.sort(
    (x, y) => dateOf(y.bib) - dateOf(x.bib) || y.score - x.score,
  );
  related[a] = scores.slice(0, 5);
}

export default related;
