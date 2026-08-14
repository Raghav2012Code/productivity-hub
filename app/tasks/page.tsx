import type { Metadata } from "next"

export const metadata: Metadata = {
  title: "Tasks",
}

export default function TasksPage() {
  return (
    <div className="grid gap-2">
      <h1 className="font-heading text-2xl font-medium tracking-tight">
        Tasks
      </h1>
      <p className="text-sm text-muted-foreground">
        Task management arrives in a later phase. Check back soon.
      </p>
    </div>
  )
}
