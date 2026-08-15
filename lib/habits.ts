import type { Habit, HabitCompletion, NewHabitInput } from "@/types";
import { isValidLocalDate } from "./dates";
import {
  deleteHabit as removeHabitRecord,
  getHabit,
  saveHabit,
} from "./db";

export const HABIT_NAME_MAX_LENGTH = 60;
export const HABIT_DESCRIPTION_MAX_LENGTH = 200;
export const HABIT_UNIT_MAX_LENGTH = 30;
export const HABIT_MAX_TIMES_PER_WEEK = 7;

export type HabitInputErrorKey =
  | "name"
  | "description"
  | "frequency"
  | "target"
  | "unit";

/** Field-keyed validation messages; an empty object means the input is valid. */
export type HabitInputErrors = Partial<
  Record<HabitInputErrorKey, string>
>;

/** Validates raw habit input without touching storage. */
export function validateHabitInput(
  input: NewHabitInput,
): HabitInputErrors {
  const errors: HabitInputErrors = {};

  const name = input.name.trim();
  if (!name) {
    errors.name = "Give your habit a name.";
  } else if (name.length > HABIT_NAME_MAX_LENGTH) {
    errors.name = `Keep the name under ${HABIT_NAME_MAX_LENGTH} characters.`;
  }

  if (
    input.description &&
    input.description.trim().length > HABIT_DESCRIPTION_MAX_LENGTH
  ) {
    errors.description = `Keep the description under ${HABIT_DESCRIPTION_MAX_LENGTH} characters.`;
  }

  if (input.frequency.kind === "weekdays" && input.frequency.weekdays.length === 0) {
    errors.frequency = "Pick at least one day.";
  }

  if (input.frequency.kind === "timesPerWeek") {
    const { count } = input.frequency;
    if (
      !Number.isInteger(count) ||
      count < 1 ||
      count > HABIT_MAX_TIMES_PER_WEEK
    ) {
      errors.frequency = `Pick a whole number from 1 to ${HABIT_MAX_TIMES_PER_WEEK}.`;
    }
  }

  if (input.target.kind === "numerical") {
    const { amount, unit } = input.target;
    if (!(Number.isFinite(amount) && amount > 0)) {
      errors.target = "Enter an amount greater than 0.";
    }
    const trimmedUnit = unit.trim();
    if (!trimmedUnit) {
      errors.unit = "Add a unit, e.g. min, pages, or glasses.";
    } else if (trimmedUnit.length > HABIT_UNIT_MAX_LENGTH) {
      errors.unit = `Keep the unit under ${HABIT_UNIT_MAX_LENGTH} characters.`;
    }
  }

  return errors;
}

/** Thrown by `createHabit` when input fails validation. */
export class HabitValidationError extends Error {
  readonly errors: HabitInputErrors;

  constructor(errors: HabitInputErrors) {
    super("Habit input is invalid.");
    this.name = "HabitValidationError";
    this.errors = errors;
  }
}

/**
 * Validates, normalizes, and persists a new habit.
 *
 * `id`, `createdAt`, `updatedAt`, `status`, and an empty `completions` list
 * are set here so every creation path produces the same well-formed record.
 * Persistence goes through `saveHabit` — domain logic never touches
 * IndexedDB directly.
 */
export async function createHabit(
  input: NewHabitInput,
): Promise<Habit> {
  const errors = validateHabitInput(input);
  if (Object.keys(errors).length > 0) {
    throw new HabitValidationError(errors);
  }

  const now = new Date().toISOString();
  const habit: Habit = {
    id: crypto.randomUUID(),
    name: input.name.trim(),
    description: input.description?.trim() || undefined,
    status: "active",
    createdAt: now,
    updatedAt: now,
    frequency: input.frequency,
    target:
      input.target.kind === "numerical"
        ? { ...input.target, unit: input.target.unit.trim() }
        : input.target,
    graceDays: input.graceDays,
    icon: input.icon || undefined,
    color: input.color,
    reminder: input.reminder,
    completions: [],
  };

  await saveHabit(habit);
  return habit;
}

