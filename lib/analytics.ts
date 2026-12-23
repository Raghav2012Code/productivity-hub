import type { Habit, Task } from "@/types";
import {
  addDays,
  getLocalWeekday,
  getWeekStart,
  isValidLocalDate,
  localDateKeyFromTimestamp,
  todayLocalDate,
} from "./dates";
import type { HabitStatistics } from "./statistics";
import { getHabitStatistics } from "./statistics";
import { isHabitSuccessfulOnDate } from "./streaks";
import {
  isRecurringTask,
  isTaskOutstandingOverdue,
} from "./tasks";
import { getDailyProductivityScore } from "./productivity";

// ---------------------------------------------------------------------------
// Activity heatmap
// ---------------------------------------------------------------------------

/** A single day cell in the heatmap. */
export interface HeatmapDayCell {
  /** Local `YYYY-MM-DD` key. */
  date: string;
  /** Successful habit completions on the date (archived excluded). */
  habitCompletions: number;
  /** Non-archived tasks completed on the date. */
  taskCompletions: number;
  /** Combined activity count. */
  total: number;
}

/** One Monday-start row in the heatmap. */
export interface HeatmapWeekRow {
  /** Local `YYYY-MM-DD` of the Monday starting the row. */
  weekStart: string;
  /** Seven cells, Monday → Sunday; future/invalid days are `null`. */
  days: Array<HeatmapDayCell | null>;
}

/** The full heatmap: weekly rows over a trailing window. */
export interface ActivityHeatmap {
  /** Rows, oldest week first. */
  weeks: HeatmapWeekRow[];
  /** The Sunday ending the heatmap (the Monday of `today`'s week + 6). */
  endDate: string;
  /** Start date of the window (Monday of the first row). */
  startDate: string;
}

const WEEKDAYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"] as const;

/**
 * Builds a GitHub-style activity heatmap for the trailing `weeks` weeks ending
 * with the week containing `today`. Each Monday-start row has seven cells;
 * dates after `today` are `null`. Local calendar dates throughout.
 */
export function buildActivityHeatmap(
  habits: readonly Habit[],
  tasks: readonly Task[],
  today: string = todayLocalDate(),
  weeks = 12,
): ActivityHeatmap {
  const thisWeekStart = getWeekStart(today);
  const startWeek = addDays(thisWeekStart, -(weeks - 1) * 7);
  const endDate = addDays(thisWeekStart, 6);

  const habitCountByDate = new Map<string, number>();
  for (const habit of habits) {
    // Build the set of successful dates once per habit (deduped) instead of
    // re-scanning completions for every date in the window.
    const successDates = new Set<string>();
    for (const completion of habit.completions) {
      if (!isValidLocalDate(completion.date)) continue;
      if (completion.date < startWeek || completion.date > endDate) continue;
      if (!isHabitSuccessfulOnDate(habit, completion.date)) continue;
      successDates.add(completion.date);
    }
    for (const date of successDates) {
      habitCountByDate.set(
        date,
        (habitCountByDate.get(date) ?? 0) + 1,
      );
    }
  }

  const taskCountByDate = new Map<string, number>();
  for (const task of tasks) {
    if (task.status === "archived") continue;
    if (task.status !== "completed" || !task.completedAt) continue;
    const completedDate = localDateKeyFromTimestamp(task.completedAt);
    if (!isValidLocalDate(completedDate)) continue;
    if (completedDate < startWeek || completedDate > endDate) continue;
    taskCountByDate.set(
      completedDate,
      (taskCountByDate.get(completedDate) ?? 0) + 1,
    );
  }

  const weeksRows: HeatmapWeekRow[] = [];
  for (let week = startWeek; ; week = addDays(week, 7)) {
    const days: Array<HeatmapDayCell | null> = WEEKDAYS.map((weekday) => {
      const isoIndex = WEEKDAYS.indexOf(weekday);
      const date = addDays(week, isoIndex);
      if (date > today) return null;
      const habitCompletions = habitCountByDate.get(date) ?? 0;
      const taskCompletions = taskCountByDate.get(date) ?? 0;
      return {
        date,
        habitCompletions,
        taskCompletions,
        total: habitCompletions + taskCompletions,
      };
    });
    weeksRows.push({ weekStart: week, days });
    if (week === thisWeekStart) break;
  }

  return { weeks: weeksRows, endDate, startDate: startWeek };
}

