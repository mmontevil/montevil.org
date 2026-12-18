#!/usr/bin/env node
// review-dois.mjs — small local interface to review Crossref DOI candidates.
//
//   npm run doireview [-- --port 8090] [-- --rebuild]
//
// Collects every dead doi.org/... link in src/publications, finds the best
// verified Crossref candidate for each, and serves a page where you mark
// each candidate ok / bad. Decisions persist in _sanitation/doi-review.json.
// "Apply OK" rewrites the source files for the ok decisions.
import fs from "fs";
import path from "path";
import http from "http";

const args = process.argv.slice(2);
const port = Number(args[args.indexOf("--port") + 1] || 8090);
const rebuild = args.includes("--rebuild");
const CACHE = "_sanitation/doi-review.json";
const TARGET = "src/publications";

const normDoi = (d) =>
  d.replace(/&lt;/gi, "<").replace(/&gt;/gi, ">").replace(/&amp;/gi, "&")
   .replace(/\u2011/g, "-").replace(/^[\s,;.]+|[\s,;.]+$/g, "").replace(/^https?:\/\/(dx\.)?doi\.org\//i, "");

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const handleCache = new Map();
async function resolves(doi) {
  if (handleCache.has(doi)) return handleCache.get(doi);
  let ok = false;
  for (let i = 0; i < 4 && !ok; i++) {
    try {
      const r = await fetch(`https://doi.org/api/handles/${encodeURIComponent(doi)}`, { headers: { accept: "application/json" } });
      ok = r.status === 200;
    } catch {}
    if (!ok) await sleep(500);
  }
  handleCache.set(doi, ok);
  return ok;
}

async function crossref(query, title) {
  const norm = (s) => String(s || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  const wa = new Set(norm(title || query).split(" ").filter((w) => w.length > 3));
  for (let attempt = 0; attempt < 5; attempt++) {
    try {
      const q = new URLSearchParams({ "query.bibliographic": query, rows: "8", select: "DOI,title,score", mailto: "mael.montevil@gmail.com" });
      const r = await fetch(`https://api.crossref.org/works?${q}`);
      if (r.status === 429 || r.status >= 500) {
        const ra = Number(r.headers.get("retry-after")) || 0;
        await sleep(ra > 0 ? ra * 1000 : 1000 * 2 ** attempt);
        continue;
      }
      const j = await r.json();
      for (const it of j.message?.items || []) {
        const b = norm(it.title?.[0]);
        if (!b) continue;
        const wb = new Set(b.split(" "));
        const inter = [...wa].filter((w) => wb.has(w)).length;
        const sim = wa.size ? (2 * inter) / (wa.size + wb.size) : 0;
        if (it.DOI && (await resolves(it.DOI.toLowerCase())))
          return { doi: it.DOI.toLowerCase(), title: it.title?.[0] || "", sim: +sim.toFixed(2) };
      }
      return null;
    } catch {
      await sleep(1000 * 2 ** attempt);
    }
  }
  return null;
}

async function pool(items, fn, size = 8) {
  const out = [];
  let i = 0;
  await Promise.all(Array.from({ length: size }, async () => {
    while (i < items.length) { const it = items[i++]; out.push(await fn(it)); await sleep(50); }
  }));
  return out;
}

function* walk(p) {
  const st = fs.statSync(p);
  if (st.isDirectory()) {
    for (const e of fs.readdirSync(p, { withFileTypes: true })) {
      const q = path.join(p, e.name);
      if (e.isDirectory()) { if (!e.name.startsWith("_")) yield* walk(q); }
      else if (/\.(njk|md)$/.test(e.name)) yield q;
    }
  } else if (/\.(njk|md)$/.test(p)) yield p;
}

async function collect() {
  let prev = {};
  try { prev = Object.fromEntries(JSON.parse(fs.readFileSync(CACHE, "utf8")).map((e) => [e.key, { decision: e.decision, custom: e.custom }])); } catch {}
  const entries = [];
  // quoted attribute (href="…"): capture up to the closing quote, <> allowed inside
  // bare text: stop at whitespace/quote/angle bracket
  const doiRe = /doi\.org\/([^\s"]+)"|doi\.org\/([^\s"'<>]+)/gi;
  const liRe = /<li\b([^>]*)>([\s\S]*?)<\/li>/g;
  for (const file of walk(TARGET)) {
    const src = fs.readFileSync(file, "utf8");
    const jobs = []; // {raw, query, title}
    let m;
    while ((m = liRe.exec(src))) {
      if (!/class\s*=\s*(["'])bibitem\1/.test(m[1])) continue;
      const inner = m[2];
      const text = inner.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
      const ym = text.match(/\b(?:1[5-9]|20)\d{2}[a-z]?\b/);
      let title = "";
      if (ym) {
        const emIdx = inner.indexOf("<em");
        const plainBeforeEm = (emIdx >= 0 ? inner.slice(0, emIdx) : inner).replace(/<[^>]*>/g, " ").replace(/\s+/g, " ");
        const t2 = plainBeforeEm.slice(plainBeforeEm.indexOf(ym[0]) + ym[0].length).replace(/^[.:\s]+/, "").trim();
        if (t2.length >= 15) title = t2;
      }
      if (!title || title.length < 15) {
        const q = text.match(/[“"]([^”"]{15,})[”"]/);
        if (q) title = q[1];
      }
      if (!title || title.length < 15) title = text;
      for (const bm of inner.matchAll(doiRe)) jobs.push({ raw: bm[1] ?? bm[2], query: text.slice(0, 300), title });
    }
    const uniq = new Map();
    for (const j of jobs) if (!uniq.has(j.raw)) uniq.set(j.raw, j);
    const decided = await pool([...uniq.values()], async (j) => {
      const clean = normDoi(j.raw);
      if (await resolves(clean)) return null;
      const cand = await crossref(j.query, j.title);
      return { file, raw: j.raw, clean, li: j.query.slice(0, 240), cand };
    });
    for (const d of decided) {
      if (!d) continue;
      const key = `${file}::${d.raw}`;
      entries.push({ key, ...d, decision: prev[key]?.decision ?? null, custom: prev[key]?.custom ?? null });
    }
  }
  entries.sort((a, b) => (b.cand ? b.cand.sim : -1) - (a.cand ? a.cand.sim : -1));
  return entries;
}

const PAGE = `<!doctype html><meta charset="utf-8"><title>DOI review</title>
<style>
 body{font:14px/1.45 system-ui;max-width:1100px;margin:2em auto;padding:0 1em}
 .e{border:1px solid #ccc;border-radius:8px;padding:.7em 1em;margin:0 0 1em}
 .li{color:#333;background:#f6f6f6;padding:.4em .6em;border-radius:6px;font-size:13px}
 .doi{font-family:monospace}.dead{color:#b00}.cand{color:#060}
 button{margin-right:.5em;padding:.3em 1em;cursor:pointer}
 .ok{border-color:green}.bad{border-color:red}
 .dec-ok{outline:3px solid #0a0;background:#f0fff0}
 .dec-bad{outline:3px solid #e00;background:#fff5f5}
 .dec-custom{outline:3px solid #06c;background:#f0f6ff}
 input.ci{font-family:monospace;width:24em;padding:.2em .4em}
 .sim{background:#eee;border-radius:4px;padding:0 .4em;font-weight:bold}
 #bar{position:sticky;top:0;background:#fff;padding:.5em 0;border-bottom:1px solid #ddd}
 h1{font-size:1.3em}
</style>
<div id="bar"><b id="n"></b> &nbsp; <button onclick="apply()">Apply OK decisions</button> <button onclick="rescan()">Rescan</button> <span id="msg"></span></div>
<div id="list"></div>
<script>
let E=[];
async function load(){ E=await (await fetch('/api/entries')).json();
 document.getElementById('n').textContent=E.filter(e=>e.decision==='ok'||e.decision==='custom').length+' to apply / '+E.length+' total';
 const l=document.getElementById('list'); l.innerHTML='';
 E.forEach((e,i)=>{
  const d=document.createElement('div'); d.className='e'+(e.decision?' dec-'+e.decision:'');
  d.innerHTML='<div class="li">'+esc(e.li)+'</div>'+
   '<div>dead: <span class="doi dead">'+esc(e.clean)+'</span></div>'+
   (e.cand?('<div>candidate: <span class="sim">'+e.cand.sim+'</span> <span class="doi cand">'+esc(e.cand.doi)+'</span> — '+esc(e.cand.title)+'</div>'):'<div><i>no candidate</i></div>')+
   (e.custom?('<div>custom: <span class="doi cand">'+esc(e.custom)+'</span></div>'):'')+
   '<div style="margin-top:.4em"><input class="ci" placeholder="custom doi or https://doi.org/…" value="'+(e.custom?esc(e.custom):'')+'"><button onclick="dec('+i+',2,this.previousSibling.value)">use</button> <button class="ok" onclick="dec('+i+',1)">ok</button><button class="bad" onclick="dec('+i+',-1)">bad</button><button onclick="dec('+i+',0)">default(bad)</button></div>';
  l.appendChild(d); });}
function esc(s){return String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]))}
async function dec(i,v,c){ v = v===2?'custom':v===1?'ok':v===-1?'bad':null; await fetch('/api/decide',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({key:E[i].key,decision:v,custom:c||null})}); load(); }
async function apply(){ const r=await (await fetch('/api/apply',{method:'POST'})).json(); document.getElementById('msg').textContent='applied '+r.applied+' (skipped '+r.skipped+(r.failed?', unresolved custom '+r.failed:'')+')'; load(); }
async function rescan(){ document.getElementById('msg').textContent='rescanning sources (network, a few min)…'; const r=await (await fetch('/api/rescan',{method:'POST'})).json(); document.getElementById('msg').textContent='rescan done: '+r.count+' dead DOIs'; load(); }
load();
</script>`;

async function main() {
  if (rebuild || !fs.existsSync(CACHE)) {
    console.log("collecting dead DOIs + crossref candidates…");
    const entries = await collect();
    fs.mkdirSync("_cache", { recursive: true });
    fs.writeFileSync(CACHE, JSON.stringify(entries, null, 1));
    console.log(`${entries.length} dead DOIs collected -> ${CACHE}`);
  }
  let entries = JSON.parse(fs.readFileSync(CACHE, "utf8"));
  const server = http.createServer(async (req, res) => {
    if (req.url === "/") { res.setHeader("content-type", "text/html"); res.end(PAGE); return; }
    if (req.url === "/api/entries") { res.setHeader("content-type", "application/json"); res.end(JSON.stringify(entries)); return; }
    if (req.url === "/api/decide" && req.method === "POST") {
      let b = ""; req.on("data", (c) => (b += c));
      req.on("end", () => {
        const { key, decision, custom } = JSON.parse(b);
        const e = entries.find((x) => x.key === key);
        if (e) {
          e.custom = custom ? normDoi(custom) : null;
          e.decision = decision === "custom" && !e.custom ? null : decision;
          fs.writeFileSync(CACHE, JSON.stringify(entries, null, 1));
        }
        res.end("ok");
      });
      return;
    }
    if (req.url === "/api/rescan" && req.method === "POST") {
      const fresh = await collect();
      entries = fresh;
      fs.writeFileSync(CACHE, JSON.stringify(entries, null, 1));
      res.setHeader("content-type", "application/json");
      res.end(JSON.stringify({ count: entries.length }));
      return;
    }
    if (req.url === "/api/apply" && req.method === "POST") {
      const todo = [];
      let skipped = 0, failed = 0;
      for (const e of entries) {
        if (e.decision === "ok" && e.cand) todo.push({ e, target: e.cand.doi });
        else if (e.decision === "ok") skipped++;
        else if (e.decision === "custom" && e.custom) {
          if (await resolves(e.custom)) todo.push({ e, target: e.custom });
          else failed++;
        }
      }
      const byFile = new Map();
      for (const t of todo) {
        if (!byFile.has(t.e.file)) byFile.set(t.e.file, []);
        byFile.get(t.e.file).push(t);
      }
      let applied = 0;
      const escHtml = (x) => x.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
      for (const [file, ts] of byFile) {
        let s = fs.readFileSync(file, "utf8");
        for (const t of ts) {
          const before = s;
          for (const v of new Set([t.e.raw, escHtml(t.e.raw)])) {
            s = s.split(`doi.org/${v}`).join(`doi.org/${t.target}`);
            s = s.split(`>${v}<`).join(`>${t.target}<`);
          }
          if (s !== before) applied++;
        }
        fs.writeFileSync(file, s);
      }
      res.setHeader("content-type", "application/json");
      res.end(JSON.stringify({ applied, skipped, failed }));
      return;
    }
    res.statusCode = 404; res.end();
  });
  server.on("error", (err) => {
    if (err.code === "EADDRINUSE") {
      console.log(`port ${port} already in use — an interface is probably already running at http://localhost:${port}/`);
      process.exit(0);
    }
    throw err;
  });
  server.listen(port, () => console.log(`review interface: http://localhost:${port}/  (${entries.length} entries, ${entries.filter((e) => e.decision === "ok" || e.decision === "custom").length} to apply)`));
}
main();
