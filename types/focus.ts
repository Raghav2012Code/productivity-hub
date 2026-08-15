/**
 * Focus-session domain model — a completed Pomodoro focus session as a
 * first-class, persisted entity with its own history.
 *
 * A FocusSession is written when a focus timer completes. It is separate
 * from the live `PomodoroSession` timer state: the timer store holds the
 * single active session, and the focus store holds an append-only history.
 */

/** The mode a completed session ran in. */
export type FocusSessionMode = "focus" | "shortBreak" | "longBreak";

/** Time periods used to filter focus-session history. */
export type FocusPeriod = "today" | "week" | "month" | "all";

/** A single completed timer session, persisted in the focusSessions store. */
export interface FocusSession {
  /** Stable key in the focusSessions store. */
  id: string;
  /** The mode that ran (focus, short break, long break). */
  mode: FocusSessionMode;
  /** Epoch ms when the session started running. */
  startTime: number;
  /** Epoch ms when the session finished. */
  endTime: number;
  /** Actual duration of the session in milliseconds (start → end). */
  duration: number;
  /** Whether the session ran to completion (true) or was abandoned (false). */
  completed: boolean;
  /** Optional associated task id. */
  associatedTaskId?: string;
  /** Epoch ms when the record was created. */
  createdAt: number;
}
