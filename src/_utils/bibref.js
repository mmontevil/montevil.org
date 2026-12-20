// bibref.js — bib entry key → { title, url } for reference links.
// The publication folder slug IS the bib key, so the URL is the folder path;
// the title comes from _cache/bibM.json. Used by the `refpub` filter (njk
// templates) and by the [[ref:KEY]] marker preprocessing for src/tags/*.md.
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");

function build() {
  const map = new Map();
  try {
    const arr = JSON.parse(fs.readFileSync(path.join(root, "_cache/bibM.json"), "utf8"));
    for (const e of Array.isArray(arr) ? arr : Object.values(arr)) map.set(e.id, { title: e.title || e.id, url: null });
  } catch {}
  const pubDir = path.join(root, "src/publications");
  const walk = (p) => {
    for (const e of fs.readdirSync(p, { withFileTypes: true })) {
      const q = path.join(p, e.name);
      if (e.isDirectory()) walk(q);
      else if (/index\.(njk|md)$/.test(e.name)) {
        const rel = path.relative(path.join(root, "src"), q).replace(/\/index\.(njk|md)$/, "");
        const key = rel.split("/").pop();
        // a key can exist in several types (e.g. an article and its varia software
        // page): keep the canonical publication, articles first
        const rank = ["articles", "chapters", "books", "varia"].indexOf(rel.split("/")[1]);
        const entry = map.get(key);
        if (!entry) map.set(key, { title: key, url: "/" + rel + "/", rank });
        else if (rank > -1 && rank < (entry.rank ?? 99)) { entry.url = "/" + rel + "/"; entry.rank = rank; }
      }
    }
  };
  try { walk(pubDir); } catch {}
  return map;
}

const cache = build();

export const bibref = (key) => cache.get(key) || null;

// markdown link for a bib key: [title](/publications/.../key/)
export const refpubMd = (key) => {
  const e = bibref(key);
  if (!e || !e.url) return key;
  return `[${e.title}](${e.url})`;
};

// replace [[ref:KEY]] markers in a markdown body
export const refpubMarkers = (text) =>
  String(text).replace(/\[\[ref:([^\]]+)\]\]/g, (_, key) => refpubMd(key.trim()));
