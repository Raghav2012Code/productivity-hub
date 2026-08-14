"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import type { Habit, Task } from "@/types";
import { todayLocalDate } from "@/lib/dates";
import { getAllHabits } from "@/lib/db/habits";
import { getAllTasks } from "@/lib/db/tasks";
import {
  getDailyProductivityScore,
  getHabitProductivityContribution,
  getTaskProductivityContribution,
  hasProductivityData,
} from "@/lib/productivity";
import { getWeeklyInsights } from "@/lib/insights";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Plus } from "lucide-react";

type LoadState = "loading" | "ready";

export function ProductivityView() {
  const [habits, setHabits] = useState<Habit[]>([]);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [state, setState] = useState<LoadState>("loading");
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

  if (state === "loading") {
    return <p className="text-sm text-muted-foreground">Loading productivity…</p>;
  }

  if (!hasProductivityData(habits, tasks)) {
    return (
      <div className="grid gap-6">
        <header className="grid gap-1">
          <h1 className="font-heading text-2xl font-medium tracking-tight">
            Productivity
          </h1>
          <p className="text-sm text-muted-foreground">
            A daily score built from your habits and tasks.
          </p>
        </header>
        <Card className="rounded-2xl border-dashed">
          <CardContent className="grid gap-3 p-8 text-center">
            <p className="text-sm font-medium">No data yet</p>
            <p className="text-sm text-muted-foreground">
              Create a habit or a task to start tracking your productivity
              score.
            </p>
            <div className="flex flex-wrap justify-center gap-2">
              <Button
                variant="outline"
                size="sm"
                nativeButton={false}
                render={<Link href="/habits/new" />}
              >
                <Plus className="size-4" />
                New habit
              </Button>
              <Button
                variant="outline"
                size="sm"
                nativeButton={false}
                render={<Link href="/tasks" />}
              >
                <Plus className="size-4" />
                New task
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  const daily = getDailyProductivityScore(habits, tasks, today);
  const habit = getHabitProductivityContribution(habits, today);
  const task = getTaskProductivityContribution(tasks, today);
  const insights = getWeeklyInsights(habits, tasks, today);

  const bestHabit = habit.scheduled.find((h) => habit.completed.includes(h));

  return (
    <div className="grid gap-6">
      <header className="grid gap-1">
        <h1 className="font-heading text-2xl font-medium tracking-tight">
          Productivity
        </h1>
        <p className="text-sm text-muted-foreground">
          A daily score built from your habits and tasks.
        </p>
      </header>

      <section aria-label="Today" className="grid gap-3">
        <h2 className="text-sm font-medium text-muted-foreground">Today</h2>
        <div className="grid gap-2.5 sm:grid-cols-2">
          <Card size="sm" className="rounded-2xl">
            <CardContent className="grid gap-1 py-4">
              <p className="text-4xl font-medium tabular-nums">{daily.score}</p>
              <p className="text-xs text-muted-foreground">
                Today&apos;s productivity score
              </p>
            </CardContent>
          </Card>
          <Card size="sm" className="rounded-2xl">
            <CardContent className="grid gap-2 py-4">
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-sm font-medium">Habits</span>
                <span className="text-lg font-medium tabular-nums">
                  {habit.score} / 50
                </span>
              </div>
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-sm font-medium">Tasks</span>
                <span className="text-lg font-medium tabular-nums">
                  {task.score} / 50
                </span>
              </div>
              <p className="text-xs text-muted-foreground">
                {habit.scheduled.length} scheduled · {habit.completed.length}{" "}
                completed · {task.completed.length} tasks done
              </p>
            </CardContent>
          </Card>
        </div>
      </section>

      <section aria-label="Contributions" className="grid gap-3">
        <h2 className="text-sm font-medium text-muted-foreground">
          Contributions
        </h2>
        <div className="grid gap-2.5">
          <Card size="sm" className="rounded-2xl">
            <CardHeader className="gap-0.5">
              <CardTitle>Habit contribution</CardTitle>
              <p className="text-xs text-muted-foreground">
                {habit.completed.length} of {habit.scheduled.length} scheduled
                habits completed
              </p>
            </CardHeader>
            <CardContent className="grid gap-3">
              <div className="flex flex-wrap gap-1.5">
                {habit.completed.map((h) => (
                  <span
                    key={h.id}
                    className="rounded-md bg-emerald-500/15 px-1.5 py-0.5 text-[11px] font-medium text-emerald-700 dark:text-emerald-400"
                  >
                    {h.name}
                  </span>
                ))}
                {habit.missed.map((h) => (
                  <span
                    key={h.id}
                    className="rounded-md bg-muted px-1.5 py-0.5 text-[11px] font-medium text-muted-foreground"
                  >
                    {h.name}
                  </span>
                ))}
              </div>
              <dl className="grid grid-cols-2 gap-x-3 gap-y-2 text-xs text-muted-foreground">
                <div className="flex items-baseline justify-between gap-2">
                  <dt>Avg completion rate</dt>
                  <dd className="font-medium tabular-nums text-foreground">
                    {habit.averageCompletionRate === null
                      ? "—"
                      : `${habit.averageCompletionRate}%`}
                  </dd>
                </div>
                <div className="flex items-baseline justify-between gap-2">
                  <dt>Longest active streak</dt>
                  <dd className="font-medium tabular-nums text-foreground">
                    {habit.longestActiveStreak}
                  </dd>
                </div>
              </dl>
            </CardContent>
          </Card>

          <Card size="sm" className="rounded-2xl">
            <CardHeader className="gap-0.5">
              <CardTitle>Task contribution</CardTitle>
              <p className="text-xs text-muted-foreground">
                {task.completed.length} tasks completed · {task.overdue.length}{" "}
                overdue · {task.dueToday.length} due today
              </p>
            </CardHeader>
            <CardContent className="grid gap-3">
              {task.completed.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {task.completed.map((t) => (
                    <span
                      key={t.id}
                      className="rounded-md bg-sky-500/15 px-1.5 py-0.5 text-[11px] font-medium text-sky-700 dark:text-sky-400"
                    >
                      {t.title}
                    </span>
                  ))}
                </div>
              )}
              {task.overdue.length > 0 && (
                <p className="text-xs text-destructive">
                  {task.overdue.length} overdue{" "}
                  {task.overdue.length === 1 ? "task" : "tasks"} are dragging
                  the score down.
                </p>
              )}
            </CardContent>
          </Card>

          <Card size="sm" className="rounded-2xl">
            <CardHeader className="gap-0.5">
              <CardTitle>Best habit</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-1">
              {bestHabit ? (
                <p className="text-sm font-medium">{bestHabit.name}</p>
              ) : (
                <p className="text-sm text-muted-foreground">
                  No habit completed yet today.
                </p>
              )}
            </CardContent>
          </Card>
        </div>
      </section>

      <section aria-label="Weekly insights" className="grid gap-3">
        <h2 className="text-sm font-medium text-muted-foreground">
          This week
        </h2>
        <div className="grid gap-2.5 sm:grid-cols-2">
          <Card size="sm" className="rounded-2xl">
            <CardContent className="grid gap-1 py-4">
              <p className="text-4xl font-medium tabular-nums">
                {insights.averageScore}
              </p>
              <p className="text-xs text-muted-foreground">
                Average productivity score
              </p>
            </CardContent>
          </Card>
          <Card size="sm" className="rounded-2xl">
            <CardContent className="grid gap-2 py-4">
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-sm font-medium">Best day</span>
                <span className="font-medium tabular-nums">
                  {insights.mostProductiveDay
                    ? `${shortDayLabel(insights.mostProductiveDay.date)} (${insights.mostProductiveDay.score})`
                    : "—"}
                </span>
              </div>
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-sm font-medium">Lowest day</span>
                <span className="font-medium tabular-nums">
                  {insights.leastProductiveDay
                    ? `${shortDayLabel(insights.leastProductiveDay.date)} (${insights.leastProductiveDay.score})`
                    : "—"}
                </span>
              </div>
            </CardContent>
          </Card>
        </div>

        <div className="grid gap-2.5 sm:grid-cols-2">
          <Card size="sm" className="rounded-2xl">
            <CardHeader className="gap-0.5">
              <CardTitle>Best habit</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-1">
              {insights.bestPerformingHabit ? (
                <>
                  <p className="text-sm font-medium">
                    {insights.bestPerformingHabit.habit.name}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {insights.bestPerformingHabit.weeklyCompletions} of{" "}
                    {insights.bestPerformingHabit.scheduledThisWeek} scheduled
                    days this week
                  </p>
                </>
              ) : (
                <p className="text-sm text-muted-foreground">
                  No habits scheduled this week yet.
                </p>
              )}
            </CardContent>
          </Card>

          <Card size="sm" className="rounded-2xl">
            <CardHeader className="gap-0.5">
              <CardTitle>Habit consistency</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-1">
              <p className="text-2xl font-medium tabular-nums">
                {insights.habitConsistency === null
                  ? "—"
                  : `${insights.habitConsistency}%`}
              </p>
              <p className="text-xs text-muted-foreground">
                Average share of scheduled habit days completed this week
              </p>
            </CardContent>
          </Card>
        </div>

        <div className="grid gap-2.5 sm:grid-cols-2">
          <Card size="sm" className="rounded-2xl">
            <CardHeader className="gap-0.5">
              <CardTitle>Tasks completed</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-1">
              <p className="text-2xl font-medium tabular-nums">
                {insights.completedTasks.length}
              </p>
              <p className="text-xs text-muted-foreground">
                {insights.completedRecurringTasks.length} recurring · most
                completed:{" "}
                {insights.mostCompletedTaskPriority ?? "none"}
              </p>
            </CardContent>
          </Card>

          <Card size="sm" className="rounded-2xl">
            <CardHeader className="gap-0.5">
              <CardTitle>Overdue tasks</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-1">
              <p className="text-2xl font-medium tabular-nums">
                {insights.overdueTasks.length}
              </p>
              <p className="text-xs text-muted-foreground">
                {insights.overdueTasks.length === 0
                  ? "Nothing is overdue."
                  : "Catch up to protect your score."}
              </p>
            </CardContent>
          </Card>
        </div>
      </section>
    </div>
  );
}

function shortDayLabel(date: string): string {
  const [year, month, day] = date.split("-").map(Number);
  return new Date(year, month - 1, day).toLocaleDateString(undefined, {
    weekday: "short",
  });
}
