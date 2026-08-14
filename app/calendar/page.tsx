import type { Metadata } from "next"

export const metadata: Metadata = {
  title: "Calendar",
}

export default function CalendarPage() {
  return (
    <div className="grid gap-2">
      <h1 className="font-heading text-2xl font-medium tracking-tight">
        Calendar
      </h1>
      <p className="text-sm text-muted-foreground">
        A calendar view of your habits arrives in a later phase.
      </p>
    </div>
  )
}
