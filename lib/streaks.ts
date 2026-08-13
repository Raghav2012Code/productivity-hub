import type { Habit, HabitCompletion, HabitStreakStats } from "@/types";
import {
  addDays,
  getWeekStart,
  isValidLocalDate,
  todayLocalDate,
} from "./dates";
import { isHabitScheduledForDate } from "./schedule";

/**
 * Streak engine.
 *
 * Pure, deterministic domain logic: it reads a `Habit` and derives
 * `HabitStreakStats`. It never touches IndexedDB/localStorage, never uses
 * React or browser APIs, never mutates the habit, and never persists streak
 * values — streaks are always derived.
 *
 * Grace days (Step 1.9): `Habit#graceDays` (0 or 1) lets a limited number of
 * missed expected periods be skipped within an otherwise continuous streak.
 * Grace never creates completion records, never counts as success, never
 * changes completion percentages, and never lowers a weekly quota. With
 * `graceDays = 0` the engine is exactly the Step 1.8 strict baseline.
 *
 * `today` is the local calendar date of the snapshot (defaults to the
 * machine's local today). Passing it explicitly keeps results deterministic
 * for tests and future callers that pin the evaluation date.
 */
export function getHabitStreakStats(
  habit: Habit,
  today: string = todayLocalDate(),
): HabitStreakStats {
  if (habit.frequency.kind === "timesPerWeek") {
    return weeklyStreakStats(habit, today);
  }
  return dailyStreakStats(habit, today);
}

/**
 * Whether a completion record counts as a successful period.
 * Binary habits: any record. Numerical habits: only when `value >= target`.
 */
function isCompletionSuccessful(
  completion: HabitCompletion,
  habit: Habit,
): boolean {
  if (habit.target.kind === "numerical") {
    return completion.value >= habit.target.amount;
  }
  return true;
}

/**
 * Maps each successful date (valid, <= `today`) to `true`, treating duplicate
 * dates as a single calendar date. Below-target numerical logs are omitted.
 */
function buildSuccessByDate(habit: Habit, today: string): Map<string, boolean> {
  const byDate = new Map<string, boolean>();
  for (const completion of habit.completions) {
    if (!isValidLocalDate(completion.date) || completion.date > today) {
      continue;
    }
    if (isCompletionSuccessful(completion, habit)) {
      byDate.set(completion.date, true);
    }
  }
  return byDate;
}

/**
 * Whether `date` counts as a successful period for `habit`, using the same
 * rule as the streak engine: binary habits succeed with any completion record;
 * numerical habits succeed only when the recorded value reaches the target.
 * Pure and derived, like the streak engine it belongs to.
 */
export function isHabitSuccessfulOnDate(
  habit: Habit,
  date: string,
): boolean {
  const completion = habit.completions.find((entry) => entry.date === date);
  return completion !== undefined && isCompletionSuccessful(completion, habit);
}

/**
 * Derives current and longest streaks from a chronological list of resolved
 * expected periods.
 *
 * A streak is a maximal run of consecutive expected periods in which every
 * gap between successive successful periods contains at most `graceDays`
 * missed periods. Covered misses never count as successes and never appear in
 * the data — grace only keeps the run continuous. A run is anchored by a
 * successful period, so leading/trailing misses are not part of any run's
 * `longest` value.
 *
 * - longest: length of the longest run anywhere in the history.
 * - current: the trailing run ending at the latest successful period while it
 *   is still alive, i.e. internal gaps are within the grace allowance. Misses
 *   after the latest success may extend it only if the trailing miss run does
 *   not exceed `graceDays`; otherwise the current streak is broken and reports
 *   0. With `graceDays = 0` this is exactly the Step 1.8 strict trailing
 *   count (any trailing miss ends the streak).
 */
