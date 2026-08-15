/**
 * Pomodoro timer domain model.
 *
 * Only the source state is persisted — mode, status, duration, and the
 * anchor timestamps. Derived values (remaining time, elapsed time, progress)
 * are computed on demand and never stored.
 */

/** The three Pomodoro session modes. */
export type PomodoroMode = "focus" | "shortBreak" | "longBreak";

/** Lifecycle states of a session. */
export type PomodoroStatus = "idle" | "running" | "paused" | "completed";

/** A single timer session. All times are epoch milliseconds. */
export interface PomodoroSession {
  /** Stable key in the pomodoro store ("active"). */
  id: string;
  mode: PomodoroMode;
  status: PomodoroStatus;
  /** Total duration of the session, in milliseconds. */
  durationMs: number;
  /** Epoch ms when the session was created (persisted). */
  startedAt: number;
  /**
   * Epoch ms when the timer last began counting (the last resume/start).
   * `null` while idle or completed.
   */
  lastResumedAt: number | null;
  /** Epoch ms when the session was completed. `null` until completed. */
  completedAt: number | null;
  /**
   * Accumulated elapsed milliseconds before the most recent resume.
   * `0` for a fresh session; the paused state carries the already-elapsed
   * time here so resume can continue from it.
   */
  elapsedBeforeResume: number;
  /** Completed focus sessions in the current cycle (0–3 before a long break). */
  completedFocusSessions: number;
}
