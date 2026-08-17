"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import type { Task } from "@/types";
import { getAllTasks } from "@/lib/db";
import {
  archiveTask,
  completeTask,
  deleteTask,
  reopenTask,
} from "@/lib/tasks";
import { TaskCard } from "./task-card";
import { TaskForm } from "./task-form";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Plus } from "lucide-react";
import { DataError, DataLoading } from "@/components/layout/data-state";

type TasksLoadState = "loading" | "ready" | "error";

function useAllTasksView(): {
  tasks: Task[];
  state: TasksLoadState;
  setTasks: (tasks: Task[] | ((current: Task[]) => Task[])) => void;
  retry: () => void;
} {
  const [tasks, setTasksRaw] = useState<Task[]>([]);
  const [state, setState] = useState<TasksLoadState>("loading");
  const [attempt, setAttempt] = useState(0);

  const setTasks: typeof setTasksRaw = (value) => {
    if (typeof value === "function") {
      setTasksRaw((prev) => (value as (current: Task[]) => Task[])(prev));
    } else {
      setTasksRaw(value);
    }
  };

  useEffect(() => {
    let cancelled = false;
    getAllTasks()
      .then((loaded) => {
        if (cancelled) return;
        setTasksRaw(loaded);
        setState("ready");
      })
      .catch(() => {
        if (!cancelled) setState("error");
      });
    return () => {
      cancelled = true;
    };
  }, [attempt]);

  return { tasks, state, setTasks, retry: () => setAttempt((value) => value + 1) };
}

function compareTasksForList(a: Task, b: Task): number {
  if (a.priority !== b.priority) {
    const order = { high: 0, medium: 1, low: 2 } as const;
    return order[a.priority] - order[b.priority];
  }
  const aDue = a.dueDate ?? "";
  const bDue = b.dueDate ?? "";
  if (aDue && !bDue) return -1;
  if (!aDue && bDue) return 1;
  if (aDue && bDue && aDue !== bDue) {
    return aDue.localeCompare(bDue);
  }
  return a.title.localeCompare(b.title);
}

