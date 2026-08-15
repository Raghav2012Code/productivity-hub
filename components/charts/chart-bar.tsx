"use client";

import {
  Bar,
  BarChart as RechartsBarChart,
  CartesianGrid,
  XAxis,
  YAxis,
} from "recharts";
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@/components/ui/chart";

/** A single bar datum. */
export interface ChartBarDatum {
  label: string;
  value: number;
  /** Optional secondary value rendered as a stacked/paired bar. */
  value2?: number;
}

interface ChartBarProps {
  data: ChartBarDatum[];
  /** ChartConfig for coloring: key → color. */
  config: ChartConfig;
  /** dataKey of the primary value (default "value"). */
  valueKey?: string;
  /** dataKey of the secondary value (renders a second bar). */
  value2Key?: string;
  /** Format the tooltip value (defaults to raw number). */
  formatValue?: (value: number) => string;
  className?: string;
}

/**
 * A responsive shadcn/Recharts bar chart wrapper. Reuses existing cards and
 * typography via the chart primitive; supports dark mode and mobile via the
 * ResponsiveContainer.
 */
export function ChartBar({
  data,
  config,
  valueKey = "value",
  value2Key,
  formatValue,
  className,
}: ChartBarProps) {
  return (
    <ChartContainer config={config} className={className}>
      <RechartsBarChart data={data} accessibilityLayer>
        <CartesianGrid vertical={false} />
        <XAxis
          dataKey="label"
          tickLine={false}
          axisLine={false}
          tickMargin={8}
          interval="preserveStartEnd"
        />
        <YAxis
          tickLine={false}
          axisLine={false}
          width={32}
          tickFormatter={(value) => String(value)}
        />
        <ChartTooltip
          cursor={false}
          content={
            <ChartTooltipContent
              hideLabel
              formatter={(value) => (
                <div className="flex w-full items-center gap-2">
                  <span className="text-muted-foreground">Value</span>
                  <span className="font-mono font-medium tabular-nums text-foreground">
                    {formatValue
                      ? formatValue(Number(value))
                      : String(value)}
                  </span>
                </div>
              )}
            />
          }
        />
        <Bar dataKey={valueKey} fill="var(--color-primary)" radius={4} />
        {value2Key && (
          <Bar dataKey={value2Key} fill="var(--color-secondary)" radius={4} />
        )}
      </RechartsBarChart>
    </ChartContainer>
  );
}
