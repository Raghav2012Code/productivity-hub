import type { Task, TaskPriority, TaskRecurrence } from "@/types";
import {
  addDays,
  formatLocalDateKey,
  formatLocalMonth,
  getWeekStart,
  isValidLocalDate,
  localDateKeyFromTimestamp,
  todayLocalDate,
} from "./dates";
import {
  deleteTask as removeTaskRecord,
  getTask,
  saveTask,
} from "./db";

export const TASK_TITLE_MAX_LENGTH = 120;
export const TASK_DESCRIPTION_MAX_LENGTH = 400;

/**
 * Raw input for creating or updating a task. The domain layer is
 * responsible for trimming, timestamps, validation, and persistence.
 */
export interface NewTaskInput {
  title: string;
  description?: string;
  dueDate?: string;
  priority?: TaskPriority;
  recurrence?: TaskRecurrence;
}

export type TaskInputErrorKey = "title" | "description" | "dueDate";

export type TaskInputErrors = Partial<Record<TaskInputErrorKey, string>>;

export function validateTaskInput(input: NewTaskInput): TaskInputErrors {
  const errors: TaskInputErrors = {};

  const title = input.title.trim();
  if (!title) {
    errors.title = "Give your task a title.";
  } else if (title.length > TASK_TITLE_MAX_LENGTH) {
    errors.title = `Keep the title under ${TASK_TITLE_MAX_LENGTH} characters.`;
  }

  if (
    input.description &&
    input.description.trim().length > TASK_DESCRIPTION_MAX_LENGTH
  ) {
    errors.description = `Keep the description under ${TASK_DESCRIPTION_MAX_LENGTH} characters.`;
  }

  if (input.dueDate !== undefined && input.dueDate.trim() !== "") {
    if (!isValidLocalDate(input.dueDate)) {
      errors.dueDate = "Pick a valid date, YYYY-MM-DD.";
    }
  }

  return errors;
}

export class TaskValidationError extends Error {
  readonly errors: TaskInputErrors;

  constructor(errors: TaskInputErrors) {
    super("Task input is invalid.");
    this.name = "TaskValidationError";
    this.errors = errors;
  }
}

export class TaskNotFoundError extends Error {
  constructor(id: string) {
    super(`Task "${id}" does not exist.`);
    this.name = "TaskNotFoundError";
  }
}

function normalizeTitle(input: NewTaskInput): string {
  return input.title.trim();
}

function normalizeDescription(input: NewTaskInput): string | undefined {
  return input.description?.trim() || undefined;
}

function normalizeDueDate(input: NewTaskInput): string | undefined {
  const raw = input.dueDate?.trim();
  return raw || undefined;
}

function normalizeRecurrence(
  input: NewTaskInput,
): TaskRecurrence | undefined {
  return input.recurrence;
}

/**
 * Validates, normalizes, and persists a new task.
 *
 * `id`, `createdAt`, `updatedAt`, and a defaulted `priority` are set here.
 * New tasks start as `todo` so every creation path produces the same
 * well-formed record. Persistence goes through `saveTask` — domain logic
 * never touches IndexedDB directly.
 */
export async function createTask(input: NewTaskInput): Promise<Task> {
  const errors = validateTaskInput(input);
  if (Object.keys(errors).length > 0) {
    throw new TaskValidationError(errors);
  }

  const now = new Date().toISOString();
  const task: Task = {
    id: crypto.randomUUID(),
    title: normalizeTitle(input),
    description: normalizeDescription(input),
    status: "todo",
    priority: input.priority ?? "medium",
    createdAt: now,
    updatedAt: now,
    dueDate: normalizeDueDate(input),
    recurrence: normalizeRecurrence(input),
  };

  await saveTask(task);
  return task;
}

/**
 * Validates and applies an edit to an existing task.
 *
 * Immutable fields (`id`, `createdAt`, status-derived fields like
 * `completedAt`) follow edit rules: archived tasks keep their status,
 * completed tasks keep their completion timestamp unless the status changes
 * through the lifecycle helpers. Only the editable fields from the input
 * are replaced.
 */
export async function updateTask(
  id: string,
  input: NewTaskInput,
): Promise<Task> {
  const errors = validateTaskInput(input);
  if (Object.keys(errors).length > 0) {
    throw new TaskValidationError(errors);
  }

  const existing = await getTask(id);
  if (!existing) {
    throw new TaskNotFoundError(id);
  }

  const updated: Task = {
    ...existing,
    title: normalizeTitle(input),
    description: normalizeDescription(input),
    priority: input.priority ?? existing.priority,
    dueDate: normalizeDueDate(input),
    recurrence: normalizeRecurrence(input),
    updatedAt: new Date().toISOString(),
  };

  await saveTask(updated);
  return updated;
}

