"use client";

import { cn } from "@/lib/utils";

/** A labeled row with a proportional bar, e.g. "High · 3". */
export function DistributionRow({
  label,
  value,
  total,
  barClassName,
}: {
  label: string;
  value: number;
  total: number;
  barClassName?: string;
}) {
  const pct = total === 0 ? 0 : (value / total) * 100;
  return (
    <div className="grid gap-1">
      <div className="flex items-center justify-between gap-2 text-sm">
        <span className="text-muted-foreground">{label}</span>
        <span className="font-medium tabular-nums">{value}</span>
      </div>
      <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
        <div
          className={cn("h-full rounded-full bg-primary/70", barClassName)}
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}

/** A vertical stack of distribution rows. */
export function DistributionList({
  rows,
}: {
  rows: Array<{ key: string; label: string; value: number; total: number; barClassName?: string }>;
}) {
  return (
    <div className="grid gap-3">
      {rows.map(({ key, ...row }) => (
        <DistributionRow key={key} {...row} />
      ))}
    </div>
  );
}
