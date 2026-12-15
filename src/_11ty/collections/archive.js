import { date } from "../filters/dates.js";

const LATEST_COUNT = 3;

/* ---------------- Pure helpers (also registered as template filters) ---------------- */

// Per-item metadata, memoized: reading item.data goes through Eleventy's
// data proxy and was a hotspot in dev builds.
const metaCache = new WeakMap();
const metaOf = (item) => {
  let m = metaCache.get(item);
  if (!m) {
    m = {
      categories: item.data?.category ?? [],
      lang: item.data?.lang ?? "all",
      orderDate: item.data?.orderDate ?? "",
    };
    metaCache.set(item, m);
  }
  return m;
};

export const orderDate = (item) => metaOf(item).orderDate;
export const yearOf = (item) => date(orderDate(item), "YYYY");
const sortKey = (item) =>
  parseInt(orderDate(item).replace(/-/g, "") || "0", 10);

export function matchesTypeLang(item, type, lang) {
  const { categories, lang: itemLang } = metaOf(item);
  const typeOk =
    type === "archives" ? Boolean(categories[0]) : categories.includes(type);
  return typeOk && (lang === "all" || itemLang === lang);
}

// Filter results are memoized per input array (collections are stable
// during a build): archiveTOC re-filters the same lists on every page.
const byTypeLangCache = new WeakMap();
/** Items of one type ("archives" = any categorized item) and language, keeping the input order. */
export const byTypeLang = (items, type, lang) => {
  if (!Array.isArray(items)) return [];
  let m = byTypeLangCache.get(items);
  if (!m) {
    m = new Map();
    byTypeLangCache.set(items, m);
  }
  const key = `${type}|${lang}`;
  if (!m.has(key))
    m.set(key, items.filter((item) => matchesTypeLang(item, type, lang)));
  return m.get(key);
};

const groupCache = new WeakMap();
/** { '2024': [items], 'Submitted': [items], ... } */
export const groupByYear = (items) => {
  if (!Array.isArray(items)) return {};
  let groups = groupCache.get(items);
  if (!groups) {
    groups = {};
    for (const item of items) (groups[yearOf(item)] ??= []).push(item);
    groupCache.set(items, groups);
  }
  return groups;
};

/** Years that have content, most recent first ("Submitted" etc. last).
 * Not insertion order: integer-like object keys always iterate ascending. */
export const yearsOf = (items) => {
  if (!Array.isArray(items)) return [];
  const years = Object.keys(groupByYear(items));
  const numeric = years.filter((y) => /^\d{4}$/.test(y)).sort((a, b) => b - a);
  const other = years.filter((y) => !/^\d{4}$/.test(y));
  return [...numeric, ...other];
};

/** Items of one year, from an already filtered list. */
export const inYear = (items, year) => groupByYear(items)[year] ?? [];

/* ---------------- Collections ---------------- */

// The French site version (/fr/…) mirrors every page; collections count the
// English version only, so archive views and feeds are not doubled.
export const isMainVersion = (item) => !(item.url ?? "").startsWith("/fr/");

/** Every item whose date is not in the future, newest first. Single source for the archive views. */
export function contentItems(collectionApi) {
  const now = Date.now();
  return collectionApi
    .getAll()
    .filter((item) => item.date?.getTime() <= now)
    .filter(isMainVersion)
    .sort((a, b) => sortKey(b) - sortKey(a));
}

const ofType =
  (type, lang = "all") =>
  (collectionApi) =>
    byTypeLang(contentItems(collectionApi), type, lang);

export const archivesall = ofType("archives");
export const publicationsall = ofType("publications");
export const articlesall = ofType("articles");
export const chaptersall = ofType("chapters");
export const booksall = ofType("books");
export const variaall = ofType("varia");
export const talksall = ofType("talks");
export const linksall = ofType("links");

const latest = (type) => (collectionApi) =>
  ofType(type)(collectionApi).slice(0, LATEST_COUNT);
export const latestvideoall = latest("video");
export const latestpublicationsall = latest("publications");
export const latesteventsall = latest("events");

// Archive URL keys: "archive/<contentLang>/<category>[/<year>]" for every
// combination that has content (see src/index-years.njk), where the mega
// archive of all types uses the "archives" category. The site-version prefix
// (/fr) is added by the permalink, not here.
export function allKeys(collectionApi) {
  const keys = new Set();
  collectionApi.getAllSorted().forEach((item) => {
    if (!isMainVersion(item)) return;
    const year = date(orderDate(item), "YYYY");
    const lang = item.data?.lang ?? "all";
    for (const l of ["all", lang]) {
      for (const category of item.data?.category ?? []) {
        keys.add(`archive/${l}/archives`);
        keys.add(`archive/${l}/archives/${year}`);
        keys.add(`archive/${l}/${category}`);
        keys.add(`archive/${l}/${category}/${year}`);
      }
    }
  });
  return [...keys];
}

const yyyymmdd = (value) => parseInt(date(value, "YYYYMMDD"), 10);
export function futureTalks(collectionApi) {
  return collectionApi.getAll().filter((item) => {
    if (!isMainVersion(item)) return false;
    const isTalk = item.data?.category?.includes("talks") ?? false;
    const announced = item.data?.bibentryconf?.fields?.annonce ?? false;
    return (
      isTalk &&
      announced &&
      yyyymmdd(Date.now()) - yyyymmdd(orderDate(item)) <= 0
    );
  });
}
