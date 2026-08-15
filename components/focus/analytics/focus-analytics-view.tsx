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
import { FocusHeatmapView } from "@/components/focus/analytics/focus-heatmap";
import { FocusBarChart } from "@/components/focus/analytics/focus-bar-chart";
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
            <FocusBarChart
              bars={focusTimeBars.map(({ date, focusMs }) => ({
                label: dayLabel(date),
                value: focusMs,
                display: formatShortMinutes(focusMs),
              }))}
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
              <FocusBarChart
                bars={weekdayDistribution.map((entry) => ({
                  label: entry.weekday,
                  value: entry.focusMs,
                  display: formatShortMinutes(entry.focusMs),
                }))}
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
              <FocusBarChart
                bars={monthlyDistribution.map((entry) => ({
                  label: monthLabel(entry.monthKey),
                  value: entry.focusMs,
                  display: formatShortMinutes(entry.focusMs),
                }))}
              />
            </CardContent>
          </Card>
        </div>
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
