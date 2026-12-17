#!/usr/bin/env node
// wayback-bibconf.mjs — replace dead website URLs in BIB/bibconf.bib with their
// Wayback Machine snapshot (from _cache/wayback.json). Originals are preserved
// as % comment lines above the entry, so no data is lost.
//   node _scripts/wayback-bibconf.mjs           dry run, prints mapping
//   node _scripts/wayback-bibconf.mjs --apply     writes BIB/bibconf.bib
import fs from "fs";

const apply = process.argv.includes("--apply");
const bibPath = "BIB/bibconf.bib";
const wayback = JSON.parse(fs.readFileSync("_cache/wayback.json", "utf8"));
const snap = new Map(wayback.filter((x) => x.snapshotUrl).map((x) => [x.u, x]));

let src = fs.readFileSync(bibPath, "utf8");
// split into entries, keeping the @... start lines
const parts = src.split(/^(?=@)/m);
const report = [];
const out = parts.map((part) => {
  if (!part.startsWith("@")) return part;
  const comments = [];
  let p = part;
  for (const [u, w] of snap) {
    const re = new RegExp(`(url\\s*=\\s*[{"])${u.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}([}"])`, "gi");
    if (re.test(p)) {
      p = p.replace(re, `$1${w.snapshotUrl}$2`);
      comments.push(`% deadlink ${u} (${w.s}) -> wayback ${w.timestamp}`);
      report.push(`${u}\n    -> ${w.snapshotUrl}`);
    }
  }
  return comments.length ? comments.join("\n") + "\n" + p : p;
});
const result = out.join("");
console.log(`${report.length} dead urls would be replaced in ${bibPath}:\n`);
for (const r of report) console.log(r);
if (apply && result !== src) {
  fs.writeFileSync(bibPath, result);
  console.log("\nAPPLIED. Regenerate caches with: npm run bib");
} else if (!apply) {
  console.log("\n(dry run — use --apply to write)");
}
