"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { PomodoroMode, PomodoroSession } from "@/types";
import {
  createSession,
  getNextSession,
  getRemainingMs,
  getProgress,
  pauseSession,
  resetSession,
  resumeSession,
  startSession,
} from "@/lib/pomodoro";
import {
  getActiveSession,
  saveActiveSession,
} from "@/lib/db/pomodoro";

export type PomodoroLoadState = "loading" | "ready";

/**
 * The Pomodoro timer hook. Owns the active session, persists every
 * transition to IndexedDB, and drives a 1-second tick while running.
 *
 * Reload persistence: on mount the session is restored from IndexedDB and
 * the remaining time is recomputed from the stored anchor timestamps, so a
 * page reload never resets a running or paused timer.
 */
export function usePomodoro() {
  const [session, setSession] = useState<PomodoroSession | undefined>();
  const [state, setState] = useState<PomodoroLoadState>("loading");
  const [now, setNow] = useState(() => Date.now());
  const sessionRef = useRef<PomodoroSession | undefined>(undefined);

  // Keep the ref in sync with the latest session (read inside the tick interval).
  useEffect(() => {
    sessionRef.current = session;
  }, [session]);

  // Restore the persisted session on mount.
  useEffect(() => {
    let cancelled = false;
    getActiveSession()
      .then((loaded) => {
        if (cancelled) return;
        if (loaded) {
          setSession(loaded);
        } else {
          setSession(createSession("focus"));
        }
        setState("ready");
      })
      .catch(() => {
        if (!cancelled) {
          setSession(createSession("focus"));
          setState("ready");
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // 1-second tick while a session is running. The interval callback:
  // 1. refreshes `now` so derived values update (elapsed is computed from
  //    timestamps, so a backgrounded tab catches up on the next tick), and
  // 2. advances a finished session to the next mode in the same setState.
  useEffect(() => {
    if (session?.status !== "running") return;
    const interval = window.setInterval(() => {
      const current = sessionRef.current;
      if (!current || current.status !== "running") return;
      const nextNow = Date.now();
      setNow(nextNow);
      const elapsed = current.durationMs - getRemainingMs(current, nextNow);
      if (elapsed < current.durationMs) return;
      const next = getNextSession(current, nextNow);
      void saveActiveSession(next);
      setSession(next);
    }, 1000);
    return () => window.clearInterval(interval);
  }, [session?.status]);

  const commit = useCallback(
    (transform: (session: PomodoroSession) => PomodoroSession) => {
      setSession((current) => {
        if (!current) return current;
        const next = transform(current);
        void saveActiveSession(next);
        return next;
      });
    },
    [],
  );

  const handleStart = useCallback(() => {
    commit((s) => startSession(s));
  }, [commit]);

  const handlePause = useCallback(() => {
    commit((s) => pauseSession(s, Date.now()));
  }, [commit]);

  const handleResume = useCallback(() => {
    commit((s) => resumeSession(s, Date.now()));
  }, [commit]);

  const handleReset = useCallback(() => {
    commit((s) => resetSession(s, Date.now()));
  }, [commit]);

  /** Switches the idle session to a different mode (fresh session). */
  const selectMode = useCallback(
    (mode: PomodoroMode) => {
      setSession((current) => {
        if (!current) return current;
        if (current.status === "running" || current.status === "paused") {
          return current;
        }
        const next = createSession(mode, Date.now());
        void saveActiveSession(next);
        return next;
      });
    },
    [],
  );

  const handleSkipBreak = useCallback(() => {
    setSession((current) => {
      if (!current) return current;
      const next = getNextSession(current, Date.now());
      void saveActiveSession(next);
      return next;
    });
  }, []);

  const remainingMs = session ? getRemainingMs(session, now) : 0;
  const progress = session ? getProgress(session, now) : 0;

  return {
    session,
    state,
    remainingMs,
    progress,
    start: handleStart,
    pause: handlePause,
    resume: handleResume,
    reset: handleReset,
    skipBreak: handleSkipBreak,
    selectMode,
  };
}
