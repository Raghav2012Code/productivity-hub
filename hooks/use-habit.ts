"use client"

import { useEffect, useState } from "react"
import type { Habit } from "@/types"
import { getHabit } from "@/lib/db"

export type HabitLoadState = "loading" | "ready" | "missing"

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
} {
  const [habit, setHabit] = useState<Habit>()
  const [state, setState] = useState<HabitLoadState>("loading")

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
        if (!cancelled) setState("missing")
      })
    return () => {
      cancelled = true
    }
  }, [id])

  return { habit, state, setHabit }
}