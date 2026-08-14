/**
 * Explicit task lifecycle status. `archived` is a full status, not a boolean
 * flag: a task is either open, in progress, completed, or archived — never
 * two at once, so the model has no boolean flags that could desync.
 */
export type TaskStatus = "todo" | "inProgress" | "completed" | "archived";

/**
 * Task priority. `medium` is the default assigned at creation.
 */
export type TaskPriority = "low" | "medium" | "high";

/**
 * How often a task recurs.
 *
 * - `none` — a one-off task
 * - `daily` — recurs every day
 * - `weekly` — recurs every week
 * - `monthly` — recurs every month
 *
 * Stored as a tagged union so future recurrence options (e.g. "every N days"
 * or "on a specific weekday") can be added without breaking existing records.
 * Note: `{ kind: "none" }` is the explicit representation of a non-recurring
 * task; there is no separate boolean field.
 */
export type TaskRecurrence =
  | { kind: "none" }
  | { kind: "daily" }
  | { kind: "weekly" }
  | { kind: "monthly" };

/**
 * A task: the source-of-truth domain model.
 *
 * All timestamps are ISO-8601 strings; `dueDate` is a local calendar date in
 * `YYYY-MM-DD` form (UTC conversion is deliberately avoided, mirroring
 * habits). Derived state (overdue, due today, grouping) is computed by domain
 * logic from `dueDate`/`status` on demand and never stored.
 */
export interface Task {
  id: string;
  title: string;
  description?: string;
  status: TaskStatus;
  priority: TaskPriority;
  /** ISO-8601 timestamp of creation. */
  createdAt: string;
  /** ISO-8601 timestamp of the last modification. */
  updatedAt: string;
  /**
   * ISO-8601 timestamp of completion; only set when `status` is `completed`.
   * Kept as a separate field so the moment of completion survives later
   * reordering or editing of other fields.
   */
  completedAt?: string;
  /** Local calendar date key, `YYYY-MM-DD`. Absent when the task has no due date. */
  dueDate?: string;
  /** Recurrence rule; absent means a one-off task (equivalent to `{ kind: "none" }`). */
  recurrence?: TaskRecurrence;
}
