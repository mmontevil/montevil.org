#!/usr/bin/env node
// wayback-recheck.mjs — re-check dead links that had NO snapshot in
// _cache/wayback.json, using the CDX API (any 200 snapshot, any protocol).
// Media files (.mp3/.mp4/...) and doi.org are skipped.
//   node _scripts/wayback-recheck.mjs
// Updates _cache/wayback.json in place (adds snapshotUrl where found).
import fs from "fs";

const w = JSON.parse(fs.readFileSync("_cache/wayback.json", "utf8"));
const todo = w.filter((x) => !x.snapshotUrl && !/\.(mp3|mp4|m4a|ogg|wav|mov|avi)(\?|$)/i.test(x.u) && !x.u.includes("doi.org"));
console.log("rechecking", todo.length, "no-snapshot links (media excluded)");
const found = [];
let i = 0;
const CONC = 6;
const t0 = Date.now();
await Promise.all(Array.from({ length: CONC }, async () => {
  while (i < todo.length) {
    const x = todo[i++];
    for (const variant of [x.u, x.u.replace(/^https?:\/\//, "")]) {
      try {
        const r = await fetch(`https://web.archive.org/cdx/search/cdx?url=${encodeURIComponent(variant)}&output=json&limit=5&filter=statuscode:200&from=2005`);
        const j = await r.json();
        if (Array.isArray(j) && j.length > 1) {
          const row = j[j.length - 1]; // [urlkey, timestamp, original, mimetype, statuscode, ...]
          x.snapshotUrl = `https://web.archive.org/web/${row[1]}/${row[2]}`;
          x.timestamp = row[1];
          x.status = "200";
          found.push(x);
          break;
        }
      } catch {}
    }
    if (found.length % 10 === 0) console.log(`${found.length} found so far (${((Date.now() - t0) / 1000).toFixed(0)}s)`);
    await new Promise((r) => setTimeout(r, 150));
  }
}));
fs.writeFileSync("_cache/wayback.json", JSON.stringify(w, null, 1));
console.log(`done: ${found.length} additional snapshots found -> _cache/wayback.json updated`);
for (const x of found) console.log(`  ${x.timestamp}  ${x.u.slice(0, 90)}`);
