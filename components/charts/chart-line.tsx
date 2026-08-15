"use client";

import {
  CartesianGrid,
  Line,
  LineChart as RechartsLineChart,
  XAxis,
  YAxis,
} from "recharts";
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@/components/ui/chart";

/** A single line datum. */
export interface ChartLineDatum {
  label: string;
  value: number;
}

interface ChartLineProps {
  data: ChartLineDatum[];
  config: ChartConfig;
  /** dataKey of the line (default "value"). */
  valueKey?: string;
  formatValue?: (value: number) => string;
  className?: string;
}

/**
 * A responsive shadcn/Recharts line chart wrapper. Used for trends and
 * history; dark-mode and mobile friendly via the chart primitive.
 */
export function ChartLine({
  data,
  config,
  valueKey = "value",
  formatValue,
  className,
}: ChartLineProps) {
  return (
    <ChartContainer config={config} className={className}>
      <RechartsLineChart data={data} accessibilityLayer>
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
        <Line
          dataKey={valueKey}
          type="monotone"
          stroke="var(--color-primary)"
          strokeWidth={2}
          dot={false}
        />
      </RechartsLineChart>
    </ChartContainer>
  );
}
