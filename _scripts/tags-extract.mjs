#!/usr/bin/env node
// tags-extract.mjs — corpus-level keyphrase extraction for tag generation.
//   node _scripts/tags-extract.mjs [--top 120]
// TF-IDF over word n-grams (1-3) of title+abstract+body-start of every content
// page, after stopword filtering. Reports:
//   - top keyphrases overall, split into "matches existing tag" vs
//     "NEW candidate tag"
//   - per-page top keyphrases (for pages whose frontmatter has no tags)
//   - per-publication tag suggestions: existing-vocabulary tags scored by
//     token hits x tag rarity weight (idf over tag usage: rare = specific)
// Writes _sanitation/tags-extract.json. Modifies nothing unless --apply
// (--apply adds the top 3 tags with score >= --min-score, default 2.5).
import fs from "fs";
import path from "path";
import tagFilter from "../src/_utils/tagfilter.js";

const STOP = new Set(("a,an,the,and,or,of,to,in,on,for,with,without,from,by,at,as,is,are,be,been,was,were,it,this,that,these,those,we,our,you,your,they,their,he,she,his,her,not,no,but,if,then,than,so,such,into,over,under,between,through,during,before,after,up,down,out,off,again,once,here,there,when,where,why,how,all,any,both,each,few,more,most,other,some,only,own,same,too,very,can,will,just,should,now,also,which,what,who,whom,whose,does,do,did,done,have,has,had,having," + "que,qui,quoi,dont,ou,mais,car,ni,ne,il,elle,ils,elles,on,tout,tous,toute,toutes,autre,autres,meme,peu,beaucoup,tres,ici,cet,cette,ces,mon,ma,mes,ton,ta,tes,notre,nos,votre,vos,leur,leurs,me,te,se,lui,etre,avoir,faire,dire,voir,savoir,pouvoir,vouloir,falloir,aller,venir,prendre,mettre,donner,parler,passer,rester,devenir,alors,dans,deja,encore,ensemble,contre,malgre,selon,sous,apres,avant,pendant,depuis,jusque,vers,chez,sans,afin,lorsque,tel,telle,tels,telles,quel,quelle,quels,quelles,y,en,au,aux,le,la,les,un,une,des,du,de,d,est,sont,ete,ont,ete,été,être,pour,par,sur,nous,vous,avec,comme,son,sa,ses,cet,ces,ce,mais,ou,et,de,du,des,la,le,les,un,une,en,y,a,au,aux,d,l,s,c,n,j,m,t,qu,si,ni,pas,plus,moins,bien,mal,ici,la,ou,quand,comment,pourquoi,combien,quel,quelle,quels,quelles,lequel,laquelle,lesquels,lesquelles,auquel,auxquels,auxquelles,duquel,desquels,ceci,cela,ca,voila,etc,vers,chez,sous,entre,parmi,sans,contre,selon,malgre,apres,avant,pendant,depuis,jusque,jusqu,environ,aupres,autour,il,elle,ils,elles,on,etre,avoir,avait,ont,ete,etait,etre,fait,faire,dit,dire,va,aller,vu,voir,pris,prendre,mis,mettre,eu,etre,ete,soyez,soyons,oui,non,its,one,work,first,article,point,question,notion,different,principle,way,thing,things,part,parts,form,forms,level,levels,process,processes,approach,approaches,result,results,paper,papers,study,studies,doi,example,may,however,thus,would,given,two,specific,system,systems,change,changes,changes,object,objects,using,use,used,uses,based,show,shown,shows,following,according,see,via,also,upon,among,amongst,within,without,across,along,toward,towards,back,even,still,much,many,make,made,makes,take,taken,takes,get,got,getting,let,lets,need,needed,needs,seem,seems,seemed,appear,appears,became,become,becomes,remain,remains,involve,involved,involves,include,includes,included,contain,contains,consider,considered,considers,known,argue,argued,note,noted,observe,observed,figure,figures,table,tables,section,sections,chapter,appendix,et,al,fig,pp,ed,eds,vol,pp" + "").split(","));
const top = Number(process.argv.find((a) => a.startsWith("--top="))?.split("=")[1] || 120);

