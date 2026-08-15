"use client";

import { cn } from "@/lib/utils";

/** One bar of the 7-day activity chart. */
interface ActivityBar {
  /** Local `YYYY-MM-DD` key. */
  date: string;
  /** Score 0–100. */
  score: number;
}

/** The tallest value across all bars, used to scale heights. */
const MAX_SCORE = 100;

/**
 * A minimal 7-day bar chart built with plain divs — no chart library.
 * Each bar's height is proportional to its score out of 100; the value is
 * shown on top and the weekday label below.
 */
export function ActivityChart({ bars }: { bars: ActivityBar[] }) {
  return (
    <div className="grid gap-3">
      <div className="flex h-32 items-end gap-1.5">
        {bars.map((bar) => (
          <div
            key={bar.date}
            className="flex h-full flex-1 flex-col items-center justify-end gap-1"
            title={`${shortDayLabel(bar.date)} · ${bar.score}`}
          >
            <span className="text-[10px] font-medium tabular-nums text-muted-foreground">
              {bar.score}
            </span>
            <div
              className={cn(
                "w-full rounded-md",
                bar.score === 0
                  ? "bg-muted"
                  : "bg-primary/80",
              )}
              style={{ height: `${(bar.score / MAX_SCORE) * 100}%` }}
            />
          </div>
        ))}
      </div>
      <div className="grid grid-cols-7 gap-1.5 text-center text-[11px] text-muted-foreground">
        {bars.map((bar) => (
          <span key={bar.date}>{shortDayLabel(bar.date)}</span>
        ))}
      </div>
    </div>
  );
}

function shortDayLabel(date: string): string {
  const [year, month, day] = date.split("-").map(Number);
  return new Date(year, month - 1, day).toLocaleDateString(undefined, {
    weekday: "short",
  });
}
