import { DateTime } from "luxon";
import {
  SUBMITTED,
  isSubmitted,
  sortableDate,
  utcISODate,
} from "../../_utils/dates.js";

// 'Submitted' for works without a date; 'YYYY' -> year; 'YYYYMMDD' -> compact digits;
// any other format string is passed through to luxon.
// Memoized: archive filters call this per item per filter invocation, and
// luxon parsing dominated dev build time.
const dateCache = new Map();
const DATE_CACHE_MAX = 5000;
export const date = (dateValue, format) => {
  const key = `${dateValue}|${format}`;
  if (dateCache.has(key)) return dateCache.get(key);
  let res;
  if (isSubmitted(dateValue)) res = SUBMITTED;
  else {
    const dt = DateTime.fromISO(dateValue);
    if (format === "YYYY") res = dt.toFormat("yyyy");
    else if (format === "YYYYMMDD") res = dt.toISODate()?.replaceAll("-", "");
    else res = dt.toFormat(format);
  }
  if (dateCache.size >= DATE_CACHE_MAX) dateCache.clear();
  dateCache.set(key, res);
  return res;
};

const localeOf = (lang) => (lang === "fr" ? "fr" : "en");

export const formattedDate = (dateValue, lang) =>
  DateTime.fromISO(dateValue).setLocale(localeOf(lang)).toFormat("dd LLL yyyy");

export const formattedDateShort = (dateValue, lang) =>
  DateTime.fromISO(dateValue).setLocale(localeOf(lang)).toFormat("LLL yyyy");

export const attributeDate = (dateValue) =>
  DateTime.fromISO(dateValue).toISODate();

export const toDate = (dateValue) =>
  DateTime.fromISO(dateValue).toFormat("yyyy-LL-dd'T'TTZZ");

export const formatDateUTC = (date) => utcISODate(date);

// re-exported so they register as filters too (eleventy.config.js addAll)
export { isSubmitted, sortableDate };
