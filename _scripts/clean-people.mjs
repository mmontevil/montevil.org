#!/usr/bin/env node
// clean-people.mjs — remove dead account fields from _cache/people.json:
// a gsid whose scholar profile is dead, or a url that is dead, is deleted.
// Removed values are logged to _sanitation/people-removed.json (and git history).
//   node _scripts/clean-people.mjs           dry run
//   node _scripts/clean-people.mjs --apply   writes _cache/people.json
import fs from "fs";

const apply = process.argv.includes("--apply");
const files = ["_cache/people.json", "src/_data/people.json"];

// scholar2.json: cited-by author ids — blank dead gsids (keeps authors/authorsid aligned)
{
  const f = "_cache/scholar2.json";
  const data = JSON.parse(fs.readFileSync(f, "utf8"));
  const dead = new Set(JSON.parse(fs.readFileSync("_sanitation/dead-links.json", "utf8")).map((d) => d.u));
  let m = 0;
  for (const e of Object.values(data)) {
    for (const c of e.citing || []) {
      if (!Array.isArray(c.authorsid)) continue;
      for (let i = 0; i < c.authorsid.length; i++) {
        if (c.authorsid[i] && dead.has("https://scholar.google.fr/citations?user=" + c.authorsid[i])) {
          console.log("scholar2 " + (e.title || "?").slice(0, 40) + ": dead gsid " + c.authorsid[i] + " blanked");
          c.authorsid[i] = ""; m++;
        }
      }
    }
  }
  if (apply && m) { fs.writeFileSync(f, JSON.stringify(data, null, 2)); console.log("APPLIED -> " + f + " (" + m + " gsids blanked)"); }
  else console.log(f + ": " + m + " dead gsids" + (apply ? "" : " (dry)"));
}
for (const f of files) {
const people = JSON.parse(fs.readFileSync(f, "utf8"));
const dead = new Set(JSON.parse(fs.readFileSync("_sanitation/dead-links.json", "utf8")).map((d) => d.u));

const removed = [];
let n = 0;
for (const [k, v] of Object.entries(people)) {
  if (v.gsid && dead.has("https://scholar.google.fr/citations?user=" + v.gsid)) {
    removed.push({ key: k, field: "gsid", value: v.gsid });
    console.log(`${k}: gsid ${v.gsid} (dead scholar profile) removed`);
    delete v.gsid; n++;
  }
  for (const fk of ["url", "site"]) {
  if (typeof v[fk] === "string" && dead.has(v[fk])) {
    removed.push({ key: k, field: fk, value: v[fk] });
    console.log(`${k}: ${fk} ${v[fk].slice(0, 90)} removed`);
    delete v[fk]; n++;
  }
  }
}
fs.writeFileSync("_sanitation/people-removed.json", JSON.stringify(removed, null, 2));
console.log(`\n${n} dead fields removed (${removed.length} logged to _sanitation/people-removed.json)`);
if (apply && n) { fs.writeFileSync(f, JSON.stringify(people, null, 2)); console.log("APPLIED -> " + f); }
}
if (!apply) console.log("(dry run — use --apply to write)");
