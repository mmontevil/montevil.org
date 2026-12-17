#!/usr/bin/env node
// clean-people.mjs — remove dead account fields from _cache/people.json:
// a gsid whose scholar profile is dead, or a url that is dead, is deleted.
// Removed values are logged to _cache/people-removed.json (and git history).
//   node _scripts/clean-people.mjs           dry run
//   node _scripts/clean-people.mjs --apply   writes _cache/people.json
import fs from "fs";

const apply = process.argv.includes("--apply");
const f = "_cache/people.json";
const people = JSON.parse(fs.readFileSync(f, "utf8"));
const dead = new Set(JSON.parse(fs.readFileSync("_cache/dead-links.json", "utf8")).map((d) => d.u));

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
fs.writeFileSync("_cache/people-removed.json", JSON.stringify(removed, null, 2));
console.log(`\n${n} dead fields removed (${removed.length} logged to _cache/people-removed.json)`);
if (apply && n) {
  fs.writeFileSync(f, JSON.stringify(people, null, 2));
  console.log("APPLIED -> " + f);
} else if (!apply) console.log("(dry run — use --apply to write)");
