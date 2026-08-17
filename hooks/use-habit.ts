"use client"

import { useEffect, useState } from "react"
import type { Habit } from "@/types"
import { getHabit } from "@/lib/db"

export type HabitLoadState = "loading" | "ready" | "missing" | "error"

/**
 * Loads a single habit from the local store and tracks whether the load has
 * finished or the id does not exist. Shared by the habit detail and edit
 * pages. `setHabit` lets callers apply a locally-updated copy after a
 * mutation without a full reload.
 */
export function useHabit(
  id: string,
): {
  habit: Habit | undefined
  state: HabitLoadState
  setHabit: (habit: Habit | undefined) => void
  retry: () => void
} {
  const [habit, setHabit] = useState<Habit>()
  const [state, setState] = useState<HabitLoadState>("loading")
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let cancelled = false
    getHabit(id)
      .then((found) => {
        if (cancelled) return
        if (found) {
          setHabit(found)
          setState("ready")
        } else {
          setState("missing")
        }
      })
      .catch(() => {
        if (!cancelled) setState("error")
      })
    return () => {
      cancelled = true
    }
  }, [id, attempt])

  return { habit, state, setHabit, retry: () => setAttempt((value) => value + 1) }
}