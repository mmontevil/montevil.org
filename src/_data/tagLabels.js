// tagLabels.js — single source of tag translations, read from src/tags/.
// Each tag has src/tags/<slug>.md (English) and optionally src/tags/<slug>-fr.md
// (French); the frontmatter `label:` of each file gives the display name.
// Output: { "<slug>": { en: "...", fr: "..." } } — fr falls back to en when
// the twin is absent. Look up with slugify(tag).
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "tags");

const readLabel = (file) => {
  try {
    const s = fs.readFileSync(path.join(dir, file), "utf8");
    const m = s.match(/^---\n([\s\S]*?)\n---/);
    if (!m) return null;
    const lm = m[1].match(/^label:\s*["']?(.+?)["']?\s*$/m);
    return lm ? lm[1] : null;
  } catch {
    return null;
  }
};

const labels = {};
try {
  for (const f of fs.readdirSync(dir)) {
    if (!/\.md$/.test(f)) continue;
    const base = f.replace(/\.md$/, "");
    const fr = base.endsWith("-fr");
    const slug = fr ? base.slice(0, -3) : base;
    const label = readLabel(f);
    if (!label) continue;
    labels[slug] = labels[slug] || {};
    labels[slug][fr ? "fr" : "en"] = label;
  }
} catch {}

export default labels;