/**
 * Marks a task as completed. Idempotent: already-completed tasks are returned
 * as-is without a write. Archived tasks cannot be completed — callers should
 * reopen or restore them first.
 */
export async function completeTask(id: string): Promise<Task> {
  const task = await getTask(id);
  if (!task) {
    throw new TaskNotFoundError(id);
  }
  if (task.status === "archived") {
    throw new TaskArchivedError(id);
  }
  if (task.status === "completed") {
    return task;
  }

  const now = new Date().toISOString();
  const updated: Task = {
    ...task,
    status: "completed",
    completedAt: now,
    updatedAt: now,
  };
  await saveTask(updated);
  return updated;
}

/**
 * Reopens a completed task back to `todo` (clearing `completedAt`).
 * Also reopens `inProgress` → `todo` for a clean reopen path. Idempotent
 * when already in an open state. Archived tasks cannot be reopened here —
 * use `archiveTask`'s complementary path in the future.
 */
export async function reopenTask(id: string): Promise<Task> {
  const task = await getTask(id);
  if (!task) {
    throw new TaskNotFoundError(id);
  }
  if (task.status === "archived") {
    throw new TaskArchivedError(id);
  }
  if (task.status === "todo" || task.status === "inProgress") {
    return task;
  }

  const updated: Task = {
    ...task,
    status: "todo",
    completedAt: undefined,
    updatedAt: new Date().toISOString(),
  };
  await saveTask(updated);
  return updated;
}

/**
 * Archives a task. Idempotent when already archived. Completed and
 * in-progress tasks can be archived; the record is preserved but treated
 * as done (not surfaced in the default list).
 */
export async function archiveTask(id: string): Promise<Task> {
  const task = await getTask(id);
  if (!task) {
    throw new TaskNotFoundError(id);
  }
  if (task.status === "archived") {
    return task;
  }

  const updated: Task = {
    ...task,
    status: "archived",
    updatedAt: new Date().toISOString(),
  };
  await saveTask(updated);
  return updated;
}

/**
 * Permanently deletes a task. Destructive — callers must confirm first.
 */
export async function deleteTask(id: string): Promise<void> {
  const task = await getTask(id);
  if (!task) {
    throw new TaskNotFoundError(id);
  }
  await removeTaskRecord(id);
}

/** Thrown when a status operation targets an archived task. */
export class TaskArchivedError extends Error {
  constructor(id: string) {
    super(`Task "${id}" is archived and cannot change status.`);
    this.name = "TaskArchivedError";
  }
}

// ---------------------------------------------------------------------------
// Recurrence & Today — pure, deterministic domain logic.
// ---------------------------------------------------------------------------

/**
 * Whether `task` has an active recurrence (not `none` or absent).
 * Persisted `recurrence` is a tagged union so this is exhaustive.
 */
export function isRecurringTask(task: Task): boolean {
  return task.recurrence !== undefined && task.recurrence.kind !== "none";
}

/**
 * The calendar window in which `task` was last completed, or `undefined`
 * when the task is not recurring.
 *
 * The window is the local-date period whose completion counts toward that
 * period's instance:
 * - `daily`: the exact `YYYY-MM-DD` of `completedAt`
 * - `weekly`: the `YYYY-MM-DD` of the Monday that starts the completed week
 * - `monthly`: the `YYYY-MM` month key (`YYYY-MM-01` + 1 month span check)
 * - `none`/absent: no window
 */
export function getTaskRecurrenceWindow(
  task: Task,
): string | undefined {
  if (!isRecurringTask(task) || !task.completedAt) {
    return undefined;
  }
  const localDate = localDateKeyFromTimestamp(task.completedAt);
  const rec = task.recurrence as Exclude<TaskRecurrence, { kind: "none" }>;
  if (rec.kind === "daily") {
    return localDate;
  }
  if (rec.kind === "weekly") {
    return getWeekStart(localDate);
  }
  return formatLocalMonth(localDate);
}