export function TasksListView() {
  const { tasks, state, setTasks, retry } = useAllTasksView();
  const [createOpen, setCreateOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<Task | null>(null);
  const [pendingId, setPendingId] = useState<string | null>(null);

  const todo = tasks
    .filter((task) => task.status === "todo")
    .slice()
    .sort(compareTasksForList);
  const inProgress = tasks
    .filter((task) => task.status === "inProgress")
    .slice()
    .sort(compareTasksForList);
  const completed = tasks
    .filter((task) => task.status === "completed")
    .slice()
    .sort(compareTasksForList);
  const hasAny = tasks.length > 0;

  async function handleComplete(task: Task) {
    setPendingId(task.id);
    try {
      const updated = await completeTask(task.id);
      setTasks((prev) => prev.map((t) => (t.id === task.id ? updated : t)));
      toast.success("Task completed", {
        description: `“${task.title}” is done.`,
      });
    } catch {
      toast.error("Could not complete task", {
        description: "Your change was not saved. Try again.",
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
    } catch {
      toast.error("Could not reopen task", {
        description: "Your change was not saved. Try again.",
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
    } catch {
      toast.error("Could not archive task", {
        description: "Your change was not saved. Try again.",
      });
    } finally {
      setPendingId(null);
    }
  }

  async function handleDelete(task: Task) {
    setPendingId(task.id);
    try {
      await deleteTask(task.id);
      setTasks((prev) => prev.filter((t) => t.id !== task.id));
      toast.success("Task deleted", {
        description: `“${task.title}” was removed.`,
      });
    } catch {
      toast.error("Could not delete task", {
        description: "Your change was not saved. Try again.",
      });
    } finally {
      setPendingId(null);
    }
  }

  if (state === "loading") {
    return <DataLoading label="Loading tasks" />;
  }

  if (state === "error") {
    return <DataError onRetry={retry} />;
  }

  return (
    <div className="grid gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Button variant="outline" size="sm" onClick={() => setCreateOpen(true)}>
          <Plus className="size-4" />
          New task
        </Button>
        {hasAny && (
          <p className="text-xs text-muted-foreground">
            {todo.length} todo · {inProgress.length} in progress ·{" "}
            {completed.length} completed
          </p>
        )}
      </div>

      {!hasAny ? (
        <Card className="rounded-2xl border-dashed">
          <CardContent className="grid gap-3 p-8 text-center">
            <p className="text-sm font-medium">No tasks yet</p>
            <p className="text-sm text-muted-foreground">
              Create your first task to get started.
            </p>
            <Button
              variant="outline"
              size="sm"
              className="mx-auto"
              onClick={() => setCreateOpen(true)}
            >
              <Plus className="size-4" />
              Create task
            </Button>
          </CardContent>
        </Card>
      ) : (
        <>
          <section className="grid gap-3">
            <h2 className="text-sm font-medium text-muted-foreground">
              To do · {todo.length}
            </h2>
            {todo.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                Nothing to do — you&apos;re all caught up.
              </p>
            ) : (
              <div className="grid gap-2.5">
                {todo.map((task) => (
                  <TaskCard
                    key={task.id}
                    task={task}
                    actionsDisabled={pendingId === task.id}
                    onComplete={handleComplete}
                    onEdit={setEditingTask}
                    onArchive={handleArchive}
                  />
                ))}
              </div>
            )}
          </section>

          {inProgress.length > 0 && (
            <section className="grid gap-3">
              <h2 className="text-sm font-medium text-muted-foreground">
                In progress · {inProgress.length}
              </h2>
              <div className="grid gap-2.5">
                {inProgress.map((task) => (
                  <TaskCard
                    key={task.id}
                    task={task}
                    actionsDisabled={pendingId === task.id}
                    onComplete={handleComplete}
                    onEdit={setEditingTask}
                    onArchive={handleArchive}
                  />
                ))}
              </div>
            </section>
          )}

          {completed.length > 0 && (
            <section className="grid gap-3">
              <h2 className="text-sm font-medium text-muted-foreground">
                Completed · {completed.length}
              </h2>
              <div className="grid gap-2.5">
                {completed.map((task) => (
                  <TaskCard
                    key={task.id}
                    task={task}
                    actionsDisabled={pendingId === task.id}
                    onReopen={handleReopen}
                    onEdit={setEditingTask}
                    onArchive={handleArchive}
                  />
                ))}
              </div>
            </section>
          )}

          <details className="grid gap-3">
            <summary className="cursor-pointer text-sm font-medium text-muted-foreground">
              Manage completed tasks
            </summary>
            <div className="grid gap-1.5 pt-2">
              {completed.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  No completed tasks to delete.
                </p>
              ) : (
                completed.map((task) => (
                  <div
                    key={`delete-${task.id}`}
                    className="flex items-center justify-between gap-2 rounded-lg border border-transparent px-2 py-1.5 hover:border-border hover:bg-muted/40"
                  >
                    <span className="min-w-0 truncate text-sm">{task.title}</span>
                    <Button
                      size="xs"
                      variant="destructive"
                      onClick={() => handleDelete(task)}
                      disabled={pendingId === task.id}
                    >
                      Delete
                    </Button>
                  </div>
                ))
              )}
            </div>
          </details>
        </>
      )}

      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>New task</DialogTitle>
          </DialogHeader>
          <TaskForm
            onSaved={(saved) => {
              setTasks((prev) => [saved, ...prev]);
              setCreateOpen(false);
              toast.success("Task created", {
                description: `“${saved.title}” was added.`,
              });
            }}
            onCancel={() => setCreateOpen(false)}
          />
        </DialogContent>
      </Dialog>

      <Dialog
        open={editingTask !== null}
        onOpenChange={(open) => {
          if (!open) setEditingTask(null);
        }}
      >
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Edit task</DialogTitle>
          </DialogHeader>
          {editingTask && (
            <TaskForm
              task={editingTask}
              onSaved={(saved) => {
                setTasks((prev) =>
                  prev.map((t) => (t.id === editingTask.id ? saved : t)),
                );
                setEditingTask(null);
                toast.success("Task updated", {
                  description: `“${saved.title}” was saved.`,
                });
              }}
              onCancel={() => setEditingTask(null)}
            />
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