function computeStreaks(
  periods: readonly { success: boolean }[],
  graceDays: 0 | 1,
): HabitStreakStats {
  const successIndexes: number[] = [];
  for (let i = 0; i < periods.length; i++) {
    if (periods[i].success) {
      successIndexes.push(i);
    }
  }
  if (successIndexes.length === 0) {
    return { current: 0, longest: 0 };
  }

  let longest = 0;
  let groupStart = successIndexes[0];
  let previousSuccess = successIndexes[0];
  for (let s = 1; s < successIndexes.length; s++) {
    const index = successIndexes[s];
    const missesBetween = index - previousSuccess - 1;
    if (missesBetween > graceDays) {
      longest = Math.max(longest, previousSuccess - groupStart + 1);
      groupStart = index;
    }
    previousSuccess = index;
  }
  const runEndingAtLatestSuccess = previousSuccess - groupStart + 1;
  longest = Math.max(longest, runEndingAtLatestSuccess);

  const latestSuccess = successIndexes[successIndexes.length - 1];
  const trailingMisses = periods.length - 1 - latestSuccess;
  const current =
    trailingMisses > graceDays ? 0 : runEndingAtLatestSuccess + trailingMisses;
  return { current, longest };
}

/**
 * Streaks for `everyDay` and `weekdays` habits, whose expected periods are
 * calendar days.
 *
 * The sequence is the expected days from the earliest successful date up to
 * `today`. If the final expected day is `today` but today is not yet
 * successful, today is treated as an incomplete current period and dropped —
 * it neither extends nor breaks the streak and never consumes grace. Past
 * expected days are resolved strictly; `graceDays` covers up to that many
 * missed days within a continuous run.
 */
function dailyStreakStats(habit: Habit, today: string): HabitStreakStats {
  const successByDate = buildSuccessByDate(habit, today);
  let earliest: string | undefined;
  for (const date of successByDate.keys()) {
    if (earliest === undefined || date < earliest) {
      earliest = date;
    }
  }
  if (earliest === undefined) {
    return { current: 0, longest: 0 };
  }

  const expected: Array<{ date: string; success: boolean }> = [];
  for (let date = earliest; date <= today; date = addDays(date, 1)) {
    if (!isHabitScheduledForDate(habit, date)) {
      continue;
    }
    expected.push({ date, success: successByDate.has(date) });
  }

  const last = expected[expected.length - 1];
  if (last && last.date === today && !last.success) {
    expected.pop();
  }
  return computeStreaks(expected, habit.graceDays);
}

/**
 * Streaks for `timesPerWeek` habits, whose expected periods are Monday–Sunday
 * weeks. A week is successful when it contains at least `frequency.count`
 * successful completions (numerical logs must reach the target); grace never
 * lowers that quota — a week failing the quota is simply a missed period that
 * `graceDays` may cover in the streak sequence. Arbitrary days satisfy the
 * quota — no fixed weekdays are assumed.
 *
 * The current week (containing `today`) is dropped when its quota is not met
 * yet, since it is still in progress and must not consume grace.
 */
function weeklyStreakStats(habit: Habit, today: string): HabitStreakStats {
  const frequency = habit.frequency;
  if (frequency.kind !== "timesPerWeek") {
    throw new Error("weekly streaks require a timesPerWeek habit");
  }
  const successByDate = buildSuccessByDate(habit, today);
  const quota = frequency.count;
  const currentWeek = getWeekStart(today);

  const successCountByWeek = new Map<string, number>();
  let earliestWeek: string | undefined;
  for (const date of successByDate.keys()) {
    const weekKey = getWeekStart(date);
    successCountByWeek.set(weekKey, (successCountByWeek.get(weekKey) ?? 0) + 1);
    if (earliestWeek === undefined || weekKey < earliestWeek) {
      earliestWeek = weekKey;
    }
  }
  if (earliestWeek === undefined) {
    return { current: 0, longest: 0 };
  }

  const weeks: Array<{ key: string; success: boolean }> = [];
  for (let week = earliestWeek; ; week = addDays(week, 7)) {
    weeks.push({ key: week, success: (successCountByWeek.get(week) ?? 0) >= quota });
    if (week === currentWeek) {
      break;
    }
  }

  const last = weeks[weeks.length - 1];
  if (last.key === currentWeek && !last.success) {
    weeks.pop();
  }
  return computeStreaks(weeks, habit.graceDays);
}