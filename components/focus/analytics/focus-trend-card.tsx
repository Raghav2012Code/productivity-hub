"use client";

import type { FocusTrend } from "@/lib/focus-analytics";
import { ArrowDownRight, ArrowUpRight, Minus } from "lucide-react";
import { cn } from "@/lib/utils";

/** A focus-time trend card (this week vs last week / this month vs last month). */
export function FocusTrendCard({
  label,
  trend,
  formatValue,
}: {
  label: string;
  trend: FocusTrend;
  formatValue: (ms: number) => string;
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
              ? "text-emerald-700 dark:text-emerald-400"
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
          {formatValue(trend.current)}
        </span>
        <span className="text-xs text-muted-foreground">
          {trend.previous === null
            ? "no previous period"
            : `last: ${formatValue(trend.previous)}`}
        </span>
      </div>
    </div>
  );
}
