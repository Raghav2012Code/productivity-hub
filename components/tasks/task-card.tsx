"use client";

import type { Task } from "@/types";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { Calendar, Check, Clock3, RotateCw, Undo2 } from "lucide-react";

interface TaskCardProps {
  task: Task;
  onComplete?: (task: Task) => void;
  onReopen?: (task: Task) => void;
  onEdit?: (task: Task) => void;
  onArchive?: (task: Task) => void;
  actionsDisabled?: boolean;
}

function formatDueDate(dueDate: string): string {
  const [year, month, day] = dueDate.split("-").map(Number);
  return new Date(year, month - 1, day).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function priorityLabel(priority: Task["priority"]): string {
  return priority.charAt(0).toUpperCase() + priority.slice(1);
}

function recurrenceLabel(
  recurrence: Task["recurrence"],
): string | undefined {
  if (!recurrence || recurrence.kind === "none") return undefined;
  return recurrence.kind.charAt(0).toUpperCase() + recurrence.kind.slice(1);
}

export function TaskCard({
  task,
  onComplete,
  onReopen,
  onEdit,
  onArchive,
  actionsDisabled,
}: TaskCardProps) {
  const completed = task.status === "completed";
  const archived = task.status === "archived";
  const recurrence = recurrenceLabel(task.recurrence);

  return (
    <Card
      size="sm"
      className={cn(
        "rounded-2xl transition-colors",
        completed && "opacity-90",
      )}
    >
      <CardContent className="flex items-start gap-3 py-3">
        <div className="min-w-0 flex-1">
          <p
            className={cn(
              "truncate text-sm font-medium",
              completed && "line-through",
            )}
          >
            {task.title}
          </p>

          {task.description && (
            <p className="mt-0.5 line-clamp-2 text-xs text-muted-foreground">
              {task.description}
            </p>
          )}

          <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
            <span
              className={cn(
                "inline-flex items-center rounded-md px-1.5 py-0.5 text-[11px] font-medium ring-1",
                task.priority === "high"
                  ? "bg-rose-500/15 text-rose-700 ring-rose-500/20 dark:text-rose-400"
                  : task.priority === "low"
                    ? "bg-amber-500/15 text-amber-700 ring-amber-500/20 dark:text-amber-400"
                    : "bg-muted text-muted-foreground ring-foreground/10",
              )}
            >
              {priorityLabel(task.priority)}
            </span>

            {task.dueDate && (
              <span className="inline-flex items-center gap-1">
                <Calendar className="size-3.5" />
                {formatDueDate(task.dueDate)}
              </span>
            )}

            {task.status === "inProgress" && (
              <span className="inline-flex items-center gap-1">
                <Clock3 className="size-3.5" />
                In progress
              </span>
            )}

            {recurrence && (
              <span className="inline-flex items-center gap-1">
                <RotateCw className="size-3.5" />
                {recurrence}
              </span>
            )}

            {archived && (
              <span className="rounded-md bg-muted px-1.5 py-0.5 text-[11px] font-medium">
                Archived
              </span>
            )}
          </div>
        </div>

        <div className="flex shrink-0 flex-col gap-1.5">
          {!archived && task.status !== "completed" && (
            <Button
              size="sm"
              onClick={() => onComplete?.(task)}
              disabled={actionsDisabled}
              aria-label={`Mark ${task.title} complete`}
            >
              <Check className="size-3.5" />
              Complete
            </Button>
          )}

          {task.status === "completed" && (
            <Button
              size="sm"
              variant="outline"
              onClick={() => onReopen?.(task)}
              disabled={actionsDisabled}
            >
              <Undo2 className="size-3.5" />
              Reopen
            </Button>
          )}

          {!archived && (
            <div className="flex gap-1.5">
              <Button
                size="sm"
                variant="outline"
                onClick={() => onEdit?.(task)}
                disabled={actionsDisabled}
              >
                Edit
              </Button>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => onArchive?.(task)}
                disabled={actionsDisabled}
              >
                Archive
              </Button>
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
