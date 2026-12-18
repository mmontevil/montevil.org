#!/usr/bin/env node
// tags-extract.mjs — corpus-level keyphrase extraction for tag generation.
//   node _scripts/tags-extract.mjs [--top 120]
// TF-IDF over word n-grams (1-3) of title+abstract+body-start of every content
// page, after stopword filtering. Reports:
//   - top keyphrases overall, split into "matches existing tag" vs
//     "NEW candidate tag"
//   - per-page top keyphrases (for pages whose frontmatter has no tags)
// Writes _sanitation/tags-extract.json. Modifies nothing.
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
const pages = [];
for (const f of walk("src")) {
  const s = fs.readFileSync(f, "utf8");
  const m = s.match(/^---\n([\s\S]*?)\n---\n?([\s\S]*)$/);
  if (!m) continue;
  const fm = m[1];
  const get = (k) => (fm.match(new RegExp(`^${k}:\\s*(.*)$`, "m")) || [])[1] || "";
  const tagsBlock = fm.match(/^tags:\s*\n((?:\s*-\s*.*\n?)*)/m);
  const tags = tagsBlock ? tagsBlock[1].split("\n").map((l) => l.replace(/^\s*-\s*/, "").replace(/^["']|["']$/g, "").trim()).filter(Boolean) : [];
  const title = get("title").replace(/^["']|["']$/g, "");
  const abstract = get("abstract").replace(/^["']|["']$/g, "");
  // full body, no truncation; title/abstract repeated to weight them higher
  const body = m[2].replace(/<!--[\s\S]*?-->/g, " ").replace(/https?:\/\/\S+/g, " ").replace(/&[a-z#0-9]+;/g, " ").replace(/<[^>]*>/g, " ").replace(/\{[^}]*\}/g, " ");
  const text = norm([title, title, title, abstract, abstract, body].join(" "));
  if (!text) continue;
  pages.push({ file: f, tags, title, tokens: text.split(/\s+/).filter((w) => w.length > 2 && !STOP.has(w)) });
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
const pageGrams = pages.map((p) => {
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
const N = pages.length;
const idf = (g) => Math.log(1 + N / (1 + (df.get(g) || 0)));

// score = sum over pages of tf*idf
const score = new Map();
for (const { grams } of pageGrams) for (const [g, tf] of grams) score.set(g, (score.get(g) || 0) + tf * idf(g));
// penalize n-grams that are just sub-parts of a longer frequent gram slightly: keep as is

const vocab = new Set();
for (const p of pages) for (const t of tagFilter(p.tags)) vocab.add(t);
const vocabTokens = new Set([...vocab].flatMap((v) => v.split(/\s+/)));

const BOILER = 0.6 * N;
const ranked = [...score.entries()].filter(([g]) => (df.get(g) || 0) <= BOILER).sort((a, b) => b[1] - a[1]);
// corroboration: same TF-IDF scoring over the publications-only corpus (no talk abstracts)
const pubPages = pages.filter((p) => !p.talk);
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
const tagged = topGrams.filter(([g]) => [...vocabTokens].some((w) => g.includes(w)) || [...vocab].includes(g));
const newCand = topGrams.filter(([g]) => ![...vocabTokens].some((w) => g.includes(w)) && ![...vocab].includes(g));

// per-page suggestions for untagged pages
const perPage = [];
for (const { p, grams } of pageGrams) {
  if (p.tags.length || !p.title || p.talk) continue;
  const sc = [...grams.entries()].map(([g, tf]) => [g, tf * idf(g)]).sort((a, b) => b[1] - a[1]).slice(0, 8)
    .filter(([g]) => g.split(" ").length > 1 || vocabTokens.has(g)); // prefer phrases or known-tag words
  if (sc.length) perPage.push({ file: p.file, title: p.title.slice(0, 80), keyphrases: sc.map(([g]) => g) });
}

const report = { pages: N, topKeyphrases: topGrams.map(([g, s]) => ({ phrase: g, score: +s.toFixed(2), existingTag: vocab.has(g) || [...vocabTokens].some((w) => g.includes(w)) })), newCandidates: newCand.map(([g, s]) => ({ phrase: g, score: +s.toFixed(2), corroboratedByTalks: pubRanked.has(g) })), untaggedPages: perPage };
fs.mkdirSync("_sanitation", { recursive: true });
fs.writeFileSync("_sanitation/tags-extract.json", JSON.stringify(report, null, 1));
console.log(`pages: ${N} | top ${top} keyphrases: ${tagged.length} touch existing tags, ${newCand.length} NEW candidates`);
console.log("\nNEW candidate tags (top 25):");
for (const [g, s] of newCand.slice(0, 25)) console.log(`  ${s.toFixed(1).padStart(7)}  ${g}`);
console.log("\nexisting-tag keyphrases (top 15):");
for (const [g, s] of tagged.slice(0, 15)) console.log(`  ${s.toFixed(1).padStart(7)}  ${g}`);
console.log("\nuntagged pages with keyphrases:", perPage.length, "-> _sanitation/tags-extract.json");
