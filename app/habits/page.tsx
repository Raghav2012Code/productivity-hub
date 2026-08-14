import type { Metadata } from "next"
import Link from "next/link"
import { Plus } from "lucide-react"
import { HabitsListView } from "@/components/habits/habits-list-view"
import { Button } from "@/components/ui/button"

export const metadata: Metadata = {
  title: "Habits",
}

export default function HabitsPage() {
  return (
    <div className="grid gap-6">
      <header className="flex items-center justify-between gap-3">
        <div className="grid gap-1">
          <h1 className="font-heading text-2xl font-medium tracking-tight">
            Habits
          </h1>
          <p className="text-sm text-muted-foreground">
            All of your habits, active and archived.
          </p>
        </div>
        <Button
          variant="outline"
          size="sm"
          nativeButton={false}
          render={<Link href="/habits/new" />}
        >
          <Plus />
          New habit
        </Button>
      </header>
      <HabitsListView />
    </div>
  )
}
