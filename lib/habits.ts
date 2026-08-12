import type { Habit, NewHabitInput } from "@/types";
import { saveHabit } from "./db";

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
    completions: [],
  };

  await saveHabit(habit);
  return habit;
}