/** Highest per-day activity across the heatmap (for color scaling). */
export function heatmapMaxActivity(heatmap: ActivityHeatmap): number {
  let max = 0;
  for (const week of heatmap.weeks) {
    for (const day of week.days) {
      if (day && day.total > max) max = day.total;
    }
  }
  return max;
}

// ---------------------------------------------------------------------------
// Habit analytics
// ---------------------------------------------------------------------------

/** Distribution of habits by completion-rate bucket. */
export interface HabitCompletionDistribution {
  /** Habits with no resolved periods yet. */
  none: number;
  /** 0% ≤ rate < 50%. */
  low: number;
  /** 50% ≤ rate < 80%. */
  medium: number;
  /** 80% ≤ rate ≤ 100%. */
  high: number;
}

/** Habit performance ranked by a chosen dimension. */
export interface HabitRankingEntry {
  habitId: string;
  name: string;
  status: Habit["status"];
  completionRate: number | null;
  currentStreak: number;
  longestStreak: number;
  totalSuccessful: number;
}

export type HabitRankingDimension = "completionRate" | "currentStreak" | "longestStreak";

/** Buckets habits by completion rate; null-rate habits land in `none`. */
export function getHabitCompletionDistribution(
  habits: readonly Habit[],
  today: string = todayLocalDate(),
): HabitCompletionDistribution {
  const distribution: HabitCompletionDistribution = { none: 0, low: 0, medium: 0, high: 0 };
  for (const habit of habits) {
    const rate = getHabitStatistics(habit, today).completionRate;
    if (rate === null) {
      distribution.none += 1;
    } else if (rate < 50) {
      distribution.low += 1;
    } else if (rate < 80) {
      distribution.medium += 1;
    } else {
      distribution.high += 1;
    }
  }
  return distribution;
}

/** Ranks habits by a dimension (descending; null rates last, then by name). */
export function rankHabits(
  habits: readonly Habit[],
  dimension: HabitRankingDimension = "completionRate",
  today: string = todayLocalDate(),
): HabitRankingEntry[] {
  const entries: HabitRankingEntry[] = habits.map((habit) => {
    const stats = getHabitStatistics(habit, today);
    return {
      habitId: habit.id,
      name: habit.name,
      status: habit.status,
      completionRate: stats.completionRate,
      currentStreak: stats.currentStreak,
      longestStreak: stats.longestStreak,
      totalSuccessful: stats.totalSuccessful,
    };
  });
  return entries.sort((a, b) => {
    const byDimension = dimensionValue(b, dimension) - dimensionValue(a, dimension);
    if (byDimension !== 0) return byDimension;
    return a.name.localeCompare(b.name);
  });
}

function dimensionValue(entry: HabitRankingEntry, dimension: HabitRankingDimension): number {
  if (dimension === "completionRate") return entry.completionRate ?? -1;
  if (dimension === "currentStreak") return entry.currentStreak;
  return entry.longestStreak;
}

/** Top-performing habits by completion rate (null rates last). */
export function getTopHabits(
  habits: readonly Habit[],
  today: string = todayLocalDate(),
  limit = 5,
): HabitRankingEntry[] {
  return rankHabits(habits, "completionRate", today).slice(0, limit);
}

/** Weakest habits by completion rate (null rates excluded; smallest first). */
export function getWeakestHabits(
  habits: readonly Habit[],
  today: string = todayLocalDate(),
  limit = 5,
): HabitRankingEntry[] {
  return rankHabits(habits, "completionRate", today)
    .filter((entry) => entry.completionRate !== null)
    .reverse()
    .slice(0, limit);
}

/** Streak leaderboard by current streak (then longest, then name). */
export function getStreakLeaderboard(
  habits: readonly Habit[],
  today: string = todayLocalDate(),
  limit = 5,
): HabitRankingEntry[] {
  return rankHabits(habits, "currentStreak", today).slice(0, limit);
}

