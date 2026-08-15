"use client"

import {
  BookOpen,
  Brain,
  Droplets,
  Dumbbell,
  Footprints,
  Leaf,
  Music,
  Sun,
  type LucideIcon,
} from "lucide-react"
import type { HabitColor } from "@/types"
import { cn } from "@/lib/utils"

export type HabitIconName = string

export const HABIT_ICONS: { name: HabitIconName; label: string; Icon: LucideIcon }[] = [
  { name: "BookOpen", label: "Book", Icon: BookOpen },
  { name: "Dumbbell", label: "Dumbbell", Icon: Dumbbell },
  { name: "Brain", label: "Brain", Icon: Brain },
  { name: "Droplets", label: "Droplets", Icon: Droplets },
  { name: "Footprints", label: "Footprints", Icon: Footprints },
  { name: "Music", label: "Music", Icon: Music },
  { name: "Leaf", label: "Leaf", Icon: Leaf },
  { name: "Sun", label: "Sun", Icon: Sun },
]

export const HABIT_COLORS: HabitColor[] = [
  "rose",
  "amber",
  "emerald",
  "sky",
  "violet",
  "neutral",
]

const COLOR_CLASSES: Record<HabitColor, string> = {
  rose: "bg-rose-500",
  amber: "bg-amber-500",
  emerald: "bg-emerald-500",
  sky: "bg-sky-500",
  violet: "bg-violet-500",
  neutral: "bg-neutral-500",
}

interface AppearanceFieldsProps {
  color?: HabitColor
  icon?: string
  onColorChange: (color?: HabitColor) => void
  onIconChange: (icon?: string) => void
}

export function AppearanceFields({
  color,
  icon,
  onColorChange,
  onIconChange,
}: AppearanceFieldsProps) {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <div className="grid gap-2">
        <p className="text-xs font-medium text-muted-foreground">
          Color <span className="font-normal">(optional)</span>
        </p>
        <div className="flex flex-wrap gap-2">
          {HABIT_COLORS.map((value) => (
            <button
              key={value}
              type="button"
              aria-pressed={color === value}
              aria-label={`Select ${value}`}
              onClick={() => onColorChange(color === value ? undefined : value)}
              className={cn(
                "size-7 rounded-full outline-none transition-transform focus-visible:ring-3 focus-visible:ring-ring/50",
                COLOR_CLASSES[value],
                color === value && "ring-2 ring-ring ring-offset-2"
              )}
            />
          ))}
        </div>
      </div>

      <div className="grid gap-2">
        <p className="text-xs font-medium text-muted-foreground">
          Icon <span className="font-normal">(optional)</span>
        </p>
        <div className="flex flex-wrap gap-1.5">
          {HABIT_ICONS.map(({ name, label, Icon }) => (
            <button
              key={name}
              type="button"
              aria-pressed={icon === name}
              aria-label={`${label} icon`}
              onClick={() => onIconChange(icon === name ? undefined : name)}
              className={cn(
                "flex size-8 items-center justify-center rounded-lg border outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50",
                icon === name
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-input text-muted-foreground hover:bg-muted"
              )}
            >
              <Icon className="size-4" />
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}