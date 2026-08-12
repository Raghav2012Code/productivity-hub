import type { Habit } from "@/types";
import { HABIT_STORE, getDB } from "./client";

/** Returns every habit in the database, in insertion order. */
export async function getAllHabits(): Promise<Habit[]> {
  const db = await getDB();
  const transaction = db.transaction(HABIT_STORE, "readonly");
  const store = transaction.objectStore(HABIT_STORE);
  const habits = await store.getAll();
  await transaction.done;
  return habits;
}

/** Returns a single habit, or `undefined` when it does not exist. */
export async function getHabit(id: string): Promise<Habit | undefined> {
  const db = await getDB();
  const transaction = db.transaction(HABIT_STORE, "readonly");
  const store = transaction.objectStore(HABIT_STORE);
  const habit = await store.get(id);
  await transaction.done;
  return habit;
}

/**
 * Persists a habit. `id` is the key: writing an id that already exists
 * overwrites the stored record.
 */
export async function saveHabit(habit: Habit): Promise<void> {
  const db = await getDB();
  const transaction = db.transaction(HABIT_STORE, "readwrite");
  const store = transaction.objectStore(HABIT_STORE);
  await store.put(habit);
  await transaction.done;
}

/** Removes a habit by id; a no-op when the id does not exist. */
export async function deleteHabit(id: string): Promise<void> {
  const db = await getDB();
  const transaction = db.transaction(HABIT_STORE, "readwrite");
  const store = transaction.objectStore(HABIT_STORE);
  await store.delete(id);
  await transaction.done;
}

/** Removes every habit (future data-reset functionality). */
export async function clearHabits(): Promise<void> {
  const db = await getDB();
  const transaction = db.transaction(HABIT_STORE, "readwrite");
  const store = transaction.objectStore(HABIT_STORE);
  await store.clear();
  await transaction.done;
}

/**
 * Replaces the completion history of a habit in a single write.
 * Throws when the habit does not exist.
 */
export async function replaceCompletions(
  id: string,
  completions: Habit["completions"],
): Promise<void> {
  const habit = await getHabit(id);
  if (!habit) {
    throw new Error(`Cannot replace completions: habit "${id}" does not exist.`);
  }
  await saveHabit({
    ...habit,
    completions,
    updatedAt: new Date().toISOString(),
  });
}