function isCompletedInCurrentWindow(
  task: Task,
  today: string,
): boolean {
  if (!task.completedAt || task.status !== "completed") {
    return false;
  }
  const rec = task.recurrence as TaskRecurrence | undefined;
  if (!rec || rec.kind === "none") {
    return false;
  }
  const localDate = localDateKeyFromTimestamp(task.completedAt);
  if (rec.kind === "daily") {
    return localDate === today;
  }
  if (rec.kind === "weekly") {
    return getWeekStart(localDate) === getWeekStart(today);
  }
  return formatLocalMonth(localDate) === formatLocalMonth(today);
}

/** Whether `task` has a valid local due date that equals `today`. */
export function isTaskDueToday(task: Task, today = todayLocalDate()): boolean {
  if (!task.dueDate) return false;
  if (!isValidLocalDate(task.dueDate)) return false;
  return task.dueDate === today;
}

/** Whether `task.dueDate` is a valid local date before `today`. */
export function isTaskOverdue(task: Task, today = todayLocalDate()): boolean {
  if (!task.dueDate) return false;
  if (!isValidLocalDate(task.dueDate)) return false;
  return task.dueDate < today;
}

/**
 * Whether `task` should be shown as an available action on `today`.
 *
 * Rules (pure, deterministic):
 * - Archived tasks are never available today.
 * - Completed, non-recurring tasks are not available (they need a reopen).
 * - Completed, recurring tasks become available only when the current
 *   recurrence window is *after* the window in which they were completed
 *   (daily→next day, weekly→next Monday, monthly→next calendar month).
 * - Recurring open tasks are always available (the recurrence itself is the
 *   signal; an optional due date does not gate them).
 * - Non-recurring open tasks are available only when they are overdue or
 *   due today; backlog items without a due date are not "due today".
 *
 * The Today view calls this to surface recurring instances without generating
 * duplicate records.
 */
export function isTaskAvailableToday(
  task: Task,
  today = todayLocalDate(),
): boolean {
  if (task.status === "archived") {
    return false;
  }
  if (task.status === "completed") {
    if (isRecurringTask(task)) {
      return !isCompletedInCurrentWindow(task, today);
    }
    return false;
  }
  if (isRecurringTask(task)) {
    return true;
  }
  if (!task.dueDate) {
    return false;
  }
  if (!isValidLocalDate(task.dueDate)) {
    return false;
  }
  return task.dueDate <= today;
}

/** Tasks completed today, as local `YYYY-MM-DD` of `completedAt`. */
export function isTaskCompletedToday(
  task: Task,
  today = todayLocalDate(),
): boolean {
  if (task.status !== "completed" || !task.completedAt) {
    return false;
  }
  return localDateKeyFromTimestamp(task.completedAt) === today;
}

/**
 * Whether `task` is outstanding overdue work on `date`: due before that day and
 * not already finished on an earlier day. A task completed on `date` itself
 * still counts that day (it was late) and stops counting the next day.
 */
export function isTaskOutstandingOverdue(
  task: Task,
  date: string = todayLocalDate(),
): boolean {
  if (task.status === "archived") return false;
  if (!isTaskOverdue(task, date)) return false;
  if (task.status === "completed") {
    return task.completedAt !== undefined && isTaskCompletedToday(task, date);
  }
  return true;
}

/** Numeric priority rank for ordering: lower is higher priority. */
export function taskPriorityRank(priority: Task["priority"]): number {
  if (priority === "high") return 0;
  if (priority === "medium") return 1;
  return 2;
}

/**
 * Sort comparator for Today ordering:
 * 1. Overdue first
 * 2. Then due-today
 * 3. Then high → medium → low priority
 * 4. Then due date (earlier first), absent last
 * 5. Then title for determinism
 */
export function compareTasksForToday(
  a: Task,
  b: Task,
  today = todayLocalDate(),
): number {
  const aOverdue = isTaskOverdue(a, today);
  const bOverdue = isTaskOverdue(b, today);
  if (aOverdue !== bOverdue) {
    return aOverdue ? -1 : 1;
  }

  const aDueToday = isTaskDueToday(a, today);
  const bDueToday = isTaskDueToday(b, today);
  if (aDueToday !== bDueToday) {
    return aDueToday ? -1 : 1;
  }

  const rankA = taskPriorityRank(a.priority);
  const rankB = taskPriorityRank(b.priority);
  if (rankA !== rankB) {
    return rankA - rankB;
  }

  const aDue = a.dueDate ?? "";
  const bDue = b.dueDate ?? "";
  if ((aDue && !bDue) || (!aDue && bDue)) {
    return aDue ? -1 : 1;
  }
  if (aDue && bDue && aDue !== bDue) {
    return aDue.localeCompare(bDue);
  }

  return a.title.localeCompare(b.title);
}

