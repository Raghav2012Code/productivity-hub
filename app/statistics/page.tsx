import type { Metadata } from "next"

export const metadata: Metadata = {
  title: "Statistics",
}

export default function StatisticsPage() {
  return (
    <div className="grid gap-2">
      <h1 className="font-heading text-2xl font-medium tracking-tight">
        Statistics
      </h1>
      <p className="text-sm text-muted-foreground">
        Productivity statistics arrive in a later phase.
      </p>
    </div>
  )
}
