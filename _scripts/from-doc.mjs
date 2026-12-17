#!/usr/bin/env node
// Generate a publication page (src/publications/<type>/<slug>/index.njk)
// from a Word (.docx) or LaTeX (.tex) source file.
//
//   npm run fromdoc -- [--make4ht] <file.docx|file.odt|file.tex> <articles|books|chapters|varia> [slug]
//
// Conversion (pandoc by default, make4ht with --make4ht for .tex):
//   .docx -> pandoc -f docx -t html --math-method=mathml --extract-media
//   .tex  -> pandoc -f latex -t html --math-method=mathml --shift-heading-level-by=1
//            (make4ht "mathml,html" instead, if --make4ht)
// The HTML is then normalized to the site conventions with linkedom:
//   - headings shifted so \section lands on <h2> (the page <h1> is the title)
//   - thebibliography -> <ol class="thebibliography"><li class="bibitem" id=key>
//     (pandoc drops \bibitem keys, so the .tex is pre-rewritten to keep them
//     as the label; for make4ht the ids are already there)
//   - \cite spans -> <a href="#key">
//   - junk <span class="..."> unwrapped when the class has no CSS rule
//     (class list scraped from build-assets/sass; spans with ids/data-*
//     or styled classes like cmti-10/textbf are kept)
// Images are moved into the publication folder and srcs rewritten.
// Then fill the front matter and add the bib entry in BIB/bibM.bib.
import { execFileSync } from "child_process";
import fs from "fs";
import path from "path";
import { DOMParser } from "linkedom";
import { cleanHtml } from "./clean-classes.mjs";

const TYPES = ["articles", "books", "chapters", "varia"];
const args = process.argv.slice(2);
const useMake4ht = args.includes("--make4ht");
const [src, type, slugArg] = args.filter((a) => a !== "--make4ht");
if (!src || !type || !TYPES.includes(type)) {
  console.error(
    "usage: npm run fromdoc -- [--make4ht] <file.docx|file.odt|file.tex> <" +
      TYPES.join("|") +
      "> [slug]",
  );
  process.exit(1);
}
const slug = slugArg || path.basename(src).replace(/\.(tex|docx|odt)$/i, "");
const outdir = path.join("src", "publications", type, slug);
if (fs.existsSync(outdir)) {
  console.error(`${outdir} already exists (pass a different slug or remove it)`);
  process.exit(1);
}
if (!fs.existsSync(src)) {
  console.error(`source not found: ${src}`);
  process.exit(1);
}
fs.mkdirSync(outdir, { recursive: true });

/* ---------- CSS class set, to detect junk spans ---------- */
function cssClasses(dir, set = new Set()) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) cssClasses(p, set);
    else if (e.name.endsWith(".scss")) {
      const s = fs.readFileSync(p, "utf8");
      for (const m of s.matchAll(/\.([a-zA-Z_][\w-]*)/g)) set.add(m[1]);
    }
  }
  return set;
}
const knownClasses = cssClasses("build-assets/sass");

