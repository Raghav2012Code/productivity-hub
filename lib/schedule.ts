import type { Habit } from "@/types";
import { getLocalWeekday, getWeekStart, isValidLocalDate } from "./dates";

/**
 * Whether `habit` is active and relevant on `date`.
 *
 * "Relevant" is the dashboard's definition of a habit that can be worked on
 * today: `everyDay` habits every day, `weekdays` habits on their configured
 * days, and `timesPerWeek` habits on any day (they have a weekly quota rather
 * than fixed days). Archived habits are never relevant.
 */
export function isHabitRelevantOnDate(habit: Habit, date: string): boolean {
  if (habit.status !== "active") {
    return false;
  }
  if (habit.frequency.kind === "timesPerWeek") {
    return isValidLocalDate(date);
  }
  return isHabitScheduledForDate(habit, date);
}

/**
 * Filters active habits to those relevant on `date`.
 * Pure and derived; reuses `isHabitRelevantOnDate`.
 */
export function getHabitsRelevantOnDate(
  habits: readonly Habit[],
  date: string,
): Habit[] {
  return habits.filter((habit) => isHabitRelevantOnDate(habit, date));
}

/**
 * Whether the habit's frequency designates `date` as a scheduled day.
 *
 * - `everyDay`: every valid calendar date is scheduled.
 * - `weekdays`: scheduled only on the configured weekdays.
 * - `timesPerWeek`: there is no fixed scheduled weekday — the habit has a
 *   weekly quota instead (e.g. "3 times this week"). Such a habit converts a
 *   weekly target into per-date scheduling only through
 *   `getWeekCompletionCount`, so this returns `false` to keep the two
 *   concepts distinct.
 *
 * Purely derived from the frequency; never reads or mutates storage. Invalid
 * dates are not scheduled. Archived habits are evaluated the same way.
 */
export function isHabitScheduledForDate(habit: Habit, date: string): boolean {
  if (!isValidLocalDate(date)) {
    return false;
  }
  if (habit.frequency.kind === "everyDay") {
    return true;
  }
  if (habit.frequency.kind === "weekdays") {
    return habit.frequency.weekdays.includes(getLocalWeekday(date));
  }
  return false;
}

/**
 * Number of completion records for `habit` that fall in the Monday–Sunday
 * calendar week containing `date`.
 *
 * Counts distinct dates (storage already enforces one record per date) and
 * only valid calendar dates. For numerical habits a logged record counts for
 * the weekly frequency whether or not its value reached the target — that
 * "attempted vs achieved" distinction is handled elsewhere. For a
 * `timesPerWeek` habit, compare the result against `frequency.count`.
 */
export function getWeekCompletionCount(habit: Habit, date: string): number {
  if (!isValidLocalDate(date)) {
    return 0;
  }
  const weekKey = getWeekStart(date);
  return habit.completions.reduce(
    (count, completion) =>
      isValidLocalDate(completion.date) &&
      getWeekStart(completion.date) === weekKey
        ? count + 1
        : count,
    0,
  );
}