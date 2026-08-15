/**
 * Focus-session domain — pure, deterministic history logic.
 *
 * A completed Pomodoro session is recorded as a `FocusSession` (a
 * first-class, persisted entity) the moment its timer finishes. This module
 * handles creating records, filtering them by time period, and aggregating
 * totals. All date handling is local-calendar based (epoch ms → local
 * `YYYY-MM-DD` keys), matching the repo's convention of avoiding UTC
 * conversions. Nothing here touches storage directly.
 */

import type { FocusPeriod, FocusSession, FocusSessionMode } from "@/types";

/** Filtering bounds for a period: inclusive start ms, exclusive end ms. */
export interface FocusPeriodRange {
  startMs: number;
  endMs: number;
}

/** Aggregated totals over a set of sessions. */
export interface FocusTotals {
  /** Number of sessions in the set. */
  count: number;
  /** Number of completed sessions in the set. */
  completedCount: number;
  /** Sum of session durations in milliseconds. */
  totalDurationMs: number;
}

/** One day's aggregated totals, keyed by local `YYYY-MM-DD`. */
export interface FocusDailyTotal extends FocusTotals {
  date: string;
}

/** One Monday-start week's aggregated totals. */
export interface FocusWeeklyTotal extends FocusTotals {
  weekStart: string;
}

/** Input for recording a completed session. */
export interface NewFocusSessionInput {
  mode: FocusSessionMode;
  startTime: number;
  endTime: number;
  completed: boolean;
  associatedTaskId?: string;
}

/** The local `YYYY-MM-DD` key for an epoch-ms timestamp (local calendar). */
export function toLocalDateKey(ms: number): string {
  const d = new Date(ms);
  const year = String(d.getFullYear());
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

/** The Monday that starts the local week containing `ms`. */
export function getLocalWeekStart(ms: number): string {
  const d = new Date(ms);
  const daysSinceMonday = (d.getDay() + 6) % 7;
  d.setDate(d.getDate() - daysSinceMonday);
  return toLocalDateKey(d.getTime());
}

/** Builds a `FocusSession` record with a generated id and timestamps. */
export function createFocusSession(
  input: NewFocusSessionInput,
  now = Date.now(),
  id = crypto.randomUUID(),
): FocusSession {
  return {
    id,
    mode: input.mode,
    startTime: input.startTime,
    endTime: input.endTime,
    duration: Math.max(0, input.endTime - input.startTime),
    completed: input.completed,
    associatedTaskId: input.associatedTaskId,
    createdAt: now,
  };
}

/** The inclusive start / exclusive end bounds for a filter period. */
export function getFocusPeriodRange(
  period: FocusPeriod,
  now = Date.now(),
): FocusPeriodRange {
  const todayKey = toLocalDateKey(now);
  const todayStart = new Date(`${todayKey}T00:00:00`).getTime();

  if (period === "today") {
    return { startMs: todayStart, endMs: todayStart + 86_400_000 };
  }

  if (period === "week") {
    const weekStartKey = getLocalWeekStart(now);
    const weekStart = new Date(`${weekStartKey}T00:00:00`).getTime();
    return { startMs: weekStart, endMs: weekStart + 7 * 86_400_000 };
  }

  if (period === "month") {
    const monthKey = todayKey.slice(0, 7);
    const monthStart = new Date(`${monthKey}-01T00:00:00`).getTime();
    const [year, month] = monthKey.split("-").map(Number);
    const nextMonth = new Date(year, month, 1).getTime();
    return { startMs: monthStart, endMs: nextMonth };
  }

  return { startMs: 0, endMs: Number.MAX_SAFE_INTEGER };
}

/** Filters sessions to those whose end time falls within a period. */
export function filterFocusSessions(
  sessions: readonly FocusSession[],
  period: FocusPeriod,
  now = Date.now(),
): FocusSession[] {
  const { startMs, endMs } = getFocusPeriodRange(period, now);
  return sessions.filter(
    (session) => session.endTime >= startMs && session.endTime < endMs,
  );
}

/** Totals over a set of sessions (count, completed count, duration). */
export function getFocusTotals(sessions: readonly FocusSession[]): FocusTotals {
  let count = 0;
  let completedCount = 0;
  let totalDurationMs = 0;
  for (const session of sessions) {
    count += 1;
    if (session.completed) completedCount += 1;
    totalDurationMs += session.duration;
  }
  return { count, completedCount, totalDurationMs };
}

/** Daily totals for a set of sessions, newest day first. */
export function getFocusDailyTotals(
  sessions: readonly FocusSession[],
): FocusDailyTotal[] {
  const byDate = new Map<string, FocusSession[]>();
  for (const session of sessions) {
    const key = toLocalDateKey(session.endTime);
    const list = byDate.get(key) ?? [];
    list.push(session);
    byDate.set(key, list);
  }
  return [...byDate.entries()]
    .map(([date, list]) => ({ date, ...getFocusTotals(list) }))
    .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
}

/** Weekly totals for a set of sessions, newest week first. */
export function getFocusWeeklyTotals(
  sessions: readonly FocusSession[],
): FocusWeeklyTotal[] {
  const byWeek = new Map<string, FocusSession[]>();
  for (const session of sessions) {
    const key = getLocalWeekStart(session.endTime);
    const list = byWeek.get(key) ?? [];
    list.push(session);
    byWeek.set(key, list);
  }
  return [...byWeek.entries()]
    .map(([weekStart, list]) => ({ weekStart, ...getFocusTotals(list) }))
    .sort((a, b) => (a.weekStart < b.weekStart ? 1 : a.weekStart > b.weekStart ? -1 : 0));
}

/** Human-readable duration, e.g. "25 min" or "1 h 5 min". */
export function formatFocusDuration(ms: number): string {
  const totalMinutes = Math.round(ms / 60_000);
  if (totalMinutes < 60) {
    return `${totalMinutes} min`;
  }
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  return minutes === 0 ? `${hours} h` : `${hours} h ${minutes} min`;
}

/** Human-readable time of day, e.g. "9:41 AM". */
export function formatFocusTime(ms: number): string {
  return new Date(ms).toLocaleTimeString(undefined, {
    hour: "numeric",
    minute: "2-digit",
  });
}
