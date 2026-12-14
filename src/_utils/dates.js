import { DateTime } from 'luxon';

// Works without a publication date display as "Submitted".
// Internally they sort as year 2100 (top of newest-first lists).
export const SUBMITTED = 'Submitted';
export const SUBMITTED_SORT_DATE = '2100-01-01';

export const isSubmitted = (value) =>
  !value || value === SUBMITTED || value === SUBMITTED_SORT_DATE;

/** Display value: 'Submitted' for the sentinel, otherwise the input unchanged. */
export const displayDate = (value) => (isSubmitted(value) ? SUBMITTED : value);

/** orderDate for sorting: maps a 'Submitted' datepub to the 2100 sentinel. */
export const sortableDate = (datepub) =>
  datepub === SUBMITTED ? SUBMITTED_SORT_DATE : datepub;

/** UTC 'YYYY-MM-DD' of a Date object; non-Dates pass through (formatDateUTC). */
export const utcISODate = (date) => {
  if (!(date instanceof Date)) return date;
  return DateTime.fromJSDate(date, { zone: 'utc' }).toISODate();
};
