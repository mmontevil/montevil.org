#!/usr/bin/env node
// tags-review-md.mjs — render _sanitation/tags-review.json as a readable review
// document: final vocabulary up top, then per page current vs proposed with
// explicit remove/add lines. Writes _sanitation/tags-review.md.
import fs from "fs";
import path from "path";

const rev = JSON.parse(fs.readFileSync("_sanitation/tags-review.json", "utf8"));
const V = rev.vocab;
function walk(p, acc) {
  for (const e of fs.readdirSync(p, { withFileTypes: true })) {
    const q = path.join(p, e.name);
    if (e.isDirectory()) { if (!e.name.startsWith("_") && e.name !== "assets") walk(q, acc); }
    else if (/\.(njk|md)$/.test(e.name)) acc.push(q);
  }
  return acc;
}
const cur = {};
for (const f of walk("src", [])) {
  const s = fs.readFileSync(f, "utf8");
  const m = s.match(/^---\n([\s\S]*?)\n---/);
  if (!m) { cur[f] = []; continue; }
  const tb = m[1].match(/^tags:\s*\n((?:\s*-\s*.*\n?)*)/m);
  cur[f] = tb ? tb[1].split("\n").map(l => l.replace(/^\s*-\s*/, "").replace(/^["']|["']$/g, "").trim()).filter(Boolean) : [];
}
const prop = new Map(rev.pages.map(p => [p.file, p.tags]));
const df = {};
for (const [, t] of prop) for (const tag of t) df[tag] = (df[tag] || 0) + 1;
const vocab = Object.entries(df).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
const allFiles = walk("src", []).filter(f => (cur[f] || []).length || prop.has(f));
let out = "# Tag review — generated from _sanitation/tags-review.json\n\n";
out += `## Final vocabulary (${vocab.length} tags; number = pages using it after applying)\n\n`;
out += vocab.map(([t, d]) => `- \`${t}\` — ${d}`).join("\n") + "\n\n";
out += "## Vocabulary changes applied\n\n";
out += "- case fixes: " + V.caseCanonical.map(([a, b]) => `\`${a}\` → \`${b}\``).join(", ") + "\n";
out += "- merges: " + V.merges.map(([a, b]) => `\`${a}\` → \`${b}\``).join(", ") + "\n";
out += "- dropped: " + (V.drop.map(t => `\`${t}\``).join(", ") || "none") + "\n";
out += "- at/over df 20 (too-generic threshold; kept for now): " + Object.entries(df).filter(([, d]) => d >= 20).map(([t, d]) => `\`${t}\` (${d})`).join(", ") + "\n\n";
out += `## Pages (${allFiles.length} scanned)\n\n`;
let nch = 0;
for (const f of allFiles.sort()) {
  const c = cur[f] || [], p = prop.get(f) || c;
  const rm = c.filter(t => !p.includes(t)), ad = p.filter(t => !c.includes(t));
  if (!rm.length && !ad.length) continue;
  nch++;
  out += "### `" + f.replace("src/", "") + "`\n";
  out += "- current: " + (c.map(t => `\`${t}\``).join(", ") || "(none)") + "\n";
  out += "- proposed: " + (p.map(t => `\`${t}\``).join(", ") || "(none)") + "\n";
  if (rm.length) out += "- **remove**: " + rm.map(t => `\`${t}\``).join(", ") + "\n";
  if (ad.length) out += "- **add**: " + ad.map(t => `\`${t}\``).join(", ") + "\n";
  out += "\n";
}
out += `\n— ${nch} pages with changes —\n`;
fs.writeFileSync("_sanitation/tags-review.md", out);
console.log(`_sanitation/tags-review.md: ${vocab.length} vocab tags, ${allFiles.length} pages scanned, ${nch} with changes`);
