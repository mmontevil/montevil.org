#!/usr/bin/env node
// check-ext-links.mjs — check every unique external URL in the built site.
//   node _scripts/check-ext-links.mjs [siteDir]   (default _site)
// Writes _sanitation/ext-results.json (url -> status) and _sanitation/dead-links.json
// (hard-dead: 404/410/ENOTFOUND/expired cert, excluding doi.org and
// montevil.org self-links), plus _sanitation/ext-pages.json (url -> pages).
import fs from "fs";
import path from "path";
import { execSync } from "child_process";

const site = process.argv[2] || "_site";
const out = execSync(`grep -rEo '(href|src)="https?://[^"]+"' ${site} --include='*.html' || true`, { encoding: "utf8", maxBuffer: 1 << 28 });
const pageMap = new Map();
for (const line of out.trim().split("\n")) {
  const idx = line.indexOf(":");
  if (idx < 0) continue;
  const file = line.slice(0, idx);
  const url = line.slice(idx + 1).replace(/^(href|src)="/, "").replace(/"$/, "");
  if (!pageMap.has(url)) pageMap.set(url, []);
  pageMap.get(url).push(file.replace(new RegExp(`^${site}/`), "").replace(/\.html$/, ""));
}
const links = [...pageMap.keys()];
console.log("unique external urls:", links.length);

const results = [];
let i = 0;
const CONC = 20;
const t0 = Date.now();
await Promise.all(Array.from({ length: CONC }, async () => {
  while (i < links.length) {
    const u = links[i++];
    let status = 0, err = "";
    for (let a = 0; a < 2 && status === 0; a++) {
      try {
        const c = new AbortController();
        const t = setTimeout(() => c.abort(), 8000);
        const r = await fetch(u, { signal: c.signal, redirect: "follow", headers: { "user-agent": "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/120 Safari/537.36" } });
        await r.arrayBuffer().catch(() => {});
        clearTimeout(t);
        status = r.status;
      } catch (e) { err = e.name === "AbortError" ? "timeout" : (e.cause?.code || e.message); status = 0; }
    }
    results.push({ u, status, err });
    if (results.length % 500 === 0) console.log(`${results.length}/${links.length} (${((Date.now() - t0) / 1000).toFixed(0)}s)`);
  }
}));
fs.writeFileSync("_sanitation/ext-results.json", JSON.stringify(results));
fs.writeFileSync("_sanitation/ext-pages.json", JSON.stringify([...pageMap]));
const hard = results.filter((r) => [404, 410].includes(r.status) || ["ENOTFOUND", "CERT_HAS_EXPIRED"].includes(r.err));
const dead = hard
  .filter((r) => !r.u.includes("doi.org") && !r.u.includes("montevil.org"))
  .map((r) => ({ u: r.u, s: r.status || r.err, pages: (pageMap.get(r.u) || []).slice(0, 6) }));
fs.writeFileSync("_sanitation/dead-links.json", JSON.stringify(dead, null, 1));
const byStatus = {};
for (const r of results) { const k = r.status || r.err; byStatus[k] = (byStatus[k] || 0) + 1; }
console.log("done in", ((Date.now() - t0) / 1000).toFixed(0) + "s", JSON.stringify(byStatus));
console.log(`hard-dead: ${hard.length}, actionable dead links written: ${dead.length} -> _sanitation/dead-links.json`);
