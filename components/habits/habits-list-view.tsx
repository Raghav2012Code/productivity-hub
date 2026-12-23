"use client"

import Link from "next/link"
import { Plus } from "lucide-react"
import { useAllHabits } from "@/hooks/use-all-habits"
import { HabitCard } from "./habit-card"
import { Button } from "@/components/ui/button"
import { DataError, DataLoading } from "@/components/layout/data-state"
import type { Habit } from "@/types"

/**
 * Client view for the habits section: loads every habit once and groups them
 * into active and archived lists, each with its own empty state.
 */
export function HabitsListView() {
  const { habits, state, retry, setHabits } = useAllHabits()
  const applyHabitUpdate = (updated: Habit) =>
    setHabits((current) => current.map((habit) => (habit.id === updated.id ? updated : habit)))

  if (state === "loading") {
    return <DataLoading label="Loading habits" />
  }

  if (state === "error") {
    return <DataError onRetry={retry} />
  }

  const active = habits.filter((habit) => habit.status === "active")
  const archived = habits.filter((habit) => habit.status === "archived")

  return (
    <div className="grid gap-6">
      <section className="grid gap-3">
        <h2 className="text-sm font-medium text-muted-foreground">
          Active · {active.length}
        </h2>
        {active.length === 0 ? (
          <div className="grid gap-3 rounded-2xl border border-dashed border-border p-6 text-center">
            <p className="text-sm font-medium">No active habits yet</p>
            <p className="text-sm text-muted-foreground">
              Create your first habit to start tracking.
            </p>
            <Button
              variant="outline"
              size="sm"
              nativeButton={false}
              render={<Link href="/habits/new" />}
              className="mx-auto"
            >
              <Plus />
              Create habit
            </Button>
          </div>
        ) : (
          <div className="grid gap-2.5">
            {active.map((habit) => (
              <HabitCard key={habit.id} habit={habit} onUpdated={applyHabitUpdate} />
            ))}
          </div>
        )}
      </section>

      {archived.length > 0 && (
        <section className="grid gap-3">
          <h2 className="text-sm font-medium text-muted-foreground">
            Archived · {archived.length}
          </h2>
          <div className="grid gap-2.5">
            {archived.map((habit) => (
              <HabitCard key={habit.id} habit={habit} onUpdated={applyHabitUpdate} />
            ))}
          </div>
        </section>
      )}
    </div>
  )
}
