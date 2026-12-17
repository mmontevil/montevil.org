#!/usr/bin/env node
// unlink-dead.mjs — remove dead external links found by the link checker.
//   node _scripts/unlink-dead.mjs           -> dry run, report only
//   node _scripts/unlink-dead.mjs --apply   -> actually modify files
// Reads _cache/dead-links.json ([{u, s, pages}]) and:
//  - in _cache/bibconf*.json: drops entry fields whose value is a dead URL
//  - in _cache/people.json: clears dead url / dead scholar gsid
//  - in src/**/*.njk|md: removes href="..."/src="..." attributes pointing to dead URLs
//    (anchor text is kept). doi.org and montevil.org links are left untouched.
import fs from "fs";
import path from "path";

const dry = !process.argv.includes("--apply");
const dead = JSON.parse(fs.readFileSync("_cache/dead-links.json", "utf8"));
const skip = (u) => u.includes("doi.org") || u.includes("montevil.org") || new URL(u).pathname === "/";
const deadSet = new Set(dead.map((d) => d.u).filter((u) => !skip(u)));
const unesc = (s) => s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
const report = [];

const clean = (v) => typeof v === "string" && deadSet.has(unesc(v));

// --- bibconf json caches ---
for (const f of ["_cache/bibconf.json", "_cache/bibconf2.json"]) {
  const indent = f.endsWith("bibconf2.json") ? 4 : 2;
  if (!fs.existsSync(f)) continue;
  const data = JSON.parse(fs.readFileSync(f, "utf8"));
  const entries = Array.isArray(data) ? data : Object.values(data);
  let n = 0;
  for (const e of entries) {
    const fields = e.fields || e;
    for (const k of Object.keys(fields)) if (clean(fields[k])) { report.push(`${f}: ${e.entrykey || e.id || "?"} .${k} = ${fields[k].slice(0, 80)}`); delete fields[k]; n++; }
  }
  if (n && !dry) fs.writeFileSync(f, JSON.stringify(data, null, indent));
  console.log(`${f}: ${n} dead fields removed`);
}

// --- people.json ---
{
  const f = "_cache/people.json";
  const data = JSON.parse(fs.readFileSync(f, "utf8"));
  let n = 0;
  for (const [k, v] of Object.entries(data)) {
    if (v.url && clean(v.url)) { report.push(`${f}: ${k} url = ${v.url.slice(0, 80)}`); v.url = ""; n++; }
    if (v.gsid && dead.some((d) => !skip(d.u) && d.u.includes("user=" + v.gsid))) { report.push(`${f}: ${k} gsid = ${v.gsid}`); v.gsid = ""; n++; }
  }
  if (n && !dry) fs.writeFileSync(f, JSON.stringify(data, null, 2));
  console.log(`${f}: ${n} dead fields cleared`);
}

// --- src text files ---
function* walk(p) {
  const st = fs.statSync(p);
  if (st.isDirectory()) for (const e of fs.readdirSync(p, { withFileTypes: true })) {
    const q = path.join(p, e.name);
    if (e.isDirectory()) { if (!e.name.startsWith("_") && e.name !== "assets") yield* walk(q); }
    else if (/\.(njk|md)$/.test(e.name)) yield q;
  } else if (/\.(njk|md)$/.test(p)) yield p;
}
for (const file of walk("src")) {
  let s = fs.readFileSync(file, "utf8");
  const orig = s;
  for (const u of deadSet) {
    for (const q of ['"', "'"]) {
      s = s.split(` href=${q}${u}${q}`).join("").split(` src=${q}${u}${q}`).join("");
      const eu = u.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
      if (eu !== u) s = s.split(` href=${q}${eu}${q}`).join("").split(` src=${q}${eu}${q}`).join("");
    }
    // markdown inline link [text](url) -> text
    const re = new RegExp(`\\[([^\\]]*)\\]\\(${u.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\)`, "g");
    s = s.replace(re, "$1");
  }
  if (s !== orig) {
    report.push(`${file}: href/src removed`);
    if (!dry) fs.writeFileSync(file, s);
  }
}
fs.writeFileSync("_cache/unlink-report.json", JSON.stringify(report, null, 1));
console.log(`${report.length} changes ${dry ? "(dry) " : ""}reported -> _cache/unlink-report.json`);
