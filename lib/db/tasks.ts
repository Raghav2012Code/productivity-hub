import type { Task } from "@/types";
import { TASK_STORE, getDB } from "./client";

/** Returns every task in the database, in insertion order. */
export async function getAllTasks(): Promise<Task[]> {
  const db = await getDB();
  const transaction = db.transaction(TASK_STORE, "readonly");
  const store = transaction.objectStore(TASK_STORE);
  const tasks = await store.getAll();
  await transaction.done;
  return tasks;
}

/** Returns a single task, or `undefined` when it does not exist. */
export async function getTask(id: string): Promise<Task | undefined> {
  const db = await getDB();
  const transaction = db.transaction(TASK_STORE, "readonly");
  const store = transaction.objectStore(TASK_STORE);
  const task = await store.get(id);
  await transaction.done;
  return task;
}

/**
 * Persists a task. `id` is the key: writing an id that already exists
 * overwrites the stored record.
 */
export async function saveTask(task: Task): Promise<void> {
  const db = await getDB();
  const transaction = db.transaction(TASK_STORE, "readwrite");
  const store = transaction.objectStore(TASK_STORE);
  await store.put(task);
  await transaction.done;
}

/** Removes a task by id; a no-op when the id does not exist. */
export async function deleteTask(id: string): Promise<void> {
  const db = await getDB();
  const transaction = db.transaction(TASK_STORE, "readwrite");
  const store = transaction.objectStore(TASK_STORE);
  await store.delete(id);
  await transaction.done;
}

/** Removes every task (future data-reset functionality). */
export async function clearTasks(): Promise<void> {
  const db = await getDB();
  const transaction = db.transaction(TASK_STORE, "readwrite");
  const store = transaction.objectStore(TASK_STORE);
  await store.clear();
  await transaction.done;
}
