"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePomodoro } from "@/hooks/use-pomodoro";
import {
  POMODORO_DURATIONS_MS,
  POMODORO_MODE_LABELS,
  formatRemaining,
} from "@/lib/pomodoro";
import type { PomodoroMode, Task } from "@/types";
import { getAllTasks } from "@/lib/db/tasks";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { ChartColumn, History, Pause, Play, RotateCcw, SkipForward, Timer } from "lucide-react";

const MODES: PomodoroMode[] = ["focus", "shortBreak", "longBreak"];

/** The Pomodoro timer view: mode tabs, large countdown, progress, controls. */
export function PomodoroView() {
  const {
    session,
    state,
    remainingMs,
    progress,
    start,
    pause,
    resume,
    reset,
    skipBreak,
    selectMode,
    associatedTaskId,
    setAssociatedTask,
  } = usePomodoro();
  const [tasks, setTasks] = useState<Task[]>([]);

  // Load tasks for the association selector.
  useEffect(() => {
    let cancelled = false;
    getAllTasks()
      .then((loaded) => {
        if (!cancelled) setTasks(loaded);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  if (state === "loading" || !session) {
    return <p className="text-sm text-muted-foreground">Loading timer…</p>;
  }

  const isRunning = session.status === "running";
  const isPaused = session.status === "paused";
  const isCompleted = session.status === "completed";
  const isFocus = session.mode === "focus";

  const modeDurations = MODES.map((mode) => ({
    mode,
    durationMs: POMODORO_DURATIONS_MS[mode],
  }));

  const ringSize = 260;
  const ringStroke = 10;
  const ringRadius = (ringSize - ringStroke) / 2;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringOffset = ringCircumference * (1 - progress);

  return (
    <div className="grid gap-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="grid gap-1">
          <h1 className="font-heading text-2xl font-medium tracking-tight">
            Focus
          </h1>
          <p className="text-sm text-muted-foreground">
            A Pomodoro timer for focused work and restorative breaks.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            nativeButton={false}
            render={<Link href="/focus/analytics" />}
          >
            <ChartColumn />
            Analytics
          </Button>
          <Button
            variant="outline"
            size="sm"
            nativeButton={false}
            render={<Link href="/focus/history" />}
          >
            <History />
            History
          </Button>
        </div>
      </header>

      <Card className="rounded-2xl">
        <CardContent className="grid gap-6 py-6">
          {/* Mode selector */}
          <div className="flex justify-center gap-1 rounded-xl bg-muted/60 p-1">
            {modeDurations.map(({ mode, durationMs }) => (
              <button
                key={mode}
                type="button"
                disabled={isRunning || isPaused}
                onClick={() => selectMode(mode)}
                aria-pressed={session.mode === mode}
                className={cn(
                  "flex-1 rounded-lg px-3 py-1.5 text-sm font-medium outline-none transition-colors focus-visible:ring-3 focus-visible:ring-ring/50",
                  session.mode === mode
                    ? "bg-background text-foreground shadow-sm"
                    : "text-muted-foreground hover:text-foreground",
                  (isRunning || isPaused) && "cursor-not-allowed opacity-50",
                )}
              >
                {POMODORO_MODE_LABELS[mode]}
                <span className="ml-1.5 text-xs font-normal tabular-nums text-muted-foreground">
                  {Math.round(durationMs / 60000)}m
                </span>
              </button>
            ))}
          </div>

          {/* Large timer + progress ring */}
          <div className="relative mx-auto grid size-[260px] place-items-center">
            <svg
              className="-rotate-90"
              width={ringSize}
              height={ringSize}
              aria-hidden
            >
              <circle
                cx={ringSize / 2}
                cy={ringSize / 2}
                r={ringRadius}
                fill="none"
                strokeWidth={ringStroke}
                className="stroke-muted"
              />
              <circle
                cx={ringSize / 2}
                cy={ringSize / 2}
                r={ringRadius}
                fill="none"
                strokeWidth={ringStroke}
                strokeLinecap="round"
                strokeDasharray={ringCircumference}
                strokeDashoffset={ringOffset}
                className={cn(
                  "transition-[stroke-dashoffset] duration-500 ease-linear",
                  isFocus ? "stroke-primary" : "stroke-emerald-500",
                )}
              />
            </svg>
            <div className="absolute inset-0 grid place-items-center">
              <div className="grid gap-1 text-center">
                <p className="flex items-center justify-center gap-1.5 text-xs font-medium uppercase tracking-wide text-muted-foreground">
                  <Timer className="size-3.5" />
                  {POMODORO_MODE_LABELS[session.mode]}
                </p>
                <p className="text-6xl font-medium tabular-nums tracking-tight">
                  {formatRemaining(remainingMs)}
                </p>
                <p className="text-xs text-muted-foreground">
                  {isCompleted
                    ? "Session complete"
                    : isRunning
                      ? "Session in progress"
                      : isPaused
                        ? "Paused"
                        : "Ready to start"}
                </p>
              </div>
            </div>
          </div>

          {/* Controls */}
          <div className="flex items-center justify-center gap-2.5">
            {!isRunning && !isPaused && (
              <Button onClick={start} size="lg" className="min-w-32">
                <Play />
                {isCompleted ? "Start next" : "Start"}
              </Button>
            )}
            {isRunning && (
              <Button onClick={pause} variant="secondary" size="lg" className="min-w-32">
                <Pause />
                Pause
              </Button>
            )}
            {isPaused && (
              <Button onClick={resume} size="lg" className="min-w-32">
                <Play />
                Resume
              </Button>
            )}
            <Button
              onClick={reset}
              variant="outline"
              size="icon-lg"
              aria-label="Reset timer"
            >
              <RotateCcw />
            </Button>
            {!isFocus && (isRunning || isPaused) && (
              <Button
                onClick={skipBreak}
                variant="outline"
                size="lg"
              >
                <SkipForward />
                Skip break
              </Button>
            )}
          </div>

          {/* Task association (only when not running/paused) */}
          {!isRunning && !isPaused && (
            <div className="grid gap-1.5">
              <label
                htmlFor="focus-task"
                className="text-xs font-medium text-muted-foreground"
              >
                Associating with a task
              </label>
              <select
                id="focus-task"
                value={associatedTaskId ?? ""}
                onChange={(event) =>
                  setAssociatedTask(event.target.value || undefined)
                }
                className="h-9 w-full rounded-lg border border-border bg-background px-2.5 text-sm outline-none focus-visible:ring-3 focus-visible:ring-ring/50 dark:border-input dark:bg-input/30"
              >
                <option value="">No task</option>
                {tasks
                  .filter((task) => task.status !== "archived")
                  .map((task) => (
                    <option key={task.id} value={task.id}>
                      {task.title}
                    </option>
                  ))}
              </select>
              <p className="text-xs text-muted-foreground">
                The selected task will be attached to your next completed
                focus session.
              </p>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
