/**
 * Local-calendar date helpers. Completion dates are always local
 * `YYYY-MM-DD` strings; UTC conversion is deliberately avoided to prevent
 * timezone-based off-by-one-day bugs (e.g. a habit checked off at 11 PM
 * shifting to tomorrow after `toISOString()`).
 *
 * Implemented on top of date-fns, which shares the same local-Date semantics:
 * `parseISO` parses `YYYY-MM-DD` as a local date, and all arithmetic/format
 * helpers operate on local calendar fields. The public API is unchanged and
 * stays string-keyed so domain code never handles `Date` objects directly.
 */

import type { Weekday } from "@/types";
import { addDays as dfAddDays, format, isValid, parseISO, startOfWeek } from "date-fns";

const LOCAL_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

/** ISO-weekday names ordered Monday → Sunday, index 0 = Monday. */
const ISO_WEEKDAYS: Weekday[] = [
  "mon",
  "tue",
  "wed",
  "thu",
  "fri",
  "sat",
  "sun",
];

/** Parses a `YYYY-MM-DD` string as a local midnight `Date`. Assumes validity. */
function parseLocalDate(date: string): Date {
  return parseISO(date);
}

/** Formats a local `Date` as a `YYYY-MM-DD` string. */
export function formatLocalDateKey(date: Date): string {
  return format(date, "yyyy-MM-dd");
}

/** Today's date as a local `YYYY-MM-DD` string. */
export function todayLocalDate(): string {
  return formatLocalDateKey(new Date());
}

/**
 * True when `date` is a real calendar date in `YYYY-MM-DD` form.
 * Rejects malformed strings ("2026-8-12"), separators ("2026/08/12"),
 * and impossible dates ("2026-02-30").
 */
export function isValidLocalDate(date: string): boolean {
  if (!LOCAL_DATE_PATTERN.test(date)) {
    return false;
  }
  return isValid(parseISO(date));
}

const MONTH_NAMES = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
] as const;

const WEEKDAY_NAMES = [
  "Sun",
  "Mon",
  "Tue",
  "Wed",
  "Thu",
  "Fri",
  "Sat",
] as const;

/**
 * Human-readable local label for a `YYYY-MM-DD` date, e.g. "Thu, Aug 13".
 * Parses the parts numerically (never via `Date#parse`) so the result is
 * stable across timezones. Callers are expected to pass valid local dates.
 */
export function formatLocalDate(date: string): string {
  const probe = parseLocalDate(date);
  return `${WEEKDAY_NAMES[probe.getDay()]}, ${MONTH_NAMES[probe.getMonth()]} ${probe.getDate()}`;
}

/**
 * The weekday name (`mon`–`sun`, ISO ordering) of a local `YYYY-MM-DD` date.
 *
 * `Date#getDay()` is indexed from Sunday (0 = Sun … 6 = Sat); this shifts it
 * to an ISO week (0 = Mon … 6 = Sun) so callers never deal in `getDay()`
 * numbers. Callers are expected to pass valid local dates.
 */
export function getLocalWeekday(date: string): Weekday {
  const probe = parseLocalDate(date);
  return ISO_WEEKDAYS[(probe.getDay() + 6) % 7];
}

/**
 * The Monday that starts the calendar week containing `date`, as a
 * `YYYY-MM-DD` string. Weeks run Monday → Sunday and are never
 * locale-dependent. A Sunday belongs to the same week as the preceding
 * Monday; the following Monday begins the next week.
 */
export function getWeekStart(date: string): string {
  return formatLocalDateKey(
    startOfWeek(parseLocalDate(date), { weekStartsOn: 1 }),
  );
}

/** `date` plus `days` days, as a `YYYY-MM-DD` string. */
export function addDays(date: string, days: number): string {
  return formatLocalDateKey(dfAddDays(parseLocalDate(date), days));
}

const FULL_MONTH_NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
] as const;

/**
 * e.g. "August 2026" for a `YYYY-MM-DD` date in that month.
 * Parses the parts numerically (never via `Date#parse`).
 */
export function formatLocalMonth(date: string): string {
  const probe = parseLocalDate(date);
  return `${FULL_MONTH_NAMES[probe.getMonth()]} ${probe.getFullYear()}`;
}

/**
 * Local `YYYY-MM-DD` day of a stored ISO timestamp (e.g. a task's `completedAt`).
 * Slicing the ISO string would yield the UTC day, which lands on the wrong local
 * day near midnight; this converts to the local calendar first.
 */
export function localDateKeyFromTimestamp(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value.slice(0, 10) : formatLocalDateKey(date);
}
