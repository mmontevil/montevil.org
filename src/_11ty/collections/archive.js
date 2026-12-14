import { date } from "../filters/dates.js";

const LATEST_COUNT = 3;

/* ---------------- Pure helpers (also registered as template filters) ---------------- */

export const orderDate = (item) => item.data?.orderDate ?? "";
export const yearOf = (item) => date(orderDate(item), "YYYY");
const sortKey = (item) =>
  parseInt(orderDate(item).replace(/-/g, "") || "0", 10);

export function matchesTypeLang(item, type, lang) {
  const categories = item.data?.category ?? [];
  const typeOk =
    type === "archives" ? Boolean(categories[0]) : categories.includes(type);
  return typeOk && (lang === "all" || item.data.lang === lang);
}

/** Items of one type ("archives" = any categorized item) and language, keeping the input order. */
export const byTypeLang = (items, type, lang) =>
  Array.isArray(items)
    ? items.filter((item) => matchesTypeLang(item, type, lang))
    : [];

/** { '2024': [items], 'Submitted': [items], ... } */
export const groupByYear = (items) => {
  const groups = {};
  if (!Array.isArray(items)) return groups;
  for (const item of items) (groups[yearOf(item)] ??= []).push(item);
  return groups;
};

/** Years that have content, in the order they first appear. */
export const yearsOf = (items) =>
  Array.isArray(items) ? [...new Set(items.map(yearOf))] : [];

/** Items of one year, from an already filtered list. */
export const inYear = (items, year) => groupByYear(items)[year] ?? [];

/* ---------------- Collections ---------------- */

/** Every item whose date is not in the future, newest first. Single source for the archive views. */
export function contentItems(collectionApi) {
  const now = Date.now();
  return collectionApi
    .getAll()
    .filter((item) => item.date?.getTime() <= now)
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

// "<lang>/<category>[/<year>]" for every combination that has content,
// used to generate the archive pages (see src/index-years.njk).
export function allKeys(collectionApi) {
  const keys = new Set();
  collectionApi.getAllSorted().forEach((item) => {
    const year = date(orderDate(item), "YYYY");
    const lang = item.data?.lang ?? "all";
    for (const category of item.data?.category ?? []) {
      for (const l of ["all", lang]) {
        keys.add(`${l}/archives`);
        keys.add(`${l}/archives/${year}`);
        keys.add(`${l}/${category}`);
        keys.add(`${l}/${category}/${year}`);
      }
    }
  });
  return [...keys];
}

const yyyymmdd = (value) => parseInt(date(value, "YYYYMMDD"), 10);
export function futureTalks(collectionApi) {
  return collectionApi.getAll().filter((item) => {
    const isTalk = item.data?.category?.includes("talks") ?? false;
    const announced = item.data?.bibentryconf?.fields?.annonce ?? false;
    return (
      isTalk &&
      announced &&
      yyyymmdd(Date.now()) - yyyymmdd(orderDate(item)) <= 0
    );
  });
}
