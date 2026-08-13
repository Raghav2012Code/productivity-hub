import type { Habit, HabitCompletion, HabitStreakStats } from "@/types";
import {
  formatLocalDateKey,
  getWeekStart,
  isValidLocalDate,
  todayLocalDate,
} from "./dates";
import { isHabitScheduledForDate } from "./schedule";

/**
 * Baseline streak engine (Step 1.8).
 *
 * Pure, deterministic domain logic: it reads a `Habit` and derives
 * `HabitStreakStats`. It never touches IndexedDB/localStorage, never uses
 * React or browser APIs, never mutates the habit, and never persists streak
 * values — streaks are always derived.
 *
 * Grace days are deliberately NOT applied here; that behavior is Step 1.9.
 * `Habit#graceDays` is read nowhere in this module, so this engine computes
 * the strict baseline streak.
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

/** `date` plus `days` days, as a `YYYY-MM-DD` string. */
function addDays(date: string, days: number): string {
  const [year, month, day] = date.split("-").map(Number);
  const probe = new Date(year, month - 1, day);
  probe.setDate(probe.getDate() + days);
  return formatLocalDateKey(probe);
}

/**
 * Current streak: trailing consecutive successes in `periods`.
 * Longest streak: maximum consecutive successes anywhere in `periods`.
 */
function computeStreaks(
  periods: readonly { success: boolean }[],
): HabitStreakStats {
  let current = 0;
  for (let i = periods.length - 1; i >= 0 && periods[i].success; i--) {
    current++;
  }
  let longest = 0;
  let run = 0;
  for (const period of periods) {
    run = period.success ? run + 1 : 0;
    if (run > longest) {
      longest = run;
    }
  }
  return { current, longest };
}

/**
 * Streaks for `everyDay` and `weekdays` habits, whose expected periods are
 * calendar days.
 *
 * The sequence is the expected days from the earliest successful date up to
 * `today`. If the final expected day is `today` but today is not yet
 * successful, today is treated as an incomplete current period and dropped —
 * it neither extends nor breaks the streak. Past expected days are resolved
 * strictly (a miss breaks the streak).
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
  return computeStreaks(expected);
}

/**
 * Streaks for `timesPerWeek` habits, whose expected periods are Monday–Sunday
 * weeks. A week is successful when it contains at least `frequency.count`
 * successful completions (numerical logs must reach the target). Arbitrary
 * days satisfy the quota — no fixed weekdays are assumed.
 *
 * The current week (containing `today`) is dropped when its quota is not met
 * yet, since it is still in progress.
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
  return computeStreaks(weeks);
}