import type { Metadata } from "next";
import { TasksListView } from "@/components/tasks/tasks-list-view";

export const metadata: Metadata = {
  title: "Tasks",
};

export default function TasksPage() {
  return (
    <div className="grid gap-6">
      <header className="grid gap-1">
        <h1 className="font-heading text-2xl font-medium tracking-tight">
          Tasks
        </h1>
        <p className="text-sm text-muted-foreground">
          Capture, prioritize, and complete your tasks.
        </p>
      </header>
      <TasksListView />
    </div>
  );
}
