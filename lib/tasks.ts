import type { Task, TaskPriority, TaskRecurrence } from "@/types";
import { isValidLocalDate } from "./dates";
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
