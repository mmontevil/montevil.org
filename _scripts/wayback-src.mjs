#!/usr/bin/env node
// wayback-src.mjs — replace dead website links hardcoded in src/**/*.njk|md
// with their Wayback snapshot. Originals are preserved as an HTML comment
// (<!-- deadlink: ... -->) above the first changed line and in
// _cache/src-deadlinks-report.json. Links without a snapshot are left as-is.
//   node _scripts/wayback-src.mjs           dry run
//   node _scripts/wayback-src.mjs --apply   writes files
import fs from "fs";
import path from "path";

const apply = process.argv.includes("--apply");
const dead = JSON.parse(fs.readFileSync("_cache/dead-links.json", "utf8"));
const w = JSON.parse(fs.readFileSync("_cache/wayback.json", "utf8"));
const snap = new Map(w.filter((x) => x.snapshotUrl).map((x) => [x.u, x]));
const deadSet = new Set(dead.map((d) => d.u).filter((u) => !u.includes("doi.org") && new URL(u).pathname !== "/"));

function* walk(p) {
  const st = fs.statSync(p);
  if (st.isDirectory()) for (const e of fs.readdirSync(p, { withFileTypes: true })) {
    const q = path.join(p, e.name);
    if (e.isDirectory()) { if (!e.name.startsWith("_") && e.name !== "assets") yield* walk(q); }
    else if (/\.(njk|md)$/.test(e.name)) yield q;
  } else if (/\.(njk|md)$/.test(p)) yield p;
}

const report = [];
let changed = 0;
for (const file of walk("src")) {
  let s = fs.readFileSync(file, "utf8");
  const orig = s;
  const comments = [];
  for (const u of deadSet) {
    if (!s.includes(u)) continue;
    const w2 = snap.get(u);
    if (!w2) { report.push({ file, u, action: "kept (no snapshot)" }); continue; }
    for (const q of ['"', "'"]) {
      s = s.split(`href=${q}${u}${q}`).join(`href=${q}${w2.snapshotUrl}${q}`);
      s = s.split(`src=${q}${u}${q}`).join(`src=${q}${w2.snapshotUrl}${q}`);
    }
    const re = new RegExp(`\\[([^\\]]*)\\]\\(${u.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\)`, "g");
    s = s.replace(re, `[$1](${w2.snapshotUrl})`);
    if (s.includes(w2.snapshotUrl) && !comments.some((c) => c.includes(u)))
      comments.push(`<!-- deadlink: ${u} (${w2.s}) -> wayback ${w2.timestamp} -->`);
    report.push({ file, u, action: "wayback", to: w2.snapshotUrl });
  }
  if (s !== orig) {
    // insert comments after frontmatter (if any) so parsing is unaffected
    const fm = s.startsWith("---") ? s.match(/^---\n[\s\S]*?\n---\n?/) : null;
    s = fm ? fm[0] + comments.join("\n") + "\n" + s.slice(fm[0].length) : comments.join("\n") + "\n" + s;
    changed++;
    if (apply) fs.writeFileSync(file, s);
  }
}
fs.writeFileSync("_cache/src-deadlinks-report.json", JSON.stringify(report, null, 1));
const replaced = report.filter((r) => r.action === "wayback").length;
const kept = report.filter((r) => r.action.startsWith("kept")).length;
console.log(`${replaced} dead links -> wayback, ${kept} kept (no snapshot), ${changed} files ${apply ? "WRITTEN" : "(dry run — use --apply)"}`);
console.log("report: _cache/src-deadlinks-report.json");
