import type { Habit, Task } from "@/types";
import { addDays, todayLocalDate } from "./dates";
import { isHabitRelevantOnDate } from "./schedule";
import type { HabitStatistics } from "./statistics";
import { getHabitStatistics } from "./statistics";
import { isHabitSuccessfulOnDate } from "./streaks";
import {
  isTaskCompletedToday,
  isTaskDueToday,
  isTaskOutstandingOverdue,
  isTaskOverdue,
} from "./tasks";

/** A daily productivity score on a 0–100 scale. */
export interface DailyProductivityScore {
  /** Overall score, 0–100, rounded. */
  score: number;
  /** Habit sub-score contribution (0–50). */
  habitScore: number;
  /** Task sub-score contribution (0–50). */
  taskScore: number;
  /** Local `YYYY-MM-DD` the score is for. */
  date: string;
}

/** One day's entry in the weekly history. */
export interface ProductivityDayEntry {
  date: string;
  score: number;
}

/** Weekly productivity history for the last seven days (today included). */
export interface ProductivityWeek {
  /** Entries from six days ago through today, oldest first. */
  days: ProductivityDayEntry[];
  /** Highest-scoring day in the window, or `undefined` when no day scored. */
  bestDay: ProductivityDayEntry | undefined;
  /** Lowest-scoring day in the window, or `undefined` when no day scored. */
  worstDay: ProductivityDayEntry | undefined;
}

export interface HabitContribution {
  /** Sub-score out of 50. */
  score: number;
  /** Habits scheduled and relevant on the date. */
  scheduled: Habit[];
  /** Habits successfully completed on the date. */
  completed: Habit[];
  /** Habits scheduled but not completed on the date. */
  missed: Habit[];
  /** Average completion rate across active habits (0–100), `null` when none resolved. */
  averageCompletionRate: number | null;
  /** Highest current streak across active habits. */
  longestActiveStreak: number;
}

export interface TaskContribution {
  /** Sub-score out of 50. */
  score: number;
  /** Non-archived tasks completed on the date. */
  completed: Task[];
  /** Non-archived tasks due on the date. */
  dueToday: Task[];
  /** Non-archived tasks that are overdue. */
  overdue: Task[];
}

/**
 * Habit contribution (max 50 points).
 *
 * Weights (documented):
 * - 40 points: completion ratio — the share of scheduled+relevant habits that
 *   were successfully completed today. A habit with no scheduled day today is
 *   not penalized.
 * - 10 points: completion-rate bonus — the habit's historical completion rate
 *   (0–100, averaged across active habits) is scaled down to 10 points. This
 *   rewards long-term consistency, not just today's checkbox.
 *
 * Current-streak maintenance is *not* double-counted: a completed habit is the
 * streak maintenance signal, and it is already captured by the completion
 * ratio. Streak info is still exposed on the result for display.
 *
 * Archived habits are excluded everywhere.
 *
 * `statsByHabit` optionally supplies precomputed per-habit statistics keyed
 * by habit id (computed for the same `date`); when omitted they are computed
 * on demand with `date` as the snapshot. Reusing a map across a window of
 * scored days avoids recomputing the same lifetime stats for each day.
 */
export function getHabitProductivityContribution(
  habits: readonly Habit[],
  date = todayLocalDate(),
  statsByHabit?: ReadonlyMap<string, HabitStatistics>,
): HabitContribution {
  const active = habits.filter((habit) => habit.status === "active");

  const scheduled = active.filter((habit) =>
    isHabitRelevantOnDate(habit, date),
  );
  const completed = active.filter((habit) =>
    isHabitSuccessfulOnDate(habit, date),
  );
  const missed = scheduled.filter(
    (habit) => !isHabitSuccessfulOnDate(habit, date),
  );

  const completionRatio =
    scheduled.length === 0 ? 0 : completed.length / scheduled.length;
  const completionScore = completionRatio * 40;

  const stats = active.map((habit) =>
    statsByHabit?.get(habit.id) ?? getHabitStatistics(habit, date),
  );
  const rateValues = stats
    .map((stat) => stat.completionRate)
    .filter((rate): rate is number => rate !== null);
  const averageCompletionRate =
    rateValues.length === 0
      ? null
      : rateValues.reduce((sum, rate) => sum + rate, 0) / rateValues.length;
  const rateBonus =
    averageCompletionRate === null ? 0 : (averageCompletionRate / 100) * 10;

  const longestActiveStreak = stats.reduce(
    (max, stat) => Math.max(max, stat.currentStreak),
    0,
  );

  const score = Math.round(completionScore + rateBonus);

  return {
    score,
    scheduled,
    completed,
    missed,
    averageCompletionRate:
      averageCompletionRate === null ? null : Math.round(averageCompletionRate),
    longestActiveStreak,
  };
}

