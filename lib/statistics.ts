import type { Habit } from "@/types";
import {
  addDays,
  getWeekStart,
  isValidLocalDate,
  localDateKeyFromTimestamp,
  todayLocalDate,
} from "./dates";
import { isHabitScheduledForDate } from "./schedule";
import { getHabitStreakStats, isHabitSuccessfulOnDate } from "./streaks";

/** A completion rate as a percentage in [0, 100]; `null` when no resolved periods exist. */
export type CompletionRate = number | null;

/** Per-habit statistics, all derived — never persisted. */
export interface HabitStatistics {
  habit: Habit;
  /** Current streak in days/weeks (0 when none is active). */
  currentStreak: number;
  /** Longest streak ever achieved. */
  longestStreak: number;
  /** Number of successful expected periods over the habit's tracked lifetime. */
  totalSuccessful: number;
  /** Completion rate (0–100) or `null` when no resolved expected periods exist yet. */
  completionRate: CompletionRate;
  /** Successful completions in the Monday–Sunday week containing `today`. */
  successfulThisWeek: number;
  /** Successful completions in the calendar month containing `today`. */
  successfulThisMonth: number;
  /**
   * Number of calendar days that have been tracked: the span from the
   * habit's first completion (or creation, when there are none) up to and
   * including `today`. Clamped to at least 1.
   */
  daysTracked: number;
}

/** Aggregate statistics across all habits. */
export interface HabitAggregateStats {
  total: number;
  active: number;
  archived: number;
  /** Sum of `totalSuccessful` across every habit. */
  totalSuccessful: number;
  /**
   * Mean completion rate across all habits, or `null` when no habit has any
   * resolved expected period (each habit contributes its own rate).
   */
  averageCompletionRate: CompletionRate;
  /** Highest `currentStreak` across all habits (0 when none is active). */
  longestActiveStreak: number;
  /**
   * The best-performing habit, or `undefined` when there are no habits.
   * Ranked by completion rate (higher is better), then longest streak, then
   * total successful completions. Habits with no resolved periods tie at the
   * bottom and are ordered by name.
   */
  bestPerformingHabit: Habit | undefined;
}

/** Aggregated statistics for one habit, plus its identity for the UI. */
export interface HabitPerformanceStat {
  habitId: string;
  name: string;
  status: Habit["status"];
  /** Completion rate (0–100) or `null` when no resolved expected periods exist. */
  completionRate: CompletionRate;
  currentStreak: number;
  longestStreak: number;
  totalSuccessful: number;
  successfulThisWeek: number;
  successfulThisMonth: number;
  daysTracked: number;
}

/**
 * The local calendar date the habit began being tracked: its creation date.
 * Expected periods run from here, so leading days before the first completion
 * are still resolved (and count against the completion rate).
 */
export function getHabitTrackingStart(habit: Habit): string {
  return toLocalDateKey(habit.createdAt);
}

/** The local `YYYY-MM-DD` portion of a stored timestamp, in local time. */
function toLocalDateKey(value: string): string {
  return localDateKeyFromTimestamp(value);
}

/**
 * Number of calendar days in `[start, today]` (inclusive) on which `habit` is
 * scheduled. Uses arithmetic instead of a per-day loop:
 * - `everyDay`: every day in the range.
 * - `weekdays`: counts each configured weekday that occurs in the range.
 * - `timesPerWeek`: no fixed scheduled days (returns 0, matching
 *   `isHabitScheduledForDate`).
 */
function countScheduledDaysInRange(
  habit: Habit,
  start: string,
  today: string,
): number {
  if (habit.frequency.kind !== "everyDay" && habit.frequency.kind !== "weekdays") {
    return 0;
  }
  const startMs = new Date(`${start}T00:00:00`).getTime();
  const endMs = new Date(`${today}T00:00:00`).getTime();
  const totalDays = Math.round((endMs - startMs) / 86_400_000) + 1;
  if (totalDays <= 0) return 0;

  if (habit.frequency.kind === "everyDay") {
    return totalDays;
  }

  // Count each configured weekday by iterating at most 7 anchor days, not the
  // whole range. For each weekday, count full 7-day cycles plus the partial
  // leading/trailing days.
  const startDate = new Date(startMs);
  const startIso = (startDate.getDay() + 6) % 7; // Monday = 0
  let count = 0;
  for (const weekday of habit.frequency.weekdays) {
    const target = WEEKDAY_ISO[weekday];
    // Days until the first occurrence of this weekday at or after start.
    const firstOffset = (target - startIso + 7) % 7;
    if (firstOffset >= totalDays) continue;
    const remaining = totalDays - firstOffset;
    count += Math.floor((remaining + 6) / 7);
  }
  return count;
}

