"use client";

import type { HabitRankingEntry } from "@/lib/analytics";

/** Renders a ranked habit list with a label, value, and optional sub-value. */
export function RankingList({
  entries,
  formatValue,
  empty,
}: {
  entries: HabitRankingEntry[];
  formatValue: (entry: HabitRankingEntry) => string;
  empty: string;
}) {
  if (entries.length === 0) {
    return <p className="text-sm text-muted-foreground">{empty}</p>;
  }
  return (
    <ol className="grid gap-2">
      {entries.map((entry, index) => (
        <li key={entry.habitId} className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            <span className="w-5 shrink-0 text-right text-xs tabular-nums text-muted-foreground">
              {index + 1}
            </span>
            <span className="truncate text-sm font-medium">{entry.name}</span>
            {entry.status === "archived" && (
              <span className="shrink-0 rounded border border-border bg-muted px-1 py-0.5 text-[10px] text-foreground">
                archived
              </span>
            )}
          </div>
          <span className="shrink-0 text-sm tabular-nums text-muted-foreground">
            {formatValue(entry)}
          </span>
        </li>
      ))}
    </ol>
  );
}
