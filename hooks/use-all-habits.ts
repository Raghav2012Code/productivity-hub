"use client"

import { useEffect, useState } from "react"
import type { Habit } from "@/types"
import { getAllHabits } from "@/lib/db"

export type HabitsLoadState = "loading" | "ready" | "error"

/**
 * Loads every habit from the local store once and keeps them in component
 * state. Shared by the dashboard and habits list so each page performs a
 * single IndexedDB read. `setHabits` lets callers apply a locally-updated
 * copy after a mutation without a full reload.
 */
export function useAllHabits(): {
  habits: Habit[]
  state: HabitsLoadState
  setHabits: (habits: Habit[] | ((current: Habit[]) => Habit[])) => void
  retry: () => void
} {
  const [habits, setHabits] = useState<Habit[]>([])
  const [state, setState] = useState<HabitsLoadState>("loading")
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let cancelled = false
    getAllHabits()
      .then((loaded) => {
        if (cancelled) return
        setHabits(loaded)
        setState("ready")
      })
      .catch(() => {
        if (!cancelled) setState("error")
      })
    return () => {
      cancelled = true
    }
  }, [attempt])

  return { habits, state, setHabits, retry: () => setAttempt((value) => value + 1) }
}