function* walk(p) {
  const st = fs.statSync(p);
  if (st.isDirectory()) for (const e of fs.readdirSync(p, { withFileTypes: true })) {
    const q = path.join(p, e.name);
    if (e.isDirectory()) { if (!e.name.startsWith("_") && e.name !== "assets") yield* walk(q); }
    else if (/\.(njk|md)$/.test(e.name)) yield q;
  } else if (/\.(njk|md)$/.test(p)) yield p;
}

const norm = (s) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, " ").trim();
// bibM lookup for publication pages (title/abstract live in the bib, not frontmatter)
const bibM = new Map();
try {
  const arr = JSON.parse(fs.readFileSync("_cache/bibM.json", "utf8"));
  for (const e of Array.isArray(arr) ? arr : Object.values(arr)) bibM.set(e.id, e);
} catch {}

const pages = [];
for (const f of walk("src")) {
  const s = fs.readFileSync(f, "utf8");
  const m = s.match(/^---\n([\s\S]*?)\n---\n?([\s\S]*)$/);
  if (!m) continue;
  const fm = m[1];
  const get = (k) => (fm.match(new RegExp(`^${k}:\\s*(.*)$`, "m")) || [])[1] || "";
  const tagsBlock = fm.match(/^tags:\s*\n((?:\s*-\s*.*\n?)*)/m);
  const tags = tagsBlock ? tagsBlock[1].split("\n").map((l) => l.replace(/^\s*-\s*/, "").replace(/^["']|["']$/g, "").trim()).filter(Boolean) : [];
  let title = get("title").replace(/^["']|["']$/g, "");
  let abstract = get("abstract").replace(/^["']|["']$/g, "");
  if ((!title || !abstract) && f.startsWith("src/publications/")) {
    const slug = f.replace(/^src\/publications\/[^/]+\//, "").replace(/\/index\.(njk|md)$/, "");
    const bib = bibM.get(slug);
    if (bib) { title = title || bib.title || ""; abstract = abstract || bib.abstract || ""; }
  }
  // abstract only (plus title, weighted higher) — body text adds noise
  const text = norm([title, title, title, abstract, abstract].join(" "));
  pages.push({ file: f, tags, title, tokens: text ? text.split(/\s+/).filter((w) => w.length > 2 && !STOP.has(w)) : [] });
}

// talk abstracts from the bibconf cache: mined for tag candidates, never tagged themselves
if (!process.argv.includes("--no-talks")) try {
  const bibconf2 = JSON.parse(fs.readFileSync("_cache/bibconf2.json", "utf8"));
  for (const e of Object.values(bibconf2)) {
    const f = e.fields || {};
    const t = norm((f.title || "") + " " + (f.abstract || ""));
    if (t) pages.push({ file: "bibconf2:" + (e.entrykey || "?"), tags: [], title: f.title || "", tokens: t.split(/\s+/).filter((w) => w.length > 2 && !STOP.has(w)), talk: true });
  }
} catch {}

// n-grams 1-3 per page
const gramPages = pages.filter((p) => p.tokens.length);
const pageGrams = gramPages.map((p) => {
  const g = new Map();
  const t = p.tokens;
  for (let n = 1; n <= 3; n++)
    for (let i = 0; i + n <= t.length; i++) {
      const gram = t.slice(i, i + n).join(" ");
      if (STOP.has(t[i]) || STOP.has(t[i + n - 1])) continue; // no stopword at edges
      g.set(gram, (g.get(gram) || 0) + 1);
    }
  return { p, grams: g };
});

// idf over pages
const df = new Map();
for (const { grams } of pageGrams) for (const g of grams.keys()) df.set(g, (df.get(g) || 0) + 1);
const N = gramPages.length;
const idf = (g) => Math.log(1 + N / (1 + (df.get(g) || 0)));

// score = sum over pages of tf*idf
const score = new Map();
for (const { grams } of pageGrams) for (const [g, tf] of grams) score.set(g, (score.get(g) || 0) + tf * idf(g));
// penalize n-grams that are just sub-parts of a longer frequent gram slightly: keep as is

const vocab = new Set();
for (const p of pages) for (const t of tagFilter(p.tags)) vocab.add(t);
const vocabTokens = new Set([...vocab].flatMap((v) => v.split(/\s+/)));
const stem = (w) => w.slice(0, 6);
const vocabStems = new Set([...vocabTokens].map(stem));
const touchesVocab = (g) => [...vocab].includes(g) || g.split(/\s+/).some((w) => vocabStems.has(stem(w)));

// Tag rarity weight: good tags are not used everywhere. df(v) = number of
// tagged pages using v; a tag on few pages is specific and gets a high weight,
// a ubiquitous tag is generic and gets downweighted (idf over tag usage).
const tagDf = new Map();
let taggedPages = 0;
for (const p of pages) {
  const ts = tagFilter(p.tags);
  if (!ts.length) continue;
  taggedPages++;
  for (const t of ts) tagDf.set(t, (tagDf.get(t) || 0) + 1);
}
const tagWeight = (v) => Math.log(1 + taggedPages / (1 + (tagDf.get(v) || 0)));

// score every existing-vocabulary tag against a page's tokens:
// score = token hits x tag rarity weight
function scoreVocab(p) {
  const have = new Set(tagFilter(p.tags).map((t) => t.toLowerCase()));
  const haveStems = new Set([...have].flatMap((v) => v.split(/\s+/)).map((w) => w.slice(0, 6)));
  const words = new Set(p.tokens);
  return [...vocab]
    .map((v) => {
      const toks = v.split(/\s+/);
      const hit = toks.filter((w) => words.has(w) || [...words].some((x) => x.startsWith(w.slice(0, 6)))).length;
      const w = tagWeight(v);
      return { v, hit, df: tagDf.get(v) || 0, weight: +w.toFixed(3), score: +(hit * w).toFixed(3) };
    })
    .filter((x) => x.hit > 0 && !have.has(x.v) && !x.v.split(/\s+/).some((w) => haveStems.has(w.slice(0, 6))))
    .sort((a, b) => b.score - a.score || b.hit - a.hit);
}

const BOILER = 0.6 * N;
const ranked = [...score.entries()].filter(([g]) => (df.get(g) || 0) <= BOILER).sort((a, b) => b[1] - a[1]);
// corroboration: same TF-IDF scoring over the publications-only corpus (no talk abstracts)
const pubPages = gramPages.filter((p) => !p.talk);
const pdf = new Map();
const pubScore = new Map();
for (const p of pubPages) {
  const t = p.tokens;
  const g = new Set();
  for (let n = 1; n <= 3; n++)
    for (let i = 0; i + n <= t.length; i++) {
      const gram = t.slice(i, i + n).join(" ");
      if (STOP.has(t[i]) || STOP.has(t[i + n - 1])) continue;
      g.add(gram);
    }
  for (const g2 of g) pdf.set(g2, (pdf.get(g2) || 0) + 1);
}
for (const p of pubPages) {
  const t = p.tokens;
  const g = new Set();
  for (let n = 1; n <= 3; n++)
    for (let i = 0; i + n <= t.length; i++) {
      const gram = t.slice(i, i + n).join(" ");
      if (STOP.has(t[i]) || STOP.has(t[i + n - 1])) continue;
      g.add(gram);
    }
  for (const g2 of g) pubScore.set(g2, (pubScore.get(g2) || 0) + Math.log(1 + pubPages.length / (1 + (pdf.get(g2) || 0))));
}
const pubRanked = new Set(
  [...pubScore.entries()]
    .filter(([g]) => (pdf.get(g) || 0) <= 0.6 * pubPages.length)
    .sort((a, b) => b[1] - a[1])
    .slice(0, top * 3)
    .map(([g]) => g)
);

const topGrams = ranked.slice(0, top);
const tagged = topGrams.filter(([g]) => touchesVocab(g));
const newCand = topGrams.filter(([g]) => !touchesVocab(g));

// per-page suggestions for untagged pages (skip boilerplate pages like 404)
const perPage = [];
for (const { p, grams } of pageGrams) {
  if (p.tags.length || !p.title || p.talk || p.tokens.length < 10) continue;
  const sc = [...grams.entries()].map(([g, tf]) => [g, tf * idf(g)]).sort((a, b) => b[1] - a[1]).slice(0, 12)
    .filter(([g]) => g.split(" ").length > 1 || vocabTokens.has(g)); // prefer phrases or known-tag words
  if (sc.length) perPage.push({ file: p.file, title: p.title.slice(0, 80), keyphrases: sc.map(([g]) => g) });
}

// per-publication suggestions: top existing-vocabulary tags by hit x rarity weight
const tagSuggestions = [];
for (const p of pages) {
  if (p.talk || !p.file.startsWith("src/publications/") || !p.tokens.length) continue;
  const sc = scoreVocab(p).slice(0, 10);
  if (sc.length) tagSuggestions.push({ file: p.file, title: p.title.slice(0, 80), suggestions: sc });
}

// --apply: add suggested existing-vocabulary tags to publication pages
// score = token hits x tag rarity weight; --min-score filters weak suggestions
const apply = process.argv.includes("--apply");
const minScore = Number(process.argv.find((a) => a.startsWith("--min-score="))?.split("=")[1] || 2.5);
if (apply) {
  let added = 0;
  const changes = [];
  for (const p of pages) {
    if (p.talk || !p.file.startsWith("src/publications/") || !p.tokens.length) continue;
    const scored = scoreVocab(p).filter((x) => x.score >= minScore).slice(0, 3).map((x) => x.v);
    if (!scored.length) continue;
    added += scored.length;
    changes.push({ file: p.file, add: scored });
    // rewrite frontmatter tags
    let s2 = fs.readFileSync(p.file, "utf8");
    const m2 = s2.match(/^---\n([\s\S]*?)\n---\n?/);
    let fm = m2[1];
    const indentMatch = fm.match(/^tags:\s*\n(\s*)-/m);
    const ind = indentMatch ? indentMatch[1] : "  ";
    const newLines = scored.map((t) => `${ind}- ${t}`).join("\n");
    if (/^tags:\s*\n/m.test(fm)) {
      fm = fm.replace(/^tags:(\s*\n(?:(?:\s*-.*)?\n)*)/m, (mm, ws) => `tags:${ws}${newLines}\n`);
    } else {
      fm = fm + `\ntags:\n${newLines}\n`;
    }
    s2 = s2.replace(m2[0], `---\n${fm}\n---\n`);
    fs.writeFileSync(p.file, s2);
  }
  fs.writeFileSync("_sanitation/tags-applied.json", JSON.stringify(changes, null, 1));
  console.log(`\n--apply: added ${added} tags to ${changes.length} publication pages -> _sanitation/tags-applied.json`);
  for (const c of changes.slice(0, 15)) console.log(`  ${c.file.split("/").slice(-2).join("/")} + ${c.add.join(", ")}`);
}

const report = { pages: N, tagVocabSize: vocab.size, taggedPages, topKeyphrases: topGrams.map(([g, s]) => ({ phrase: g, score: +s.toFixed(2), existingTag: touchesVocab(g) })), newCandidates: newCand.map(([g, s]) => ({ phrase: g, score: +s.toFixed(2), corroboratedByTalks: pubRanked.has(g) })), tagSuggestions, untaggedPages: perPage };
fs.mkdirSync("_sanitation", { recursive: true });
fs.writeFileSync("_sanitation/tags-extract.json", JSON.stringify(report, null, 1));
console.log(`pages: ${N} | top ${top} keyphrases: ${tagged.length} touch existing tags, ${newCand.length} NEW candidates`);
console.log("\nNEW candidate tags (top 25):");
for (const [g, s] of newCand.slice(0, 25)) console.log(`  ${s.toFixed(1).padStart(7)}  ${g}`);
console.log("\nexisting-tag keyphrases (top 15):");
for (const [g, s] of tagged.slice(0, 15)) console.log(`  ${s.toFixed(1).padStart(7)}  ${g}`);
console.log("\nuntagged pages with keyphrases:", perPage.length);
console.log("publication tag suggestions (top 10 each, hit x rarity weight):", tagSuggestions.length, "-> _sanitation/tags-extract.json");
console.log("\nsample suggestions (first 8 pages):");
for (const t of tagSuggestions.slice(0, 8))
  console.log(`  ${t.file.split("/").slice(-2).join("/")}\n    ${t.suggestions.slice(0, 4).map((s) => `${s.v} (hit ${s.hit}, df ${s.df}, score ${s.score})`).join(" | ")}`);