const WEEKDAY_ISO: Record<string, number> = {
  mon: 0,
  tue: 1,
  wed: 2,
  thu: 3,
  fri: 4,
  sat: 5,
  sun: 6,
};

/**
 * The set of calendar dates on which `habit` has a successful completion up
 * to and including `today` (deduped; invalid dates and future dates excluded).
 * Success uses the same rule as the streak engine: binary habits succeed with
 * any record; numerical habits only when the recorded value reaches the target.
 */
function getHabitSuccessDates(habit: Habit, today: string): Set<string> {
  const dates = new Set<string>();
  for (const completion of habit.completions) {
    if (!isValidLocalDate(completion.date) || completion.date > today) {
      continue;
    }
    if (isHabitSuccessfulOnDate(habit, completion.date)) {
      dates.add(completion.date);
    }
  }
  return dates;
}

/**
 * Number of successful expected periods for the habit over its tracked
 * lifetime. `today` pins the snapshot for tests.
 */
export function getHabitTotalSuccessful(
  habit: Habit,
  today: string = todayLocalDate(),
): number {
  if (habit.frequency.kind === "timesPerWeek") {
    const quota = habit.frequency.count;
    const start = getWeekStart(getHabitTrackingStart(habit));
    const end = getWeekStart(today);
    if (!isValidLocalDate(start) || !isValidLocalDate(end)) {
      return 0;
    }
    const successDates = getHabitSuccessDates(habit, today);
    const successfulByWeek = new Map<string, number>();
    for (const date of successDates) {
      const weekKey = getWeekStart(date);
      successfulByWeek.set(weekKey, (successfulByWeek.get(weekKey) ?? 0) + 1);
    }
    let count = 0;
    for (let week = start; week <= end; week = addDays(week, 7)) {
      if ((successfulByWeek.get(week) ?? 0) >= quota) {
        count += 1;
      }
    }
    return count;
  }

  const start = getHabitTrackingStart(habit);
  const successDates = getHabitSuccessDates(habit, today);
  let count = 0;
  for (const date of successDates) {
    if (date >= start && isHabitScheduledForDate(habit, date)) {
      count += 1;
    }
  }
  return count;
}

/**
 * Per-habit statistics for every habit. Pure and deterministic: the current
 * date defaults to the machine's local today, and passing `today` explicitly
 * pins the snapshot for tests.
 */
export function getHabitStatistics(
  habit: Habit,
  today: string = todayLocalDate(),
): HabitStatistics {
  const { current, longest } = getHabitStreakStats(habit, today);
  const totalSuccessful = getHabitTotalSuccessful(habit, today);
  const successDates = getHabitSuccessDates(habit, today);
  const weekKey = getWeekStart(today);
  const monthKey = today.slice(0, 7);
  let successfulThisWeek = 0;
  let successfulThisMonth = 0;
  for (const date of successDates) {
    if (getWeekStart(date) === weekKey) {
      successfulThisWeek += 1;
    }
    if (date.slice(0, 7) === monthKey) {
      successfulThisMonth += 1;
    }
  }

  const start = getHabitTrackingStart(habit);
  const daysTracked = Math.max(
    1,
    Math.round((new Date(`${today}T00:00:00`).getTime() - new Date(`${start}T00:00:00`).getTime()) / 86_400_000) + 1,
  );

  const completionRate = getHabitCompletionRate(habit, today);

  return {
    habit,
    currentStreak: current,
    longestStreak: longest,
    totalSuccessful,
    completionRate,
    successfulThisWeek,
    successfulThisMonth,
    daysTracked,
  };
}

/**
 * Completion rate (0–100) as successful expected periods ÷ resolved expected
 * periods, or `null` when no period is resolved yet.
 *
 * The rate respects the habit's frequency: `everyDay` and `weekdays` habits
 * have one expected period per scheduled day; `timesPerWeek` habits have one
 * expected period per week with a quota of `frequency.count` successful
 * completions. A resolved period is one whose window has fully passed —
 * today's period is excluded while it is still in progress, and `timesPerWeek`
 * habits exclude the current, still-incomplete week.
 */