export interface TodayTasks {
  overdue: Task[];
  dueToday: Task[];
  availableRecurring: Task[];
  completedToday: Task[];
  allInOrder: Task[];
}

/**
 * Groups visible tasks for the Today view into four sections. Archived
 * tasks are excluded. Non-recurring completed tasks that were not completed
 * today are also excluded (there is nothing to do with them today).
 *
 * Every task in `allInOrder` is in exactly one section, so section counts
 * and `allInOrder` together are consistent with themselves.
 */
export function getTodaysTasks(
  tasks: readonly Task[],
  today = todayLocalDate(),
): TodayTasks {
  const nonArchived = tasks.filter((task) => task.status !== "archived");

  const completedToday = nonArchived
    .filter((task) => isTaskCompletedToday(task, today))
    .slice()
    .sort((a, b) => compareTasksForToday(a, b, today));

  const alreadyAccountedIds = new Set(completedToday.map((task) => task.id));

  const overdue: Task[] = [];
  const dueToday: Task[] = [];
  const availableRecurring: Task[] = [];

  for (const task of nonArchived) {
    if (alreadyAccountedIds.has(task.id)) continue;

    if (task.status === "completed") {
      continue;
    }

    const isOverdue = isTaskOverdue(task, today);
    const isDueTodayFlag = isTaskDueToday(task, today);

    if (isOverdue) {
      overdue.push(task);
      continue;
    }
    if (isDueTodayFlag) {
      dueToday.push(task);
      continue;
    }
    if (isRecurringTask(task) && isTaskAvailableToday(task, today)) {
      availableRecurring.push(task);
      continue;
    }
  }

  const allInOrder = [...overdue, ...dueToday, ...availableRecurring]
    .slice()
    .sort((a, b) => compareTasksForToday(a, b, today));

  overdue.sort((a, b) => compareTasksForToday(a, b, today));
  dueToday.sort((a, b) => compareTasksForToday(a, b, today));
  availableRecurring.sort((a, b) => compareTasksForToday(a, b, today));

  return {
    overdue,
    dueToday,
    availableRecurring,
    completedToday,
    allInOrder,
  };
}

/**
 * Resets a single recurring completed task when its window has rolled past.
 *
 * When `task` is recurring and its completion window is strictly before the
 * current window, a fresh instance of the same task is synthesized for the
 * current window: the single source record is reused, reopened, and its
 * `dueDate` is advanced when one existed (otherwise recurrence alone governs
 * availability). This is a pure, non-persisting helper — callers must `saveTask`
 * the result.
 *
 * Non-recurring tasks and tasks whose current window still contains their
 * completion are returned unchanged.
 */
export function resetRecurringTaskIfNeeded(
  task: Task,
  today = todayLocalDate(),
): Task {
  if (!isRecurringTask(task)) return task;
  if (task.status !== "completed" || !task.completedAt) return task;
  if (isCompletedInCurrentWindow(task, today)) return task;

  const rec = task.recurrence as Exclude<TaskRecurrence, { kind: "none" }>;
  let nextDue: string | undefined = task.dueDate;
  if (task.dueDate) {
    if (rec.kind === "daily") {
      nextDue = addDays(task.dueDate, 1);
    } else if (rec.kind === "weekly") {
      nextDue = addDays(getWeekStart(task.dueDate), 7);
    } else if (rec.kind === "monthly") {
      nextDue = nextMonthSameDay(task.dueDate);
    }
  }

  return {
    ...task,
    status: "todo",
    completedAt: undefined,
    dueDate: nextDue,
    updatedAt: new Date().toISOString(),
  };
}

function nextMonthSameDay(localDate: string): string {
  const [year, month, day] = localDate.split("-").map(Number);
  const probe = new Date(year, month - 1, day);
  probe.setMonth(probe.getMonth() + 1);
  const candidate = formatLocalDateKey(probe);
  const candidateParts = candidate.split("-").map(Number);
  if (candidateParts[1] !== ((month % 12) + 1)) {
    const targetYear = month === 12 ? year + 1 : year;
    const targetMonth = month === 12 ? 1 : month + 1;
    const lastDayOfMonth = new Date(targetYear, targetMonth, 0).getDate();
    return `${targetYear}-${String(targetMonth).padStart(2, "0")}-${String(lastDayOfMonth).padStart(2, "0")}`;
  }
  return candidate;
}
