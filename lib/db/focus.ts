import type { FocusSession } from "@/types";
import { FOCUS_STORE, getDB } from "./client";

/** Returns every recorded focus session, newest first by end time. */
export async function getAllFocusSessions(): Promise<FocusSession[]> {
  const db = await getDB();
  const transaction = db.transaction(FOCUS_STORE, "readonly");
  const store = transaction.objectStore(FOCUS_STORE);
  const sessions = await store.getAll();
  await transaction.done;
  // The store is keyed by random UUID, so key order is arbitrary; sort by time.
  return sessions.sort((a, b) => b.endTime - a.endTime);
}

/** Returns a single focus session, or `undefined` when it does not exist. */
export async function getFocusSession(id: string): Promise<FocusSession | undefined> {
  const db = await getDB();
  const transaction = db.transaction(FOCUS_STORE, "readonly");
  const store = transaction.objectStore(FOCUS_STORE);
  const session = await store.get(id);
  await transaction.done;
  return session;
}

/** Persists a focus session (append-only history). */
export async function saveFocusSession(session: FocusSession): Promise<void> {
  const db = await getDB();
  const transaction = db.transaction(FOCUS_STORE, "readwrite");
  const store = transaction.objectStore(FOCUS_STORE);
  await store.put(session);
  await transaction.done;
}

/** Removes every focus session (data-reset functionality). */
export async function clearFocusSessions(): Promise<void> {
  const db = await getDB();
  const transaction = db.transaction(FOCUS_STORE, "readwrite");
  const store = transaction.objectStore(FOCUS_STORE);
  await store.clear();
  await transaction.done;
}
