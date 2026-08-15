import { openDB, type DBSchema, type IDBPDatabase } from "idb";
import type { Habit, Task, PomodoroSession, FocusSession } from "@/types";

export const DB_NAME = "productivity-hub";
export const DB_VERSION = 4;
export const HABIT_STORE = "habits";
export const TASK_STORE = "tasks";
export const POMODORO_STORE = "pomodoro";
export const FOCUS_STORE = "focusSessions";

interface ProductivityHubDB extends DBSchema {
  habits: {
    key: string;
    value: Habit;
  };
  tasks: {
    key: string;
    value: Task;
  };
  pomodoro: {
    key: string;
    value: PomodoroSession;
  };
  focusSessions: {
    key: string;
    value: FocusSession;
  };
}

/**
 * Infra-level connection cache. This is deliberately a module-level value:
 * IndexedDB connections are meant to be reused rather than opened per
 * operation. It is lazily created, never mutated after creation, and never
 * reset — it is infrastructure, not application state.
 */
let dbPromise: Promise<IDBPDatabase<ProductivityHubDB>> | null = null;

/** True only when IndexedDB exists (browser environments). */
export function isIndexedDBAvailable(): boolean {
  return typeof indexedDB !== "undefined";
}

/**
 * Opens and caches the IndexedDB connection.
 *
 * Throws a descriptive error when called outside a browser (e.g. during
 * server rendering) instead of failing with a raw `ReferenceError`. No
 * browser-only API runs at import time, so this module is safe to import
 * from server code as long as the exported functions are not invoked there.
 */
export function getDB(): Promise<IDBPDatabase<ProductivityHubDB>> {
  if (!isIndexedDBAvailable()) {
    throw new Error(
      "IndexedDB is not available in this environment. " +
        "Database access is browser-only and must not execute during server rendering.",
    );
  }

  dbPromise ??= openDB<ProductivityHubDB>(DB_NAME, DB_VERSION, {
    upgrade(db) {
      if (!db.objectStoreNames.contains(HABIT_STORE)) {
        db.createObjectStore(HABIT_STORE, { keyPath: "id" });
      }
      if (!db.objectStoreNames.contains(TASK_STORE)) {
        db.createObjectStore(TASK_STORE, { keyPath: "id" });
      }
      if (!db.objectStoreNames.contains(POMODORO_STORE)) {
        db.createObjectStore(POMODORO_STORE, { keyPath: "id" });
      }
      if (!db.objectStoreNames.contains(FOCUS_STORE)) {
        db.createObjectStore(FOCUS_STORE, { keyPath: "id" });
      }
    },
  });

  return dbPromise;
}