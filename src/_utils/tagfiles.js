// tagfiles.js — single reader for src/tags/*.md. Both consumers of tag file
// content go through here:
//   - src/_data/tagLabels.js builds the { slug: { en, fr } } label map
//   - src/_11ty/collections/tags.js attaches description / descriptionFr
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "tags");

// → { "<slug>": { label, labelFr, body, bodyFr } } (missing twins absent)
export const readTagFiles = () => {
  const out = {};
  for (const f of fs.readdirSync(dir)) {
    if (!/\.md$/.test(f)) continue;
    const base = f.replace(/\.md$/, "");
    const isFr = base.endsWith("-fr");
    const slug = isFr ? base.slice(0, -3) : base;
    const s = fs.readFileSync(path.join(dir, f), "utf8");
    const m = s.match(/^---\n([\s\S]*?)\n---\n?([\s\S]*)$/);
    const fm = m ? m[1] : "";
    const body = m ? m[2] : s;
    const lm = fm.match(/^label:\s*["']?(.+?)["']?\s*$/m);
    const entry = (out[slug] = out[slug] || {});
    if (lm) entry[isFr ? "labelFr" : "label"] = lm[1];
    entry[isFr ? "bodyFr" : "body"] = body;
  }
  return out;
};
