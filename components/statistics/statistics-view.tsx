"use client"

import Link from "next/link"
import { Plus } from "lucide-react"
import { useAllHabits } from "@/hooks/use-all-habits"
import { todayLocalDate } from "@/lib/dates"
import {
  getHabitAggregateStatistics,
  getHabitPerformanceStats,
} from "@/lib/statistics"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { ChartBar } from "@/components/charts/chart-bar"
import { cn } from "@/lib/utils"

/**
 * The statistics page. Loads every habit once and derives the aggregate
 * overview plus the per-habit performance ranking in render — no extra
 * IndexedDB reads, and no charts (cards only, per the current design).
 */
export function StatisticsView() {
  const { habits, state } = useAllHabits()
  const today = todayLocalDate()

  if (state === "loading") {
    return <p className="text-sm text-muted-foreground">Loading statistics…</p>
  }

  const aggregate = getHabitAggregateStatistics(habits, today)
  const performance = getHabitPerformanceStats(habits, today)

  if (habits.length === 0) {
    return (
      <div className="grid gap-3 rounded-2xl border border-dashed border-border p-8 text-center">
        <p className="text-sm font-medium">No statistics yet</p>
        <p className="text-sm text-muted-foreground">
          Create a habit and start checking it off to see your progress here.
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
    )
  }

  return (
    <div className="grid gap-6">
      <header className="grid gap-1">
        <h1 className="font-heading text-2xl font-medium tracking-tight">
          Statistics
        </h1>
        <p className="text-sm text-muted-foreground">
          Completion rates and streaks across all of your habits.
        </p>
      </header>

      <section aria-label="Overview" className="grid gap-3">
        <h2 className="text-sm font-medium text-muted-foreground">Overview</h2>
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
          <StatCard label="Total habits" value={aggregate.total} />
          <StatCard label="Active" value={aggregate.active} />
          <StatCard label="Archived" value={aggregate.archived} />
          <StatCard
            label="Avg completion"
            value={
              aggregate.averageCompletionRate === null
                ? "—"
                : `${aggregate.averageCompletionRate}%`
            }
          />
          <StatCard
            label="Longest streak"
            value={
              aggregate.longestActiveStreak === 0
                ? "—"
                : aggregate.longestActiveStreak
            }
            suffix={
              aggregate.longestActiveStreak === 1 ? "day" : undefined
            }
          />
          <StatCard
            label="Best habit"
            value={aggregate.bestPerformingHabit?.name ?? "—"}
            small
          />
        </div>
      </section>

      <section aria-label="Habit performance" className="grid gap-3">
        <h2 className="text-sm font-medium text-muted-foreground">
          Habit performance
        </h2>
        <div className="grid gap-2.5">
          {performance.map((stat) => (
            <HabitPerformanceCard key={stat.habitId} stat={stat} />
          ))}
        </div>
      </section>

      <section aria-label="Charts" className="grid gap-3">
        <h2 className="text-sm font-medium text-muted-foreground">Charts</h2>
        <div className="grid gap-2.5 sm:grid-cols-2">
          <Card size="sm" className="rounded-2xl">
            <CardHeader className="gap-0.5">
              <CardTitle>Weekly completion</CardTitle>
              <p className="text-xs text-muted-foreground">
                Successful completions this week, per habit.
              </p>
            </CardHeader>
            <CardContent>
              <ChartBar
                data={performance.map((stat) => ({
                  label: stat.name,
                  value: stat.successfulThisWeek,
                }))}
                config={{
                  value: { label: "Completed", color: "var(--primary)" },
                }}
                className="h-48"
              />
            </CardContent>
          </Card>

          <Card size="sm" className="rounded-2xl">
            <CardHeader className="gap-0.5">
              <CardTitle>Monthly completion</CardTitle>
              <p className="text-xs text-muted-foreground">
                Successful completions this month, per habit.
              </p>
            </CardHeader>
            <CardContent>
              <ChartBar
                data={performance.map((stat) => ({
                  label: stat.name,
                  value: stat.successfulThisMonth,
                }))}
                config={{
                  value: { label: "Completed", color: "var(--primary)" },
                }}
                className="h-48"
              />
            </CardContent>
          </Card>

          <Card size="sm" className="rounded-2xl">
            <CardHeader className="gap-0.5">
              <CardTitle>Habit comparison</CardTitle>
              <p className="text-xs text-muted-foreground">
                Completion rate (%) per habit.
              </p>
            </CardHeader>
            <CardContent>
              <ChartBar
                data={performance.map((stat) => ({
                  label: stat.name,
                  value: stat.completionRate ?? 0,
                }))}
                config={{
                  value: { label: "Rate", color: "var(--primary)" },
                }}
                formatValue={(value) => `${value}%`}
                className="h-48"
              />
            </CardContent>
          </Card>

          <Card size="sm" className="rounded-2xl">
            <CardHeader className="gap-0.5">
              <CardTitle>Streak comparison</CardTitle>
              <p className="text-xs text-muted-foreground">
                Current vs longest streak per habit.
              </p>
            </CardHeader>
            <CardContent>
              <ChartBar
                data={performance.map((stat) => ({
                  label: stat.name,
                  value: stat.currentStreak,
                  value2: stat.longestStreak,
                }))}
                config={{
                  value: { label: "Current", color: "var(--primary)" },
                  value2: { label: "Longest", color: "var(--secondary)" },
                }}
                valueKey="value"
                value2Key="value2"
                className="h-48"
              />
            </CardContent>
          </Card>
        </div>
      </section>
    </div>
  )
}