// ---------------------------------------------------------------------------
// Task analytics
// ---------------------------------------------------------------------------

/** Tasks completed within a date window (inclusive), non-archived. */
export function countTasksCompletedInWindow(
  tasks: readonly Task[],
  end: string,
  days = 7,
): number {
  const start = addDays(end, -(days - 1));
  return tasks.filter(
    (task) =>
      task.status !== "archived" &&
      task.completedAt !== undefined &&
      localDateKeyFromTimestamp(task.completedAt) >= start &&
      localDateKeyFromTimestamp(task.completedAt) <= end,
  ).length;
}

/** Non-archived tasks overdue as of `date`. */
export function countTasksOverdue(tasks: readonly Task[], date: string): number {
  return tasks.filter((task) => isTaskOutstandingOverdue(task, date)).length;
}

/** Counts of non-archived tasks by priority. */
export function getTaskPriorityDistribution(tasks: readonly Task[]): Record<Task["priority"], number> {
  const distribution: Record<Task["priority"], number> = { high: 0, medium: 0, low: 0 };
  for (const task of tasks) {
    if (task.status === "archived") continue;
    distribution[task.priority] += 1;
  }
  return distribution;
}

/** Counts of non-archived tasks by lifecycle status. */
export function getTaskStatusDistribution(tasks: readonly Task[]): Record<Task["status"], number> {
  const distribution: Record<Task["status"], number> = {
    todo: 0,
    inProgress: 0,
    completed: 0,
    archived: 0,
  };
  for (const task of tasks) {
    if (task.status === "archived") continue;
    distribution[task.status] += 1;
  }
  return distribution;
}

/** Recurring-task completions within a window (non-archived). */
export function countRecurringTasksCompletedInWindow(
  tasks: readonly Task[],
  end: string,
  days = 7,
): number {
  const start = addDays(end, -(days - 1));
  return tasks.filter(
    (task) =>
      task.status !== "archived" &&
      isRecurringTask(task) &&
      task.completedAt !== undefined &&
      localDateKeyFromTimestamp(task.completedAt) >= start &&
      localDateKeyFromTimestamp(task.completedAt) <= end,
  ).length;
}

// ---------------------------------------------------------------------------
// Trend analysis (week vs week, month vs month)
// ---------------------------------------------------------------------------

/** Direction of a metric compared with a previous period. */
export type TrendDirection = "improving" | "stable" | "declining" | null;

/** A labeled comparison between two periods. */
export interface PeriodTrend {
  /** Current-period value. */
  current: number;
  /** Previous-period value, or `null` when no previous period exists. */
  previous: number | null;
  /** Higher-is-better direction (invert with `lowerIsBetter`). */
  direction: TrendDirection;
}

const WEEK_WINDOW_DAYS = 7;

/** Month key of the month before `monthKey` (YYYY-MM). */
export function getPreviousMonthKey(monthKey: string): string {
  const [year, month] = monthKey.split("-").map(Number);
  if (month === 1) return `${year - 1}-12`;
  return `${year}-${String(month - 1).padStart(2, "0")}`;
}

/** Last day of the month for a `YYYY-MM` key. */
export function getMonthEndDate(monthKey: string): string {
  return addDays(getMonthStartDate(monthKey), getDaysInMonth(monthKey) - 1);
}

/** First day of the month for a `YYYY-MM` key. */
export function getMonthStartDate(monthKey: string): string {
  return `${monthKey}-01`;
}

/** The number of days in a month. */
export function getDaysInMonth(monthKey: string): number {
  const [year, month] = monthKey.split("-").map(Number);
  return new Date(year, month, 0).getDate();
}

function compareValues(current: number, previous: number | null): TrendDirection {
  if (previous === null) return null;
  if (current === previous) return "stable";
  return current > previous ? "improving" : "declining";
}

function compareValuesLowerIsBetter(current: number, previous: number | null): TrendDirection {
  if (previous === null) return null;
  if (current === previous) return "stable";
  return current < previous ? "improving" : "declining";
}