/**
 * Task contribution (max 50 points).
 *
 * Weights (documented):
 * - 30 points: completion credit — each task completed today earns credit
 *   against the day's "load". The load is the count of tasks that were due
 *   today or overdue and not yet completed. Completing extra recurring or
 *   backlog tasks beyond the load adds no further points (capped at 30).
 * - 20 points: load-clear bonus — a perfect day (every due/overdue task
 *   completed, none remaining) earns the full 20. Otherwise the bonus is
 *   proportional to the cleared share of the load.
 *
 * Negative signals are penalties within the same scale: a task that is due
 * today and unfinished (or overdue) reduces the completion credit and denies
 * the full load-clear bonus, but the sub-score never goes below 0.
 *
 * Archived tasks are excluded everywhere. Recurring tasks count once per
 * completion (a completed recurring task is a positive signal).
 */
export function getTaskProductivityContribution(
  tasks: readonly Task[],
  date = todayLocalDate(),
): TaskContribution {
  const nonArchived = tasks.filter((task) => task.status !== "archived");

  const completedToday = nonArchived.filter((task) =>
    isTaskCompletedToday(task, date),
  );
  const dueToday = nonArchived.filter((task) => isTaskDueToday(task, date));
  const overdue = nonArchived.filter((task) =>
    isTaskOutstandingOverdue(task, date),
  );

  const load = dueToday.length + overdue.length;
  const completedAgainstLoad = completedToday.filter(
    (task) => isTaskDueToday(task, date) || isTaskOverdue(task, date),
  ).length;

  const completionCredit = load === 0 ? 0 : (completedAgainstLoad / load) * 30;
  const clearedShare =
    load === 0 ? 0 : Math.min(1, completedAgainstLoad / load);
  const loadClearBonus = load === 0 ? 0 : clearedShare * 20;

  // A day with no due/overdue load still gets credit for completed tasks.
  const floorCredit =
    load === 0 && completedToday.length > 0 ? Math.min(30, completedToday.length * 10) : 0;

  const score = Math.round(
    Math.min(50, completionCredit + loadClearBonus + floorCredit),
  );

  return {
    score,
    completed: completedToday,
    dueToday,
    overdue,
  };
}

/**
 * The unified daily productivity score (0–100).
 *
 * Habits contribute 50% and tasks contribute 50%:
 * - Habit sub-score (0–50): completion ratio (40) + completion-rate bonus (10).
 * - Task sub-score (0–50): completion credit (30) + load-clear bonus (20).
 *
 * When a domain has no data at all, its half is awarded neutrally rather than
 * penalized — a day with only habits scores out of 100 on the habit half alone
 * (the task half simply contributes nothing). This keeps new users from being
 * punished for having no tasks.
 *
 * `statsByHabit` optionally supplies precomputed per-habit statistics keyed
 * by habit id (computed for the same `date`). When omitted, each habit's
 * statistics are computed on demand with `date` as the snapshot. Callers that
 * score many days (weekly/monthly windows) can compute each day's stats once
 * and reuse them across the window.
 */
export function getDailyProductivityScore(
  habits: readonly Habit[],
  tasks: readonly Task[],
  date = todayLocalDate(),
  statsByHabit?: ReadonlyMap<string, HabitStatistics>,
): DailyProductivityScore {
  const habit = getHabitProductivityContribution(habits, date, statsByHabit);
  const task = getTaskProductivityContribution(tasks, date);

  const score = Math.round(
    Math.min(100, Math.max(0, habit.score + task.score)),
  );

  return {
    score,
    habitScore: habit.score,
    taskScore: task.score,
    date,
  };
}

/**
 * Weekly productivity history for the seven days ending on `date` (inclusive).
 * Each day is scored independently with the same rules. `bestDay` and
 * `worstDay` are chosen by score, with ties broken by recency for best and by
 * age for worst, so the summary is deterministic.
 */
export function getWeeklyProductivityHistory(
  habits: readonly Habit[],
  tasks: readonly Task[],
  date = todayLocalDate(),
): ProductivityWeek {
  const days: ProductivityDayEntry[] = [];
  const start = addDays(date, -6);
  for (let d = start; ; d = addDays(d, 1)) {
    days.push({
      date: d,
      score: getDailyProductivityScore(habits, tasks, d).score,
    });
    if (d === date) {
      break;
    }
  }

  const scored = days.filter((day) => day.score > 0);
  let bestDay: ProductivityDayEntry | undefined;
  let worstDay: ProductivityDayEntry | undefined;
  for (const day of scored) {
    if (
      !bestDay ||
      day.score > bestDay.score ||
      (day.score === bestDay.score && day.date > bestDay.date)
    ) {
      bestDay = day;
    }
    if (
      !worstDay ||
      day.score < worstDay.score ||
      (day.score === worstDay.score && day.date < worstDay.date)
    ) {
      worstDay = day;
    }
  }

  return { days, bestDay, worstDay };
}

/** Whether any habits or tasks exist (the UI's onboarding gate). */
export function hasProductivityData(
  habits: readonly Habit[],
  tasks: readonly Task[],
): boolean {
  return habits.length > 0 || tasks.length > 0;
}
