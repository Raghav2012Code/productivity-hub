/**
 * Focus-session analytics — pure, deterministic metrics over the
 * focusSessions history.
 *
 * Everything here is derived from `FocusSession` records; nothing reads or
 * writes storage. Date handling uses local calendar math (epoch ms → local
 * `YYYY-MM-DD` keys), matching the repo's UTC-avoidance convention.
 */

import type { FocusSession } from "@/types";
import { toLocalDateKey, getLocalWeekStart } from "./focus";

// ---------------------------------------------------------------------------
// Metrics
// ---------------------------------------------------------------------------

/** Core focus metrics over a set of sessions. */
export interface FocusMetrics {
  /** Total focused minutes across sessions. */
  totalFocusMs: number;
  /** Average session duration in ms (0 when no sessions). */
  averageSessionMs: number;
  /** Longest session duration in ms (0 when no sessions). */
  longestSessionMs: number;
  /** Number of completed sessions. */
  completedCount: number;
  /** Total session count. */
  totalCount: number;
}

/** Aggregated focus metrics for a day / week / month window. */
export interface FocusPeriodMetrics {
  /** Local date key (`YYYY-MM-DD`) for a day, week-start Monday, or month (`YYYY-MM`). */
  key: string;
  metrics: FocusMetrics;
}

/** Computes core metrics over a set of sessions. */
export function getFocusMetrics(sessions: readonly FocusSession[]): FocusMetrics {
  let totalFocusMs = 0;
  let longestSessionMs = 0;
  let completedCount = 0;
  for (const session of sessions) {
    totalFocusMs += session.duration;
    if (session.duration > longestSessionMs) longestSessionMs = session.duration;
    if (session.completed) completedCount += 1;
  }
  const totalCount = sessions.length;
  return {
    totalFocusMs,
    averageSessionMs: totalCount === 0 ? 0 : Math.round(totalFocusMs / totalCount),
    longestSessionMs,
    completedCount,
    totalCount,
  };
}

/** Focus time (ms) for sessions on a local day, or 0 when none. */
export function getFocusTimeForDay(sessions: readonly FocusSession[], date: string): number {
  return sessions
    .filter((session) => toLocalDateKey(session.endTime) === date)
    .reduce((sum, session) => sum + session.duration, 0);
}

/** Focus time (ms) for sessions in a Monday-start week, or 0 when none. */
export function getFocusTimeForWeek(sessions: readonly FocusSession[], weekStart: string): number {
  return sessions
    .filter((session) => getLocalWeekStart(session.endTime) === weekStart)
    .reduce((sum, session) => sum + session.duration, 0);
}

/** Focus time (ms) for sessions in a month (`YYYY-MM`), or 0 when none. */
export function getFocusTimeForMonth(sessions: readonly FocusSession[], monthKey: string): number {
  return sessions
    .filter((session) => toLocalDateKey(session.endTime).slice(0, 7) === monthKey)
    .reduce((sum, session) => sum + session.duration, 0);
}

/** Completed-session count for a local day. */
export function countCompletedOnDay(sessions: readonly FocusSession[], date: string): number {
  return sessions.filter(
    (session) => session.completed && toLocalDateKey(session.endTime) === date,
  ).length;
}

/** Completed-session count for a Monday-start week. */
export function countCompletedInWeek(sessions: readonly FocusSession[], weekStart: string): number {
  return sessions.filter(
    (session) => session.completed && getLocalWeekStart(session.endTime) === weekStart,
  ).length;
}

/** Completed-session count for a month (`YYYY-MM`). */
export function countCompletedInMonth(sessions: readonly FocusSession[], monthKey: string): number {
  return sessions.filter(
    (session) => session.completed && toLocalDateKey(session.endTime).slice(0, 7) === monthKey,
  ).length;
}

// ---------------------------------------------------------------------------
// Heatmap
// ---------------------------------------------------------------------------

/** A single day cell in the focus heatmap. */
export interface FocusHeatmapCell {
  /** Local `YYYY-MM-DD` key. */
  date: string;
  /** Focus minutes accumulated that day. */
  focusMs: number;
}

/** One Monday-start row. */
export interface FocusHeatmapWeekRow {
  /** Local `YYYY-MM-DD` of the Monday starting the row. */
  weekStart: string;
  /** Seven cells, Monday → Sunday; future/invalid days are `null`. */
  days: Array<FocusHeatmapCell | null>;
}

