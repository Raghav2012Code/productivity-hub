"use client";

import type { FocusHeatmap } from "@/lib/focus-analytics";
import { cn } from "@/lib/utils";

const WEEKDAY_LABELS = ["", "Mon", "", "Wed", "", "Fri", ""] as const;

/**
 * A contribution-style heatmap of focus time built with plain divs — no
 * chart library. Each row is a Monday-start week; cell opacity scales with
 * daily focus minutes. Cells after today are blank.
 */
export function FocusHeatmapView({
  heatmap,
  max,
}: {
  heatmap: FocusHeatmap;
  max: number;
}) {
  return (
    <div className="grid gap-2">
      <div className="flex gap-1.5">
        <div className="grid grid-rows-7 gap-1.5 text-[10px] leading-4 text-muted-foreground">
          {WEEKDAY_LABELS.map((label, index) => (
            <span key={index} className="h-3.5">
              {label}
            </span>
          ))}
        </div>
        <div className="grid flex-1 grid-flow-col grid-rows-7 gap-1.5">
          {heatmap.weeks.map((week) =>
            week.days.map((day, dayIndex) =>
              day === null ? (
                <div
                  key={`${week.weekStart}-${dayIndex}`}
                  className="size-3.5 rounded-[3px] bg-transparent"
                  aria-hidden
                />
              ) : (
                <div
                  key={day.date}
                  title={`${day.date} · ${formatMinutes(day.focusMs)}`}
                  className={cn(
                    "size-3.5 rounded-[3px]",
                    day.focusMs === 0 ? "bg-muted" : "bg-primary",
                  )}
                  style={{
                    opacity:
                      day.focusMs === 0
                        ? 1
                        : 0.25 + (day.focusMs / Math.max(1, max)) * 0.75,
                  }}
                />
              ),
            ),
          )}
        </div>
      </div>
      <div className="flex items-center justify-end gap-1.5 text-[10px] text-muted-foreground">
        <span>Less</span>
        {[0, 1, 2, 3].map((level) => (
          <div
            key={level}
            className="size-3.5 rounded-[3px] bg-muted"
            style={{ opacity: level === 0 ? 1 : 0.25 + (level / 3) * 0.75 }}
          />
        ))}
        <span>More</span>
      </div>
    </div>
  );
}

function formatMinutes(ms: number): string {
  const totalMinutes = Math.round(ms / 60_000);
  if (totalMinutes < 60) return `${totalMinutes} min`;
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  return minutes === 0 ? `${hours} h` : `${hours} h ${minutes} min`;
}