function tasksCompletedInMonth(tasks: readonly Task[], monthKey: string): number {
  return tasks.filter(
    (task) =>
      task.status !== "archived" &&
      task.completedAt !== undefined &&
      localDateKeyFromTimestamp(task.completedAt).slice(0, 7) === monthKey,
  ).length;
}

function habitsCompletedInMonth(habits: readonly Habit[], monthKey: string): number {
  let count = 0;
  for (const habit of habits) {
    for (const completion of habit.completions) {
      if (
        isValidLocalDate(completion.date) &&
        completion.date.slice(0, 7) === monthKey &&
        isHabitSuccessfulOnDate(habit, completion.date)
      ) {
        count += 1;
      }
    }
  }
  return count;
}

function tasksOverdueAtEndOfMonth(tasks: readonly Task[], monthKey: string, endDate?: string): number {
  return countTasksOverdue(tasks, endDate ?? getMonthEndDate(monthKey));
}

/** Weekly trend for a metric, current 7-day window vs the previous 7-day window. */
export function getWeeklyMetricTrend(
  habits: readonly Habit[],
  tasks: readonly Task[],
  metric: "score" | "habitsCompleted" | "tasksCompleted" | "overdue",
  date: string = todayLocalDate(),
  scoreCache?: Map<string, number>,
  statsCache?: Map<string, HabitStatistics>,
): PeriodTrend {
  const previousEnd = addDays(date, -7);
  const currentWindowStart = addDays(date, -(WEEK_WINDOW_DAYS - 1));
  const previousWindowStart = addDays(previousEnd, -(WEEK_WINDOW_DAYS - 1));

  const current = metricValue(habits, tasks, metric, currentWindowStart, date, scoreCache, statsCache);
  const previous = metricValue(habits, tasks, metric, previousWindowStart, previousEnd, scoreCache, statsCache);

  if (metric === "overdue") {
    return { current, previous, direction: compareValuesLowerIsBetter(current, previous) };
  }
  return { current, previous, direction: compareValues(current, previous) };
}

/** Monthly trend for a metric, current month vs the previous month. */
export function getMonthlyMetricTrend(
  habits: readonly Habit[],
  tasks: readonly Task[],
  metric: "score" | "habitsCompleted" | "tasksCompleted" | "overdue",
  date: string = todayLocalDate(),
  scoreCache?: Map<string, number>,
  statsCache?: Map<string, HabitStatistics>,
): PeriodTrend {
  const monthKey = date.slice(0, 7);
  const previousMonthKey = getPreviousMonthKey(monthKey);

  const current = monthMetricValue(habits, tasks, metric, monthKey, date, scoreCache, statsCache);
  const previous = monthMetricValue(habits, tasks, metric, previousMonthKey, date, scoreCache, statsCache);

  if (metric === "overdue") {
    return { current, previous, direction: compareValuesLowerIsBetter(current, previous) };
  }
  return { current, previous, direction: compareValues(current, previous) };
}

/** Key for the per-(habit, date) statistics cache. */
function statsCacheKey(habitId: string, date: string): string {
  return `${habitId}:${date}`;
}

/**
 * Returns a per-habit stats map for `date`, populating a shared cache so the
 * same (habit, date) snapshots are computed only once across a dashboard
 * render (weekly + monthly windows overlap on recent days).
 */
function statsByHabitFor(
  habits: readonly Habit[],
  date: string,
  cache?: Map<string, HabitStatistics>,
): Map<string, HabitStatistics> {
  const map = new Map<string, HabitStatistics>();
  for (const habit of habits) {
    const key = statsCacheKey(habit.id, date);
    const cached = cache?.get(key);
    map.set(habit.id, cached ?? getHabitStatistics(habit, date));
    if (cache && !cached) {
      cache.set(key, map.get(habit.id)!);
    }
  }
  return map;
}

