import type { PomodoroSession } from "@/types";
import { POMODORO_STORE, getDB } from "./client";

/** The single key used for the active timer session. */
export const ACTIVE_SESSION_ID = "active";

/** Returns the persisted active session, or `undefined` when none exists. */
export async function getActiveSession(): Promise<PomodoroSession | undefined> {
  const db = await getDB();
  const transaction = db.transaction(POMODORO_STORE, "readonly");
  const store = transaction.objectStore(POMODORO_STORE);
  const session = await store.get(ACTIVE_SESSION_ID);
  await transaction.done;
  return session;
}

/** Persists the active session (upsert on the `active` key). */
export async function saveActiveSession(session: PomodoroSession): Promise<void> {
  const db = await getDB();
  const transaction = db.transaction(POMODORO_STORE, "readwrite");
  const store = transaction.objectStore(POMODORO_STORE);
  await store.put(session);
  await transaction.done;
}

/** Removes the active session record (e.g. after a full reset). */
export async function clearActiveSession(): Promise<void> {
  const db = await getDB();
  const transaction = db.transaction(POMODORO_STORE, "readwrite");
  const store = transaction.objectStore(POMODORO_STORE);
  await store.delete(ACTIVE_SESSION_ID);
  await transaction.done;
}