export function getHabitCompletionRate(
  habit: Habit,
  today: string = todayLocalDate(),
): CompletionRate {
  if (habit.frequency.kind === "timesPerWeek") {
    const quota = habit.frequency.count;
    const start = getWeekStart(getHabitTrackingStart(habit));
    const currentWeek = getWeekStart(today);
    if (!isValidLocalDate(start) || !isValidLocalDate(currentWeek)) {
      return null;
    }
    const successDates = getHabitSuccessDates(habit, today);
    const successfulByWeek = new Map<string, number>();
    for (const date of successDates) {
      const weekKey = getWeekStart(date);
      successfulByWeek.set(weekKey, (successfulByWeek.get(weekKey) ?? 0) + 1);
    }
    let successfulWeeks = 0;
    let resolvedWeeks = 0;
    for (let week = start; week < currentWeek; week = addDays(week, 7)) {
      resolvedWeeks += 1;
      if ((successfulByWeek.get(week) ?? 0) >= quota) {
        successfulWeeks += 1;
      }
    }
    if (resolvedWeeks === 0) {
      return null;
    }
    return Math.round((successfulWeeks / resolvedWeeks) * 100);
  }

  const start = getHabitTrackingStart(habit);
  const successDates = getHabitSuccessDates(habit, today);
  // Number of resolved (fully past, non-today) scheduled days in [start, today].
  let resolvedDays = countScheduledDaysInRange(habit, start, today) - (isHabitScheduledForDate(habit, today) ? 1 : 0);
  if (resolvedDays < 0) {
    resolvedDays = 0;
  }
  if (resolvedDays === 0) {
    return null;
  }
  let successfulDays = 0;
  for (const date of successDates) {
    if (
      date >= start &&
      date !== today &&
      isHabitScheduledForDate(habit, date)
    ) {
      successfulDays += 1;
    }
  }
  return Math.round((successfulDays / resolvedDays) * 100);
}

/**
 * Aggregate statistics across all habits, derived from each habit's
 * per-habit statistics. `today` pins the snapshot for tests.
 */
export function getHabitAggregateStatistics(
  habits: readonly Habit[],
  today: string = todayLocalDate(),
): HabitAggregateStats {
  const allStats = habits.map((habit) => getHabitStatistics(habit, today));
  const total = allStats.length;
  const active = allStats.filter((stats) => stats.habit.status === "active").length;
  const archived = total - active;
  const totalSuccessful = allStats.reduce(
    (sum, stats) => sum + stats.totalSuccessful,
    0,
  );
  const rateValues = allStats
    .map((stats) => stats.completionRate)
    .filter((rate): rate is number => rate !== null);
  const averageCompletionRate =
    rateValues.length === 0
      ? null
      : Math.round(rateValues.reduce((sum, rate) => sum + rate, 0) / rateValues.length);
  const longestActiveStreak = allStats.reduce(
    (max, stats) => Math.max(max, stats.currentStreak),
    0,
  );
  const bestPerformingHabit = findBestPerformingHabit(allStats);

  return {
    total,
    active,
    archived,
    totalSuccessful,
    averageCompletionRate,
    longestActiveStreak,
    bestPerformingHabit,
  };
}

/**
 * Per-habit statistics for the "Habit performance" table, in display order
 * (best first). `today` pins the snapshot for tests.
 */
export function getHabitPerformanceStats(
  habits: readonly Habit[],
  today: string = todayLocalDate(),
): HabitPerformanceStat[] {
  const stats = habits.map((habit) => getHabitStatistics(habit, today));
  const rankValue = (habitStats: HabitStatistics) =>
    habitStats.completionRate ?? -1;
  return [...stats]
    .sort(
      (a, b) =>
        rankValue(b) - rankValue(a) ||
        b.longestStreak - a.longestStreak ||
        b.totalSuccessful - a.totalSuccessful ||
        a.habit.name.localeCompare(b.habit.name),
    )
    .map(({ habit, ...rest }) => ({
      habitId: habit.id,
      name: habit.name,
      status: habit.status,
      ...rest,
    }));
}

/** Picks the single best-performing habit using the completion-rate-first ranking. */
function findBestPerformingHabit(
  stats: readonly HabitStatistics[],
): Habit | undefined {
  if (stats.length === 0) {
    return undefined;
  }
  return stats.reduce((best, candidate) =>
    compareHabitPerformance(candidate, best) > 0 ? candidate : best,
  ).habit;
}

/**
 * Compares two habits' performance: completion rate first, then longest
 * streak, then total successful completions. Returns > 0 when `a` ranks
 * above `b`; habits with no resolved periods tie at the bottom.
 */
function compareHabitPerformance(
  a: HabitStatistics,
  b: HabitStatistics,
): number {
  const rateA = a.completionRate ?? -1;
  const rateB = b.completionRate ?? -1;
  if (rateA !== rateB) {
    return rateA - rateB;
  }
  if (a.longestStreak !== b.longestStreak) {
    return a.longestStreak - b.longestStreak;
  }
  return a.totalSuccessful - b.totalSuccessful;
}
