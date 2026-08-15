"use client";

import { useEffect, useMemo, useState } from "react";
import type { FocusPeriod, FocusSession, Task } from "@/types";
import { getAllFocusSessions } from "@/lib/db/focus";
import { getAllTasks } from "@/lib/db/tasks";
import {
  filterFocusSessions,
  formatFocusDuration,
  formatFocusTime,
  getFocusDailyTotals,
  getFocusTotals,
} from "@/lib/focus";
import { Card, CardContent } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { Timer } from "lucide-react";

type LoadState = "loading" | "ready";

const PERIODS: Array<{ key: FocusPeriod; label: string }> = [
  { key: "today", label: "Today" },
  { key: "week", label: "This week" },
  { key: "month", label: "This month" },
  { key: "all", label: "All time" },
];

/** The focus-session history page: filters, totals, and the session list. */
export function FocusHistoryView() {
  const [sessions, setSessions] = useState<FocusSession[]>([]);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [state, setState] = useState<LoadState>("loading");
  const [period, setPeriod] = useState<FocusPeriod>("week");

  useEffect(() => {
    let cancelled = false;
    Promise.all([getAllFocusSessions(), getAllTasks()])
      .then(([sessionData, taskData]) => {
        if (cancelled) return;
        setSessions(sessionData);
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

  const filtered = useMemo(() => filterFocusSessions(sessions, period), [sessions, period]);
  const totals = useMemo(() => getFocusTotals(filtered), [filtered]);
  const dailyTotals = useMemo(() => getFocusDailyTotals(filtered), [filtered]);

  const taskById = useMemo(() => {
    const map = new Map<string, Task>();
    for (const task of tasks) {
      map.set(task.id, task);
    }
    return map;
  }, [tasks]);

  if (state === "loading") {
    return <p className="text-sm text-muted-foreground">Loading history…</p>;
  }

  return (
    <div className="grid gap-6">
      <header className="grid gap-1">
        <h1 className="font-heading text-2xl font-medium tracking-tight">
          Focus history
        </h1>
        <p className="text-sm text-muted-foreground">
          Completed sessions and time spent focusing.
        </p>
      </header>

      {/* Filter tabs */}
      <div className="flex gap-1 rounded-xl bg-muted/60 p-1">
        {PERIODS.map(({ key, label }) => (
          <button
            key={key}
            type="button"
            onClick={() => setPeriod(key)}
            aria-pressed={period === key}
            className={cn(
              "flex-1 rounded-lg px-3 py-1.5 text-sm font-medium outline-none transition-colors focus-visible:ring-3 focus-visible:ring-ring/50",
              period === key
                ? "bg-background text-foreground shadow-sm"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Summary */}
      <div className="grid gap-2.5 sm:grid-cols-3">
        <Card size="sm" className="rounded-2xl">
          <CardContent className="grid gap-1 py-4">
            <p className="text-2xl font-medium tabular-nums">{totals.completedCount}</p>
            <p className="text-xs text-muted-foreground">Completed sessions</p>
          </CardContent>
        </Card>
        <Card size="sm" className="rounded-2xl">
          <CardContent className="grid gap-1 py-4">
            <p className="text-2xl font-medium tabular-nums">
              {formatFocusDuration(totals.totalDurationMs)}
            </p>
            <p className="text-xs text-muted-foreground">Total focus time</p>
          </CardContent>
        </Card>
        <Card size="sm" className="rounded-2xl">
          <CardContent className="grid gap-1 py-4">
            <p className="text-2xl font-medium tabular-nums">{totals.count}</p>
            <p className="text-xs text-muted-foreground">Total sessions</p>
          </CardContent>
        </Card>
      </div>

      {/* Daily totals */}
      <section aria-label="Daily totals" className="grid gap-3">
        <h2 className="text-sm font-medium text-muted-foreground">Daily totals</h2>
        {dailyTotals.length === 0 ? (
          <Card className="rounded-2xl border-dashed">
            <CardContent className="grid gap-1 p-6 text-center">
              <p className="text-sm font-medium">No sessions in this period</p>
              <p className="text-xs text-muted-foreground">
                Complete a focus session on the timer page to see it here.
              </p>
            </CardContent>
          </Card>
        ) : (
          <div className="grid gap-2.5">
            {dailyTotals.map((daily) => (
              <Card key={daily.date} size="sm" className="rounded-2xl">
                <CardContent className="flex items-center justify-between gap-3 py-3">
                  <div className="grid gap-0.5">
                    <p className="text-sm font-medium">{formatDayLabel(daily.date)}</p>
                    <p className="text-xs text-muted-foreground">
                      {daily.completedCount} completed · {daily.count} sessions
                    </p>
                  </div>
                  <p className="text-sm font-medium tabular-nums">
                    {formatFocusDuration(daily.totalDurationMs)}
                  </p>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </section>

      {/* Session list */}
      <section aria-label="Session history" className="grid gap-3">
        <h2 className="text-sm font-medium text-muted-foreground">Sessions</h2>
        {filtered.length === 0 ? (
          <Card className="rounded-2xl border-dashed">
            <CardContent className="grid gap-2 p-6 text-center">
              <div className="mx-auto grid size-10 place-items-center rounded-xl bg-muted text-muted-foreground">
                <Timer className="size-5" />
              </div>
              <p className="text-sm font-medium">No focus sessions yet</p>
              <p className="text-xs text-muted-foreground">
                Start a focus timer to build your history.
              </p>
            </CardContent>
          </Card>
        ) : (
          <div className="grid gap-2.5">
            {filtered.map((session) => {
              const task = session.associatedTaskId
                ? taskById.get(session.associatedTaskId)
                : undefined;
              return (
                <Card key={session.id} size="sm" className="rounded-2xl">
                  <CardContent className="grid gap-2 py-3">
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-2">
                        <Timer className="size-4 text-muted-foreground" />
                        <span className="text-sm font-medium">
                          {formatFocusTime(session.startTime)} –{" "}
                          {formatFocusTime(session.endTime)}
                        </span>
                      </div>
                      <span
                        className={cn(
                          "rounded-md px-1.5 py-0.5 text-[11px] font-medium",
                          session.completed
                            ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400"
                            : "bg-muted text-muted-foreground",
                        )}
                      >
                        {session.completed ? "Completed" : "Partial"}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-3 text-xs text-muted-foreground">
                      <span>
                        {formatFocusDuration(session.duration)}
                        {task ? ` · ${task.title}` : ""}
                      </span>
                      <span className="tabular-nums">{formatDayLabel(session.endTime)}</span>
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}

function formatDayLabel(dateOrMs: string | number): string {
  const date =
    typeof dateOrMs === "string"
      ? new Date(`${dateOrMs}T00:00:00`)
      : new Date(dateOrMs);
  return date.toLocaleDateString(undefined, {
    weekday: "short",
    month: "short",
    day: "numeric",
  });
}
