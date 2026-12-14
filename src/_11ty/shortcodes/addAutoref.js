// utils/addAutoref.mjs
import { DOMParser } from "linkedom";
import fs from "fs";
import { diceCoefficient } from "dice-coefficient";
import memoize from "memoize";

// Strip HTML tags
const stripHTMLTags = (str) => str.replace(/<[^>]*>/g, "");

// Clean text
function clean(text) {
  return stripHTMLTags(text)
    .replace(/[^a-zA-Z\séèë]+/g, " ")
    .toLowerCase()
    .replace(/doi/g, "")
    .replace(/\s\s+/g, " ")
    .replace(/cited on pages sq/g, "")
    .replace(/issn/g, "")
    .replace(/isbn/g, "")
    .replace(/op cit/g, "")
    .replace(/\s\s+/g, " ")
    .replace(/figure/g, "");
}

// Map ID to URL
function idToUrl0(id) {
  let res = "";
  if (fs.existsSync(`./src/publications/chapters/${id}`))
    res = `/publications/chapters/${id}`;
  if (fs.existsSync(`./src/publications/varia/${id}`))
    res = `/publications/varia/${id}`;
  if (fs.existsSync(`./src/publications/books/${id}`))
    res = `/publications/books/${id}`;
  if (fs.existsSync(`./src/publications/articles/${id}`))
    res = `/publications/articles/${id}`;
  return res;
}

const idToUrl = memoize(idToUrl0);

// Is this bibliography entry one of my own publications?
const OWN_DOI = "j.pbiomolbio.2016.07.006";
const normalize = (text) =>
  text
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase();

function isOwnPublication(bibitem) {
  // Entries starting with a dash ("———") repeat the previous entry's authors.
  let item = bibitem;
  while (item?.previousElementSibling && /[—_]/.test(item.innerHTML)) {
    item = item.previousElementSibling;
  }
  const text = normalize(item.innerHTML);
  return text.includes("montevil") || text.includes(OWN_DOI);
}

// Finds the publication whose title best matches `strip` and returns its URL.
// Memoized on `strip` (the bibliography is the same object for a whole build).
const findOriginCache = new Map();
export function findOrigin(strip, bibM) {
  const hit = findOriginCache.get(strip);
  if (hit && hit.bibM === bibM) return hit.res;
  const res = findOriginUncached(strip, bibM);
  findOriginCache.set(strip, { bibM, res });
  return res;
}

function findOriginUncached(strip, bibM) {
  let similarity = 0;
  let resid = "";
  for (const entry in bibM) {
    const txt =
      bibM[entry].title.toLowerCase() +
      bibM[entry]?.["container-title"]?.toLowerCase();
    const test = diceCoefficient(clean(txt), strip.toLowerCase());
    if (test > similarity) {
      similarity = test;
      resid = bibM[entry].id;
    }
  }
  // Special overrides
  if (resid === "2014-LM-ScalingScaleSymmetries")
    resid = "2014-LM-Perspectives-Organisms";
  if (resid === "2018-ML-Big-Data-Biology-ISLS")
    resid = "2018-ML-Big-Data-Biology";

  return idToUrl(resid);
}

export const anchorSvg =
  '<svg  class="svgnofill icon svgleft" role="img" focusable="false" aria-label="Anchor"><use xlink:href="#symbol-anchor" /></svg>';

// Adds a link to the matching article page after each of my own bibliography entries.
async function addAutoref(html, bibM) {
  if (!html.includes("bibitem") && !html.includes("citedbyitem")) return html;

  const document = new DOMParser().parseFromString(html, "text/html");

  for (const bibitem of document.querySelectorAll(
    "li.bibitem,li.citedbyitem",
  )) {
    if (!isOwnPublication(bibitem)) continue;

    const link = document.createElement("a");
    link.setAttribute("href", findOrigin(clean(bibitem.innerHTML), bibM));
    link.setAttribute("class", "anchorlink");
    link.innerHTML = anchorSvg;

    (bibitem.querySelector(":scope > p") ?? bibitem).appendChild(link);
  }

  return document.toString();
}

export default addAutoref;