function StatCard({
  label,
  value,
  suffix,
  small = false,
}: {
  label: string
  value: number | string
  suffix?: string
  small?: boolean
}) {
  return (
    <Card size="sm" className="rounded-2xl">
      <CardContent className="grid gap-1 py-3">
        <p
          className={cn(
            "font-medium tabular-nums",
            small ? "truncate text-base" : "text-2xl"
          )}
        >
          {value}
          {suffix ? (
            <span className="ml-1 text-sm font-normal text-muted-foreground">
              {suffix}
            </span>
          ) : null}
        </p>
        <p className="text-xs text-muted-foreground">{label}</p>
      </CardContent>
    </Card>
  )
}

function HabitPerformanceCard({
  stat,
}: {
  stat: ReturnType<typeof getHabitPerformanceStats>[number]
}) {
  const rate = stat.completionRate
  return (
    <Card size="sm" className="rounded-2xl">
      <CardHeader className="gap-0.5">
        <CardTitle>{stat.name}</CardTitle>
        <p className="text-xs text-muted-foreground">
          {stat.status === "archived" ? "Archived" : "Active"}
        </p>
      </CardHeader>
      <CardContent className="grid gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-2xl font-medium tabular-nums">
            {rate === null ? "—" : `${rate}%`}
          </span>
          <span className="text-xs text-muted-foreground">
            {rate === null ? "No completed periods yet" : "completion rate"}
          </span>
        </div>
        <dl className="grid grid-cols-2 gap-x-3 gap-y-2 text-xs text-muted-foreground sm:grid-cols-3">
          <Metric label="Current streak" value={stat.currentStreak} />
          <Metric label="Longest streak" value={stat.longestStreak} />
          <Metric label="Total completed" value={stat.totalSuccessful} />
          <Metric label="This week" value={stat.successfulThisWeek} />
          <Metric label="This month" value={stat.successfulThisMonth} />
          <Metric label="Days tracked" value={stat.daysTracked} />
        </dl>
      </CardContent>
    </Card>
  )
}

function Metric({ label, value }: { label: string; value: number }) {
  return (
    <div className="flex items-baseline justify-between gap-2 border-b border-border/50 pb-1 last:border-b-0 sm:border-b-0">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="font-medium tabular-nums text-foreground">{value}</dd>
    </div>
  )
}
