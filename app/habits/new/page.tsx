import type { Metadata } from "next"
import { HabitForm } from "@/components/habits/habit-form"

export const metadata: Metadata = {
  title: "New habit",
}

export default function NewHabitPage() {
  return (
    <div className="mx-auto max-w-xl px-4 py-10 sm:px-6 sm:py-16">
      <header className="grid gap-1">
        <h1 className="font-heading text-2xl font-medium tracking-tight">
          New habit
        </h1>
        <p className="text-sm text-muted-foreground">
          Small, consistent steps beat big, rare efforts.
        </p>
      </header>
      <HabitForm />
    </div>
  )
}