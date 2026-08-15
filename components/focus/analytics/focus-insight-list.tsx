"use client";

import type { FocusInsight } from "@/lib/focus-analytics";
import { Lightbulb } from "lucide-react";

/** A card listing the deterministic focus insights. */
export function FocusInsightList({ insights }: { insights: FocusInsight[] }) {
  if (insights.length === 0) {
    return (
      <p className="text-sm text-muted-foreground">
        Complete a few focus sessions to unlock insights about your focus
        patterns.
      </p>
    );
  }
  return (
    <ul className="grid gap-2.5">
      {insights.map((insight) => (
        <li
          key={insight.key}
          className="flex items-start gap-2.5 rounded-xl bg-muted/40 p-3"
        >
          <Lightbulb className="mt-0.5 size-4 shrink-0 text-amber-500" />
          <div className="grid gap-0.5">
            <p className="text-sm font-medium">{insight.title}</p>
            <p className="text-xs text-muted-foreground">{insight.message}</p>
          </div>
        </li>
      ))}
    </ul>
  );
}
