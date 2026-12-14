import { DateTime } from "luxon";
import {
  SUBMITTED,
  isSubmitted,
  sortableDate,
  utcISODate,
} from "../../_utils/dates.js";

// 'Submitted' for works without a date; 'YYYY' -> year; 'YYYYMMDD' -> compact digits;
// any other format string is passed through to luxon.
export const date = (dateValue, format) => {
  if (isSubmitted(dateValue)) return SUBMITTED;
  const dt = DateTime.fromISO(dateValue);
  if (format === "YYYY") return dt.toFormat("yyyy");
  if (format === "YYYYMMDD") return dt.toISODate()?.replaceAll("-", "");
  return dt.toFormat(format);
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
