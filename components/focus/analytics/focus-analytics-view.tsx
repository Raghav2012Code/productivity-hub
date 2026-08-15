"use client";

import { useEffect, useMemo, useState } from "react";
import type { FocusSession } from "@/types";
import { getAllFocusSessions } from "@/lib/db/focus";
import { getFocusAnalyticsDashboard } from "@/lib/focus-analytics";
import {
  formatFocusDuration,
  toLocalDateKey,
} from "@/lib/focus";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ChartBar } from "@/components/charts/chart-bar";
import { FocusHeatmapView } from "@/components/focus/analytics/focus-heatmap";
import { FocusTrendCard } from "@/components/focus/analytics/focus-trend-card";
import { FocusInsightList } from "@/components/focus/analytics/focus-insight-list";
import { Timer } from "lucide-react";

type LoadState = "loading" | "ready";

/** The focus analytics page: metrics, heatmap, trends, distributions, insights. */
export function FocusAnalyticsView() {
  const [sessions, setSessions] = useState<FocusSession[]>([]);
  const [state, setState] = useState<LoadState>("loading");

  useEffect(() => {
    let cancelled = false;
    getAllFocusSessions()
      .then((loaded) => {
        if (cancelled) return;
        setSessions(loaded);
        setState("ready");
      })
      .catch(() => {
        if (!cancelled) setState("ready");
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const analytics = useMemo(() => getFocusAnalyticsDashboard(sessions), [sessions]);

  if (state === "loading") {
    return <p className="text-sm text-muted-foreground">Loading analytics…</p>;
  }

  if (!analytics.hasData) {
    return (
      <div className="grid gap-6">
        <header className="grid gap-1">
          <h1 className="font-heading text-2xl font-medium tracking-tight">
            Focus analytics
          </h1>
          <p className="text-sm text-muted-foreground">
            Insights into your focus time and habits.
          </p>
        </header>
        <Card className="rounded-2xl border-dashed">
          <CardContent className="grid gap-2 p-8 text-center">
            <div className="mx-auto grid size-10 place-items-center rounded-xl bg-muted text-muted-foreground">
              <Timer className="size-5" />
            </div>
            <p className="text-sm font-medium">No focus sessions yet</p>
            <p className="text-sm text-muted-foreground">
              Complete a focus session on the timer page to see analytics
              here.
            </p>
          </CardContent>
        </Card>
      </div>
    );
  }

  const { metrics, heatmap, heatmapMax, trends, weekdayDistribution, monthlyDistribution } = analytics;
  const focusTimeBars = lastNDays(sessions, 14);

  return (
    <div className="grid gap-6">
      <header className="grid gap-1">
        <h1 className="font-heading text-2xl font-medium tracking-tight">
          Focus analytics
        </h1>
        <p className="text-sm text-muted-foreground">
          Insights into your focus time and habits.
        </p>
      </header>

      {/* Overview metrics */}
      <section aria-label="Overview" className="grid gap-3">
        <h2 className="text-sm font-medium text-muted-foreground">Overview</h2>
        <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
          <Card size="sm" className="rounded-2xl">
            <CardContent className="grid gap-1 py-4">
              <p className="text-2xl font-medium tabular-nums">
                {formatFocusDuration(metrics.totalFocusMs)}
              </p>
              <p className="text-xs text-muted-foreground">Total focus time</p>
            </CardContent>
          </Card>
          <Card size="sm" className="rounded-2xl">
            <CardContent className="grid gap-1 py-4">
              <p className="text-2xl font-medium tabular-nums">
                {formatFocusDuration(metrics.averageSessionMs)}
              </p>
              <p className="text-xs text-muted-foreground">Avg session</p>
            </CardContent>
          </Card>
          <Card size="sm" className="rounded-2xl">
            <CardContent className="grid gap-1 py-4">
              <p className="text-2xl font-medium tabular-nums">
                {formatFocusDuration(metrics.longestSessionMs)}
              </p>
              <p className="text-xs text-muted-foreground">Longest session</p>
            </CardContent>
          </Card>
          <Card size="sm" className="rounded-2xl">
            <CardContent className="grid gap-1 py-4">
              <p className="text-2xl font-medium tabular-nums">
                {metrics.completedCount}
              </p>
              <p className="text-xs text-muted-foreground">Completed sessions</p>
            </CardContent>
          </Card>
        </div>
      </section>

      {/* Heatmap */}
      <section aria-label="Activity heatmap" className="grid gap-3">
        <h2 className="text-sm font-medium text-muted-foreground">
          Activity heatmap
        </h2>
        <Card size="sm" className="rounded-2xl">
          <CardHeader className="gap-0.5">
            <CardTitle>Focus time</CardTitle>
            <p className="text-xs text-muted-foreground">
              Daily focus minutes over the last 12 weeks.
            </p>
          </CardHeader>
          <CardContent>
            <FocusHeatmapView heatmap={heatmap} max={heatmapMax} />
          </CardContent>
        </Card>
      </section>

      {/* Focus-time chart */}
      <section aria-label="Focus time chart" className="grid gap-3">
        <h2 className="text-sm font-medium text-muted-foreground">
          Focus time
        </h2>
        <Card size="sm" className="rounded-2xl">
          <CardHeader className="gap-0.5">
            <CardTitle>Last 14 days</CardTitle>
          </CardHeader>
          <CardContent>
            <ChartBar
              data={focusTimeBars.map(({ date, focusMs }) => ({
                label: dayLabel(date),
                value: Math.round(focusMs / 60_000),
              }))}
              config={{
                value: { label: "Focus minutes", color: "var(--primary)" },
              }}
              formatValue={(value) => formatShortMinutes(value * 60_000)}
              className="h-48"
            />
          </CardContent>
        </Card>
      </section>

      {/* Session frequency */}
      <section aria-label="Session frequency" className="grid gap-3">
        <h2 className="text-sm font-medium text-muted-foreground">
          Session frequency
        </h2>
        <div className="grid gap-2.5 sm:grid-cols-2">
          <Card size="sm" className="rounded-2xl">
            <CardHeader className="gap-0.5">
              <CardTitle>Weekly distribution</CardTitle>
              <p className="text-xs text-muted-foreground">
                Focus time by weekday.
              </p>
            </CardHeader>
            <CardContent>
              <ChartBar
                data={weekdayDistribution.map((entry) => ({
                  label: entry.weekday,
                  value: Math.round(entry.focusMs / 60_000),
                }))}
                config={{
                  value: { label: "Focus minutes", color: "var(--primary)" },
                }}
                formatValue={(value) => formatShortMinutes(value * 60_000)}
                className="h-48"
              />
            </CardContent>
          </Card>
          <Card size="sm" className="rounded-2xl">
            <CardHeader className="gap-0.5">
              <CardTitle>Monthly distribution</CardTitle>
              <p className="text-xs text-muted-foreground">
                Focus time by month.
              </p>
            </CardHeader>
            <CardContent>
              <ChartBar
                data={monthlyDistribution.map((entry) => ({
                  label: monthLabel(entry.monthKey),
                  value: Math.round(entry.focusMs / 60_000),
                }))}
                config={{
                  value: { label: "Focus minutes", color: "var(--primary)" },
                }}
                formatValue={(value) => formatShortMinutes(value * 60_000)}
                className="h-48"
              />
            </CardContent>
          </Card>
        </div>
      </section>

      {/* Session-duration distribution */}
      <section aria-label="Session duration distribution" className="grid gap-3">
        <h2 className="text-sm font-medium text-muted-foreground">
          Session duration
        </h2>
        <Card size="sm" className="rounded-2xl">
          <CardHeader className="gap-0.5">
            <CardTitle>Duration distribution</CardTitle>
            <p className="text-xs text-muted-foreground">
              Each session&apos;s duration in minutes.
            </p>
          </CardHeader>
          <CardContent>
            <ChartBar
              data={durationDistribution(sessions).map((entry) => ({
                label: entry.label,
                value: entry.count,
              }))}
              config={{
                value: { label: "Sessions", color: "var(--primary)" },
              }}
              className="h-48"
            />
          </CardContent>
        </Card>
      </section>

      {/* Trends */}
      <section aria-label="Trends" className="grid gap-3">
        <h2 className="text-sm font-medium text-muted-foreground">Trends</h2>
        <div className="grid gap-2.5 sm:grid-cols-2">
          <Card size="sm" className="rounded-2xl">
            <CardContent className="py-4">
              <FocusTrendCard
                label="This week vs last week"
                trend={trends.weekly}
                formatValue={(ms) => formatFocusDuration(ms)}
              />
            </CardContent>
          </Card>
          <Card size="sm" className="rounded-2xl">
            <CardContent className="py-4">
              <FocusTrendCard
                label="This month vs last month"
                trend={trends.monthly}
                formatValue={(ms) => formatFocusDuration(ms)}
              />
            </CardContent>
          </Card>
        </div>
      </section>

      {/* Focus comparisons */}
      <section aria-label="Focus comparisons" className="grid gap-3">
        <h2 className="text-sm font-medium text-muted-foreground">
          Focus comparison
        </h2>
        <div className="grid gap-2.5 sm:grid-cols-2">
          <Card size="sm" className="rounded-2xl">
            <CardHeader className="gap-0.5">
              <CardTitle>Weekly focus time</CardTitle>
              <p className="text-xs text-muted-foreground">
                This week vs last week.
              </p>
            </CardHeader>
            <CardContent>
              <ChartBar
                data={[
                  {
                    label: "Focus",
                    value: Math.round((trends.weekly.current ?? 0) / 60_000),
                    value2: Math.round((trends.weekly.previous ?? 0) / 60_000),
                  },
                ]}
                config={{
                  value: { label: "This week", color: "var(--primary)" },
                  value2: { label: "Last week", color: "var(--secondary)" },
                }}
                valueKey="value"
                value2Key="value2"
                formatValue={(value) => formatShortMinutes(value * 60_000)}
                className="h-40"
              />
            </CardContent>
          </Card>

          <Card size="sm" className="rounded-2xl">
            <CardHeader className="gap-0.5">
              <CardTitle>Monthly focus time</CardTitle>
              <p className="text-xs text-muted-foreground">
                This month vs last month.
              </p>
            </CardHeader>
            <CardContent>
              <ChartBar
                data={[
                  {
                    label: "Focus",
                    value: Math.round((trends.monthly.current ?? 0) / 60_000),
                    value2: Math.round((trends.monthly.previous ?? 0) / 60_000),
                  },
                ]}
                config={{
                  value: { label: "This month", color: "var(--primary)" },
                  value2: { label: "Last month", color: "var(--secondary)" },
                }}
                valueKey="value"
                value2Key="value2"
                formatValue={(value) => formatShortMinutes(value * 60_000)}
                className="h-40"
              />
            </CardContent>
          </Card>
        </div>
      </section>

      {/* Insights */}
      <section aria-label="Insights" className="grid gap-3">
        <h2 className="text-sm font-medium text-muted-foreground">Insights</h2>
        <Card size="sm" className="rounded-2xl">
          <CardContent className="py-4">
            <FocusInsightList insights={analytics.insights} />
          </CardContent>
        </Card>
      </section>
    </div>
  );
}

/** Focus time per day for the trailing `days` days (oldest first). */
function lastNDays(sessions: FocusSession[], days: number): Array<{ date: string; focusMs: number }> {
  const todayKey = toLocalDateKey(Date.now());
  const byDate = new Map<string, number>();
  for (const session of sessions) {
    const date = toLocalDateKey(session.endTime);
    byDate.set(date, (byDate.get(date) ?? 0) + session.duration);
  }
  const out: Array<{ date: string; focusMs: number }> = [];
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(`${todayKey}T00:00:00`);
    d.setDate(d.getDate() - i);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    out.push({ date: key, focusMs: byDate.get(key) ?? 0 });
  }
  return out;
}

function dayLabel(date: string): string {
  const [year, month, day] = date.split("-").map(Number);
  return new Date(year, month - 1, day).toLocaleDateString(undefined, {
    weekday: "short",
  });
}

function monthLabel(monthKey: string): string {
  const [year, month] = monthKey.split("-").map(Number);
  return new Date(year, month - 1, 1).toLocaleDateString(undefined, {
    month: "short",
  });
}

function formatShortMinutes(ms: number): string {
  const totalMinutes = Math.round(ms / 60_000);
  return totalMinutes >= 60
    ? `${Math.floor(totalMinutes / 60)}h`
    : `${totalMinutes}m`;
}

/** Buckets sessions by rounded duration in minutes (for the distribution chart). */
function durationDistribution(
  sessions: FocusSession[],
): Array<{ label: string; count: number }> {
  const byMinutes = new Map<number, number>();
  for (const session of sessions) {
    const minutes = Math.round(session.duration / 60_000);
    byMinutes.set(minutes, (byMinutes.get(minutes) ?? 0) + 1);
  }
  return [...byMinutes.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([minutes, count]) => ({
      label: `${minutes}m`,
      count,
    }));
}