/** A contribution-style heatmap of focus time. */
export interface FocusHeatmap {
  /** Rows, oldest week first. */
  weeks: FocusHeatmapWeekRow[];
  /** Local `YYYY-MM-DD` of the last day (Sunday of the current week). */
  endDate: string;
  /** Local `YYYY-MM-DD` of the first day. */
  startDate: string;
}

/** Builds a focus-time heatmap for the trailing `weeks` weeks ending today. */
export function buildFocusHeatmap(
  sessions: readonly FocusSession[],
  now = Date.now(),
  weeks = 12,
): FocusHeatmap {
  const todayKey = toLocalDateKey(now);
  const thisWeekStart = getLocalWeekStart(now);
  const startWeek = addDaysToKey(thisWeekStart, -(weeks - 1) * 7);
  const endDate = addDaysToKey(thisWeekStart, 6);

  const focusMsByDate = new Map<string, number>();
  for (const session of sessions) {
    const date = toLocalDateKey(session.endTime);
    if (date < startWeek || date > endDate) continue;
    focusMsByDate.set(date, (focusMsByDate.get(date) ?? 0) + session.duration);
  }

  const rows: FocusHeatmapWeekRow[] = [];
  for (let week = startWeek; ; week = addDaysToKey(week, 7)) {
    const days: Array<FocusHeatmapCell | null> = [];
    for (let i = 0; i < 7; i++) {
      const date = addDaysToKey(week, i);
      if (date > todayKey) {
        days.push(null);
        continue;
      }
      days.push({ date, focusMs: focusMsByDate.get(date) ?? 0 });
    }
    rows.push({ weekStart: week, days });
    if (week === thisWeekStart) break;
  }

  return { weeks: rows, endDate, startDate: startWeek };
}

/** Highest single-day focus time in the heatmap (for color scaling). */
export function focusHeatmapMax(heatmap: FocusHeatmap): number {
  let max = 0;
  for (const week of heatmap.weeks) {
    for (const day of week.days) {
      if (day && day.focusMs > max) max = day.focusMs;
    }
  }
  return max;
}

