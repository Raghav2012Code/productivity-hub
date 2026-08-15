"use client"

import type { Habit, Weekday } from "@/types"
import {
  addDays,
  formatLocalDateKey,
  formatLocalMonth,
  getLocalWeekday,
  getWeekStart,
  todayLocalDate,
} from "@/lib/dates"
import { isHabitScheduledForDate } from "@/lib/schedule"
import { isHabitSuccessfulOnDate } from "@/lib/streaks"
import { getWeekCompletionCount } from "@/lib/schedule"
import { Card, CardContent } from "@/components/ui/card"
import { cn } from "@/lib/utils"

const WEEKDAY_LABELS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"] as const

const ISO_INDEX: Record<Weekday, number> = {
  mon: 0,
  tue: 1,
  wed: 2,
  thu: 3,
  fri: 4,
  sat: 5,
  sun: 6,
}

type CellState =
  | "success"
  | "attempted"
  | "miss"
  | "today"
  | "unscheduled"
  | "future"
  | "blank"

interface DayCell {
  date: string
  state: CellState
  isToday: boolean
}

const CELL_CLASSES: Record<CellState, string> = {
  success: "bg-emerald-500/90 font-medium text-white",
  attempted: "bg-emerald-500/90 font-medium text-white",
  miss: "border border-border text-muted-foreground",
  today: "border border-primary text-foreground",
  unscheduled: "text-muted-foreground/60",
  future: "text-muted-foreground/60",
  blank: "text-muted-foreground/60",
}

/** Per-day state for the habit history grids, mirroring the streak engine. */
function cellFor(habit: Habit, date: string, today: string): DayCell {
  const isToday = date === today
  if (habit.frequency.kind === "timesPerWeek") {
    const attempted = habit.completions.some((entry) => entry.date === date)
    return {
      date,
      state: date > today ? "future" : attempted ? "attempted" : "blank",
      isToday,
    }
  }
  if (date > today) {
    return { date, state: "future", isToday }
  }
  if (!isHabitScheduledForDate(habit, date)) {
    return { date, state: "unscheduled", isToday }
  }
  if (isHabitSuccessfulOnDate(habit, date)) {
    return { date, state: "success", isToday }
  }
  if (isToday) {
    return { date, state: "today", isToday }
  }
  return { date, state: "miss", isToday }
}

function DayGridCell({ cell }: { cell: DayCell }) {
  const day = Number(cell.date.split("-")[2])
  return (
    <div
      aria-hidden={cell.state === "unscheduled" || cell.state === "blank"}
      className={cn(
        "flex h-8 items-center justify-center rounded-md text-xs tabular-nums",
        CELL_CLASSES[cell.state],
        cell.isToday && "ring-1 ring-primary/40 ring-offset-1"
      )}
      title={cell.date}
    >
      {day}
    </div>
  )
}

interface HabitHistoryViewProps {
  habit: Habit
  /** Local `YYYY-MM-DD` date; defaults to today. */
  today?: string
  className?: string
}

/**
 * Weekly/monthly completion history for a habit.
 *
 * Shows the current Monday–Sunday week and the current calendar month as day
 * grids. Each cell reflects the streak engine's success rule: binary habits
 * succeed on any logged day, numerical habits only when the recorded value
 * reached the target. `timesPerWeek` habits have no fixed scheduled days, so
 * their cells mark attempted days and the section shows the weekly quota.
 *
 * Read-only and purely derived from the `habit` prop; never writes storage.
 */
export function HabitHistoryView({
  habit,
  today = todayLocalDate(),
  className,
}: HabitHistoryViewProps) {
  const timesPerWeek = habit.frequency.kind === "timesPerWeek"
  const start = getWeekStart(today)
  const weekCells: DayCell[] = []
  for (let i = 0; i < 7; i++) {
    weekCells.push(cellFor(habit, addDays(start, i), today))
  }

  const [year, month] = today.split("-").map(Number)
  const firstOfMonth = formatLocalDateKey(new Date(year, month - 1, 1))
  const leadingBlanks = ISO_INDEX[getLocalWeekday(firstOfMonth)]
  const daysInMonth = new Date(year, month, 0).getDate()
  const monthCells: Array<DayCell | null> = Array.from(
    { length: leadingBlanks },
    () => null
  )
  for (let day = 1; day <= daysInMonth; day++) {
    monthCells.push(
      cellFor(habit, formatLocalDateKey(new Date(year, month - 1, day)), today)
    )
  }

  const weekQuota =
    timesPerWeek && habit.frequency.kind === "timesPerWeek"
      ? `${getWeekCompletionCount(habit, today)} of ${habit.frequency.count}`
      : null

  return (
    <Card className={className}>
      <CardContent className="grid gap-6">
        <section className="grid gap-3">
          <div className="flex items-baseline justify-between gap-2">
            <h2 className="text-sm font-medium">This week</h2>
            {weekQuota && (
              <p className="text-xs text-muted-foreground">
                {weekQuota} completed this week
              </p>
            )}
          </div>
          <div className="grid gap-1.5">
            <div className="grid grid-cols-7 gap-1">
              {WEEKDAY_LABELS.map((label) => (
                <span
                  key={label}
                  className="text-center text-[10px] font-medium uppercase tracking-wide text-muted-foreground"
                >
                  {label}
                </span>
              ))}
            </div>
            <div className="grid grid-cols-7 gap-1">
              {weekCells.map((cell) => (
                <DayGridCell key={cell.date} cell={cell} />
              ))}
            </div>
          </div>
        </section>

        <section className="grid gap-3">
          <h2 className="text-sm font-medium">{formatLocalMonth(today)}</h2>
          <div className="grid gap-1.5">
            <div className="grid grid-cols-7 gap-1">
              {WEEKDAY_LABELS.map((label) => (
                <span
                  key={label}
                  className="text-center text-[10px] font-medium uppercase tracking-wide text-muted-foreground"
                >
                  {label}
                </span>
              ))}
            </div>
            <div className="grid grid-cols-7 gap-1">
              {monthCells.map((cell, index) =>
                cell ? (
                  <DayGridCell key={cell.date} cell={cell} />
                ) : (
                  <div key={`blank-${index}`} />
                )
              )}
            </div>
          </div>
        </section>

        <p className="text-xs text-muted-foreground">
          Solid days were completed. Outlined days were scheduled but missed.
          Dim days are not scheduled for this habit.
        </p>
      </CardContent>
    </Card>
  )
}