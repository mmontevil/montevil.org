#!/usr/bin/env node
// wayback-apply.mjs — replace dead website links with their Wayback snapshot
// (from _sanitation/wayback.json), in one target at a time. Dry run by default.
//   node _scripts/wayback-apply.mjs <bibconf|src> [--apply]
// bibconf: BIB/bibconf.bib, originals kept as "% deadlink ..." comments above
//          the entry.
// src:     src/**/*.njk|md, href/src attributes and markdown [t](url) links;
//          originals kept as <!-- deadlink: ... --> comments after front matter
//          and in _sanitation/src-deadlinks-report.json. Links without a snapshot
//          are left untouched.
import fs from "fs";
import path from "path";

const target = process.argv[2];
const apply = process.argv.includes("--apply");
if (!["bibconf", "src"].includes(target)) {
  console.error("usage: wayback-apply.mjs <bibconf|src> [--apply]");
  process.exit(1);
}
const dead = JSON.parse(fs.readFileSync("_sanitation/dead-links.json", "utf8"));
const w = JSON.parse(fs.readFileSync("_sanitation/wayback.json", "utf8"));
const snap = new Map(w.filter((x) => x.snapshotUrl).map((x) => [x.u, x]));
const deadSet = new Set(dead.map((d) => d.u).filter((u) => !u.includes("doi.org") && new URL(u).pathname !== "/"));
const escRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const report = [];

if (target === "bibconf") {
  const bibPath = "BIB/bibconf.bib";
  const src = fs.readFileSync(bibPath, "utf8");
  const parts = src.split(/^(?=@)/m);
  const out = parts.map((part) => {
    if (!part.startsWith("@")) return part;
    const comments = [];
    let p = part;
    for (const [u, w2] of snap) {
      if (!deadSet.has(u) || !p.includes(u)) continue;
      const re = new RegExp(`(url\\s*=\\s*[{"])${escRe(u)}([}"])`, "gi");
      if (re.test(p)) {
        p = p.replace(re, `$1${w2.snapshotUrl}$2`);
        comments.push(`% deadlink ${u} (${w2.s}) -> wayback ${w2.timestamp}`);
        report.push({ u, to: w2.snapshotUrl });
      }
    }
    return comments.length ? comments.join("\n") + "\n" + p : p;
  });
  const result = out.join("");
  console.log(`bibconf: ${report.length} replacements ${apply ? "WRITTEN" : "(dry run — use --apply)"}`);
  if (apply && result !== src) fs.writeFileSync(bibPath, result);
} else {
  function* walk(p) {
    const st = fs.statSync(p);
    if (st.isDirectory()) for (const e of fs.readdirSync(p, { withFileTypes: true })) {
      const q = path.join(p, e.name);
      if (e.isDirectory()) { if (!e.name.startsWith("_") && e.name !== "assets") yield* walk(q); }
      else if (/\.(njk|md)$/.test(e.name)) yield q;
    } else if (/\.(njk|md)$/.test(p)) yield p;
  }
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
      s = s.replace(new RegExp(`\\[([^\\]]*)\\]\\(${escRe(u)}\\)`, "g"), `[$1](${w2.snapshotUrl})`);
      if (!comments.some((c) => c.includes(u))) comments.push(`<!-- deadlink: ${u} (${w2.s}) -> wayback ${w2.timestamp} -->`);
      report.push({ file, u, action: "wayback", to: w2.snapshotUrl });
    }
    if (s !== orig) {
      const fm = s.startsWith("---") ? s.match(/^---\n[\s\S]*?\n---\n?/) : null;
      s = fm ? fm[0] + comments.join("\n") + "\n" + s.slice(fm[0].length) : comments.join("\n") + "\n" + s;
      changed++;
      if (apply) fs.writeFileSync(file, s);
    }
  }
  fs.writeFileSync("_sanitation/src-deadlinks-report.json", JSON.stringify(report, null, 1));
  console.log(`src: ${report.filter((r) => r.action === "wayback").length} replacements, ${report.filter((r) => r.action.startsWith("kept")).length} kept, ${changed} files ${apply ? "WRITTEN" : "(dry run — use --apply)"}`);
}
