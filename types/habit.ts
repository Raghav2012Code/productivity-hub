/**
 * Day-of-week identifiers used for weekday scheduling.
 * Named (ISO-8601 ordering) instead of numeric to avoid off-by-one errors
 * between `Date#getDay()` (0 = Sunday) and common week-start conventions.
 */
export type Weekday = "mon" | "tue" | "wed" | "thu" | "fri" | "sat" | "sun";

/** Whether a habit is currently tracked or has been archived. */
export type HabitStatus = "active" | "archived";

/**
 * How often a habit is expected to be performed.
 *
 * - Every day
 * - Specific weekdays
 * - A fixed number of times per week
 */
export type HabitFrequency =
  | { kind: "everyDay" }
  | { kind: "weekdays"; weekdays: Weekday[] }
  | { kind: "timesPerWeek"; count: number };

/**
 * What a successful completion looks like.
 *
 * - Binary completion (`"Read"` → done / not done)
 * - Numerical target (`"Read for 30 minutes"` → amount + unit)
 */
export type HabitTarget =
  | { kind: "binary" }
  | { kind: "numerical"; amount: number; unit: string };

/**
 * A single recorded completion.
 *
 * The presence of an entry for a `date` means the habit was completed
 * that day. History is the source of truth; streaks and percentages are
 * derived from it and never stored.
 */
export interface HabitCompletion {
  /** Stable identifier so individual logs can be edited or removed. */
  id: string;
  /** Local calendar date key, `YYYY-MM-DD`. */
  date: string;
  /**
   * Recorded amount for numerical habits, in the habit's `unit`
   * (e.g. `45` for 45 minutes read). Always `1` for binary habits.
   */
  value: number;
  /** ISO-8601 timestamp of when the completion was logged. */
  createdAt: string;
}

/** Curated visual-metadata palette shared by the habit UI. */
export type HabitColor =
  | "rose"
  | "amber"
  | "emerald"
  | "sky"
  | "violet"
  | "neutral";

/**
 * Per-habit reminder configuration.
 *
 * `time` is a local 24-hour `HH:MM` string (e.g. "20:00"). Reminders are only
 * relevant on days the habit is scheduled, matching the habit's frequency
 * model. Absent on a habit means no reminder is configured.
 */
export interface HabitReminder {
  enabled: boolean;
  /** Local 24-hour time, `HH:MM`. */
  time: string;
}

/**
 * Raw input for creating a habit. The form collects this shape and hands it
 * to `createHabit`; the repository is responsible for final normalization
 * (trimming, timestamps, id) and persistence.
 */
export interface NewHabitInput {
  name: string;
  description?: string;
  frequency: HabitFrequency;
  target: HabitTarget;
  graceDays: 0 | 1;
  /** Optional Lucide icon name, used by the UI when rendering. */
  icon?: string;
  /** Optional color identifier, used by the UI when rendering. */
  color?: HabitColor;
  /** Optional reminder configuration. */
  reminder?: HabitReminder;
}

/**
 * A habit: the source-of-truth domain model.
 *
 * No derived values (current streak, longest streak, completion
 * percentage) are stored on the habit — they are computed from
 * `completions` on demand.
 */
export interface Habit {
  id: string;
  name: string;
  description?: string;
  status: HabitStatus;
  /** ISO-8601 timestamp of creation. */
  createdAt: string;
  /** ISO-8601 timestamp of the last modification. */
  updatedAt: string;
  frequency: HabitFrequency;
  target: HabitTarget;
  /**
   * Number of missed days a streak may tolerate before resetting.
   * The product supports zero or one grace day per habit.
   */
  graceDays: 0 | 1;
  /** Optional Lucide icon name, used by the UI when rendering. */
  icon?: string;
  /** Optional color identifier, used by the UI when rendering. */
  color?: HabitColor;
  /** Optional reminder configuration. */
  reminder?: HabitReminder;
  /** Completion history — source of truth for all streak statistics. */
  completions: HabitCompletion[];
}

/**
 * Derived streak statistics.
 *
 * Computed from `Habit#completions` by streak logic; never persisted.
 * Grace-day behavior is applied during calculation using `Habit#graceDays`.
 */
export interface HabitStreakStats {
  /** Current streak in days (0 when none is active). */
  current: number;
  /** Longest streak ever achieved, in days. */
  longest: number;
}