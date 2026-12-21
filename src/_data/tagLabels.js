// tagLabels.js — single source of tag translations, read from src/tags/.
// Each tag has src/tags/<slug>.md (English) and optionally src/tags/<slug>-fr.md
// (French); the frontmatter `label:` of each file gives the display name.
// Output: { "<slug>": { en: "...", fr: "..." } } — fr falls back to en when
// the twin is absent. Look up with slugify(tag).
import { readTagFiles } from "../_utils/tagfiles.js";

const labels = {};
for (const [slug, e] of Object.entries(readTagFiles())) {
  labels[slug] = {};
  if (e.label) labels[slug].en = e.label;
  if (e.labelFr) labels[slug].fr = e.labelFr;
}

export default labels;
