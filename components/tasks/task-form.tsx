"use client";

import { useState } from "react";
import type { Task, TaskPriority, TaskRecurrence } from "@/types";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardFooter } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  createTask,
  updateTask,
  validateTaskInput,
  type TaskInputErrors,
} from "@/lib/tasks";

const PRIORITY_OPTIONS: { value: TaskPriority; label: string }[] = [
  { value: "low", label: "Low" },
  { value: "medium", label: "Medium" },
  { value: "high", label: "High" },
];

const RECURRENCE_OPTIONS: { value: TaskRecurrence["kind"]; label: string }[] = [
  { value: "none", label: "Does not repeat" },
  { value: "daily", label: "Daily" },
  { value: "weekly", label: "Weekly" },
  { value: "monthly", label: "Monthly" },
];

function normalizeRecurrenceForInput(
  recurrence: TaskRecurrence | undefined,
): TaskRecurrence["kind"] {
  if (!recurrence) return "none";
  return recurrence.kind;
}

interface TaskFormProps {
  task?: Task;
  onSaved?: (task: Task) => void;
  onCancel?: () => void;
}

export function TaskForm({ task, onSaved, onCancel }: TaskFormProps) {
  const [title, setTitle] = useState(task?.title ?? "");
  const [description, setDescription] = useState(task?.description ?? "");
  const [dueDate, setDueDate] = useState(task?.dueDate ?? "");
  const [priority, setPriority] = useState<TaskPriority>(
    task?.priority ?? "medium",
  );
  const [recurrenceKind, setRecurrenceKind] = useState<TaskRecurrence["kind"]>(
    normalizeRecurrenceForInput(task?.recurrence),
  );

  const [errors, setErrors] = useState<TaskInputErrors>({});
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | undefined>();

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitError(undefined);

    const input = {
      title,
      description: description || undefined,
      dueDate: dueDate || undefined,
      priority,
      recurrence:
        recurrenceKind === "none"
          ? undefined
          : ({ kind: recurrenceKind } as TaskRecurrence),
    };

    const validation = validateTaskInput(input);
    setErrors(validation);
    if (Object.keys(validation).length > 0) {
      return;
    }

    setSubmitting(true);
    try {
      const saved = task
        ? await updateTask(task.id, input)
        : await createTask(input);
      onSaved?.(saved);
      if (!task) {
        setTitle("");
        setDescription("");
        setDueDate("");
        setPriority("medium");
        setRecurrenceKind("none");
        setErrors({});
      }
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Failed to save task.";
      setSubmitError(message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="grid gap-6">
      <Card size="sm" className="rounded-2xl">
        <CardContent className="grid gap-6">
          <div className="grid gap-1.5">
            <Label htmlFor="task-title">
              Title <span className="text-destructive">*</span>
            </Label>
            <Input
              id="task-title"
              placeholder="Review chapter 4"
              maxLength={120}
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              aria-invalid={!!errors.title}
              aria-describedby={errors.title ? "task-title-error" : undefined}
            />
            {errors.title && (
              <p
                id="task-title-error"
                role="alert"
                className="text-xs text-destructive"
              >
                {errors.title}
              </p>
            )}
          </div>

          <div className="grid gap-1.5">
            <Label htmlFor="task-description">Description (optional)</Label>
            <textarea
              id="task-description"
              placeholder="Notes, acceptance criteria…"
              maxLength={400}
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              aria-invalid={!!errors.description}
              aria-describedby={
                errors.description ? "task-description-error" : undefined
              }
              className="min-h-20 w-full rounded-lg border border-input bg-transparent px-2.5 py-2 text-sm outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
            />
            {errors.description && (
              <p
                id="task-description-error"
                role="alert"
                className="text-xs text-destructive"
              >
                {errors.description}
              </p>
            )}
          </div>

          <div className="grid gap-1.5">
            <Label htmlFor="task-due-date">Due date (optional)</Label>
            <Input
              id="task-due-date"
              type="date"
              value={dueDate}
              onChange={(event) => setDueDate(event.target.value)}
              aria-invalid={!!errors.dueDate}
              aria-describedby={
                errors.dueDate ? "task-due-date-error" : undefined
              }
            />
            {errors.dueDate && (
              <p
                id="task-due-date-error"
                role="alert"
                className="text-xs text-destructive"
              >
                {errors.dueDate}
              </p>
            )}
            <p className="text-xs text-muted-foreground">
              Local calendar date, YYYY-MM-DD. Matches habit due dates.
            </p>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="grid gap-1.5">
              <Label htmlFor="task-priority">Priority</Label>
              <Select
                value={priority}
                onValueChange={(value) => setPriority(value as TaskPriority)}
              >
                <SelectTrigger id="task-priority" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {PRIORITY_OPTIONS.map((option) => (
                    <SelectItem key={option.value} value={option.value}>
                      {option.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="grid gap-1.5">
              <Label htmlFor="task-recurrence">Recurrence</Label>
              <Select
                value={recurrenceKind}
                onValueChange={(value) =>
                  setRecurrenceKind(value as TaskRecurrence["kind"])
                }
              >
                <SelectTrigger id="task-recurrence" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {RECURRENCE_OPTIONS.map((option) => (
                    <SelectItem key={option.value} value={option.value}>
                      {option.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
        </CardContent>

        <CardFooter className="flex flex-wrap items-center justify-end gap-2">
          {onCancel && (
            <Button type="button" variant="outline" onClick={onCancel}>
              Cancel
            </Button>
          )}
          <Button type="submit" disabled={submitting}>
            {submitting ? "Saving…" : task ? "Save changes" : "Create task"}
          </Button>
        </CardFooter>
      </Card>

      {submitError && (
        <p role="alert" className="text-sm text-destructive">
          {submitError}
        </p>
      )}
    </form>
  );
}
