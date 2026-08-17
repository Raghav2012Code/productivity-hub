"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import type { Task } from "@/types";
import { todayLocalDate } from "@/lib/dates";
import { getAllTasks, saveTask } from "@/lib/db";
import {
  archiveTask,
  completeTask,
  getTodaysTasks,
  reopenTask,
  resetRecurringTaskIfNeeded,
} from "@/lib/tasks";
import { TaskCard } from "@/components/tasks/task-card";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { ClipboardList, Plus } from "lucide-react";

type LoadState = "loading" | "ready";

export function TodayView() {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [state, setState] = useState<LoadState>("loading");
  const [pendingId, setPendingId] = useState<string | null>(null);
  const today = todayLocalDate();

  useEffect(() => {
    let cancelled = false;
    getAllTasks()
      .then(async (loaded) => {
        const normalized = loaded.map((task) =>
          resetRecurringTaskIfNeeded(task, today),
        );
        await Promise.all(
          normalized.map((task, index) =>
            task === loaded[index] ? undefined : saveTask(task),
          ),
        );
        if (cancelled) return;
        setTasks(normalized);
        setState("ready");
      })
      .catch(() => {
        if (!cancelled) setState("ready");
      });
    return () => {
      cancelled = true;
    };
  }, [today]);

  async function handleComplete(task: Task) {
    setPendingId(task.id);
    try {
      const updated = await completeTask(task.id);
      setTasks((prev) => prev.map((t) => (t.id === task.id ? updated : t)));
      toast.success("Task completed", {
        description: `“${task.title}” is done.`,
      });
    } finally {
      setPendingId(null);
    }
  }

  async function handleReopen(task: Task) {
    setPendingId(task.id);
    try {
      const updated = await reopenTask(task.id);
      setTasks((prev) => prev.map((t) => (t.id === task.id ? updated : t)));
      toast.success("Task reopened", {
        description: `“${task.title}” is back on your list.`,
      });
    } finally {
      setPendingId(null);
    }
  }

  async function handleArchive(task: Task) {
    setPendingId(task.id);
    try {
      const updated = await archiveTask(task.id);
      setTasks((prev) => prev.map((t) => (t.id === task.id ? updated : t)));
      toast.success("Task archived", {
        description: `“${task.title}” was archived.`,
      });
    } finally {
      setPendingId(null);
    }
  }

  if (state === "loading") {
    return <p className="text-sm text-muted-foreground">Loading…</p>;
  }

  if (tasks.length === 0) {
    return (
      <div className="grid gap-6">
        <header className="grid gap-1">
          <h1 className="font-heading text-2xl font-medium tracking-tight">
            Today
          </h1>
          <p className="text-sm text-muted-foreground">
            {today} · you&apos;re all caught up.
          </p>
        </header>
        <Card className="rounded-2xl border-dashed">
          <CardContent className="grid gap-3 p-8 text-center">
            <div className="mx-auto flex size-10 items-center justify-center rounded-xl bg-muted text-muted-foreground">
              <ClipboardList className="size-5" />
            </div>
            <p className="text-sm font-medium">No tasks yet</p>
            <p className="text-sm text-muted-foreground">
              Create your first task — it will show up here when it&apos;s
              due or recurring.
            </p>
            <Button
              variant="outline"
              size="sm"
              className="mx-auto"
              nativeButton={false}
              render={<Link href="/tasks" />}
            >
              <Plus className="size-4" />
              Go to tasks
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  const { overdue, dueToday, availableRecurring, completedToday, allInOrder } =
    getTodaysTasks(tasks, today);

  const hasDueTodaySet = overdue.length > 0 || dueToday.length > 0;

  return (
    <div className="grid gap-6">
      <header className="grid gap-1">
        <h1 className="font-heading text-2xl font-medium tracking-tight">
          Today
        </h1>
        <p className="text-sm text-muted-foreground">
          {today}
          {allInOrder.length > 0
            ? ` · ${allInOrder.length} to focus on`
            : " · nothing due"}
        </p>
      </header>

      {!hasDueTodaySet && availableRecurring.length === 0 && completedToday.length === 0 ? (
        <Card className="rounded-2xl bg-emerald-500/5 ring-1 ring-emerald-500/15">
          <CardContent className="grid gap-1 p-6 text-center">
            <p className="text-sm font-medium">All caught up 🎉</p>
            <p className="text-sm text-muted-foreground">
              No tasks are due today. Enjoy the open day.
            </p>
            <Button
              variant="outline"
              size="sm"
              className="mx-auto mt-1"
              nativeButton={false}
              render={<Link href="/tasks" />}
            >
              <Plus className="size-4" />
              Add a task
            </Button>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-6">
          {overdue.length > 0 && (
            <section aria-label="Overdue" className="grid gap-3">
              <h2 className="text-sm font-medium text-muted-foreground">
                Overdue · {overdue.length}
              </h2>
              <div className="grid gap-2.5">
                {overdue.map((task) => (
                  <TaskCard
                    key={task.id}
                    task={task}
                    actionsDisabled={pendingId === task.id}
                    onComplete={handleComplete}
                    onArchive={handleArchive}
                  />
                ))}
              </div>
            </section>
          )}

          {dueToday.length > 0 && (
            <section aria-label="Due today" className="grid gap-3">
              <h2 className="text-sm font-medium text-muted-foreground">
                Due today · {dueToday.length}
              </h2>
              <div className="grid gap-2.5">
                {dueToday.map((task) => (
                  <TaskCard
                    key={task.id}
                    task={task}
                    actionsDisabled={pendingId === task.id}
                    onComplete={handleComplete}
                    onArchive={handleArchive}
                  />
                ))}
              </div>
            </section>
          )}

          {availableRecurring.length > 0 && (
            <section
              aria-label="Available recurring tasks"
              className="grid gap-3"
            >
              <h2 className="text-sm font-medium text-muted-foreground">
                Available recurring · {availableRecurring.length}
              </h2>
              <div className="grid gap-2.5">
                {availableRecurring.map((task) => (
                  <TaskCard
                    key={task.id}
                    task={task}
                    actionsDisabled={pendingId === task.id}
                    onComplete={handleComplete}
                    onArchive={handleArchive}
                  />
                ))}
              </div>
            </section>
          )}

          {completedToday.length > 0 && (
            <section aria-label="Completed today" className="grid gap-3">
              <h2 className="text-sm font-medium text-muted-foreground">
                Completed today · {completedToday.length}
              </h2>
              <div className="grid gap-2.5">
                {completedToday.map((task) => (
                  <TaskCard
                    key={task.id}
                    task={task}
                    actionsDisabled={pendingId === task.id}
                    onReopen={handleReopen}
                    onArchive={handleArchive}
                  />
                ))}
              </div>
            </section>
          )}

          {overdue.length === 0 && dueToday.length === 0 && (
            <Card className="rounded-2xl bg-emerald-500/5 ring-1 ring-emerald-500/15">
              <CardContent className="grid gap-1 p-6 text-center">
                <p className="text-sm font-medium">All caught up 🎉</p>
                <p className="text-sm text-muted-foreground">
                  Nothing overdue or due today. Your recurring tasks are ready
                  when you are.
                </p>
              </CardContent>
            </Card>
          )}
        </div>
      )}
    </div>
  );
}
