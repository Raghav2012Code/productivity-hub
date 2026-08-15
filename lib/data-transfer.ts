/**
 * Data transfer (import / export) domain.
 *
 * The export format is a versioned JSON envelope that contains the complete
 * user dataset: all four IndexedDB stores plus the theme preference. Imported
 * files are treated as untrusted input — every field is validated with Zod
 * before anything is written to storage.
 *
 * Format (v1):
 * {
 *   "app": "Productivity Hub",
 *   "version": 1,
 *   "exportedAt": "<ISO-8601>",
 *   "data": {
 *     "habits": [...],
 *     "tasks": [...],
 *     "focusSessions": [...],
 *     "pomodoro": <active session | null>,
 *     "settings": { "theme": "light" | "dark" | "system" }
 *   }
 * }
 */

import { z } from "zod";
import type {
  FocusSession,
  Habit,
  PomodoroSession,
  Task,
} from "@/types";
import { isValidLocalDate } from "@/lib/dates";

export const EXPORT_APP_ID = "Productivity Hub";
export const EXPORT_VERSION = 1;

/** The complete user dataset included in an export. */
export interface ExportData {
  habits: Habit[];
  tasks: Task[];
  focusSessions: FocusSession[];
  pomodoro: PomodoroSession | null;
  settings: {
    theme: "light" | "dark" | "system";
  };
}

/** The versioned export envelope. */
export interface ExportEnvelope {
  app: string;
  version: number;
  exportedAt: string;
  data: ExportData;
}

// ---------------------------------------------------------------------------
// Zod schemas (untrusted input validation)
// ---------------------------------------------------------------------------

const weekdaySchema = z.enum(["mon", "tue", "wed", "thu", "fri", "sat", "sun"]);

const frequencySchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("everyDay") }),
  z.object({ kind: z.literal("weekdays"), weekdays: z.array(weekdaySchema) }),
  z.object({ kind: z.literal("timesPerWeek"), count: z.number().int().min(1).max(7) }),
]);

const targetSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("binary") }),
  z.object({
    kind: z.literal("numerical"),
    amount: z.number().finite().positive(),
    unit: z.string().max(30),
  }),
]);

const habitColorSchema = z.enum([
  "rose",
  "amber",
  "emerald",
  "sky",
  "violet",
  "neutral",
]);

const reminderSchema = z
  .object({
    enabled: z.boolean(),
    time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "invalid HH:MM time"),
  })
  .optional();

const completionSchema = z.object({
  id: z.string().min(1),
  date: z.string().refine(isValidLocalDate, "invalid local date"),
  value: z.number().finite().positive(),
  createdAt: z.iso.datetime(),
});

const habitSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1).max(60),
  description: z.string().max(200).optional(),
  status: z.enum(["active", "archived"]),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
  frequency: frequencySchema,
  target: targetSchema,
  graceDays: z.union([z.literal(0), z.literal(1)]),
  icon: z.string().optional(),
  color: habitColorSchema.optional(),
  reminder: reminderSchema,
  completions: z.array(completionSchema),
});

const taskSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1).max(120),
  description: z.string().max(400).optional(),
  status: z.enum(["todo", "inProgress", "completed", "archived"]),
  priority: z.enum(["low", "medium", "high"]),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
  completedAt: z.iso.datetime().optional(),
  dueDate: z.string().refine(isValidLocalDate, "invalid local date").optional(),
  recurrence: z
    .discriminatedUnion("kind", [
      z.object({ kind: z.literal("none") }),
      z.object({ kind: z.literal("daily") }),
      z.object({ kind: z.literal("weekly") }),
      z.object({ kind: z.literal("monthly") }),
    ])
    .optional(),
});

const focusSessionSchema = z.object({
  id: z.string().min(1),
  mode: z.enum(["focus", "shortBreak", "longBreak"]),
  startTime: z.number().int().nonnegative(),
  endTime: z.number().int().nonnegative(),
  duration: z.number().int().nonnegative(),
  completed: z.boolean(),
  associatedTaskId: z.string().optional(),
  createdAt: z.number().int().nonnegative(),
});

