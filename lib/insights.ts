import type { Habit, Task } from "@/types";
import { addDays, getWeekStart, isValidLocalDate, todayLocalDate } from "./dates";
import { isHabitRelevantOnDate } from "./schedule";
import type { HabitStatistics } from "./statistics";
import { getHabitStatistics } from "./statistics";
import { isHabitSuccessfulOnDate } from "./streaks";
import {
  isRecurringTask,
  isTaskOverdue,
} from "./tasks";
import { getWeeklyProductivityHistory } from "./productivity";

/** Label used in `TaskPriorityDistribution`. */
export type PriorityLabel = "High" | "Medium" | "Low";

/** A single habit's weekly insight. */
export interface HabitInsight {
  habit: Habit;
  /** Successful completions in the Monday–Sunday week containing the window end. */
  weeklyCompletions: number;
  /** Scheduled days in that same week (relevant only — includes today). */
  scheduledThisWeek: number;
  /** Lifetime completion rate (0–100), `null` when nothing resolved yet. */
  completionRate: number | null;
  /** Current streak (0 when none is active). */
  currentStreak: number;
  /** Consistency: weekly completions ÷ scheduled days (0–1), 0 when nothing scheduled. */
  consistency: number;
}

/** Priority breakdown of tasks completed within the 7-day window. */
export interface TaskPriorityDistribution {
  high: number;
  medium: number;
  low: number;
}

/**
 * Direction of a metric compared with the previous period. `flat` means the
 * value is unchanged; `null` means the comparison is unavailable (e.g. no
 * previous week of data).
 */
export type WeeklyTrend = "improving" | "stable" | "declining" | null;

/** A labeled comparison of the current week against the previous week. */
export interface WeekTrend {
  /** Current-week value. */
  current: number;
  /** Previous-week value, or `null` when no previous week exists. */
  previous: number | null;
  /** Direction derived from `current` vs `previous` (higher is better). */
  direction: WeeklyTrend;
}

/** The complete weekly insights payload. */
export interface WeeklyInsights {
  /** Seven daily scores, oldest first, ending on the window's last day. */
  history: { date: string; score: number }[];
  /** Average of the seven daily scores (0–100), rounded. */
  averageScore: number;
  /** Average current streak across active habits, rounded. */
  averageHabitStreak: number;
  /** Highest current streak across active habits (0 when none is active). */
  bestStreak: number;
  /** Score trend: current week vs previous week, or `null` when no previous week. */
  scoreTrend: WeekTrend;
  /** Habits-completed trend: current week vs previous week. */
  habitsTrend: WeekTrend;
  /** Tasks-completed trend: current week vs previous week. */
  tasksTrend: WeekTrend;
  /** Overdue-tasks trend: current week vs previous week (fewer is better). */
  overdueTrend: WeekTrend;
  /** Highest-scoring day in the window (ties → most recent), or `undefined` when nothing scored. */
  mostProductiveDay: { date: string; score: number } | undefined;
  /** Lowest-scoring day in the window (ties → earliest), or `undefined` when nothing scored. */
  leastProductiveDay: { date: string; score: number } | undefined;
  /** Per-habit insights for every active habit, ordered by consistency desc. */
  habits: HabitInsight[];
  /** The best-performing habit by consistency, or `undefined` when none is scheduled this week. */
  bestPerformingHabit: HabitInsight | undefined;
  /** Average weekly consistency across active habits (0–100), `null` when none is scheduled this week. */
  habitConsistency: number | null;
  /** Non-archived tasks completed within the 7-day window (most recent first). */
  completedTasks: Task[];
  /** Non-archived recurring tasks completed within the 7-day window. */
  completedRecurringTasks: Task[];
  /** Priority counts for the completed tasks above. */
  priorityDistribution: TaskPriorityDistribution;
  /** Most completed priority (highest → lowest), `null` when nothing was completed. */
  mostCompletedTaskPriority: PriorityLabel | null;
  /** Non-archived tasks that are overdue as of the window's last day. */
  overdueTasks: Task[];
}

/** One day's history entry, matching `getWeeklyProductivityHistory`. */
export interface ProductivityScorePoint {
  date: string;
  score: number;
}

/**
 * 7-day rolling window ending on `date` (inclusive). Days are local
 * `YYYY-MM-DD` keys, oldest first.
 */
