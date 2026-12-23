"use client"

import { useState } from "react"
import Link from "next/link"
import { toast } from "sonner"
import { CheckCircle2 } from "lucide-react"
import type {
  Habit,
  HabitColor,
  HabitFrequency,
  HabitTarget,
  NewHabitInput,
  Weekday,
} from "@/types"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardFooter } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Separator } from "@/components/ui/separator"
import {
  createHabit,
  updateHabit,
  validateHabitInput,
  HabitNotFoundError,
  type HabitInputErrors,
} from "@/lib/habits"
import {
  FrequencyFields,
  type FrequencyKind,
} from "./frequency-fields"
import { TargetFields, type TargetKind } from "./target-fields"
import {
  AppearanceFields,
  HABIT_ICONS,
  HABIT_COLORS,
} from "./appearance-fields"

const DEFAULT_GRACE: "0" | "1" = "1"

interface HabitFormProps {
  /** When provided the form edits this habit; otherwise it creates a new one. */
  habit?: Habit
}

export function HabitForm({ habit }: HabitFormProps) {
  const [name, setName] = useState(habit?.name ?? "")
  const [description, setDescription] = useState(habit?.description ?? "")
  const [frequencyKind, setFrequencyKind] = useState<FrequencyKind>(
    habit?.frequency.kind ?? "everyDay"
  )
  const [weekdays, setWeekdays] = useState<Weekday[]>(
    habit?.frequency.kind === "weekdays" ? habit.frequency.weekdays : []
  )
  const [timesPerWeek, setTimesPerWeek] = useState(
    habit?.frequency.kind === "timesPerWeek"
      ? String(habit.frequency.count)
      : "3"
  )
  const [targetKind, setTargetKind] = useState<TargetKind>(
    habit?.target.kind ?? "binary"
  )
  const [amount, setAmount] = useState(
    habit?.target.kind === "numerical" ? String(habit.target.amount) : ""
  )
  const [unit, setUnit] = useState(
    habit?.target.kind === "numerical" ? habit.target.unit : ""
  )
  const [graceDays, setGraceDays] = useState<"0" | "1">(
    habit ? (String(habit.graceDays) as "0" | "1") : DEFAULT_GRACE
  )
  const [color, setColor] = useState<HabitColor | undefined>(habit?.color)
  const [icon, setIcon] = useState<string | undefined>(habit?.icon)

  const [errors, setErrors] = useState<HabitInputErrors>({})
  const [submitting, setSubmitting] = useState(false)
  const [submitError, setSubmitError] = useState<string>()
  const [created, setCreated] = useState(false)
  const [saved, setSaved] = useState(false)

  function toggleWeekday(weekday: Weekday) {
    setWeekdays((current) =>
      current.includes(weekday)
        ? current.filter((day) => day !== weekday)
        : [...current, weekday]
    )
  }

  function buildInput(): NewHabitInput {
    const frequency: HabitFrequency =
      frequencyKind === "weekdays"
        ? { kind: "weekdays", weekdays }
        : frequencyKind === "timesPerWeek"
          ? { kind: "timesPerWeek", count: Number(timesPerWeek) }
          : { kind: "everyDay" }

    const target: HabitTarget =
      targetKind === "numerical"
        ? { kind: "numerical", amount: Number(amount), unit: unit.trim() }
        : { kind: "binary" }

    return {
      name,
      description: description || undefined,
      frequency,
      target,
      graceDays: Number(graceDays) as 0 | 1,
      color,
      icon,
      // Editing must not clear a reminder configured elsewhere for this habit.
      reminder: habit?.reminder,
    }
  }

  function resetForm() {
    setName("")
    setDescription("")
    setFrequencyKind("everyDay")
    setWeekdays([])
    setTimesPerWeek("3")
    setTargetKind("binary")
    setAmount("")
    setUnit("")
    setGraceDays(DEFAULT_GRACE)
    setColor(undefined)
    setIcon(undefined)
  }

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const input = buildInput()
    const validation = validateHabitInput(input)
    setErrors(validation)
    setSubmitError(undefined)
    setCreated(false)
    setSaved(false)
    if (Object.keys(validation).length > 0) {
      return
    }

    setSubmitting(true)
    const promise = habit ? updateHabit(habit.id, input) : createHabit(input)
    promise
      .then(() => {
        if (habit) {
          setSaved(true)
          toast.success("Habit updated", {
            description: `“${input.name.trim()}” was saved.`,
          })
        } else {
          setCreated(true)
          toast.success("Habit created", {
            description: `“${input.name.trim()}” is ready to track.`,
          })
        }
      })
      .catch((error) => {
        const message =
          error instanceof HabitNotFoundError
            ? "This habit no longer exists on this device."
            : "Something went wrong saving your habit. Please try again."
        setSubmitError(message)
        toast.error("Could not save habit", { description: message })
      })
      .finally(() => setSubmitting(false))
  }

  function handleCreateAnother() {
    resetForm()
    setErrors({})
    setSubmitError(undefined)
    setCreated(false)
  }

  if (created) {
    return (
      <Card size="sm" className="mt-6">
        <CardContent className="flex flex-col items-center gap-3 py-10 text-center">
          <CheckCircle2 className="size-10 text-emerald-600" />
          <p className="text-base font-medium">Habit created</p>
          <p className="max-w-sm text-sm text-muted-foreground">
            “{name.trim()}” is saved on this device. You can start tracking it
            soon.
          </p>
          <Button
            variant="outline"
            size="lg"
            onClick={handleCreateAnother}
            className="mt-2"
          >
            Create another habit
          </Button>
        </CardContent>
      </Card>
    )
  }

  if (saved) {
    return (
      <Card size="sm" className="mt-6">
        <CardContent className="flex flex-wrap items-center justify-between gap-3 py-6">
          <p className="flex items-center gap-2 text-sm font-medium">
            <CheckCircle2 className="size-5 text-emerald-600" />
            Changes saved
          </p>
          <Button
            variant="outline"
            render={<Link href="/" />}
          >
            Back to home
          </Button>
        </CardContent>
      </Card>
    )
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="mt-6">
      <Card>
        <CardContent className="grid gap-6">
          <div className="grid gap-1.5">
            <Label htmlFor="habit-name">
              Name <span className="text-destructive">*</span>
            </Label>
            <Input
              id="habit-name"
              placeholder="Read every evening"
              maxLength={60}
              autoFocus
              value={name}
              onChange={(event) => setName(event.target.value)}
              aria-invalid={!!errors.name}
              aria-describedby={errors.name ? "habit-name-error" : undefined}
            />
            {errors.name && (
              <p
                id="habit-name-error"
                role="alert"
                className="text-xs text-destructive"
              >
                {errors.name}
              </p>
            )}
          </div>

          <div className="grid gap-1.5">
            <Label htmlFor="habit-description">Description (optional)</Label>
            <Input
              id="habit-description"
              placeholder="A short note to keep you motivated"
              maxLength={200}
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              aria-invalid={!!errors.description}
              aria-describedby={
                errors.description ? "habit-description-error" : undefined
              }
            />
            {errors.description && (
              <p
                id="habit-description-error"
                role="alert"
                className="text-xs text-destructive"
              >
                {errors.description}
              </p>
            )}
          </div>

          <Separator />

          <section className="grid gap-2">
            <h2 className="text-sm font-medium">Frequency</h2>
            <FrequencyFields
              kind={frequencyKind}
              weekdays={weekdays}
              timesPerWeek={timesPerWeek}
              error={errors.frequency}
              onKindChange={setFrequencyKind}
              onWeekdayToggle={toggleWeekday}
              onTimesPerWeekChange={setTimesPerWeek}
            />
          </section>

          <Separator />

          <section className="grid gap-2">
            <h2 className="text-sm font-medium">Target</h2>
            <TargetFields
              kind={targetKind}
              amount={amount}
              unit={unit}
              errors={{ target: errors.target, unit: errors.unit }}
              onKindChange={setTargetKind}
              onAmountChange={setAmount}
              onUnitChange={setUnit}
            />
          </section>

          <Separator />

          <div className="grid gap-1.5">
            <Label htmlFor="habit-grace-days">Grace days</Label>
            <Select
              value={graceDays}
              onValueChange={(value) => setGraceDays(value as "0" | "1")}
            >
              <SelectTrigger id="habit-grace-days" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="1">1 — skip a day and keep your streak</SelectItem>
                <SelectItem value="0">0 — strict, no skipping</SelectItem>
              </SelectContent>
            </Select>
            <p className="text-xs text-muted-foreground">
              Grace days let you miss a day without breaking your streak.
            </p>
          </div>

          <Separator />

          <AppearanceFields
            color={color}
            icon={icon}
            onColorChange={setColor}
            onIconChange={setIcon}
          />
        </CardContent>

        <CardFooter className="flex-col items-stretch gap-2 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-xs text-muted-foreground">
            {HABIT_ICONS.length} icons · {HABIT_COLORS.length} colors
          </p>
          <Button type="submit" size="lg" disabled={submitting}>
            {submitting
              ? "Saving…"
              : habit
                ? "Save changes"
                : "Create habit"}
          </Button>
        </CardFooter>
      </Card>

      {submitError && (
        <p role="alert" className="mt-3 text-sm text-destructive">
          {submitError}
        </p>
      )}
    </form>
  )
}