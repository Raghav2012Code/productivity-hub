"use client"

import Link from "next/link"
import { Plus } from "lucide-react"
import { useAllHabits } from "@/hooks/use-all-habits"
import { getHabitsRelevantOnDate } from "@/lib/schedule"
import type { Habit } from "@/types"
import { todayLocalDate } from "@/lib/dates"
import { HabitCard } from "@/components/habits/habit-card"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { DataError, DataLoading } from "@/components/layout/data-state"

/**
 * The main dashboard. Loads every habit once and derives the overview counts
 * and today's relevant habits in render — no extra IndexedDB reads.
 */
export function DashboardView() {
  const { habits, state, retry, setHabits } = useAllHabits()
  const today = todayLocalDate()
  const applyHabitUpdate = (updated: Habit) =>
    setHabits((current) => current.map((habit) => (habit.id === updated.id ? updated : habit)))

  if (state === "loading") {
    return <DataLoading label="Loading dashboard" />
  }

  if (state === "error") {
    return <DataError onRetry={retry} />
  }

  const total = habits.length
  const active = habits.filter((habit) => habit.status === "active").length
  const archived = habits.filter((habit) => habit.status === "archived").length
  const todaysHabits = getHabitsRelevantOnDate(habits, today)
  const nothingScheduled = total > 0 && todaysHabits.length === 0

  return (
    <div className="grid gap-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div className="grid gap-1">
          <h1 className="font-heading text-2xl font-medium tracking-tight">
            {greeting()}
          </h1>
          <p className="text-sm text-muted-foreground">
            Here&apos;s what&apos;s on your plate today.
          </p>
        </div>
        <Button
          variant="outline"
          size="sm"
          nativeButton={false}
          render={<Link href="/habits/new" />}
        >
          <Plus />
          Create habit
        </Button>
      </header>

      <section aria-label="Habit overview" className="grid grid-cols-3 gap-2.5">
        <OverviewStat label="Total" value={total} />
        <OverviewStat label="Active" value={active} />
        <OverviewStat label="Archived" value={archived} />
      </section>

      <section className="grid gap-3">
        <h2 className="text-sm font-medium text-muted-foreground">
          Today&apos;s habits · {todaysHabits.length}
        </h2>
        {todaysHabits.length === 0 ? (
          total === 0 ? (
            <div className="grid gap-3 rounded-2xl border border-dashed border-border p-8 text-center">
              <p className="text-sm font-medium">No habits yet</p>
              <p className="text-sm text-muted-foreground">
                Create your first habit to start building a streak.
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
            <div className="grid gap-3 rounded-2xl border border-dashed border-border p-8 text-center">
              <p className="text-sm font-medium">Nothing scheduled today</p>
              <p className="text-sm text-muted-foreground">
                Take a well-earned rest — tomorrow is another day.
              </p>
            </div>
          )
        ) : (
          <div className="grid gap-2.5">
            {todaysHabits.map((habit) => (
              <HabitCard key={habit.id} habit={habit} date={today} onUpdated={applyHabitUpdate} />
            ))}
          </div>
        )}
        {nothingScheduled && todaysHabits.length === 0 && (
          <Link
            href="/habits"
            className="w-fit text-sm font-medium text-muted-foreground underline-offset-2 hover:text-foreground hover:underline"
          >
            View all habits
          </Link>
        )}
      </section>
    </div>
  )
}

function greeting(): string {
  const hour = new Date().getHours()
  if (hour < 12) return "Good morning"
  if (hour < 18) return "Good afternoon"
  return "Good evening"
}

function OverviewStat({ label, value }: { label: string; value: number }) {
  return (
    <Card size="sm" className="rounded-2xl">
      <CardContent className="gap-1 py-3 text-center">
        <p className="text-2xl font-medium tabular-nums">{value}</p>
        <p className="text-xs text-muted-foreground">{label}</p>
      </CardContent>
    </Card>
  )
}