export function getWeeklyWindow(date = todayLocalDate()): string[] {
  const start = addDays(date, -6);
  const days: string[] = [];
  for (let d = start; ; d = addDays(d, 1)) {
    days.push(d);
    if (d === date) break;
  }
  return days;
}

/**
 * Daily scores for the 7 days ending on `date`. Reuses
 * `getWeeklyProductivityHistory` — no duplicate scoring logic.
 */
export function getWeeklyScoreHistory(
  habits: readonly Habit[],
  tasks: readonly Task[],
  date = todayLocalDate(),
): ProductivityScorePoint[] {
  return getWeeklyProductivityHistory(habits, tasks, date).days.map(
    ({ date: day, score }) => ({ date: day, score }),
  );
}

/**
 * The highest-scoring day in the 7-day window ending on `date`, or
 * `undefined` when no day scored above 0. Ties resolve to the most recent day.
 */
export function getMostProductiveDay(
  habits: readonly Habit[],
  tasks: readonly Task[],
  date = todayLocalDate(),
): ProductivityScorePoint | undefined {
  const best = getWeeklyProductivityHistory(habits, tasks, date).bestDay;
  return best ? { date: best.date, score: best.score } : undefined;
}

/**
 * The lowest-scoring day in the 7-day window ending on `date`, or
 * `undefined` when no day scored above 0. Ties resolve to the earliest day.
 */
export function getLeastProductiveDay(
  habits: readonly Habit[],
  tasks: readonly Task[],
  date = todayLocalDate(),
): ProductivityScorePoint | undefined {
  const worst = getWeeklyProductivityHistory(habits, tasks, date).worstDay;
  return worst ? { date: worst.date, score: worst.score } : undefined;
}

/**
 * The best-performing habit for the week ending on `date`: ranked by weekly
 * consistency (higher is better), then completion rate, then current streak.
 * `undefined` when no active habit is scheduled in that week.
 */
export function getBestPerformingHabit(
  habits: readonly Habit[],
  date = todayLocalDate(),
): HabitInsight | undefined {
  const ranked = weeklyHabitInsights(habits, date).filter(
    (insight) => insight.scheduledThisWeek > 0,
  );
  return ranked[0];
}

/**
 * Priority distribution of tasks completed within the 7-day window ending on
 * `date`. Non-archived tasks only.
 */
export function getMostCompletedTaskPriority(
  tasks: readonly Task[],
  date = todayLocalDate(),
): PriorityLabel | null {
  const distribution = getCompletedTaskPriorityDistribution(tasks, date);
  const entries: Array<[PriorityLabel, number]> = [
    ["High", distribution.high],
    ["Medium", distribution.medium],
    ["Low", distribution.low],
  ];
  const top = entries.reduce((best, entry) =>
    entry[1] > best[1] ? entry : best,
  );
  return top[1] === 0 ? null : top[0];
}

/** Weekly insight for a single habit (consistency = weekly ÷ scheduled). */
function habitInsight(
  habit: Habit,
  window: readonly string[],
  weekStart: string,
  today: string,
  statsByHabit?: ReadonlyMap<string, HabitStatistics>,
): HabitInsight {
  const stats = statsByHabit?.get(habit.id) ?? getHabitStatistics(habit, today);
  const weeklyCompletions = habit.completions.reduce(
    (count, completion) =>
      isValidLocalDate(completion.date) &&
      getWeekStart(completion.date) === weekStart &&
      isHabitSuccessfulOnDate(habit, completion.date)
        ? count + 1
        : count,
    0,
  );
  const scheduledThisWeek = window.reduce(
    (count, day) => (isHabitRelevantOnDate(habit, day) ? count + 1 : count),
    0,
  );
  const consistency =
    scheduledThisWeek === 0 ? 0 : weeklyCompletions / scheduledThisWeek;

  return {
    habit,
    weeklyCompletions,
    scheduledThisWeek,
    completionRate: stats.completionRate,
    currentStreak: stats.currentStreak,
    consistency,
  };
}

/** Active habits with weekly insights, ordered by consistency desc. */
function weeklyHabitInsights(
  habits: readonly Habit[],
  date: string,
  statsByHabit?: ReadonlyMap<string, HabitStatistics>,
): HabitInsight[] {
  const window = getWeeklyWindow(date);
  const weekStart = getWeekStart(date);
  const active = habits.filter((habit) => habit.status === "active");
  return active
    .map((habit) => habitInsight(habit, window, weekStart, date, statsByHabit))
    .sort(
      (a, b) =>
        b.consistency - a.consistency ||
        (b.completionRate ?? -1) - (a.completionRate ?? -1) ||
        b.currentStreak - a.currentStreak ||
        a.habit.name.localeCompare(b.habit.name),
    );
}