/* ---------- HTML normalization ---------- */
function cleanup(body, slug) {
  const document = new DOMParser().parseFromString(
    `<div id="__root">${body}</div>`,
    "text/html",
  );
  const root = document.querySelector("#__root");

  // abstract: pandoc <div class="abstract">, tex4ht <h2 class="abstract">;
  // site convention: <h3 class="abstract">Abstract</h3> + <p class="indent">
  for (const abs of root.querySelectorAll(".abstract")) {
    if (abs.tagName === "H3") continue;
    const h = document.createElement("h3");
    h.setAttribute("class", "abstract");
    h.textContent = "Abstract";
    const paras = [...abs.children].filter((c) => c.tagName === "P");
    const rest = paras.length ? paras : [abs];
    abs.before(h);
    for (const pEl of rest) {
      const pe = document.createElement("p");
      pe.setAttribute("class", "indent");
      pe.innerHTML = pEl.innerHTML;
      abs.before(pe);
    }
    abs.remove();
  }

  // title/authors: pandoc -s emits <header id="title-block-header">,
  // make4ht a <div class="maketitle">; the site convention is
  // <p class="titleHead" id=slug> + one <p class="authors"> per author
  const header =
    root.querySelector("header#title-block-header") ||
    root.querySelector(".maketitle");
  if (header) {
    const titleEl = header.querySelector(".title, h1, h2");
    const front = [];
    if (titleEl) {
      const t = document.createElement("p");
      t.setAttribute("class", "titleHead");
      t.setAttribute("id", slug);
      t.innerHTML = titleEl.innerHTML;
      front.push(t);
    }
    const authorEls = [...header.querySelectorAll(".author")];
    for (const a of authorEls) {
      const pe = document.createElement("p");
      pe.setAttribute("class", "authors");
      pe.innerHTML = a.innerHTML;
      front.push(pe);
    }
    // keep anything else inside the header (e.g. the abstract block)
    const rest = [...header.childNodes].filter(
      (c) => c !== titleEl && !authorEls.includes(c),
    );
    header.replaceWith(...front, ...rest);
  }

  // unwrap junk spans: only a class attribute, and no known CSS class
  for (const span of root.querySelectorAll("span[class]")) {
    // pandoc's missing-image markers: empty of elements -> drop entirely
    if (/\bplaceholder\b/.test(span.getAttribute("class")) && !span.children.length) {
      span.remove();
      continue;
    }
    const attrs = [...span.attributes].map((a) => a.name);
    if (attrs.length !== 1) continue;
    if (!span.childNodes.length) { span.remove(); continue; }
    const classes = span.getAttribute("class").split(/\s+/);
    if (classes.every((c) => knownClasses.has(c))) continue;
    span.replaceWith(...span.childNodes);
  }

  // thebibliography -> <ol class="thebibliography"><li class="bibitem" id=key>
  for (const bib of root.querySelectorAll(".thebibliography, #refs")) {
    const ol = document.createElement(bib.tagName === "OL" ? "ol" : "ol");
    ol.setAttribute("class", "thebibliography");
    for (const p of [...bib.children]) {
      const li = document.createElement("li");
      li.setAttribute("class", "bibitem");
      // pandoc: the .tex pre-rewrite adds \hypertarget{key}{} -> <span id="key">;
    // there's also a leading label <span> (the thebibliography arg). tex4ht
    // puts the id directly on the li.
      const keySpan = p.querySelector("span[id]");
      if (keySpan) {
        li.setAttribute("id", keySpan.getAttribute("id"));
        keySpan.remove();
      } else if (p.id) {
        li.setAttribute("id", p.id);
      }
      const label = p.querySelector("span");
      if (label) label.remove();
      li.append(...p.childNodes);
      ol.append(li);
    }
    bib.replaceWith(ol);
  }
  // make sure existing bibitem li's keep their id (tex4ht already sets it)

  // \cite spans -> links to the bibitem ids (citeproc leaves raw spans for
  // keys it can't resolve; wrap their text in a link to the raw key)
  for (const cite of root.querySelectorAll("span.citation[data-cites], span.cite")) {
    const keys = (cite.getAttribute("data-cites") || "").split(/\s+/).filter(Boolean);
    if (!keys.length) continue;
    if (cite.querySelector("a")) {
      // citeproc already linked it: unwrap the span, keep its content
      cite.replaceWith(...cite.childNodes);
      continue;
    }
    const a = document.createElement("a");
    a.setAttribute("href", "#" + keys[0].replace(/^ref-/, ""));
    if (cite.childNodes.length) a.append(...cite.childNodes);
    else a.textContent = keys.join(", ");
    cite.replaceWith(a);
  }
  // citeproc prefixes ref ids with ref-; the site uses raw keys everywhere
  root.querySelectorAll("[id^='ref-']").forEach((el) => el.setAttribute("id", el.id.replace(/^ref-/, "")));
  root.querySelectorAll('a[href^="#ref-"]').forEach((el) => el.setAttribute("href", el.getAttribute("href").replace("#ref-", "#")));

  return root.innerHTML;
}

