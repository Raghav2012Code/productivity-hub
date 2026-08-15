"use client";

import type { PeriodTrend } from "@/lib/analytics";
import { ArrowDownRight, ArrowUpRight, Minus } from "lucide-react";
import { cn } from "@/lib/utils";

/** Direction chip with icon + label. */
function DirectionChip({ direction }: { direction: PeriodTrend["direction"] }) {
  const improving = direction === "improving";
  const declining = direction === "declining";
  return (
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
  );
}

/** A single metric's current-vs-previous comparison across two periods. */
export function TrendComparison({
  label,
  weekly,
  monthly,
}: {
  label: string;
  weekly: PeriodTrend;
  monthly: PeriodTrend;
}) {
  return (
    <div className="grid gap-3">
      <div className="flex items-center justify-between gap-2">
        <span className="text-sm font-medium">{label}</span>
        <span className="text-sm tabular-nums text-muted-foreground">
          now: {weekly.current}
        </span>
      </div>
      <div className="grid grid-cols-2 gap-2 text-xs text-muted-foreground">
        <div className="grid gap-1 rounded-lg bg-muted/50 p-2">
          <div className="flex items-center justify-between gap-1">
            <span>This week</span>
            <DirectionChip direction={weekly.direction} />
          </div>
          <span className="font-medium tabular-nums text-foreground">
            {weekly.current}
            <span className="ml-1 font-normal text-muted-foreground">
              {weekly.previous === null ? "—" : `last: ${weekly.previous}`}
            </span>
          </span>
        </div>
        <div className="grid gap-1 rounded-lg bg-muted/50 p-2">
          <div className="flex items-center justify-between gap-1">
            <span>This month</span>
            <DirectionChip direction={monthly.direction} />
          </div>
          <span className="font-medium tabular-nums text-foreground">
            {monthly.current}
            <span className="ml-1 font-normal text-muted-foreground">
              {monthly.previous === null ? "—" : `last: ${monthly.previous}`}
            </span>
          </span>
        </div>
      </div>
    </div>
  );
}