/** Completed-task priority counts (high → medium → low) for the window. */
function getCompletedTaskPriorityDistribution(
  tasks: readonly Task[],
  date: string,
): TaskPriorityDistribution {
  const distribution: TaskPriorityDistribution = { high: 0, medium: 0, low: 0 };
  for (const task of tasks) {
    if (task.status === "archived") continue;
    if (!isTaskCompletedInWindow(task, date)) continue;
    if (task.priority === "high") distribution.high += 1;
    else if (task.priority === "medium") distribution.medium += 1;
    else distribution.low += 1;
  }
  return distribution;
}

/**
 * Whether `task` was completed within the 7-day window ending on `date`.
 * `isTaskCompletedToday` only matches the exact day, so this re-checks the
 * completion timestamp against the window's start instead.
 */
function isTaskCompletedInWindow(task: Task, date: string): boolean {
  if (task.status !== "completed" || !task.completedAt) {
    return false;
  }
  const completedDate = task.completedAt.slice(0, 10);
  return completedDate >= addDays(date, -6) && completedDate <= date;
}

/**
 * Trend with a fixed window offset: compares the value over the 7 days ending
 * at `date` with the 7 days ending 7 days earlier. `null` when no previous
 * window exists, or when both windows are empty. Higher is better.
 */
function compareWindows(
  habits: readonly Habit[],
  tasks: readonly Task[],
  date: string,
  value: (habits: readonly Habit[], tasks: readonly Task[], end: string) => number,
): WeekTrend {
  const current = value(habits, tasks, date);
  const previousEnd = addDays(date, -7);
  const previous = value(habits, tasks, previousEnd);
  if (previous === null || current === null) return { current, previous, direction: null };
  if (current === 0 && previous === 0) return { current, previous, direction: null };
  if (current === previous) return { current, previous, direction: "stable" };
  return current > previous
    ? { current, previous, direction: "improving" }
    : { current, previous, direction: "declining" };
}

/**
 * Trend where fewer is better (overdue tasks): inverted direction vs
 * `compareWindows`. `null` when no previous window exists, or when both
 * windows are empty.
 */
function compareWindowsLowerIsBetter(
  habits: readonly Habit[],
  tasks: readonly Task[],
  date: string,
  value: (habits: readonly Habit[], tasks: readonly Task[], end: string) => number,
): WeekTrend {
  const current = value(habits, tasks, date);
  const previousEnd = addDays(date, -7);
  const previous = value(habits, tasks, previousEnd);
  if (previous === null || current === null) return { current, previous, direction: null };
  if (current === 0 && previous === 0) return { current, previous, direction: null };
  if (current === previous) return { current, previous, direction: "stable" };
  return current < previous
    ? { current, previous, direction: "improving" }
    : { current, previous, direction: "declining" };
}

/** Successful habit completions in the 7-day window ending at `end`. */
function habitsCompletedInWindow(
  habits: readonly Habit[],
  tasks: readonly Task[],
  end: string,
): number {
  const window = getWeeklyWindow(end);
  const windowSet = new Set(window);
  return habits.reduce(
    (sum, habit) =>
      sum +
      habit.completions.reduce(
        (count, completion) =>
          isValidLocalDate(completion.date) &&
          windowSet.has(completion.date) &&
          isHabitSuccessfulOnDate(habit, completion.date)
            ? count + 1
            : count,
        0,
      ),
    0,
  );
}

/** Non-archived tasks completed within the 7-day window ending at `end`. */
function tasksCompletedInWindow(
  habits: readonly Habit[],
  tasks: readonly Task[],
  end: string,
): number {
  const windowStart = addDays(end, -6);
  return tasks.filter(
    (task) =>
      task.status !== "archived" &&
      task.completedAt !== undefined &&
      task.completedAt.slice(0, 10) >= windowStart &&
      task.completedAt.slice(0, 10) <= end,
  ).length;
}

/** Non-archived tasks that are overdue as of `end`. */
function tasksOverdueAt(
  habits: readonly Habit[],
  tasks: readonly Task[],
  end: string,
): number {
  return tasks.filter(
    (task) => task.status !== "archived" && isTaskOverdue(task, end),
  ).length;
}

