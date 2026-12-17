#!/usr/bin/env node
// wayback-people.mjs — replace dead personal-page urls in _cache/people.json
// with their Wayback snapshot. The original url is preserved in a "deadlink"
// field, so no data is lost.
//   node _scripts/wayback-people.mjs           dry run
//   node _scripts/wayback-people.mjs --apply   writes _cache/people.json
import fs from "fs";

const apply = process.argv.includes("--apply");
const f = "_cache/people.json";
const people = JSON.parse(fs.readFileSync(f, "utf8"));
const w = JSON.parse(fs.readFileSync("_cache/wayback.json", "utf8"));
const snap = new Map(w.filter((x) => x.snapshotUrl).map((x) => [x.u, x]));
const dead = new Set(JSON.parse(fs.readFileSync("_cache/dead-links.json", "utf8")).map((d) => d.u));

let n = 0;
for (const [k, v] of Object.entries(people)) {
  if (typeof v.url === "string" && dead.has(v.url)) {
    if (snap.has(v.url)) {
      console.log(`${k}: ${v.url.slice(0, 80)}\n    -> ${snap.get(v.url).snapshotUrl.slice(0, 110)}`);
      v.deadlink = v.url; // preserve original
      v.url = snap.get(v.url).snapshotUrl;
      n++;
    } else {
      console.log(`${k}: NO SNAPSHOT, kept: ${v.url.slice(0, 90)}`);
    }
  }
}
console.log(`\n${n} urls replaced with wayback snapshots`);
if (apply && n) {
  fs.writeFileSync(f, JSON.stringify(people, null, 2));
  console.log("APPLIED -> " + f);
} else if (!apply) console.log("(dry run — use --apply to write)");
