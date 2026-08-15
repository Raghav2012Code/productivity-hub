"use client";

import type { WeekTrend } from "@/lib/insights";
import { ArrowDownRight, ArrowUpRight, Minus } from "lucide-react";
import { cn } from "@/lib/utils";

/** A single "current vs previous week" comparison card. */
export function TrendCard({
  label,
  trend,
}: {
  label: string;
  trend: WeekTrend;
}) {
  const direction = trend.direction;
  const improving = direction === "improving";
  const declining = direction === "declining";

  return (
    <div className="grid gap-1">
      <div className="flex items-center justify-between gap-2">
        <span className="text-sm font-medium">{label}</span>
        <span
          className={cn(
            "flex items-center gap-1 text-xs font-medium",
            improving
              ? "text-emerald-600 dark:text-emerald-400"
              : declining
                ? "text-destructive"
                : "text-muted-foreground",
          )}
        >
          {improving ? (
            <ArrowUpRight className="size-3.5" />
          ) : declining ? (
            <ArrowDownRight className="size-3.5" />
          ) : (
            <Minus className="size-3.5" />
          )}
          {direction === "improving"
            ? "Improving"
            : direction === "declining"
              ? "Declining"
              : "Stable"}
        </span>
      </div>
      <div className="flex items-baseline justify-between gap-2">
        <span className="text-2xl font-medium tabular-nums">
          {trend.current}
        </span>
        <span className="text-xs text-muted-foreground">
          {trend.previous === null
            ? "no previous week"
            : `last week: ${trend.previous}`}
        </span>
      </div>
    </div>
  );
}