const pomodoroSchema = z
  .object({
    id: z.string().min(1),
    mode: z.enum(["focus", "shortBreak", "longBreak"]),
    status: z.enum(["idle", "running", "paused", "completed"]),
    durationMs: z.number().int().nonnegative(),
    startedAt: z.number().int().nonnegative(),
    lastResumedAt: z.number().int().nullable(),
    completedAt: z.number().int().nullable(),
    elapsedBeforeResume: z.number().int().nonnegative(),
    completedFocusSessions: z.number().int().nonnegative(),
  })
  .nullable();

const themeSchema = z.enum(["light", "dark", "system"]);

const dataSchema = z.object({
  habits: z.array(habitSchema),
  tasks: z.array(taskSchema),
  focusSessions: z.array(focusSessionSchema),
  pomodoro: pomodoroSchema,
  settings: z.object({
    theme: themeSchema,
  }),
});

const envelopeSchema = z.object({
  app: z.string().min(1),
  version: z.number().int().nonnegative(),
  exportedAt: z.iso.datetime(),
  data: dataSchema,
});

// ---------------------------------------------------------------------------
// Version handling
// ---------------------------------------------------------------------------

export type ImportValidationResult =
  | { ok: true; envelope: ExportEnvelope }
  | { ok: false; error: ImportErrorKind; message: string };

export type ImportErrorKind =
  | "invalid-json"
  | "invalid-structure"
  | "unsupported-version"
  | "not-our-app";

/**
 * Parses and validates an untrusted import payload. Returns a typed result;
 * never throws for user-facing failures.
 */
export function validateImportPayload(raw: string): ImportValidationResult {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return {
      ok: false,
      error: "invalid-json",
      message: "The selected file is not valid JSON.",
    };
  }

  if (parsed === null || typeof parsed !== "object") {
    return {
      ok: false,
      error: "invalid-structure",
      message: "The selected file is not a valid Habit Tracker backup.",
    };
  }

  const candidate = parsed as Record<string, unknown>;

  if (typeof candidate.app === "string" && candidate.app !== EXPORT_APP_ID) {
    return {
      ok: false,
      error: "not-our-app",
      message: "This file was not created by Productivity Hub.",
    };
  }

  if (typeof candidate.version === "number" && candidate.version > EXPORT_VERSION) {
    return {
      ok: false,
      error: "unsupported-version",
      message:
        "This backup was created by a newer version of Productivity Hub and cannot be imported here.",
    };
  }

  const result = envelopeSchema.safeParse(parsed);
  if (!result.success) {
    return {
      ok: false,
      error: "invalid-structure",
      message: "The selected file is missing or has invalid data fields.",
    };
  }

  return { ok: true, envelope: result.data as ExportEnvelope };
}

// ---------------------------------------------------------------------------
// Export serialization
// ---------------------------------------------------------------------------

/** Serializes the current dataset into the versioned export envelope. */
export function buildExportEnvelope(
  data: ExportData,
  now = new Date(),
): ExportEnvelope {
  return {
    app: EXPORT_APP_ID,
    version: EXPORT_VERSION,
    exportedAt: now.toISOString(),
    data,
  };
}

/** Serializes an envelope to a pretty-printed JSON string. */
export function serializeExport(envelope: ExportEnvelope): string {
  return JSON.stringify(envelope, null, 2);
}

/**
 * Builds the export filename, e.g. `productivity-hub-backup-2026-08-15.json`.
 * Uses date-fns for the local date portion of the name.
 */
export function buildExportFilename(date = new Date()): string {
  const key = formatLocalDateKey(date);
  return `productivity-hub-backup-${key}.json`;
}

/** Local `YYYY-MM-DD` key using date-fns (matches lib/dates conventions). */
function formatLocalDateKey(date: Date): string {
  const year = String(date.getFullYear());
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}
