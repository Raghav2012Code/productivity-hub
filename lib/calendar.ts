import type { Habit, Task } from "@/types";
import {
  formatLocalDateKey,
  formatLocalMonth,
  todayLocalDate,
} from "./dates";
import { isHabitScheduledForDate } from "./schedule";
import { isHabitSuccessfulOnDate } from "./streaks";
import {
  isTaskCompletedToday,
  isTaskDueToday,
} from "./tasks";

/** A single cell in the unified calendar grid. */
export interface CalendarDayCell {
  /** Local `YYYY-MM-DD` key. */
  date: string;
  /** Habits scheduled (not archived) on this date. */
  scheduledHabits: Habit[];
  /** Habits successfully completed on this date (not archived). */
  completedHabits: Habit[];
  /** Non-archived tasks due on this date. */
  dueTasks: Task[];
  /** Non-archived tasks completed on this date. */
  completedTasks: Task[];
}

/** A full month grid with navigation metadata. */
export interface CalendarMonth {
  /** `YYYY-MM` key for the displayed month. */
  monthKey: string;
  /** Human label, e.g. "August 2026". */
  monthLabel: string;
  /** First day of the month, `YYYY-MM-DD`. */
  firstDate: string;
  /** Number of days in the month. */
  daysInMonth: number;
  /** Leading blank cells (Monday-start), 0–6. */
  leadingBlanks: number;
  /** All cells, including blanks (`null`) for alignment. */
  cells: Array<CalendarDayCell | null>;
}

/** Weekday header labels, Monday → Sunday. */
export const CALENDAR_WEEKDAY_LABELS = [
  "Mon",
  "Tue",
  "Wed",
  "Thu",
  "Fri",
  "Sat",
  "Sun",
] as const;

/** Human-readable weekday label for the day-panel header. */
export function calendarDayLabel(date: string): string {
  const [year, month, day] = date.split("-").map(Number);
  const probe = new Date(year, month - 1, day);
  return probe.toLocaleDateString(undefined, {
    weekday: "long",
    month: "long",
    day: "numeric",
  });
}

/** Index of the leading blank cells for a month given its first day. */
function leadingBlankCount(firstDate: string): number {
  const [year, month, day] = firstDate.split("-").map(Number);
  const first = new Date(year, month - 1, day);
  const iso = (first.getDay() + 6) % 7;
  return iso;
}

/** Number of days in the calendar month containing `year-month` (handles leap years). */
export function getDaysInMonth(year: number, month: number): number {
  return new Date(year, month, 0).getDate();
}

function toMonthKey(year: number, month: number): string {
  return `${year}-${String(month).padStart(2, "0")}`;
}

/** The `YYYY-MM` key of the month before `monthKey`. */
export function getPreviousMonthKey(monthKey: string): string {
  const [year, month] = monthKey.split("-").map(Number);
  if (month === 1) {
    return `${year - 1}-12`;
  }
  return toMonthKey(year, month - 1);
}

/** The `YYYY-MM` key of the month after `monthKey`. */
export function getNextMonthKey(monthKey: string): string {
  const [year, month] = monthKey.split("-").map(Number);
  if (month === 12) {
    return `${year + 1}-01`;
  }
  return toMonthKey(year, month + 1);
}

/** The `YYYY-MM` key of today's local month. */
export function getCurrentMonthKey(today = todayLocalDate()): string {
  return today.slice(0, 7);
}

function isHabitActiveOnDate(habit: Habit): boolean {
  return habit.status === "active";
}

/**
 * Aggregates habits and tasks into a single day cell. Archived habits and
 * archived tasks are excluded from every list. Habits are "completed" when
 * `isHabitSuccessfulOnDate` (numerical targets require reaching the target),
 * and "scheduled" when `isHabitScheduledForDate` (active only). Tasks are
 * "due" when `isTaskDueToday`, and "completed" when completed on that date.
 */
export function getCalendarDayCell(
  habits: readonly Habit[],
  tasks: readonly Task[],
  date: string,
): CalendarDayCell {
  const scheduledHabits = habits.filter(
    (habit) => isHabitActiveOnDate(habit) && isHabitScheduledForDate(habit, date),
  );
  const completedHabits = habits.filter(
    (habit) => isHabitActiveOnDate(habit) && isHabitSuccessfulOnDate(habit, date),
  );
  const dueTasks = tasks.filter(
    (task) => task.status !== "archived" && isTaskDueToday(task, date),
  );
  const completedTasks = tasks.filter(
    (task) => task.status !== "archived" && isTaskCompletedToday(task, date),
  );
  return {
    date,
    scheduledHabits,
    completedHabits,
    dueTasks,
    completedTasks,
  };
}

/**
 * Builds a Monday-start month grid for `monthKey`, with leading blanks and
 * all `CalendarDayCell`s in order. The grid spans exactly the calendar month
 * (no trailing blanks), so `cells.length === leadingBlanks + daysInMonth`.
 */
export function buildCalendarMonth(
  habits: readonly Habit[],
  tasks: readonly Task[],
  monthKey: string,
): CalendarMonth {
  const [year, month] = monthKey.split("-").map(Number);
  const daysInMonth = getDaysInMonth(year, month);
  const firstDate = formatLocalDateKey(new Date(year, month - 1, 1));
  const leadingBlanks = leadingBlankCount(firstDate);
  const cells: Array<CalendarDayCell | null> = Array.from(
    { length: leadingBlanks },
    () => null,
  );
  for (let day = 1; day <= daysInMonth; day++) {
    const date = formatLocalDateKey(new Date(year, month - 1, day));
    cells.push(getCalendarDayCell(habits, tasks, date));
  }
  return {
    monthKey,
    monthLabel: formatLocalMonth(firstDate),
    firstDate,
    daysInMonth,
    leadingBlanks,
    cells,
  };
}

/** The calendar month containing `date`. */
export function getCalendarMonthForDate(date: string): string {
  return date.slice(0, 7);
}
