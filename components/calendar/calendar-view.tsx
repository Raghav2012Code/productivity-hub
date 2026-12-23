"use client";

import * as React from "react";
import { useEffect, useMemo, useState } from "react";
import type { Habit, Task } from "@/types";
import { todayLocalDate } from "@/lib/dates";
import { getAllHabits } from "@/lib/db/habits";
import { getAllTasks } from "@/lib/db/tasks";
import {
  buildCalendarMonth,
  calendarDayLabel,
  getCurrentMonthKey,
  getNextMonthKey,
  getPreviousMonthKey,
  CALENDAR_WEEKDAY_LABELS,
  type CalendarMonth,
} from "@/lib/calendar";
import { isHabitScheduledForDate } from "@/lib/schedule";
import { isHabitSuccessfulOnDate } from "@/lib/streaks";
import { isTaskDueToday } from "@/lib/tasks";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";

type LoadState = "loading" | "ready";

export function CalendarView() {
  const [habits, setHabits] = useState<Habit[]>([]);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [state, setState] = useState<LoadState>("loading");
  const [monthKey, setMonthKey] = useState(() => getCurrentMonthKey());
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const today = todayLocalDate();

  useEffect(() => {
    let cancelled = false;
    Promise.all([getAllHabits(), getAllTasks()])
      .then(([habitData, taskData]) => {
        if (cancelled) return;
        setHabits(habitData);
        setTasks(taskData);
        setState("ready");
      })
      .catch(() => {
        if (!cancelled) setState("ready");
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const month = useMemo(
    () => buildCalendarMonth(habits, tasks, monthKey),
    [habits, tasks, monthKey],
  );

  const selectedCell = selectedDate
    ? month.cells.find((cell) => cell && cell.date === selectedDate) ?? null
    : null;

  function handleSelectDate(date: string) {
    setSelectedDate(date);
  }

  /** Accessible name for a calendar day button, e.g. "August 15, 2026, today". */
  function dayButtonLabel(
    cell: NonNullable<CalendarMonth["cells"][number]>,
    today: string,
    isSelected: boolean,
  ): string {
    const parts: string[] = [calendarDayLabel(cell.date)];
    if (cell.date === today) parts.push("today");
    if (isSelected) parts.push("selected");
    if (cell.scheduledHabits.length > 0) {
      parts.push(`${cell.scheduledHabits.length} habit${cell.scheduledHabits.length === 1 ? "" : "s"} scheduled`);
    }
    if (cell.completedHabits.length > 0) {
      parts.push(`${cell.completedHabits.length} habit${cell.completedHabits.length === 1 ? "" : "s"} completed`);
    }
    if (cell.dueTasks.length > 0) {
      parts.push(`${cell.dueTasks.length} task${cell.dueTasks.length === 1 ? "" : "s"} due`);
    }
    if (cell.completedTasks.length > 0) {
      parts.push(`${cell.completedTasks.length} task${cell.completedTasks.length === 1 ? "" : "s"} completed`);
    }
    return parts.join(", ");
  }

  if (state === "loading") {
    return <p className="text-sm text-muted-foreground">Loading calendar…</p>;
  }

  const hasHabits = habits.length > 0;
  const hasTasks = tasks.length > 0;

  return (
    <div className="grid gap-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div className="grid gap-1">
          <h1 className="font-heading text-2xl font-medium tracking-tight">
            Calendar
          </h1>
          <p className="text-sm text-muted-foreground">
            A unified view of your habits and tasks.
          </p>
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={() => {
            const current = getCurrentMonthKey();
            setMonthKey(current);
            setSelectedDate(today);
          }}
        >
          Today
        </Button>
      </header>

      <Card className="rounded-2xl">
        <CardHeader className="flex flex-row items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              aria-label="Previous month"
              onClick={() => setMonthKey((key) => getPreviousMonthKey(key))}
            >
              <ChevronLeft className="size-4" />
            </Button>
            <h2 className="font-heading text-lg font-medium tracking-tight">
              {month.monthLabel}
            </h2>
            <Button
              variant="outline"
              size="sm"
              aria-label="Next month"
              onClick={() => setMonthKey((key) => getNextMonthKey(key))}
            >
              <ChevronRight className="size-4" />
            </Button>
          </div>
        </CardHeader>

        <CardContent className="grid gap-3">
          <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
            {CALENDAR_WEEKDAY_LABELS.map((label) => (
              <span key={label}>{label}</span>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-1">
            {month.cells.map((cell, index) =>
              cell ? (
                <button
                  key={cell.date}
                  type="button"
                  onClick={() => handleSelectDate(cell.date)}
                  aria-pressed={selectedDate === cell.date}
                  aria-label={dayButtonLabel(cell, today, selectedDate === cell.date)}
                  className={cn(
                    "flex aspect-square flex-col items-center justify-center gap-1 rounded-lg p-1 text-sm outline-none transition-colors focus-visible:ring-3 focus-visible:ring-ring/50",
                    cell.date === today
                      ? "bg-primary/10 text-foreground ring-1 ring-primary/40"
                      : "bg-muted/40 hover:bg-muted",
                    selectedDate === cell.date && "bg-secondary text-foreground",
                  )}
                >
                  <span className="font-medium tabular-nums">
                    {Number(cell.date.split("-")[2])}
                  </span>
                  <span className="flex gap-0.5" aria-hidden>
                    {cell.scheduledHabits.length > 0 && (
                      <span className="size-1.5 rounded-full bg-emerald-500" />
                    )}
                    {cell.completedHabits.length > 0 && (
                      <span className="size-1.5 rounded-full bg-sky-500" />
                    )}
                    {cell.dueTasks.length > 0 && (
                      <span className="size-1.5 rounded-full bg-rose-500" />
                    )}
                    {cell.completedTasks.length > 0 && (
                      <span className="size-1.5 rounded-full bg-amber-500" />
                    )}
                  </span>
                </button>
              ) : (
                <div key={`blank-${index}`} aria-hidden />
              ),
            )}
          </div>

          {!hasHabits && !hasTasks && (
            <p className="py-2 text-center text-sm text-muted-foreground">
              Create habits and tasks to see them on the calendar.
            </p>
          )}
        </CardContent>
      </Card>

      {selectedCell && (
        <section aria-label="Selected day" className="grid gap-3">
          <h2 className="text-sm font-medium text-muted-foreground">
            {calendarDayLabel(selectedCell.date)}
          </h2>
          <Card className="rounded-2xl">
            <CardContent className="grid gap-4 py-4">
              <DaySection
                title="Completed habits"
                empty="No habits completed on this day."
              >
                {selectedCell.completedHabits.map((habit) => (
                  <HabitRow key={habit.id} habit={habit} date={selectedCell.date} />
                ))}
              </DaySection>

              <DaySection
                title="Scheduled habits"
                empty="No habits scheduled on this day."
              >
                {selectedCell.scheduledHabits.map((habit) => (
                  <HabitRow key={habit.id} habit={habit} date={selectedCell.date} />
                ))}
              </DaySection>

              <DaySection title="Tasks due" empty="No tasks due on this day.">
                {selectedCell.dueTasks.map((task) => (
                  <TaskRow key={task.id} task={task} date={selectedCell.date} />
                ))}
              </DaySection>

              <DaySection
                title="Tasks completed"
                empty="No tasks completed on this day."
              >
                {selectedCell.completedTasks.map((task) => (
                  <TaskRow key={task.id} task={task} date={selectedCell.date} />
                ))}
              </DaySection>
            </CardContent>
          </Card>
        </section>
      )}
    </div>
  );
}

function DaySection({
  title,
  empty,
  children,
}: {
  title: string
  empty: string
  children: React.ReactNode
}) {
  return (
    <div className="grid gap-1.5">
      <h3 className="text-xs font-medium text-muted-foreground">{title}</h3>
      {React.Children.count(children) === 0 ? (
        <p className="text-xs text-muted-foreground">{empty}</p>
      ) : (
        <div className="grid gap-1.5">{children}</div>
      )}
    </div>
  )
}

function HabitRow({ habit, date }: { habit: Habit; date: string }) {
  const scheduled = isHabitScheduledForDate(habit, date)
  const completed = isHabitSuccessfulOnDate(habit, date)
  return (
    <div className="flex items-center gap-2 text-sm">
      <span className="text-muted-foreground">
        {scheduled ? "○" : "·"} {habit.name}
      </span>
      {completed && (
        <span className="text-xs text-emerald-700 dark:text-emerald-400">✓</span>
      )}
    </div>
  )
}

function TaskRow({ task, date }: { task: Task; date: string }) {
  const due = isTaskDueToday(task, date)
  return (
    <div className="flex items-center gap-2 text-sm">
      <span className="text-muted-foreground">{due ? "○" : "·"} {task.title}</span>
      {task.status === "completed" && (
        <span className="text-xs text-emerald-700 dark:text-emerald-400">✓</span>
      )}
    </div>
  )
}
