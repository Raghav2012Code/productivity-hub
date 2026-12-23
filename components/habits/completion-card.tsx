"use client"

import { useEffect, useState } from "react"
import { toast } from "sonner"
import { Check, Minus } from "lucide-react"
import type { Habit, HabitCompletion } from "@/types"
import { formatLocalDate, todayLocalDate } from "@/lib/dates"
import {
  getHabitCompletionForDate,
  removeHabitCompletion,
  setHabitCompletion,
  toggleHabitCompletion,
  HabitArchivedError,
  HabitInvalidDateError,
  HabitInvalidValueError,
  HabitNotFoundError,
} from "@/lib/habits"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { cn } from "@/lib/utils"

interface HabitCompletionCardProps {
  habit: Habit
  /** Local `YYYY-MM-DD` date; defaults to today. */
  date?: string
  className?: string
  /** Called with the updated habit after every successful mutation. */
  onUpdated?: (habit: Habit) => void
}

/**
 * Records and updates a single day's completion for a habit.
 *
 * - Binary habits get an obvious, idempotent toggle.
 * - Numerical habits let the user enter the actual achieved value (un-capped)
 *   against the configured target, with validation for finite, positive input.
 *
 * Operates on the local persistence layer through the habit domain API only.
 */
export function HabitCompletionCard({
  habit,
  date = todayLocalDate(),
  className,
  onUpdated,
}: HabitCompletionCardProps) {
  const [completion, setCompletion] = useState<HabitCompletion>()
  const [value, setValue] = useState("")
  const [loaded, setLoaded] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string>()

  useEffect(() => {
    let cancelled = false
    getHabitCompletionForDate(habit.id, date)
      .then((found) => {
        if (cancelled) return
        setCompletion(found)
        setValue(found ? String(found.value) : "")
        setLoaded(true)
      })
      .catch(() => {
        if (!cancelled) setLoaded(true)
      })
    return () => {
      cancelled = true
    }
  }, [habit.id, date])

  function reportError(caught: unknown) {
    let message: string
    if (caught instanceof HabitArchivedError) {
      message = "This habit is archived, so new completions are paused."
    } else if (caught instanceof HabitInvalidDateError) {
      message = "That date isn't valid."
    } else if (caught instanceof HabitInvalidValueError) {
      message = "Enter an amount greater than 0."
    } else if (caught instanceof HabitNotFoundError) {
      message = "This habit no longer exists on this device."
    } else {
      message = "Something went wrong. Please try again."
    }
    setError(message)
    toast.error("Could not save completion", { description: message })
  }

  function applyUpdated(updated: Habit) {
    setCompletion(updated.completions.find((entry) => entry.date === date))
    setError(undefined)
    onUpdated?.(updated)
  }

  function handleBinaryToggle() {
    setBusy(true)
    toggleHabitCompletion(habit.id, date)
      .then((updated) => {
        applyUpdated(updated)
        const nowDone = updated.completions.some((entry) => entry.date === date)
        if (nowDone) {
          toast.success("Habit completed", {
            description: `“${habit.name}” was marked done for ${dateLabel}.`,
          })
        } else {
          toast.success("Completion removed", {
            description: `“${habit.name}” was unmarked for ${dateLabel}.`,
          })
        }
      })
      .catch(reportError)
      .finally(() => setBusy(false))
  }

  function handleNumericalSave() {
    const parsed = Number(value)
    if (value.trim() === "" || !Number.isFinite(parsed) || parsed <= 0) {
      setError("Enter an amount greater than 0.")
      return
    }
    setBusy(true)
    setHabitCompletion(habit.id, date, parsed)
      .then((updated) => {
        applyUpdated(updated)
        toast.success(done ? "Progress updated" : "Habit completed", {
          description: `“${habit.name}” — ${parsed} ${habit.target.kind === "numerical" ? habit.target.unit : ""} recorded for ${dateLabel}.`,
        })
      })
      .catch(reportError)
      .finally(() => setBusy(false))
  }

  function handleNumericalRemove() {
    setBusy(true)
    removeHabitCompletion(habit.id, date)
      .then((updated) => {
        applyUpdated(updated)
        setValue("")
        toast.success("Completion removed", {
          description: `“${habit.name}” was unmarked for ${dateLabel}.`,
        })
      })
      .catch(reportError)
      .finally(() => setBusy(false))
  }

  const archived = habit.status === "archived"
  const done = completion !== undefined
  const isToday = date === todayLocalDate()
  const dateLabel = isToday ? "Today" : formatLocalDate(date)
  const targetHint =
    habit.target.kind === "numerical"
      ? `Target: ${habit.target.amount} ${habit.target.unit}`
      : "Mark this habit done each day"
  let reached = false
  if (habit.target.kind === "numerical") {
    reached = done && completion.value >= habit.target.amount
  }

  return (
    <Card className={className}>
      <CardContent className="grid gap-4">
        <div className="flex items-start justify-between gap-3">
          <div className="grid gap-0.5">
            <p className="text-sm font-medium">{dateLabel}</p>
            <p className="text-xs text-muted-foreground">{targetHint}</p>
          </div>
          {habit.target.kind === "numerical" && done && (
            <span
              className={cn(
                "rounded-full px-2 py-0.5 text-xs font-medium",
                reached
                  ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400"
                  : "bg-muted text-muted-foreground"
              )}
            >
              {reached ? "Target met" : "Below target"}
            </span>
          )}
        </div>

        {archived ? (
          <p className="text-xs text-muted-foreground">
            This habit is archived, so completion is paused. Its history is
            preserved.
          </p>
        ) : habit.target.kind === "numerical" ? (
          <form
            className="grid gap-3"
            onSubmit={(event) => {
              event.preventDefault()
              handleNumericalSave()
            }}
          >
            <div className="grid gap-1.5">
              <Label htmlFor={`completion-${habit.id}`}>Amount today</Label>
              <div className="flex items-end gap-2">
                <Input
                  id={`completion-${habit.id}`}
                  type="number"
                  inputMode="decimal"
                  min={0}
                  step="any"
                  placeholder={String(habit.target.amount)}
                  value={value}
                  onChange={(event) => setValue(event.target.value)}
                  disabled={busy}
                  aria-invalid={!!error}
                  className="max-w-40"
                />
                {done && completion && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    disabled={busy}
                    onClick={handleNumericalRemove}
                  >
                    <Minus />
                    Remove
                  </Button>
                )}
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Button type="submit" disabled={busy || value.trim() === ""}>
                {done ? "Update" : "Log today"}
              </Button>
              <p className="text-xs text-muted-foreground">
                {done && completion
                  ? `${completion.value} of ${habit.target.amount} ${habit.target.unit} recorded`
                  : "Record what you actually did — it can exceed the target."}
              </p>
            </div>
          </form>
        ) : (
          <Button
            variant={done ? "default" : "outline"}
            size="lg"
            onClick={handleBinaryToggle}
            disabled={busy || !loaded}
            aria-pressed={done}
            className={cn(
              "w-fit",
              done &&
                "bg-emerald-600 text-white hover:bg-emerald-600/80 dark:text-white"
            )}
          >
            <Check className={cn(!done && "opacity-0")} />
            {done ? "Completed today" : "Mark as done"}
          </Button>
        )}

        {error && (
          <p role="alert" className="text-xs text-destructive">
            {error}
          </p>
        )}
      </CardContent>
    </Card>
  )
}