function metricValue(
  habits: readonly Habit[],
  tasks: readonly Task[],
  metric: "score" | "habitsCompleted" | "tasksCompleted" | "overdue",
  start: string,
  end: string,
  scoreCache?: Map<string, number>,
  statsCache?: Map<string, HabitStatistics>,
): number {
  if (metric === "score") {
    const days = [];
    for (let d = start; ; d = addDays(d, 1)) {
      let score = scoreCache?.get(d);
      if (score === undefined) {
        const statsByHabit = statsByHabitFor(habits, d, statsCache);
        score = getDailyProductivityScore(habits, tasks, d, statsByHabit).score;
        scoreCache?.set(d, score);
      }
      days.push(score);
      if (d === end) break;
    }
    return days.length === 0 ? 0 : Math.round(days.reduce((sum, s) => sum + s, 0) / days.length);
  }
  if (metric === "habitsCompleted") {
    let count = 0;
    for (const habit of habits) {
      for (const completion of habit.completions) {
        if (
          isValidLocalDate(completion.date) &&
          completion.date >= start &&
          completion.date <= end &&
          isHabitSuccessfulOnDate(habit, completion.date)
        ) {
          count += 1;
        }
      }
    }
    return count;
  }
  if (metric === "tasksCompleted") {
    return tasks.filter(
      (task) =>
        task.status !== "archived" &&
        task.completedAt !== undefined &&
        localDateKeyFromTimestamp(task.completedAt) >= start &&
        localDateKeyFromTimestamp(task.completedAt) <= end,
    ).length;
  }
  return countTasksOverdue(tasks, end);
}

function monthMetricValue(
  habits: readonly Habit[],
  tasks: readonly Task[],
  metric: "score" | "habitsCompleted" | "tasksCompleted" | "overdue",
  monthKey: string,
  asOf: string,
  scoreCache?: Map<string, number>,
  statsCache?: Map<string, HabitStatistics>,
): number {
  // For the in-progress month, stop at today: future days have no data yet.
  const monthEnd = monthKey === asOf.slice(0, 7) ? asOf : getMonthEndDate(monthKey);
  if (metric === "score") {
    const start = getMonthStartDate(monthKey);
    const end = monthEnd;
    const days = [];
    for (let d = start; ; d = addDays(d, 1)) {
      let score = scoreCache?.get(d);
      if (score === undefined) {
        const statsByHabit = statsByHabitFor(habits, d, statsCache);
        score = getDailyProductivityScore(habits, tasks, d, statsByHabit).score;
        scoreCache?.set(d, score);
      }
      days.push(score);
      if (d === end) break;
    }
    return days.length === 0 ? 0 : Math.round(days.reduce((sum, s) => sum + s, 0) / days.length);
  }
  if (metric === "habitsCompleted") return habitsCompletedInMonth(habits, monthKey);
  if (metric === "tasksCompleted") return tasksCompletedInMonth(tasks, monthKey);
  return tasksOverdueAtEndOfMonth(tasks, monthKey, monthEnd);
}

// ---------------------------------------------------------------------------
// Rule-based insights
// ---------------------------------------------------------------------------

/** A deterministic, human-readable insight. */
export interface AnalyticsInsight {
  /** Stable key for deduplication/rendering. */
  key: string;
  /** Short headline, e.g. "Best streak". */
  title: string;
  /** Full sentence. */
  message: string;
}

const WEEKDAY_LABELS: Record<string, string> = {
  mon: "Monday",
  tue: "Tuesday",
  wed: "Wednesday",
  thu: "Thursday",
  fri: "Friday",
  sat: "Saturday",
  sun: "Sunday",
};

/** Day-of-week with the most combined activity in the heatmap window. */
export function getMostActiveWeekday(heatmap: ActivityHeatmap): string | null {
  const counts = new Map<string, number>();
  for (const week of heatmap.weeks) {
    for (const day of week.days) {
      if (day === null) continue;
      const weekday = getLocalWeekday(day.date);
      counts.set(weekday, (counts.get(weekday) ?? 0) + day.total);
    }
  }
  let best: string | null = null;
  let bestCount = 0;
  for (const [weekday, count] of counts) {
    if (count > bestCount) {
      best = weekday;
      bestCount = count;
    }
  }
  return best;
}

/**
 * Generates deterministic rule-based insights from the analytics data.
 * No AI, no randomness — pure thresholds over derived values.
 *
 * `scoreCache`/`statsCache` optionally share per-date productivity scores and
 * per-(habit, date) statistics with the caller so overlapping day ranges are
 * not scored twice per dashboard render.
 */