/** Thrown by `updateHabit` when the habit to edit does not exist. */
export class HabitNotFoundError extends Error {
  constructor(id: string) {
    super(`Habit "${id}" does not exist.`);
    this.name = "HabitNotFoundError";
  }
}

/**
 * Validates and applies an edit to an existing habit.
 *
 * Immutable fields (`id`, `createdAt`) and the completion history are copied
 * from the stored habit untouched; only the editable configuration fields are
 * replaced. Editing a frequency or target never rewrites historical
 * completions. Persistence goes through `saveHabit`.
 */
export async function updateHabit(
  id: string,
  input: NewHabitInput,
): Promise<Habit> {
  const errors = validateHabitInput(input);
  if (Object.keys(errors).length > 0) {
    throw new HabitValidationError(errors);
  }

  const existing = await getHabit(id);
  if (!existing) {
    throw new HabitNotFoundError(id);
  }

  const updated: Habit = {
    id: existing.id,
    createdAt: existing.createdAt,
    name: input.name.trim(),
    description: input.description?.trim() || undefined,
    status: existing.status,
    updatedAt: new Date().toISOString(),
    frequency: input.frequency,
    target:
      input.target.kind === "numerical"
        ? { ...input.target, unit: input.target.unit.trim() }
        : input.target,
    graceDays: input.graceDays,
    icon: input.icon || undefined,
    color: input.color,
    reminder: input.reminder,
    completions: existing.completions,
  };

  await saveHabit(updated);
  return updated;
}

/**
 * Archives a habit: tracking stops, but the record, configuration, and
 * completion history are preserved. No-op (returns the stored habit) when
 * already archived.
 */
export async function archiveHabit(id: string): Promise<Habit> {
  const habit = await getHabit(id);
  if (!habit) {
    throw new HabitNotFoundError(id);
  }
  if (habit.status === "archived") {
    return habit;
  }
  const updated: Habit = {
    ...habit,
    status: "archived",
    updatedAt: new Date().toISOString(),
  };
  await saveHabit(updated);
  return updated;
}

/**
 * Restores an archived habit back to active. Preserves configuration and
 * completion history. No-op (returns the stored habit) when already active.
 */
export async function restoreHabit(id: string): Promise<Habit> {
  const habit = await getHabit(id);
  if (!habit) {
    throw new HabitNotFoundError(id);
  }
  if (habit.status === "active") {
    return habit;
  }
  const updated: Habit = {
    ...habit,
    status: "active",
    updatedAt: new Date().toISOString(),
  };
  await saveHabit(updated);
  return updated;
}

/**
 * Permanently deletes a habit and everything stored with it (completion
 * history is nested in the record, so it is removed too). This is
 * destructive and cannot be undone — callers must confirm first.
 */
export async function deleteHabit(id: string): Promise<void> {
  const habit = await getHabit(id);
  if (!habit) {
    throw new HabitNotFoundError(id);
  }
  await removeHabitRecord(id);
}

/** Thrown when a completion operation targets an archived habit. */
export class HabitArchivedError extends Error {
  constructor(id: string) {
    super(`Habit "${id}" is archived and cannot accept new completions.`);
    this.name = "HabitArchivedError";
  }
}

/** Thrown when a completion date is not a valid `YYYY-MM-DD` calendar date. */
export class HabitInvalidDateError extends Error {
  constructor(date: string) {
    super(`"${date}" is not a valid completion date.`);
    this.name = "HabitInvalidDateError";
  }
}

/** Thrown when a numerical completion value is not finite or is <= 0. */
export class HabitInvalidValueError extends Error {
  constructor() {
    super("A completion value must be a finite number greater than 0.");
    this.name = "HabitInvalidValueError";
  }
}

/** Thrown when a binary-only operation targets a numerical habit. */
export class HabitToggleError extends Error {
  constructor(id: string) {
    super(`Habit "${id}" has a numerical target and cannot be toggled.`);
    this.name = "HabitToggleError";
  }
}

