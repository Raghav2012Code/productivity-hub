/**
 * Pomodoro timer domain — pure, deterministic session logic.
 *
 * A session has a mode (focus / short break / long break), a lifecycle
 * status (idle / running / paused / completed), and a duration in
 * milliseconds. Elapsed time is *derived* from an anchor timestamp and the
 * current time; nothing here reads or writes storage. The persistence layer
 * stores only the source state (mode, status, duration, and the anchor
 * timestamps), never derived values like remaining seconds.
 */

import type { PomodoroMode, PomodoroSession } from "@/types";

export type { PomodoroMode, PomodoroSession, PomodoroStatus } from "@/types";

/** Durations (ms) for each mode: 25 min focus, 5 min short break, 15 min long break. */
export const POMODORO_DURATIONS_MS: Record<PomodoroMode, number> = {
  focus: 25 * 60 * 1000,
  shortBreak: 5 * 60 * 1000,
  longBreak: 15 * 60 * 1000,
};

/** Human labels for each mode. */
export const POMODORO_MODE_LABELS: Record<PomodoroMode, string> = {
  focus: "Focus",
  shortBreak: "Short break",
  longBreak: "Long break",
};

/** After this many focus sessions in a row, the next break is a long break. */
export const FOCUS_SESSIONS_BEFORE_LONG_BREAK = 4;

/** Creates a fresh session for a mode with the standard duration. */
export function createSession(
  mode: PomodoroMode = "focus",
  now = Date.now(),
): PomodoroSession {
  return {
    id: "active",
    mode,
    status: "idle",
    durationMs: POMODORO_DURATIONS_MS[mode],
    startedAt: now,
    lastResumedAt: null,
    completedAt: null,
    elapsedBeforeResume: 0,
    completedFocusSessions: 0,
  };
}

/** Whether a session can start from its current state. */
export function canStart(session: PomodoroSession): boolean {
  return session.status === "idle" || session.status === "completed";
}

/** Whether a session can be paused (only while running). */
export function canPause(session: PomodoroSession): boolean {
  return session.status === "running";
}

/** Whether a session can be resumed (only while paused). */
export function canResume(session: PomodoroSession): boolean {
  return session.status === "paused";
}

/** Whether a session can be reset (any non-idle state). */
export function canReset(session: PomodoroSession): boolean {
  return session.status !== "idle";
}

/** Whether a break can be skipped (only a running/paused break). */
export function canSkipBreak(session: PomodoroSession): boolean {
  return (
    session.mode !== "focus" &&
    (session.status === "running" || session.status === "paused")
  );
}

/** Elapsed milliseconds of a session at a given wall-clock time. */
export function getElapsedMs(session: PomodoroSession, now = Date.now()): number {
  if (session.status === "running" && session.lastResumedAt !== null) {
    return session.elapsedBeforeResume + (now - session.lastResumedAt);
  }
  return session.elapsedBeforeResume;
}

/** Remaining milliseconds of a session (clamped at 0). */
export function getRemainingMs(session: PomodoroSession, now = Date.now()): number {
  return Math.max(0, session.durationMs - getElapsedMs(session, now));
}

/** Whether a running session has reached its duration. */
export function isSessionComplete(session: PomodoroSession, now = Date.now()): boolean {
  return session.status === "running" && getElapsedMs(session, now) >= session.durationMs;
}

/** Format milliseconds as `MM:SS`. */
export function formatRemaining(ms: number): string {
  const totalSeconds = Math.max(0, Math.ceil(ms / 1000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}

/** Fraction of the session elapsed, 0–1 (for progress indicators). */
export function getProgress(session: PomodoroSession, now = Date.now()): number {
  if (session.durationMs === 0) return 0;
  return Math.min(1, Math.max(0, getElapsedMs(session, now) / session.durationMs));
}

/** Starts (or restarts) a session, marking it running from `now`. */
export function startSession(session: PomodoroSession, now = Date.now()): PomodoroSession {
  if (!canStart(session)) {
    return session;
  }
  return {
    ...session,
    status: "running",
    lastResumedAt: now,
    completedAt: null,
    elapsedBeforeResume: 0,
  };
}

/** Pauses a running session, banking the elapsed time. */
export function pauseSession(session: PomodoroSession, now = Date.now()): PomodoroSession {
  if (!canPause(session)) {
    return session;
  }
  return {
    ...session,
    status: "paused",
    elapsedBeforeResume: getElapsedMs(session, now),
    lastResumedAt: null,
  };
}

/** Resumes a paused session from where it left off. */
export function resumeSession(session: PomodoroSession, now = Date.now()): PomodoroSession {
  if (!canResume(session)) {
    return session;
  }
  return {
    ...session,
    status: "running",
    lastResumedAt: now,
  };
}

/** Marks a session completed. */
export function completeSession(session: PomodoroSession, now = Date.now()): PomodoroSession {
  return {
    ...session,
    status: "completed",
    elapsedBeforeResume: session.durationMs,
    lastResumedAt: null,
    completedAt: now,
  };
}

/** Resets a session to a fresh idle state, keeping the mode. */
export function resetSession(session: PomodoroSession, now = Date.now()): PomodoroSession {
  return createSession(session.mode, now);
}

/**
 * Advances a session by one tick: if it is running and its elapsed time has
 * reached the duration, it transitions to completed. Returns the same
 * reference when nothing changed.
 */
export function tickSession(session: PomodoroSession, now = Date.now()): PomodoroSession {
  if (!isSessionComplete(session, now)) {
    return session;
  }
  return completeSession(session, now);
}

/**
 * Chooses the next mode after a session completes. After `FOCUS_SESSIONS_BEFORE_LONG_BREAK`
 * consecutive focus sessions the cycle moves to a long break, otherwise a short
 * break. Completing any break returns to focus.
 */
export function getNextMode(
  session: PomodoroSession,
): PomodoroMode {
  if (session.mode === "focus") {
    const completedFocusSessions = session.completedFocusSessions + 1;
    return completedFocusSessions % FOCUS_SESSIONS_BEFORE_LONG_BREAK === 0
      ? "longBreak"
      : "shortBreak";
  }
  return "focus";
}

/** The cycle state for the next session after this one completes. */
export function getNextSession(
  session: PomodoroSession,
  now = Date.now(),
): PomodoroSession {
  const next = getNextMode(session);
  const completedFocusSessions =
    session.mode === "focus"
      ? session.completedFocusSessions + 1
      : session.completedFocusSessions;
  return {
    ...createSession(next, now),
    completedFocusSessions,
  };
}
