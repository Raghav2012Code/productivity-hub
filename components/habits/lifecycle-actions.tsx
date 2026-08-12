"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { Archive, ArchiveRestore, Trash2 } from "lucide-react"
import type { Habit } from "@/types"
import {
  archiveHabit,
  restoreHabit,
  deleteHabit,
  HabitNotFoundError,
} from "@/lib/habits"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { Separator } from "@/components/ui/separator"

interface LifecycleActionsProps {
  habit: Habit
  onChanged: (habit: Habit) => void
}

export function LifecycleActions({ habit, onChanged }: LifecycleActionsProps) {
  const router = useRouter()
  const [status, setStatus] = useState<Habit["status"]>(habit.status)
  const [busy, setBusy] = useState<"archive" | "restore" | "delete" | null>(null)
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [error, setError] = useState<string>()

  async function applyStatus(next: "active" | "archived") {
    setError(undefined)
    setBusy(next === "archived" ? "archive" : "restore")
    try {
      const updated =
        next === "archived"
          ? await archiveHabit(habit.id)
          : await restoreHabit(habit.id)
      setStatus(updated.status)
      onChanged(updated)
    } catch (caught) {
      setError(
        caught instanceof HabitNotFoundError
          ? "This habit no longer exists on this device."
          : "Something went wrong. Please try again."
      )
    } finally {
      setBusy(null)
    }
  }

  async function handleDelete() {
    setError(undefined)
    setBusy("delete")
    try {
      await deleteHabit(habit.id)
      setConfirmOpen(false)
      router.push("/")
    } catch (caught) {
      setError(
        caught instanceof HabitNotFoundError
          ? "This habit no longer exists on this device."
          : "Something went wrong. Please try again."
      )
      setConfirmOpen(false)
      setBusy(null)
    }
  }

  return (
    <>
      <Separator className="my-6" />
      <section className="grid gap-3">
        <div className="grid gap-0.5">
          <h2 className="text-sm font-medium">Manage habit</h2>
          <p className="text-xs text-muted-foreground">
            Archiving stops tracking without losing history. Deleting is
            permanent.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {status === "active" ? (
            <Button
              variant="outline"
              disabled={busy !== null}
              onClick={() => applyStatus("archived")}
            >
              <Archive />
              {busy === "archive" ? "Archiving…" : "Archive habit"}
            </Button>
          ) : (
            <Button
              variant="outline"
              disabled={busy !== null}
              onClick={() => applyStatus("active")}
            >
              <ArchiveRestore />
              {busy === "restore" ? "Restoring…" : "Restore habit"}
            </Button>
          )}

          <Dialog open={confirmOpen} onOpenChange={setConfirmOpen}>
            <DialogTrigger
              render={
                <Button variant="destructive" disabled={busy !== null}>
                  <Trash2 />
                  {busy === "delete" ? "Deleting…" : "Delete habit"}
                </Button>
              }
            />
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Delete “{habit.name}”?</DialogTitle>
                <DialogDescription>
                  This permanently removes this habit and all of its recorded
                  history from this device. This cannot be undone.
                </DialogDescription>
              </DialogHeader>
              <DialogFooter>
                <Button variant="outline" onClick={() => setConfirmOpen(false)}>
                  Cancel
                </Button>
                <Button variant="destructive" onClick={handleDelete}>
                  <Trash2 />
                  Delete forever
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        </div>

        {error && (
          <p role="alert" className="text-xs text-destructive">
            {error}
          </p>
        )}
      </section>
    </>
  )
}