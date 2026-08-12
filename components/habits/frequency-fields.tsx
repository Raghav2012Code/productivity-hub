"use client"

import type { Weekday } from "@/types"
import { cn } from "@/lib/utils"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group"

export type FrequencyKind = "everyDay" | "weekdays" | "timesPerWeek"

const WEEKDAYS: { value: Weekday; label: string }[] = [
  { value: "mon", label: "Mon" },
  { value: "tue", label: "Tue" },
  { value: "wed", label: "Wed" },
  { value: "thu", label: "Thu" },
  { value: "fri", label: "Fri" },
  { value: "sat", label: "Sat" },
  { value: "sun", label: "Sun" },
]

const FREQUENCY_OPTIONS: {
  value: FrequencyKind
  label: string
  hint: string
}[] = [
  { value: "everyDay", label: "Every day", hint: "No break days" },
  { value: "weekdays", label: "Specific weekdays", hint: "Pick days" },
  { value: "timesPerWeek", label: "Times per week", hint: "A few days a week" },
]

interface FrequencyFieldsProps {
  kind: FrequencyKind
  weekdays: Weekday[]
  timesPerWeek: string
  error?: string
  onKindChange: (kind: FrequencyKind) => void
  onWeekdayToggle: (weekday: Weekday) => void
  onTimesPerWeekChange: (value: string) => void
}

export function FrequencyFields({
  kind,
  weekdays,
  timesPerWeek,
  error,
  onKindChange,
  onWeekdayToggle,
  onTimesPerWeekChange,
}: FrequencyFieldsProps) {
  return (
    <div className="grid gap-3">
      <RadioGroup
        value={kind}
        onValueChange={(value) => onKindChange(value as FrequencyKind)}
        className="grid gap-2"
      >
        {FREQUENCY_OPTIONS.map((option) => (
          <label
            key={option.value}
            className="flex cursor-pointer items-center gap-2.5 rounded-lg border border-border px-3 py-2.5 has-data-[slot=radio-group-item]:data-checked:border-primary has-data-[slot=radio-group-item]:data-checked:bg-muted/50"
          >
            <RadioGroupItem value={option.value} />
            <span className="flex flex-col gap-0.5">
              <span className="text-sm font-medium">{option.label}</span>
              <span className="text-xs text-muted-foreground">{option.hint}</span>
            </span>
          </label>
        ))}
      </RadioGroup>

      {kind === "weekdays" && (
        <fieldset className="grid gap-2">
          <legend className="text-xs font-medium text-muted-foreground">
            Select at least one day
          </legend>
          <div className="flex flex-wrap gap-1.5">
            {WEEKDAYS.map((day) => {
              const selected = weekdays.includes(day.value)
              return (
                <button
                  key={day.value}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => onWeekdayToggle(day.value)}
                  className={cn(
                    "flex h-9 min-w-9 flex-1 items-center justify-center rounded-lg border px-2 text-sm transition-colors outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50",
                    selected
                      ? "border-primary bg-primary font-medium text-primary-foreground"
                      : "border-input text-muted-foreground hover:bg-muted"
                  )}
                >
                  {day.label}
                </button>
              )
            })}
          </div>
        </fieldset>
      )}

      {kind === "timesPerWeek" && (
        <div className="grid gap-1.5">
          <Label htmlFor="times-per-week">Times per week</Label>
          <Input
            id="times-per-week"
            type="number"
            inputMode="numeric"
            min={1}
            max={7}
            step={1}
            value={timesPerWeek}
            onChange={(event) => onTimesPerWeekChange(event.target.value)}
            aria-invalid={!!error}
            className="w-24"
          />
        </div>
      )}

      {error && (
        <p role="alert" className="text-xs text-destructive">
          {error}
        </p>
      )}
    </div>
  )
}