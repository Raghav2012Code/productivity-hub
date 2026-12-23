"use client"

import Link from "next/link"
import { useParams } from "next/navigation"
import { Pencil } from "lucide-react"
import { useHabit } from "@/hooks/use-habit"
import { HabitCompletionCard } from "@/components/habits/completion-card"
import { HabitHistoryView } from "@/components/habits/history-view"
import { Button } from "@/components/ui/button"

export default function HabitPage() {
  const { id } = useParams<{ id: string }>()
  const { habit, state, setHabit } = useHabit(id)

  if (state === "loading") {
    return (
      <div className="mx-auto max-w-xl px-4 py-10 sm:px-6 sm:py-16">
        <p className="text-sm text-muted-foreground">Loading habit…</p>
      </div>
    )
  }

  if (state === "missing" || !habit) {
    return (
      <div className="mx-auto max-w-xl px-4 py-10 sm:px-6 sm:py-16">
        <div className="grid gap-2">
          <h1 className="font-heading text-2xl font-medium tracking-tight">
            Habit not found
          </h1>
          <p className="text-sm text-muted-foreground">
            This habit doesn&apos;t exist on this device.
          </p>
          <Link
            href="/"
            className="mt-2 w-fit text-sm font-medium underline-offset-2 hover:underline"
          >
            Back to home
          </Link>
        </div>
      </div>
    )
  }

  return (
    <div className="mx-auto max-w-xl px-4 py-10 sm:px-6 sm:py-16">
      <header className="grid gap-2">
        <h1 className="flex flex-wrap items-center gap-2 font-heading text-2xl font-medium tracking-tight">
          {habit.name}
          {habit.status === "archived" && (
            <span className="rounded-full border border-border px-2 py-0.5 text-xs font-normal text-muted-foreground">
              Archived
            </span>
          )}
        </h1>
        {habit.description && (
          <p className="text-sm text-muted-foreground">{habit.description}</p>
        )}
        <Button
          variant="outline"
          size="sm"
          className="mt-1 w-fit"
          nativeButton={false}
          render={<Link href={`/habits/${habit.id}/edit`} />}
        >
          <Pencil />
          Edit habit
        </Button>
      </header>
      <HabitCompletionCard habit={habit} className="mt-6" onUpdated={setHabit} />
      <HabitHistoryView habit={habit} className="mt-4" />
    </div>
  )
}