export function generateInsights(
  habits: readonly Habit[],
  tasks: readonly Task[],
  today: string = todayLocalDate(),
  scoreCache?: Map<string, number>,
  statsCache?: Map<string, HabitStatistics>,
): AnalyticsInsight[] {
  const insights: AnalyticsInsight[] = [];
  const heatmap = buildActivityHeatmap(habits, tasks, today, 12);
  const weekly = getWeeklyMetricTrend(habits, tasks, "score", today, scoreCache, statsCache);
  const weeklyHabits = getWeeklyMetricTrend(habits, tasks, "habitsCompleted", today);
  const weeklyTasks = getWeeklyMetricTrend(habits, tasks, "tasksCompleted", today);
  const monthlyTasks = getMonthlyMetricTrend(habits, tasks, "tasksCompleted", today);

  // Streak insight: current vs previous week's best streak.
  const statsToday = statsByHabitFor(habits, today, statsCache);
  const statsLastWeek = statsByHabitFor(habits, addDays(today, -7), statsCache);
  const stats = habits.map((habit) => statsToday.get(habit.id)!);
  const activeStats = stats.filter((s) => s.habit.status === "active");
  const bestStreakNow = activeStats.reduce((max, s) => Math.max(max, s.currentStreak), 0);
  const previousBestStreak = habits.reduce((max, habit) => {
    const previous = statsLastWeek.get(habit.id)?.currentStreak ?? 0;
    return Math.max(max, previous);
  }, 0);

  if (habits.length > 0) {
    if (bestStreakNow > previousBestStreak) {
      const diff = bestStreakNow - previousBestStreak;
      insights.push({
        key: "streak-up",
        title: "Streak growing",
        message: `Your best streak increased by ${diff} ${diff === 1 ? "day" : "days"} this week.`,
      });
    } else if (bestStreakNow < previousBestStreak) {
      const diff = previousBestStreak - bestStreakNow;
      insights.push({
        key: "streak-down",
        title: "Streak dropped",
        message: `Your best streak fell by ${diff} ${diff === 1 ? "day" : "days"} compared with last week.`,
      });
    } else if (bestStreakNow > 0) {
      insights.push({
        key: "streak-held",
        title: "Streak holding",
        message: `Your best streak held at ${bestStreakNow} ${bestStreakNow === 1 ? "day" : "days"}.`,
      });
    }
  }

  if (weeklyTasks.previous !== null) {
    if (weeklyTasks.direction === "improving" && weeklyTasks.previous > 0) {
      const pct = Math.round(((weeklyTasks.current - weeklyTasks.previous) / weeklyTasks.previous) * 100);
      insights.push({
        key: "tasks-up",
        title: "Task completion up",
        message: `Task completion improved by ${pct}% this week.`,
      });
    } else if (weeklyTasks.direction === "declining" && weeklyTasks.current < weeklyTasks.previous) {
      const pct = Math.round(((weeklyTasks.previous - weeklyTasks.current) / weeklyTasks.previous) * 100);
      insights.push({
        key: "tasks-down",
        title: "Task completion down",
        message: `Task completion dropped by ${pct}% this week.`,
      });
    } else if (weeklyTasks.direction === "stable" && weeklyTasks.current > 0) {
      insights.push({
        key: "tasks-stable",
        title: "Task completion steady",
        message: `You completed ${weeklyTasks.current} tasks this week, matching last week.`,
      });
    }
  }

  if (weeklyHabits.previous !== null && weeklyHabits.direction === "improving") {
    insights.push({
      key: "habits-up",
      title: "Habit momentum",
      message: `You completed ${weeklyHabits.current} habit${weeklyHabits.current === 1 ? "" : "s"} this week — more than last week.`,
    });
  }

  if (monthlyTasks.previous !== null && monthlyTasks.direction === "improving" && monthlyTasks.previous > 0) {
    const pct = Math.round(((monthlyTasks.current - monthlyTasks.previous) / monthlyTasks.previous) * 100);
    insights.push({
      key: "month-tasks-up",
      title: "Monthly momentum",
      message: `Task completion is up ${pct}% this month.`,
    });
  }

  const mostActiveDay = getMostActiveWeekday(heatmap);
  if (mostActiveDay) {
    insights.push({
      key: "active-day",
      title: "Peak day",
      message: `${WEEKDAY_LABELS[mostActiveDay]} is your most productive day.`,
    });
  }

  const weeklyScore = weekly;
  if (weeklyScore.previous !== null && weeklyScore.direction === "improving") {
    insights.push({
      key: "score-up",
      title: "Score rising",
      message: `Your weekly productivity score rose from ${weeklyScore.previous} to ${weeklyScore.current}.`,
    });
  }

  return insights;
}

