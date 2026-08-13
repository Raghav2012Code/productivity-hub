/**
 * Local-calendar date helpers. Completion dates are always local
 * `YYYY-MM-DD` strings; UTC conversion is deliberately avoided to prevent
 * timezone-based off-by-one-day bugs (e.g. a habit checked off at 11 PM
 * shifting to tomorrow after `toISOString()`).
 */

const LOCAL_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

/** Today's date as a local `YYYY-MM-DD` string. */
export function todayLocalDate(): string {
  const now = new Date();
  const year = String(now.getFullYear());
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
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
  const [year, month, day] = date.split("-").map(Number);
  const probe = new Date(year, month - 1, day);
  return (
    probe.getFullYear() === year &&
    probe.getMonth() === month - 1 &&
    probe.getDate() === day
  );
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
  const [year, month, day] = date.split("-").map(Number);
  const probe = new Date(year, month - 1, day);
  return `${WEEKDAY_NAMES[probe.getDay()]}, ${MONTH_NAMES[probe.getMonth()]} ${probe.getDate()}`;
}