"use client";

import { cn } from "@/lib/utils";

/** A single bar of the focus-time chart. */
interface FocusBar {
  /** Label, e.g. a weekday or month key. */
  label: string;
  /** Numeric value for bar height. */
  value: number;
  /** Human-readable value shown above the bar. */
  display: string;
}

/**
 * A minimal vertical bar chart built with plain divs — no chart library.
 * Bar heights are proportional to the largest value in the set.
 */
export function FocusBarChart({ bars }: { bars: FocusBar[] }) {
  const max = Math.max(1, ...bars.map((bar) => bar.value));
  return (
    <div className="grid gap-3">
      <div className="flex h-32 items-end gap-1.5">
        {bars.map((bar) => (
          <div
            key={bar.label}
            className="flex h-full flex-1 flex-col items-center justify-end gap-1"
            title={`${bar.label} · ${bar.display}`}
          >
            <span className="max-w-full truncate text-[10px] font-medium tabular-nums text-muted-foreground">
              {bar.display}
            </span>
            <div
              className={cn(
                "w-full rounded-md",
                bar.value === 0 ? "bg-muted" : "bg-primary/80",
              )}
              style={{ height: `${(bar.value / max) * 100}%` }}
            />
          </div>
        ))}
      </div>
      <div className="flex gap-1.5 text-center text-[11px] text-muted-foreground">
        {bars.map((bar) => (
          <span key={bar.label} className="flex-1 truncate">
            {bar.label}
          </span>
        ))}
      </div>
    </div>
  );
}
