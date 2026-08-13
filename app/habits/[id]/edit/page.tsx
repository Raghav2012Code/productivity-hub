"use client"

import Link from "next/link"
import { useParams } from "next/navigation"
import { useHabit } from "@/hooks/use-habit"
import { HabitForm } from "@/components/habits/habit-form"
import { LifecycleActions } from "@/components/habits/lifecycle-actions"

export default function EditHabitPage() {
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
      <header className="grid gap-1">
        <h1 className="flex items-center gap-2 font-heading text-2xl font-medium tracking-tight">
          Edit habit
          {habit.status === "archived" && (
            <span className="rounded-full border border-border px-2 py-0.5 text-xs font-normal text-muted-foreground">
              Archived
            </span>
          )}
        </h1>
        <p className="text-sm text-muted-foreground">
          Update “{habit.name}” — your progress is preserved.
        </p>
      </header>
      <HabitForm habit={habit} key={habit.id} />
      <LifecycleActions habit={habit} onChanged={setHabit} />
    </div>
  )
}