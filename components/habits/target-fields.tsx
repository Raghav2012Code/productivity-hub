"use client"

import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group"

export type TargetKind = "binary" | "numerical"

interface TargetFieldsProps {
  kind: TargetKind
  amount: string
  unit: string
  errors?: { target?: string; unit?: string }
  onKindChange: (kind: TargetKind) => void
  onAmountChange: (value: string) => void
  onUnitChange: (value: string) => void
}

export function TargetFields({
  kind,
  amount,
  unit,
  errors,
  onKindChange,
  onAmountChange,
  onUnitChange,
}: TargetFieldsProps) {
  return (
    <div className="grid gap-3">
      <RadioGroup
        value={kind}
        onValueChange={(value) => onKindChange(value as TargetKind)}
        className="grid gap-2"
      >
        <label className="flex cursor-pointer items-center gap-2.5 rounded-lg border border-border px-3 py-2.5 has-data-[slot=radio-group-item]:data-checked:border-primary has-data-[slot=radio-group-item]:data-checked:bg-muted/50">
          <RadioGroupItem value="binary" />
          <span className="flex flex-col gap-0.5">
            <span className="text-sm font-medium">Just track it</span>
            <span className="text-xs text-muted-foreground">
              Mark the habit done each day
            </span>
          </span>
        </label>
        <label className="flex cursor-pointer items-center gap-2.5 rounded-lg border border-border px-3 py-2.5 has-data-[slot=radio-group-item]:data-checked:border-primary has-data-[slot=radio-group-item]:data-checked:bg-muted/50">
          <RadioGroupItem value="numerical" />
          <span className="flex flex-col gap-0.5">
            <span className="text-sm font-medium">Track an amount</span>
            <span className="text-xs text-muted-foreground">
              e.g. 30 min of reading, 5 glasses of water
            </span>
          </span>
        </label>
      </RadioGroup>

      {kind === "numerical" && (
        <div className="grid grid-cols-2 gap-3">
          <div className="grid gap-1.5">
            <Label htmlFor="habit-amount">Amount</Label>
            <Input
              id="habit-amount"
              type="number"
              inputMode="decimal"
              min={0}
              step="any"
              placeholder="30"
              value={amount}
              onChange={(event) => onAmountChange(event.target.value)}
              aria-invalid={!!errors?.target}
            />
            {errors?.target && (
              <p role="alert" className="text-xs text-destructive">
                {errors.target}
              </p>
            )}
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="habit-unit">Unit</Label>
            <Input
              id="habit-unit"
              type="text"
              placeholder="min, pages, glasses"
              maxLength={30}
              value={unit}
              onChange={(event) => onUnitChange(event.target.value)}
              aria-invalid={!!errors?.unit}
            />
            {errors?.unit && (
              <p role="alert" className="text-xs text-destructive">
                {errors.unit}
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  )
}