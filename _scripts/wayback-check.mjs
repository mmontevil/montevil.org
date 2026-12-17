#!/usr/bin/env node
// wayback-check.mjs — for each dead link in _cache/dead-links.json, ask the
// Wayback Machine availability API for the closest snapshot.
//   node _scripts/wayback-check.mjs
// Writes _cache/wayback.json: [{u, s, snapshot|null, snapshotUrl|null}]
import fs from "fs";

const dead = JSON.parse(fs.readFileSync("_cache/dead-links.json", "utf8"));
const links = dead.filter((d) => !d.u.includes("doi.org")); // websites only, dois handled separately
const out = [];
let i = 0;
const CONC = 6;
const t0 = Date.now();
await Promise.all(Array.from({ length: CONC }, async () => {
  while (i < links.length) {
    const d = links[i++];
    let snapshot = null;
    try {
      const r = await fetch(`https://archive.org/wayback/available?url=${encodeURIComponent(d.u)}`);
      const j = await r.json();
      snapshot = j.archived_snapshots?.closest || null;
    } catch (e) { snapshot = null; }
    out.push({ u: d.u, s: d.s, status: snapshot?.status, timestamp: snapshot?.timestamp, snapshotUrl: snapshot?.url || null });
    if (out.length % 20 === 0) console.log(`${out.length}/${links.length} (${((Date.now() - t0) / 1000).toFixed(0)}s)`);
    await new Promise((r) => setTimeout(r, 120));
  }
}));
fs.writeFileSync("_cache/wayback.json", JSON.stringify(out, null, 1));
const ok = out.filter((x) => x.snapshotUrl);
console.log(`done: ${out.length} checked, ${ok.length} have wayback snapshots -> _cache/wayback.json`);
for (const x of ok) console.log(`  ${x.timestamp}  ${x.u}\n    -> ${x.snapshotUrl}`);
