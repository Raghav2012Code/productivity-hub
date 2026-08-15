/**
 * Persistence integration for import / export.
 *
 * `readAllData` gathers the complete user dataset for export. `replaceAllData`
 * performs an atomic-ish replace: it clears every store and writes the
 * imported records. Imported data must be validated *before* calling this.
 */

import { z } from "zod";
import type { FocusSession, Habit, PomodoroSession, Task } from "@/types";
import { getDB, FOCUS_STORE, HABIT_STORE, POMODORO_STORE, TASK_STORE } from "./client";
import type { ExportData } from "@/lib/data-transfer";
import { THEME_STORAGE_KEY } from "@/lib/theme-utils";

/** Reads the complete dataset: all stores + the theme preference. */
export async function readAllData(): Promise<ExportData> {
  const db = await getDB();

  const [habits, tasks, focusSessions, pomodoro] = await Promise.all([
    db.getAll(HABIT_STORE),
    db.getAll(TASK_STORE),
    db.getAll(FOCUS_STORE),
    db.get(POMODORO_STORE, "active"),
  ]);

  let theme: ExportData["settings"]["theme"] = "system";
  if (typeof window !== "undefined") {
    const stored = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (stored === "light" || stored === "dark" || stored === "system") {
      theme = stored;
    }
  }

  return {
    habits,
    tasks,
    focusSessions,
    pomodoro: (pomodoro as PomodoroSession | undefined) ?? null,
    settings: { theme },
  };
}

/**
 * Replaces all persisted data with the imported dataset.
 *
 * Runs inside a single readwrite transaction across all four stores so the
 * replacement is atomic: if any write fails, the whole transaction aborts and
 * existing data is left untouched. The theme preference is written to
 * localStorage only after the database transaction succeeds.
 */
export async function replaceAllData(
  data: ExportData,
): Promise<void> {
  const db = await getDB();
  const tx = db.transaction(
    [HABIT_STORE, TASK_STORE, FOCUS_STORE, POMODORO_STORE],
    "readwrite",
  );

  await Promise.all([
    tx.objectStore(HABIT_STORE).clear(),
    tx.objectStore(TASK_STORE).clear(),
    tx.objectStore(FOCUS_STORE).clear(),
    tx.objectStore(POMODORO_STORE).clear(),
  ]);

  for (const habit of data.habits) {
    tx.objectStore(HABIT_STORE).put(habit);
  }
  for (const task of data.tasks) {
    tx.objectStore(TASK_STORE).put(task);
  }
  for (const session of data.focusSessions) {
    tx.objectStore(FOCUS_STORE).put(session);
  }
  if (data.pomodoro) {
    tx.objectStore(POMODORO_STORE).put(data.pomodoro);
  }

  await tx.done;

  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, data.settings.theme);
    } catch {
      // Storage may be unavailable; the import still succeeded.
    }
  }
}

/** Runtime guard for export-data shapes (used by the verify script). */
export function assertIsExportData(value: unknown): asserts value is ExportData {
  z.object({
    habits: z.array(z.unknown()),
    tasks: z.array(z.unknown()),
    focusSessions: z.array(z.unknown()),
    pomodoro: z.unknown().nullable(),
    settings: z.object({ theme: z.enum(["light", "dark", "system"]) }),
  }).parse(value);
}

// Re-exported for convenience.
export type { FocusSession, Habit, PomodoroSession, Task };