/**
 * Returns the completion recorded for `date` on a habit, or `undefined` when
 * the habit has none for that date (including when the habit does not exist).
 */
export async function getHabitCompletionForDate(
  id: string,
  date: string,
): Promise<HabitCompletion | undefined> {
  if (!isValidLocalDate(date)) {
    throw new HabitInvalidDateError(date);
  }
  const habit = await getHabit(id);
  return habit?.completions.find((completion) => completion.date === date);
}

/**
 * Sets the completion for a single calendar date, replacing any existing
 * record for that date (never appending a duplicate).
 *
 * - Binary habits always store `value = 1`; the passed value is normalized.
 * - Numerical habits store the value as given (no capping at the target) after
 *   rejecting non-finite and non-positive values.
 *
 * Rejects archived habits and preserves every other completion record.
 */
export async function setHabitCompletion(
  id: string,
  date: string,
  value: number,
): Promise<Habit> {
  const habit = await getHabit(id);
  if (!habit) {
    throw new HabitNotFoundError(id);
  }
  if (habit.status === "archived") {
    throw new HabitArchivedError(id);
  }
  if (!isValidLocalDate(date)) {
    throw new HabitInvalidDateError(date);
  }
  if (habit.target.kind === "numerical") {
    if (!Number.isFinite(value) || value <= 0) {
      throw new HabitInvalidValueError();
    }
  }

  const storedValue = habit.target.kind === "binary" ? 1 : value;
  const updated = upsertCompletion(habit, date, storedValue);
  await saveHabit(updated);
  return updated;
}

/**
 * Removes the completion for a single calendar date. Idempotent: a habit with
 * no record for the date is returned unchanged without a write.
 */
export async function removeHabitCompletion(
  id: string,
  date: string,
): Promise<Habit> {
  const habit = await getHabit(id);
  if (!habit) {
    throw new HabitNotFoundError(id);
  }
  if (!isValidLocalDate(date)) {
    throw new HabitInvalidDateError(date);
  }
  const updated = withoutCompletion(habit, date);
  if (updated === habit) {
    return habit;
  }
  await saveHabit(updated);
  return updated;
}

/**
 * Toggles a binary habit's completion for a single date: removes it when it
 * exists, otherwise records a completion with value `1`. Rejects archived
 * habits and habits with a numerical target.
 */
export async function toggleHabitCompletion(
  id: string,
  date: string,
): Promise<Habit> {
  const habit = await getHabit(id);
  if (!habit) {
    throw new HabitNotFoundError(id);
  }
  if (habit.status === "archived") {
    throw new HabitArchivedError(id);
  }
  if (!isValidLocalDate(date)) {
    throw new HabitInvalidDateError(date);
  }
  if (habit.target.kind !== "binary") {
    throw new HabitToggleError(id);
  }

  const existing = habit.completions.find(
    (completion) => completion.date === date,
  );
  const updated = existing
    ? withoutCompletion(habit, date)
    : upsertCompletion(habit, date, 1);
  await saveHabit(updated);
  return updated;
}

/**
 * Adds or updates the completion for `date` inside the habit model. Existing
 * records keep their `id` and `createdAt`; only the value changes.
 */
function upsertCompletion(
  habit: Habit,
  date: string,
  value: number,
): Habit {
  const now = new Date().toISOString();
  const existing = habit.completions.find(
    (completion) => completion.date === date,
  );
  const completions = existing
    ? habit.completions.map((completion) =>
        completion.date === date ? { ...completion, value } : completion,
      )
    : [
        ...habit.completions,
        { id: crypto.randomUUID(), date, value, createdAt: now },
      ];
  return { ...habit, completions, updatedAt: now };
}

/**
 * Returns the habit with the record for `date` filtered out. Returns the same
 * reference (a no-op) when no record existed, so callers can skip the write.
 */
function withoutCompletion(habit: Habit, date: string): Habit {
  const completions = habit.completions.filter(
    (completion) => completion.date !== date,
  );
  if (completions.length === habit.completions.length) {
    return habit;
  }
  return { ...habit, completions, updatedAt: new Date().toISOString() };
}