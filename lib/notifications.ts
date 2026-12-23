/**
 * Notification / reminder domain.
 *
 * Reminders are per-habit (`Habit#reminder`). A foreground scheduler checks
 * for due reminders while the app is open and shows them through the browser
 * Notification API, routing through the service worker so clicks focus/open
 * the app.
 *
 * Honest scope: this provides reminders while the app/PWA is open (any tab).
 * True background scheduling when the app is fully closed is not reliably
 * possible with browser APIs alone and is not faked here.
 */

import type { Habit } from "@/types";
import { isHabitScheduledForDate, isHabitRelevantOnDate } from "./schedule";

/** Master switch storage key (localStorage). */
export const REMINDERS_ENABLED_KEY = "productivity-hub:reminders-enabled";

/** Keys of already-fired reminder occurrences (localStorage). */
const FIRED_KEY = "productivity-hub:fired-reminders";

/**
 * In-memory fallback for the fired-reminder set when localStorage is
 * unavailable (e.g. Node test environments). In browsers, the set persists
 * in localStorage so duplicate prevention survives reloads.
 */
let firedFallback = new Set<string>();

/** Reads the persisted fired-reminder keys as a set. */
function readFiredStorage(): string[] | null {
  try {
    if (typeof window === "undefined" || !window.localStorage) return null;
    const raw = window.localStorage.getItem(FIRED_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((x): x is string => typeof x === "string")
      : [];
  } catch {
    return null;
  }
}

/** Writes the fired-reminder keys to storage (no-op when unavailable). */
function writeFiredStorage(keys: string[]): void {
  try {
    if (typeof window === "undefined" || !window.localStorage) return;
    window.localStorage.setItem(FIRED_KEY, JSON.stringify(keys));
  } catch {
    // Storage may be unavailable; the in-memory set still prevents dupes.
  }
}

/** How often the foreground scheduler checks for due reminders (ms). */
export const SCHEDULER_INTERVAL_MS = 30_000;

/** Window in which a reminder is considered "due" (ms). */
const DUE_WINDOW_MS = 60_000;

/** How long fired-occurrence markers are retained before pruning (7 days). */
const FIRED_RETENTION_MS = 7 * 24 * 60 * 60 * 1000;

export type NotificationPermissionState =
  | "granted"
  | "denied"
  | "default"
  | "unsupported";

/** Whether the Notification API is available at all. */
export function isNotificationSupported(): boolean {
  return typeof window !== "undefined" && "Notification" in window;
}

/** The current notification permission state. */
export function getNotificationPermission(): NotificationPermissionState {
  if (!isNotificationSupported()) return "unsupported";
  return Notification.permission as NotificationPermissionState;
}

/** Requests notification permission. Must be called from a user gesture. */
export async function requestNotificationPermission(): Promise<NotificationPermissionState> {
  if (!isNotificationSupported()) return "unsupported";
  try {
    const result = await Notification.requestPermission();
    return result as NotificationPermissionState;
  } catch {
    return "denied";
  }
}

/** Reads the reminders master switch (defaults to on). */
export function getRemindersEnabled(): boolean {
  if (typeof window === "undefined") return true;
  return window.localStorage.getItem(REMINDERS_ENABLED_KEY) !== "false";
}

/** Sets the reminders master switch. */
export function setRemindersEnabled(enabled: boolean): void {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(REMINDERS_ENABLED_KEY, String(enabled));
}

/** The occurrence key that uniquely identifies one reminder instance. */
export function reminderOccurrenceKey(
  habitId: string,
  date: string,
  time: string,
): string {
  return `${habitId}:${date}:${time}`;
}

/** Returns the set of already-fired occurrence keys. */
function getFiredReminders(): Set<string> {
  const stored = readFiredStorage();
  if (stored === null) return new Set(firedFallback);
  return new Set(stored);
}

/** Marks an occurrence as fired and prunes markers older than retention. */
export function markReminderFired(
  habitId: string,
  date: string,
  time: string,
  nowMs: number = Date.now(),
): void {
  const fired = getFiredReminders();
  fired.add(reminderOccurrenceKey(habitId, date, time));

  // Prune stale markers so the set never grows unbounded.
  const cutoff = nowMs - FIRED_RETENTION_MS;
  const live = new Set<string>();
  for (const key of fired) {
    const datePart = key.split(":")[1];
    if (!datePart) continue;
    const ts = new Date(`${datePart}T00:00:00`).getTime();
    if (!Number.isNaN(ts) && ts >= cutoff) live.add(key);
  }

  const liveKeys = [...live];
  writeFiredStorage(liveKeys);
  firedFallback = new Set(liveKeys);
}

/** Whether an occurrence has already fired. */
export function hasReminderFired(
  habitId: string,
  date: string,
  time: string,
): boolean {
  return getFiredReminders().has(reminderOccurrenceKey(habitId, date, time));
}

/** Local `YYYY-MM-DD` for `now`. */
export function localDateKey(now: Date): string {
  const year = String(now.getFullYear());
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

/** Parses an `HH:MM` reminder time into minutes since midnight. */
export function reminderTimeToMinutes(time: string): number | null {
  const match = /^(\d{2}):(\d{2})$/.exec(time);
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (hours < 0 || hours > 23 || minutes < 0 || minutes > 59) return null;
  return hours * 60 + minutes;
}

/** Minutes since local midnight for `now`. */
function minutesSinceMidnight(now: Date): number {
  return now.getHours() * 60 + now.getMinutes();
}

/**
 * Computes the reminder occurrences due at `now`: habits with an enabled
 * reminder whose scheduled time falls within the due window, on a day the
 * habit is scheduled, and which have not already been completed today.
 */
export function getDueReminders(
  habits: readonly Habit[],
  now = new Date(),
): Habit[] {
  const today = localDateKey(now);
  const nowMinutes = minutesSinceMidnight(now);

  return habits.filter((habit) => {
    if (habit.status !== "active") return false;
    const reminder = habit.reminder;
    if (!reminder || !reminder.enabled) return false;

    // Only remind on days the habit is scheduled (weekdays habits only fire
    // on their configured days; timesPerWeek habits are relevant any day).
    if (!isHabitRelevantOnDate(habit, today)) return false;

    // Don't remind for an already-completed occurrence.
    if (habit.completions.some((c) => c.date === today)) return false;

    const reminderMinutes = reminderTimeToMinutes(reminder.time);
    if (reminderMinutes === null) return false;

    const elapsed = nowMinutes - reminderMinutes;
    if (elapsed < 0 || elapsed > DUE_WINDOW_MS / 60_000) return false;

    // Never fire the same occurrence twice.
    if (hasReminderFired(habit.id, today, reminder.time)) return false;

    return true;
  });
}

/**
 * Shows a system notification for a habit reminder. Routes through the
 * service worker when available so the click focuses/opens the app.
 */
export async function showHabitReminder(habit: Habit): Promise<void> {
  const title = "Habit Reminder";
  const body = `Time for your ${habit.name} habit.`;
  const tag = reminderOccurrenceKey(
    habit.id,
    localDateKey(new Date()),
    habit.reminder?.time ?? "",
  );

  const swReg = "serviceWorker" in navigator ? await navigator.serviceWorker.getRegistration() : undefined;

  if (swReg && "showNotification" in swReg) {
    await swReg.showNotification(title, {
      body,
      icon: "/icon-192.png",
      badge: "/icon-192.png",
      tag,
      data: { url: "/", habitId: habit.id },
    });
  } else if (isNotificationSupported() && Notification.permission === "granted") {
    new Notification(title, {
      body,
      icon: "/icon-192.png",
      tag,
      data: { url: "/", habitId: habit.id },
    });
  }
}

/**
 * The foreground reminder scheduler. Checks for due reminders every
 * `SCHEDULER_INTERVAL_MS` while the app is open. Returns a stop function.
 */
export function startReminderScheduler(
  getHabits: () => Promise<Habit[]>,
  intervalMs = SCHEDULER_INTERVAL_MS,
): () => void {
  if (!isNotificationSupported()) return () => {};

  let stopped = false;

  async function tick() {
    if (stopped) return;
    if (!getRemindersEnabled()) return;
    if (getNotificationPermission() !== "granted") return;

    try {
      const habits = await getHabits();
      const due = getDueReminders(habits);
      for (const habit of due) {
        if (habit.reminder) {
          await showHabitReminder(habit);
          markReminderFired(habit.id, localDateKey(new Date()), habit.reminder.time);
        }
      }
    } catch {
      // A failed check should never crash the app; try again next tick.
    }
  }

  // Fire once shortly after start, then on the interval.
  void tick();
  const intervalTimer = setInterval(tick, intervalMs);

  return () => {
    stopped = true;
    clearInterval(intervalTimer);
  };
}

/** A shortcut: whether `habit` is scheduled on `date` (for settings UI hints). */
export function isHabitScheduledOn(habit: Habit, date: string): boolean {
  return isHabitScheduledForDate(habit, date);
}