/**
 * The full weekly insights payload — the single entry point the UI uses.
 * Pure and deterministic; `date` pins the window for tests.
 */
export function getWeeklyInsights(
  habits: readonly Habit[],
  tasks: readonly Task[],
  date = todayLocalDate(),
): WeeklyInsights {
  // Score the 7-day window once and derive history, best/worst day, the
  // average, and the week-over-week score trend from it — previously each of
  // these re-scored the same 7 days independently.
  const week = getWeeklyProductivityHistory(habits, tasks, date);
  const history: ProductivityScorePoint[] = week.days.map((day) => ({
    date: day.date,
    score: day.score,
  }));
  const averageScore = Math.round(
    history.reduce((sum, day) => sum + day.score, 0) / history.length,
  );
  const mostProductiveDay = week.bestDay
    ? { date: week.bestDay.date, score: week.bestDay.score }
    : undefined;
  const leastProductiveDay = week.worstDay
    ? { date: week.worstDay.date, score: week.worstDay.score }
    : undefined;

  const previousEnd = addDays(date, -7);
  const previousWeek = getWeeklyProductivityHistory(habits, tasks, previousEnd);
  const previousAverage = Math.round(
    previousWeek.days.reduce((sum, day) => sum + day.score, 0) /
      previousWeek.days.length,
  );
  const currentAverage = averageScore;
  const scoreTrend: WeekTrend =
    previousAverage === 0 && currentAverage === 0
      ? { current: currentAverage, previous: previousAverage, direction: null }
      : currentAverage === previousAverage
        ? { current: currentAverage, previous: previousAverage, direction: "stable" }
        : currentAverage > previousAverage
          ? { current: currentAverage, previous: previousAverage, direction: "improving" }
          : { current: currentAverage, previous: previousAverage, direction: "declining" };

  const activeHabits = habits.filter((habit) => habit.status === "active");
  const statsByHabit = new Map(
    activeHabits.map((habit) => [habit.id, getHabitStatistics(habit, date)]),
  );

  const habitsList = weeklyHabitInsights(habits, date, statsByHabit);
  const bestPerformingHabit = habitsList.find(
    (insight) => insight.scheduledThisWeek > 0,
  );
  const scheduledThisWeek = habitsList.reduce(
    (sum, insight) => sum + insight.scheduledThisWeek,
    0,
  );
  const habitConsistency =
    scheduledThisWeek === 0
      ? null
      : Math.round(
          (habitsList.reduce((sum, insight) => sum + insight.consistency, 0) /
            habitsList.length) *
            100,
        );

  const averageHabitStreak =
    activeHabits.length === 0
      ? 0
      : Math.round(
          activeHabits.reduce(
            (sum, habit) => sum + (statsByHabit.get(habit.id)?.currentStreak ?? 0),
            0,
          ) / activeHabits.length,
        );
  const bestStreak = activeHabits.reduce(
    (max, habit) =>
      Math.max(max, statsByHabit.get(habit.id)?.currentStreak ?? 0),
    0,
  );

  const completedTasks = tasks
    .filter((task) => task.status !== "archived" && isTaskCompletedInWindow(task, date))
    .sort((a, b) => {
      const aCompleted = a.completedAt ?? "";
      const bCompleted = b.completedAt ?? "";
      return bCompleted.localeCompare(aCompleted);
    });
  const completedRecurringTasks = completedTasks.filter(isRecurringTask);

  const priorityDistribution = getCompletedTaskPriorityDistribution(tasks, date);
  const mostCompletedTaskPriority =
    completedTasks.length === 0
      ? null
      : getMostCompletedTaskPriority(tasks, date);

  const overdueTasks = tasks.filter(
    (task) => task.status !== "archived" && isTaskOverdue(task, date),
  );

  return {
    history,
    averageScore,
    averageHabitStreak,
    bestStreak,
    scoreTrend,
    habitsTrend: compareWindows(habits, tasks, date, habitsCompletedInWindow),
    tasksTrend: compareWindows(habits, tasks, date, tasksCompletedInWindow),
    overdueTrend: compareWindowsLowerIsBetter(
      habits,
      tasks,
      date,
      tasksOverdueAt,
    ),
    mostProductiveDay,
    leastProductiveDay,
    habits: habitsList,
    bestPerformingHabit,
    habitConsistency,
    completedTasks,
    completedRecurringTasks,
    priorityDistribution,
    mostCompletedTaskPriority,
    overdueTasks,
  };
}