/* ---------- conversion ---------- */
let body;
const tmp = fs.mkdtempSync("fromdoc-"); // inside repo: same fs, removed below
try {
  if (/\.(docx|odt)$/i.test(src)) {
    execFileSync(
      "pandoc",
      [path.resolve(src), "-f", /\.odt$/i.test(src) ? "odt" : "docx", "-t", "html", "-s", "--math-method=mathml", "--shift-heading-level-by=1", "--extract-media=media", "-o", "index.njk"],
      { stdio: "inherit", cwd: outdir },
    );
    body = fs.readFileSync(path.join(outdir, "index.njk"), "utf8");
    const bm = body.match(/<body[^>]*>([\s\S]*)<\/body>/i);
    if (bm) body = bm[1];
    // flatten media/ and rewrite img srcs
    const mediaDir = path.join(outdir, "media");
    if (fs.existsSync(mediaDir)) {
      const moveUp = (dir) => {
        for (const f of fs.readdirSync(dir)) {
          const p = path.join(dir, f);
          if (fs.statSync(p).isDirectory()) moveUp(p);
          else fs.renameSync(p, path.join(outdir, f));
        }
      };
      moveUp(mediaDir);
      fs.rmSync(mediaDir, { recursive: true, force: true });
      body = body.replace(/src="(?:[^"]*\/)?media\//g, 'src="');
    }
  } else if (useMake4ht) {
    // make4ht: copy the .tex into tmp and run there so tex4ht intermediates
    // (.aux, .log, .4ct, ...) never touch the repo
    const base = path.basename(src).replace(/\.tex$/i, "");
    fs.copyFileSync(src, path.join(tmp, base + ".tex"));
    execFileSync("make4ht", [base + ".tex", "mathml,html", "-d", tmp], {
      stdio: "inherit",
      cwd: tmp,
    });
    body = fs.readFileSync(path.join(tmp, base + ".html"), "utf8");
    const m = body.match(/<body[^>]*>([\s\S]*)<\/body>/i);
    if (m) body = m[1];
    const IMGS = /\.(png|jpe?g|gif|svg|webp|bmp)$/i;
    for (const f of fs.readdirSync(tmp)) {
      if (IMGS.test(f)) fs.renameSync(path.join(tmp, f), path.join(outdir, f));
    }
  } else {
    // pandoc -f latex drops \bibitem keys; inject \hypertarget{key}{} so each
    // entry keeps its key as <span id="key"> in the HTML
    let tex = fs.readFileSync(src, "utf8");
    tex = tex.replace(/\\bibitem(?:\[[^\]]*\])?\{([^}]+)\}/g, "\\bibitem{$1}\\hypertarget{$1}{}");
    // pandoc drops \paragraph blocks; keep the label as bold text instead
    tex = tex.replace(/\\paragraph\{([^}]*)\}/g, "\\textbf{$1} ");
    const base = path.basename(src).replace(/\.tex$/i, "");
    fs.writeFileSync(path.join(tmp, base + ".tex"), tex);
    // resolve \bibliography{...} against the source dir so citeproc can
    // render citations and the reference list with keys as ids
    const bibs = [...tex.matchAll(/\\bibliography\{([^}]+)\}/g)]
      .flatMap((m) => m[1].split(","))
      .map((b) => {
        const p2 = path.resolve(path.dirname(src), b.endsWith(".bib") ? b : b + ".bib");
        return fs.existsSync(p2) ? p2 : null;
      })
      .filter(Boolean);
    const pandocArgs = [base + ".tex", "-f", "latex", "-t", "html", "-s", "--math-method=mathml", "--shift-heading-level-by=1", "--extract-media=media", "-o", "body.html"];
    if (bibs.length) {
      pandocArgs.push("--citeproc", "--csl", path.resolve("build-assets/chicago-author-date.csl"), "-M", "link-citations=true");
      for (const b of bibs) pandocArgs.push("--bibliography", b);
    }
    execFileSync("pandoc", pandocArgs, { stdio: "inherit", cwd: tmp });
    body = fs.readFileSync(path.join(tmp, "body.html"), "utf8");
    const m = body.match(/<body[^>]*>([\s\S]*)<\/body>/i);
    if (m) body = m[1];
    const mediaDir = path.join(tmp, "media");
    const IMGS = /\.(png|jpe?g|gif|svg|webp|bmp)$/i;
    if (fs.existsSync(mediaDir)) {
      const moveUp = (dir) => {
        for (const f of fs.readdirSync(dir)) {
          const p = path.join(dir, f);
          if (fs.statSync(p).isDirectory()) moveUp(p);
          else if (IMGS.test(f)) fs.renameSync(p, path.join(outdir, f));
        }
      };
      moveUp(mediaDir);
      body = body.replace(/src="(?:[^"]*\/)?media\//g, 'src="');
    }
  }
} finally {
  fs.rmSync(tmp, { recursive: true, force: true });
}

body = cleanHtml(cleanup(body, slug));

const frontMatter = `---
excerpt: "TODO: one-sentence summary"
# illust: cover.png        # cover image, place it in this folder
# illustClass: noDarkFilter
# date: TODO               # YYYY-MM-DD (or leave out -> "Submitted")
# lang: fr                 # only for French texts
# tags: []
---

`;

fs.writeFileSync(path.join(outdir, "index.njk"), frontMatter + body);
console.log(`\ncreated ${outdir}/index.njk`);
console.log("next: fill the front matter, add the bib entry in BIB/bibM.bib, run npm run bib && npm run build");