/** Adds whole days to a `YYYY-MM-DD` key (local, DST-safe via Date). */
function addDaysToKey(key: string, days: number): string {
  const [year, month, day] = key.split("-").map(Number);
  const d = new Date(year, month - 1, day);
  d.setDate(d.getDate() + days);
  const y = String(d.getFullYear());
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${dd}`;
}

// ---------------------------------------------------------------------------
// Trends
// ---------------------------------------------------------------------------

/** Direction of a metric compared with a previous period. */
export type FocusTrendDirection = "improving" | "stable" | "declining" | null;

/** A labeled comparison between two periods. */
export interface FocusTrend {
  /** Current-period value. */
  current: number;
  /** Previous-period value, or `null` when no previous period exists. */
  previous: number | null;
  /** Higher-is-better direction. */
  direction: FocusTrendDirection;
}

/** Trend of total focus time: this week vs last week, and this month vs last month. */
export function getFocusTimeTrends(
  sessions: readonly FocusSession[],
  now = Date.now(),
): { weekly: FocusTrend; monthly: FocusTrend } {
  const thisWeekStart = getLocalWeekStart(now);
  const lastWeekStart = addDaysToKey(thisWeekStart, -7);
  const currentWeekMs = getFocusTimeForWeek(sessions, thisWeekStart);
  const lastWeekMs = getFocusTimeForWeek(sessions, lastWeekStart);

  const monthKey = toLocalDateKey(now).slice(0, 7);
  const prevMonthKey = getPreviousMonthKey(monthKey);
  const currentMonthMs = getFocusTimeForMonth(sessions, monthKey);
  const lastMonthMs = getFocusTimeForMonth(sessions, prevMonthKey);

  return {
    weekly: { current: currentWeekMs, previous: lastWeekMs, direction: compare(currentWeekMs, lastWeekMs) },
    monthly: { current: currentMonthMs, previous: lastMonthMs, direction: compare(currentMonthMs, lastMonthMs) },
  };
}

/** Month key of the month before `monthKey` (YYYY-MM). */
function getPreviousMonthKey(monthKey: string): string {
  const [year, month] = monthKey.split("-").map(Number);
  if (month === 1) return `${year - 1}-12`;
  return `${year}-${String(month - 1).padStart(2, "0")}`;
}

function compare(current: number, previous: number): FocusTrendDirection {
  if (current === previous) return "stable";
  return current > previous ? "improving" : "declining";
}

// ---------------------------------------------------------------------------
// Distributions
// ---------------------------------------------------------------------------

/** Focus time grouped by weekday (local), in ms. */
export function getFocusWeekdayDistribution(
  sessions: readonly FocusSession[],
): Array<{ weekday: string; focusMs: number; count: number }> {
  const byWeekday = new Map<number, { focusMs: number; count: number }>();
  for (const session of sessions) {
    const date = new Date(session.endTime);
    const weekdayIndex = (date.getDay() + 6) % 7; // 0 = Monday
    const entry = byWeekday.get(weekdayIndex) ?? { focusMs: 0, count: 0 };
    entry.focusMs += session.duration;
    entry.count += 1;
    byWeekday.set(weekdayIndex, entry);
  }
  const labels = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
  return labels.map((weekday, index) => {
    const entry = byWeekday.get(index) ?? { focusMs: 0, count: 0 };
    return { weekday, focusMs: entry.focusMs, count: entry.count };
  });
}

/** Focus time grouped by month (`YYYY-MM`), oldest first. */
export function getFocusMonthlyDistribution(
  sessions: readonly FocusSession[],
): Array<{ monthKey: string; focusMs: number; count: number }> {
  const byMonth = new Map<string, { focusMs: number; count: number }>();
  for (const session of sessions) {
    const monthKey = toLocalDateKey(session.endTime).slice(0, 7);
    const entry = byMonth.get(monthKey) ?? { focusMs: 0, count: 0 };
    entry.focusMs += session.duration;
    entry.count += 1;
    byMonth.set(monthKey, entry);
  }
  return [...byMonth.entries()]
    .map(([monthKey, entry]) => ({ monthKey, ...entry }))
    .sort((a, b) => (a.monthKey < b.monthKey ? -1 : a.monthKey > b.monthKey ? 1 : 0));
}

// ---------------------------------------------------------------------------
// Focus streaks
// ---------------------------------------------------------------------------

/** The longest run of consecutive days with at least one focus session. */
export function getLongestFocusStreak(
  sessions: readonly FocusSession[],
  now = Date.now(),
): number {
  if (sessions.length === 0) return 0;
  const activeDates = new Set<string>();
  for (const session of sessions) {
    activeDates.add(toLocalDateKey(session.endTime));
  }

  const todayKey = toLocalDateKey(now);
  let longest = 0;
  let currentRun = 0;
  for (let day = addDaysToKey(todayKey, -365); day <= todayKey; day = addDaysToKey(day, 1)) {
    if (activeDates.has(day)) {
      currentRun += 1;
      if (currentRun > longest) longest = currentRun;
    } else {
      currentRun = 0;
    }
  }
  return longest;
}

/** Average completed sessions per day over the trailing `days` days (0 when none). */
export function getAverageSessionsPerDay(
  sessions: readonly FocusSession[],
  now = Date.now(),
  days = 30,
): number {
  const startKey = addDaysToKey(toLocalDateKey(now), -(days - 1));
  const todayKey = toLocalDateKey(now);
  let count = 0;
  for (const session of sessions) {
    const date = toLocalDateKey(session.endTime);
    if (date >= startKey && date <= todayKey) count += 1;
  }
  return count / days;
}

// ---------------------------------------------------------------------------
// Insights
// ---------------------------------------------------------------------------

/** A deterministic, human-readable focus insight. */
export interface FocusInsight {
  /** Stable key for deduplication/rendering. */
  key: string;
  /** Short headline. */
  title: string;
  /** Full sentence. */
  message: string;
}

/** Peak focus hour-of-day across all sessions (0–23), or `null` when empty. */
export function getPeakFocusHour(sessions: readonly FocusSession[]): number | null {
  const byHour = new Map<number, number>();
  for (const session of sessions) {
    const hour = new Date(session.startTime).getHours();
    byHour.set(hour, (byHour.get(hour) ?? 0) + session.duration);
  }
  let best: number | null = null;
  let bestMs = 0;
  for (const [hour, ms] of byHour) {
    if (ms > bestMs) {
      best = hour;
      bestMs = ms;
    }
  }
  return best;
}

/** Most productive weekday (by focus time), `null` when empty. */
export function getMostProductiveWeekday(
  sessions: readonly FocusSession[],
): string | null {
  const distribution = getFocusWeekdayDistribution(sessions);
  let best: string | null = null;
  let bestMs = 0;
  for (const entry of distribution) {
    if (entry.focusMs > bestMs) {
      best = entry.weekday;
      bestMs = entry.focusMs;
    }
  }
  return best;
}

/**
 * Generates deterministic rule-based focus insights. No AI, no randomness.
 */
export function generateFocusInsights(
  sessions: readonly FocusSession[],
  now = Date.now(),
): FocusInsight[] {
  const insights: FocusInsight[] = [];
  if (sessions.length === 0) return insights;

  const trends = getFocusTimeTrends(sessions, now);
  const longestStreak = getLongestFocusStreak(sessions, now);
  const avgPerDay = getAverageSessionsPerDay(sessions, now);
  const peakHour = getPeakFocusHour(sessions);
  const mostProductiveDay = getMostProductiveWeekday(sessions);

  if (longestStreak > 0) {
    insights.push({
      key: "longest-streak",
      title: "Longest focus streak",
      message: `Your longest focus streak is ${longestStreak} ${longestStreak === 1 ? "day" : "days"}.`,
    });
  }

  if (avgPerDay > 0) {
    insights.push({
      key: "avg-sessions",
      title: "Average sessions",
      message: `You average ${avgPerDay.toFixed(1)} ${avgPerDay === 1 ? "session" : "sessions"} per day over the last 30 days.`,
    });
  }

  if (mostProductiveDay) {
    insights.push({
      key: "productive-day",
      title: "Most productive day",
      message: `${mostProductiveDay} is your most productive weekday for focus.`,
    });
  }

  if (peakHour !== null) {
    const hour = peakHour % 12 === 0 ? 12 : peakHour % 12;
    const ampm = peakHour < 12 ? "AM" : "PM";
    insights.push({
      key: "peak-hour",
      title: "Peak focus hour",
      message: `You focus most around ${hour}:00 ${ampm}.`,
    });
  }

  const weekly = trends.weekly;
  if (weekly.previous !== null && weekly.previous > 0 && weekly.direction === "improving") {
    const pct = Math.round(((weekly.current - weekly.previous) / weekly.previous) * 100);
    insights.push({
      key: "week-up",
      title: "Weekly momentum",
      message: `You focused ${pct}% more this week than last week.`,
    });
  } else if (weekly.previous !== null && weekly.previous > 0 && weekly.direction === "declining") {
    const pct = Math.round(((weekly.previous - weekly.current) / weekly.previous) * 100);
    insights.push({
      key: "week-down",
      title: "Weekly dip",
      message: `You focused ${pct}% less this week than last week.`,
    });
  }

  return insights;
}

// ---------------------------------------------------------------------------
// Aggregate dashboard
// ---------------------------------------------------------------------------

/** Everything the focus analytics page needs, in one derived payload. */
export interface FocusAnalyticsDashboard {
  metrics: FocusMetrics;
  heatmap: FocusHeatmap;
  heatmapMax: number;
  trends: { weekly: FocusTrend; monthly: FocusTrend };
  weekdayDistribution: ReturnType<typeof getFocusWeekdayDistribution>;
  monthlyDistribution: ReturnType<typeof getFocusMonthlyDistribution>;
  longestStreak: number;
  averageSessionsPerDay: number;
  peakFocusHour: number | null;
  mostProductiveWeekday: string | null;
  insights: FocusInsight[];
  /** Whether any sessions exist at all. */
  hasData: boolean;
}

/** Builds the complete derived focus-analytics payload. Pure; never persists. */
export function getFocusAnalyticsDashboard(
  sessions: readonly FocusSession[],
  now = Date.now(),
): FocusAnalyticsDashboard {
  const heatmap = buildFocusHeatmap(sessions, now, 12);
  return {
    metrics: getFocusMetrics(sessions),
    heatmap,
    heatmapMax: focusHeatmapMax(heatmap),
    trends: getFocusTimeTrends(sessions, now),
    weekdayDistribution: getFocusWeekdayDistribution(sessions),
    monthlyDistribution: getFocusMonthlyDistribution(sessions),
    longestStreak: getLongestFocusStreak(sessions, now),
    averageSessionsPerDay: getAverageSessionsPerDay(sessions, now),
    peakFocusHour: getPeakFocusHour(sessions),
    mostProductiveWeekday: getMostProductiveWeekday(sessions),
    insights: generateFocusInsights(sessions, now),
    hasData: sessions.length > 0,
  };
}
