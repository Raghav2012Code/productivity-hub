import type { Habit } from "@/types";
import { addDays, getWeekStart, isValidLocalDate, todayLocalDate } from "./dates";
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

/** The local `YYYY-MM-DD` portion of a stored timestamp. */
function toLocalDateKey(value: string): string {
  return value.slice(0, 10);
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
    const successfulByWeek = new Map<string, number>();
    for (const completion of habit.completions) {
      if (!isValidLocalDate(completion.date) || completion.date > today) {
        continue;
      }
      if (isHabitSuccessfulOnDate(habit, completion.date)) {
        const weekKey = getWeekStart(completion.date);
        successfulByWeek.set(weekKey, (successfulByWeek.get(weekKey) ?? 0) + 1);
      }
    }
    let count = 0;
    for (let week = start; ; week = addDays(week, 7)) {
      if ((successfulByWeek.get(week) ?? 0) >= quota) {
        count += 1;
      }
      if (week === end) {
        break;
      }
    }
    return count;
  }

  const start = getHabitTrackingStart(habit);
  let count = 0;
  for (let date = start; date <= today; date = addDays(date, 1)) {
    if (isHabitScheduledForDate(habit, date) && isHabitSuccessfulOnDate(habit, date)) {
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
  const weekKey = getWeekStart(today);
  const monthKey = today.slice(0, 7);
  const successfulThisWeek = habit.completions.reduce(
    (count, completion) =>
      isValidLocalDate(completion.date) &&
      getWeekStart(completion.date) === weekKey &&
      isHabitSuccessfulOnDate(habit, completion.date)
        ? count + 1
        : count,
    0,
  );
  const successfulThisMonth = habit.completions.reduce(
    (count, completion) =>
      isValidLocalDate(completion.date) &&
      completion.date.slice(0, 7) === monthKey &&
      isHabitSuccessfulOnDate(habit, completion.date)
        ? count + 1
        : count,
    0,
  );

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
    const successfulByWeek = new Map<string, number>();
    for (const completion of habit.completions) {
      if (!isValidLocalDate(completion.date) || completion.date > today) {
        continue;
      }
      if (isHabitSuccessfulOnDate(habit, completion.date)) {
        const weekKey = getWeekStart(completion.date);
        successfulByWeek.set(weekKey, (successfulByWeek.get(weekKey) ?? 0) + 1);
      }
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
  const resolvedDays = (() => {
    let count = 0;
    for (let date = start; date <= today; date = addDays(date, 1)) {
      if (isHabitScheduledForDate(habit, date) && date !== today) {
        count += 1;
      }
    }
    return count;
  })();
  if (resolvedDays === 0) {
    return null;
  }
  const successfulDays = (() => {
    let count = 0;
    for (let date = start; date <= today; date = addDays(date, 1)) {
      if (
        isHabitScheduledForDate(habit, date) &&
        date !== today &&
        isHabitSuccessfulOnDate(habit, date)
      ) {
        count += 1;
      }
    }
    return count;
  })();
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
