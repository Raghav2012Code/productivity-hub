"use client"

import Link from "next/link"
import { toast } from "sonner"
import { Check, Flame, LogIn } from "lucide-react"
import type { Habit } from "@/types"
import { getHabitStreakStats, isHabitSuccessfulOnDate } from "@/lib/streaks"
import { todayLocalDate } from "@/lib/dates"
import { toggleHabitCompletion } from "@/lib/habits"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { HABIT_ICONS } from "@/components/habits/appearance-fields"
import { cn } from "@/lib/utils"

import { useState } from "react"

interface HabitCardProps {
  habit: Habit
  /** Local `YYYY-MM-DD` date; defaults to today. */
  date?: string
  /** Called with the updated habit after a toggle so the list can re-render. */
  onUpdated?: (habit: Habit) => void
}

/**
 * Dashboard/list card for one habit: name, optional icon, current streak,
 * and today's completion status. Binary habits toggle directly on the card;
 * numerical habits link to their detail page ("Log progress").
 */
export function HabitCard({
  habit: initialHabit,
  date = todayLocalDate(),
  onUpdated,
}: HabitCardProps) {
  // Show the toggled habit immediately even if the parent does not re-pass the
  // updated prop; once the prop changes (parent applied onUpdated) it wins.
  const [local, setLocal] = useState<{ from: Habit; to: Habit } | null>(null)
  const habit = local?.from === initialHabit ? local.to : initialHabit
  const [busy, setBusy] = useState(false)

  const streak = getHabitStreakStats(habit, date)
  const completed = isHabitSuccessfulOnDate(habit, date)
  const done = habit.completions.some((entry) => entry.date === date)
  const Icon = HABIT_ICONS.find(({ name }) => name === habit.icon)?.Icon

  function handleToggle() {
    if (busy) return
    setBusy(true)
    toggleHabitCompletion(habit.id, date)
      .then((updated) => {
        setLocal({ from: initialHabit, to: updated })
        onUpdated?.(updated)
        const nowDone = updated.completions.some((entry) => entry.date === date)
        if (nowDone) {
          toast.success("Habit completed", {
            description: `“${habit.name}” was marked done.`,
          })
        } else {
          toast.success("Completion removed", {
            description: `“${habit.name}” was unmarked.`,
          })
        }
      })
      .catch(() => {
        // Errors (archived, missing) surface on the detail page; the dashboard
        // stays quiet rather than blocking the list with stale mutations.
      })
      .finally(() => setBusy(false))
  }

  return (
    <Card size="sm" className="rounded-2xl">
      <CardContent className="flex items-center gap-3 py-3">
        {Icon && (
          <span
            aria-hidden
            className={cn(
              "flex size-9 shrink-0 items-center justify-center rounded-lg",
              habit.color === "rose" && "bg-rose-500/15 text-rose-600",
              habit.color === "amber" && "bg-amber-500/15 text-amber-600",
              habit.color === "emerald" && "bg-emerald-500/15 text-emerald-600",
              habit.color === "sky" && "bg-sky-500/15 text-sky-600",
              habit.color === "violet" && "bg-violet-500/15 text-violet-600",
              (!habit.color || habit.color === "neutral") &&
                "bg-muted text-muted-foreground"
            )}
          >
            <Icon className="size-4" />
          </span>
        )}

        <div className="min-w-0 flex-1">
          <Link
            href={`/habits/${habit.id}`}
            className="block truncate text-sm font-medium outline-none hover:underline focus-visible:underline"
          >
            {habit.name}
          </Link>
          <p className="flex items-center gap-1 text-xs text-muted-foreground">
            <Flame
              className={cn(
                "size-3",
                streak.current > 0 ? "text-amber-500" : "text-muted-foreground"
              )}
            />
            {streak.current > 0
              ? `${streak.current}-day streak`
              : "No active streak"}
          </p>
        </div>

        {habit.target.kind === "numerical" ? (
          <Button
            variant="outline"
            size="sm"
            nativeButton={false}
            render={<Link href={`/habits/${habit.id}`} />}
          >
            <LogIn />
            {done ? "Update progress" : "Log progress"}
          </Button>
        ) : (
          <Button
            variant={done ? "default" : "outline"}
            size="sm"
            onClick={handleToggle}
            disabled={busy}
            aria-pressed={done}
            className={cn(
              done &&
                "bg-emerald-600 text-white hover:bg-emerald-600/80 dark:text-white"
            )}
          >
            <Check className={cn(!done && "opacity-0")} />
            {done ? "Completed" : completed ? "Mark as done" : "Mark as done"}
          </Button>
        )}
      </CardContent>
    </Card>
  )
}
