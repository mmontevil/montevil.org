// utils/addAutoref.mjs
import { DOMParser } from "linkedom";
import fs from "fs";
import memoize from "memoize";
import { makeDiceIndex, bestDiceMatch } from "../../_utils/dice.js";
import { readFromCache, writeToCache } from "../../_utils/cache.js";

// Strip HTML tags
const stripHTMLTags = (str) => str.replace(/<[^>]*>/g, "");

// Clean text
export function clean(text) {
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
    res = `/publications/chapters/${id}/`;
  if (fs.existsSync(`./src/publications/varia/${id}`))
    res = `/publications/varia/${id}/`;
  if (fs.existsSync(`./src/publications/books/${id}`))
    res = `/publications/books/${id}/`;
  if (fs.existsSync(`./src/publications/articles/${id}`))
    res = `/publications/articles/${id}/`;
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
  // Entries starting with a dash ("———.") repeat the previous entry's authors.
  // Anchor at the start of the text: a bare /[—_]/ would also match URLs
  // containing "_" and skip past the named entry.
  const isDashEntry = (el) => /^\s*[—–_]{3,}/.test(stripHTMLTags(el.innerHTML));
  let item = bibitem;
  while (item?.previousElementSibling && isDashEntry(item)) {
    item = item.previousElementSibling;
  }
  const text = normalize(item.innerHTML);
  return text.includes("montevil") || text.includes(OWN_DOI);
}

// Finds the publication whose title best matches `strip` and returns its URL.
// Learned matches, persisted to _cache/autoref.json (see saveAutorefCache):
// cleaned citation text -> { doi, url }. Consulted before the dice matching,
// so matches become exact and stable across builds. Invalidated when
// _cache/bibM.json changes (fingerprint = mtime+size). `_scripts/apply-autoref.mjs`
// can write the DOIs back into the source files, manually and reviewable.
const AUTOREF_CACHE = "_cache/autoref.json";
const BIB_FILE = "_cache/bibM.json";
const learned = loadLearned();

function loadLearned() {
  try {
    const raw = readFromCache(AUTOREF_CACHE, null);
    const st = fs.statSync(BIB_FILE);
    if (raw?.fp && raw.fp.mtime === st.mtimeMs && raw.fp.size === st.size) {
      return new Map(Object.entries(raw.matches || {}));
    }
  } catch {}
  return new Map();
}

export function saveAutorefCache() {
  const st = fs.statSync(BIB_FILE);
  writeToCache(
    {
      fp: { mtime: st.mtimeMs, size: st.size },
      matches: Object.fromEntries(learned),
    },
    AUTOREF_CACHE,
  );
}

// Memoized on `strip` (the bibliography is the same object for a whole build).
const findOriginCache = new Map();
export function findOrigin(strip, bibM) {
  const l = learned.get(strip);
  if (l) return l.url;
  const hit = findOriginCache.get(strip);
  if (hit && hit.bibM === bibM) return hit.res;
  const entry = findOriginEntry(strip, bibM);
  const res = entry ? idToUrl(entry.id) : "";
  findOriginCache.set(strip, { bibM, res });
  if (res) learned.set(strip, { doi: entry.doi, title: entry.title, url: res });
  return res;
}

// Cleaned, lowercased titles + bigram index per bibliography, computed once
// per build (findOrigin runs per citation strip, and this loop is
// O(strips × entries)).
const cleanedBibCache = new WeakMap();
function cleanedBibEntries(bibM) {
  let arr = cleanedBibCache.get(bibM);
  if (!arr) {
    const entries = Object.values(bibM).map((e) => ({
      txt: clean(
        e.title.toLowerCase() + e?.["container-title"]?.toLowerCase(),
      ),
      id: e.id,
      doi: e.DOI || e.doi || null,
      title: e.title || null, // kept so _cache/autoref.json is reviewable
    }));
    arr = { entries, dice: makeDiceIndex(entries.map((e) => e.txt)) };
    cleanedBibCache.set(bibM, arr);
  }
  return arr;
}

// Best-matching bibM entry for a cleaned citation text (dice over titles).
function findOriginEntry(strip, bibM) {
  const { entries, dice } = cleanedBibEntries(bibM);
  const needle = strip.toLowerCase();
  const { index: best } = bestDiceMatch(needle, dice);
  let id = best >= 0 ? entries[best].id : "";
  // Special overrides
  if (id === "2014-LM-ScalingScaleSymmetries")
    id = "2014-LM-Perspectives-Organisms";
  if (id === "2018-ML-Big-Data-Biology-ISLS")
    id = "2018-ML-Big-Data-Biology";

  return entries.find((e) => e.id === id) || null;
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
