#!/usr/bin/env node
// wayback-check.mjs — check dead website links against the Wayback Machine.
//   node _scripts/wayback-check.mjs           availability API, all dead links
//   node _scripts/wayback-check.mjs --cdx     CDX API, only links with no
//                                             snapshot yet (more thorough)
// Writes _sanitation/wayback.json: [{u, s, status, timestamp, snapshotUrl|null}]
// Media files (.mp3/.mp4/…) and doi.org links are skipped.
import fs from "fs";

const cdx = process.argv.includes("--cdx");
const dead = JSON.parse(fs.readFileSync("_sanitation/dead-links.json", "utf8"));
const prev = cdx ? new Map(JSON.parse(fs.readFileSync("_sanitation/wayback.json", "utf8")).map((x) => [x.u, x])) : new Map();
let links = dead.filter((d) => !d.u.includes("doi.org") && !/\.(mp3|mp4|m4a|ogg|wav|mov|avi)(\?|$)/i.test(d.u));
if (cdx) links = links.filter((d) => !prev.get(d.u)?.snapshotUrl);

const out = [];
let i = 0;
const CONC = 6;
const t0 = Date.now();
await Promise.all(Array.from({ length: CONC }, async () => {
  while (i < links.length) {
    const d = links[i++];
    let snapshot = null;
    if (cdx) {
      for (const variant of [d.u, d.u.replace(/^https?:\/\//, "")]) {
        try {
          const r = await fetch(`https://web.archive.org/cdx/search/cdx?url=${encodeURIComponent(variant)}&output=json&limit=5&filter=statuscode:200&from=2005`);
          const j = await r.json();
          if (Array.isArray(j) && j.length > 1) {
            const row = j[j.length - 1];
            snapshot = { status: "200", timestamp: row[1], url: `https://web.archive.org/web/${row[1]}/${row[2]}` };
            break;
          }
        } catch {}
      }
    } else {
      try {
        const r = await fetch(`https://archive.org/wayback/available?url=${encodeURIComponent(d.u)}`);
        snapshot = (await r.json()).archived_snapshots?.closest || null;
      } catch {}
    }
    out.push({ u: d.u, s: d.s, status: snapshot?.status, timestamp: snapshot?.timestamp, snapshotUrl: snapshot?.url || null });
    if (out.length % 20 === 0) console.log(`${out.length}/${links.length} (${((Date.now() - t0) / 1000).toFixed(0)}s)`);
    await new Promise((r) => setTimeout(r, 120));
  }
}));
// merge with previous results when in --cdx mode
const merged = cdx ? [...prev.values()].map((x) => out.find((y) => y.u === x.u) || x) : out;
fs.writeFileSync("_sanitation/wayback.json", JSON.stringify(merged, null, 1));
const ok = merged.filter((x) => x.snapshotUrl);
console.log(`${cdx ? "cdx recheck" : "check"}: ${out.length} queried, ${ok.length}/${merged.length} total have snapshots -> _sanitation/wayback.json`);