// ---------------------------------------------------------------------------
// Dashboard aggregate
// ---------------------------------------------------------------------------

/** Everything the analytics dashboard needs, in one derived payload. */
export interface AnalyticsDashboard {
  heatmap: ActivityHeatmap;
  heatmapMax: number;
  habitDistribution: HabitCompletionDistribution;
  topHabits: HabitRankingEntry[];
  weakestHabits: HabitRankingEntry[];
  streakLeaderboard: HabitRankingEntry[];
  priorityDistribution: Record<Task["priority"], number>;
  statusDistribution: Record<Task["status"], number>;
  weeklyTrends: {
    score: PeriodTrend;
    habitsCompleted: PeriodTrend;
    tasksCompleted: PeriodTrend;
    overdue: PeriodTrend;
  };
  monthlyTrends: {
    score: PeriodTrend;
    habitsCompleted: PeriodTrend;
    tasksCompleted: PeriodTrend;
    overdue: PeriodTrend;
  };
  insights: AnalyticsInsight[];
  /** Whether any habits or tasks exist at all. */
  hasData: boolean;
  /** Whether any completions exist in the heatmap window. */
  hasHistoricalData: boolean;
}

/** Builds the complete derived analytics payload. Pure; never persists. */
export function getAnalyticsDashboard(
  habits: readonly Habit[],
  tasks: readonly Task[],
  today: string = todayLocalDate(),
): AnalyticsDashboard {
  const heatmap = buildActivityHeatmap(habits, tasks, today, 12);
  const hasHistoricalData =
    heatmap.weeks.some((week) => week.days.some((day) => day !== null && day.total > 0));

  // Share one per-date productivity-score cache and one per-(habit, date)
  // statistics cache across the weekly/monthly trends and insights so
  // overlapping day ranges are scored/derived only once.
  const scoreCache = new Map<string, number>();
  const statsCache = new Map<string, HabitStatistics>();

  return {
    heatmap,
    heatmapMax: heatmapMaxActivity(heatmap),
    habitDistribution: getHabitCompletionDistribution(habits, today),
    topHabits: getTopHabits(habits, today),
    weakestHabits: getWeakestHabits(habits, today),
    streakLeaderboard: getStreakLeaderboard(habits, today),
    priorityDistribution: getTaskPriorityDistribution(tasks),
    statusDistribution: getTaskStatusDistribution(tasks),
    weeklyTrends: {
      score: getWeeklyMetricTrend(habits, tasks, "score", today, scoreCache, statsCache),
      habitsCompleted: getWeeklyMetricTrend(habits, tasks, "habitsCompleted", today),
      tasksCompleted: getWeeklyMetricTrend(habits, tasks, "tasksCompleted", today),
      overdue: getWeeklyMetricTrend(habits, tasks, "overdue", today),
    },
    monthlyTrends: {
      score: getMonthlyMetricTrend(habits, tasks, "score", today, scoreCache, statsCache),
      habitsCompleted: getMonthlyMetricTrend(habits, tasks, "habitsCompleted", today),
      tasksCompleted: getMonthlyMetricTrend(habits, tasks, "tasksCompleted", today),
      overdue: getMonthlyMetricTrend(habits, tasks, "overdue", today),
    },
    insights: generateInsights(habits, tasks, today, scoreCache, statsCache),
    hasData: habits.length > 0 || tasks.length > 0,
    hasHistoricalData,
  };
}
