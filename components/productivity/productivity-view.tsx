"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { format } from "date-fns";
import type { Habit, Task } from "@/types";
import { todayLocalDate } from "@/lib/dates";
import { getAllHabits } from "@/lib/db/habits";
import { getAllTasks } from "@/lib/db/tasks";
import {
  getDailyProductivityScore,
  getHabitProductivityContribution,
  getTaskProductivityContribution,
  hasProductivityData,
} from "@/lib/productivity";
import { getWeeklyInsights } from "@/lib/insights";
import { getAnalyticsDashboard, type PeriodTrend } from "@/lib/analytics";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { ChartBar } from "@/components/charts/chart-bar";
import { ChartLine } from "@/components/charts/chart-line";
import { Heatmap } from "@/components/productivity/heatmap";
import { RankingList } from "@/components/productivity/ranking-list";
import { DistributionList } from "@/components/productivity/distribution";
import { TrendComparison } from "@/components/productivity/trend-comparison";
import { InsightList } from "@/components/productivity/insight-list";
import { ArrowDownRight, ArrowUpRight, Minus, Plus } from "lucide-react";
import { cn } from "@/lib/utils";

type LoadState = "loading" | "ready";

export function ProductivityView() {
  const [habits, setHabits] = useState<Habit[]>([]);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [state, setState] = useState<LoadState>("loading");
  const [analyticsState, setAnalyticsState] = useState<LoadState>("loading");
  const [insights, setInsights] = useState<ReturnType<typeof getWeeklyInsights> | undefined>();
  const [analytics, setAnalytics] = useState<ReturnType<typeof getAnalyticsDashboard> | undefined>();
  const today = todayLocalDate();

  useEffect(() => {
    let cancelled = false;
    Promise.all([getAllHabits(), getAllTasks()])
      .then(([habitData, taskData]) => {
        if (cancelled) return;
        setHabits(habitData);
        setTasks(taskData);
        setState("ready");
      })
      .catch(() => {
        if (!cancelled) setState("ready");
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // The analytics dashboard and weekly insights are the expensive derived
  // payloads on this page. Compute them after the first paint (once data has
  // loaded) so a large history doesn't block the initial render.
  useEffect(() => {
    if (state !== "ready") return;
    let cancelled = false;
    // Defer to a macrotask so the data-loaded frame paints first.
    const id = window.setTimeout(() => {
      if (cancelled) return;
      setInsights(getWeeklyInsights(habits, tasks, today));
      setAnalytics(getAnalyticsDashboard(habits, tasks, today));
      setAnalyticsState("ready");
    }, 0);
    return () => {
      cancelled = true;
      window.clearTimeout(id);
    };
  }, [state, habits, tasks, today]);

  if (state === "loading") {
    return <p className="text-sm text-muted-foreground">Loading productivity…</p>;
  }

  if (!hasProductivityData(habits, tasks)) {
    return (
      <div className="grid gap-6">
        <header className="grid gap-1">
          <h1 className="font-heading text-2xl font-medium tracking-tight">
            Productivity
          </h1>
          <p className="text-sm text-muted-foreground">
            A daily score built from your habits and tasks.
          </p>
        </header>
        <Card className="rounded-2xl border-dashed">
          <CardContent className="grid gap-3 p-8 text-center">
            <p className="text-sm font-medium">No data yet</p>
            <p className="text-sm text-muted-foreground">
              Create a habit or a task to start tracking your productivity
              score.
            </p>
            <div className="flex flex-wrap justify-center gap-2">
              <Button
                variant="outline"
                size="sm"
                nativeButton={false}
                render={<Link href="/habits/new" />}
              >
                <Plus className="size-4" />
                New habit
              </Button>
              <Button
                variant="outline"
                size="sm"
                nativeButton={false}
                render={<Link href="/tasks" />}
              >
                <Plus className="size-4" />
                New task
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (analyticsState === "loading" || !insights || !analytics) {
    return <p className="text-sm text-muted-foreground">Loading productivity…</p>;
  }

  const daily = getDailyProductivityScore(habits, tasks, today);
  const habit = getHabitProductivityContribution(habits, today);
  const task = getTaskProductivityContribution(tasks, today);

  const activeHabits = habits.filter((h) => h.status === "active").length;
  const activeTasks = tasks.filter(
    (t) => t.status !== "archived" && t.status !== "completed",
  ).length;

  return (
    <div className="grid gap-6">
      <header className="grid gap-1">
        <h1 className="font-heading text-2xl font-medium tracking-tight">
          Productivity
        </h1>
        <p className="text-sm text-muted-foreground">
          A daily score built from your habits and tasks.
        </p>
      </header>

      {/* Section 1 — Overview */}
      <section aria-label="Overview" className="grid gap-3">
        <h2 className="text-sm font-medium text-muted-foreground">Overview</h2>
        <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-5">
          <Card size="sm" className="rounded-2xl">
            <CardContent className="grid gap-1 py-4">
              <p className="text-4xl font-medium tabular-nums">{daily.score}</p>
              <p className="text-xs text-muted-foreground">
                Today&apos;s score
              </p>
            </CardContent>
          </Card>
          <Card size="sm" className="rounded-2xl">
            <CardContent className="grid gap-2 py-4">
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-medium">Weekly average</span>
                <TrendChip trend={analytics.weeklyTrends.score} />
              </div>
              <p className="text-2xl font-medium tabular-nums">
                {insights.averageScore}
              </p>
              <p className="text-xs text-muted-foreground">
                {insights.mostProductiveDay
                  ? `Best: ${shortDayLabel(insights.mostProductiveDay.date)} (${insights.mostProductiveDay.score})`
                  : "No scored days yet"}
              </p>
            </CardContent>
          </Card>
          <Card size="sm" className="rounded-2xl">
            <CardContent className="grid gap-1 py-4">
              <p className="text-2xl font-medium tabular-nums">{activeHabits}</p>
              <p className="text-xs text-muted-foreground">Active habits</p>
            </CardContent>
          </Card>
          <Card size="sm" className="rounded-2xl">
            <CardContent className="grid gap-1 py-4">
              <p className="text-2xl font-medium tabular-nums">{activeTasks}</p>
              <p className="text-xs text-muted-foreground">Active tasks</p>
            </CardContent>
          </Card>
          <Card size="sm" className="rounded-2xl">
            <CardContent className="grid gap-1 py-4">
              <p className="text-2xl font-medium tabular-nums">
                {insights.bestStreak}
              </p>
              <p className="text-xs text-muted-foreground">
                Longest active streak
              </p>
            </CardContent>
          </Card>
        </div>
        <Card size="sm" className="rounded-2xl">
          <CardContent className="grid gap-2 py-4">
            <div className="flex items-baseline justify-between gap-2">
              <span className="text-sm font-medium">Habits</span>
              <span className="text-lg font-medium tabular-nums">
                {habit.score} / 50
              </span>
            </div>
            <div className="flex items-baseline justify-between gap-2">
              <span className="text-sm font-medium">Tasks</span>
              <span className="text-lg font-medium tabular-nums">
                {task.score} / 50
              </span>
            </div>
            <p className="text-xs text-muted-foreground">
              {habit.scheduled.length} scheduled · {habit.completed.length}{" "}
              completed · {task.completed.length} tasks done
            </p>
          </CardContent>
        </Card>
      </section>

      {/* Section 2 — Habit analytics */}
      <section aria-label="Habit analytics" className="grid gap-3">
        <h2 className="text-sm font-medium text-muted-foreground">
          Habit analytics
        </h2>
        {habits.length === 0 ? (
          <Card className="rounded-2xl border-dashed">
            <CardContent className="grid gap-1 p-6 text-center">
              <p className="text-sm font-medium">No habits yet</p>
              <p className="text-xs text-muted-foreground">
                Create a habit to see completion analytics here.
              </p>
            </CardContent>
          </Card>
        ) : (
          <div className="grid gap-2.5 lg:grid-cols-3">
            <Card size="sm" className="rounded-2xl">
              <CardHeader className="gap-0.5">
                <CardTitle>Completion distribution</CardTitle>
              </CardHeader>
              <CardContent>
                <DistributionList
                  rows={[
                    { key: "high", label: "High (≥80%)", value: analytics.habitDistribution.high, total: habits.length, barClassName: "bg-emerald-500/70" },
                    { key: "medium", label: "Medium (50–79%)", value: analytics.habitDistribution.medium, total: habits.length, barClassName: "bg-amber-500/70" },
                    { key: "low", label: "Low (<50%)", value: analytics.habitDistribution.low, total: habits.length, barClassName: "bg-rose-500/70" },
                    { key: "none", label: "No data yet", value: analytics.habitDistribution.none, total: habits.length, barClassName: "bg-muted" },
                  ]}
                />
              </CardContent>
            </Card>

            <Card size="sm" className="rounded-2xl">
              <CardHeader className="gap-0.5">
                <CardTitle>Top performers</CardTitle>
                <p className="text-xs text-muted-foreground">
                  By completion rate
                </p>
              </CardHeader>
              <CardContent>
                <RankingList
                  entries={analytics.topHabits}
                  formatValue={(entry) =>
                    entry.completionRate === null
                      ? "—"
                      : `${entry.completionRate}%`
                  }
                  empty="No habits with a completion rate yet."
                />
              </CardContent>
            </Card>

            <div className="grid gap-2.5">
              <Card size="sm" className="rounded-2xl">
                <CardHeader className="gap-0.5">
                  <CardTitle>Weakest habits</CardTitle>
                  <p className="text-xs text-muted-foreground">
                    Lowest completion rate
                  </p>
                </CardHeader>
                <CardContent>
                  <RankingList
                    entries={analytics.weakestHabits}
                    formatValue={(entry) =>
                      entry.completionRate === null
                        ? "—"
                        : `${entry.completionRate}%`
                    }
                    empty="No habits with a completion rate yet."
                  />
                </CardContent>
              </Card>

              <Card size="sm" className="rounded-2xl">
                <CardHeader className="gap-0.5">
                  <CardTitle>Streak leaderboard</CardTitle>
                </CardHeader>
                <CardContent>
                  <RankingList
                    entries={analytics.streakLeaderboard}
                    formatValue={(entry) => `${entry.currentStreak}`}
                    empty="No active streaks yet."
                  />
                </CardContent>
              </Card>
            </div>
          </div>
        )}
      </section>

      {/* Section 3 — Task analytics */}
      <section aria-label="Task analytics" className="grid gap-3">
        <h2 className="text-sm font-medium text-muted-foreground">
          Task analytics
        </h2>
        <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
          <Card size="sm" className="rounded-2xl">
            <CardContent className="grid gap-1 py-4">
              <p className="text-2xl font-medium tabular-nums">
                {insights.completedTasks.length}
              </p>
              <p className="text-xs text-muted-foreground">
                Completed this week
              </p>
            </CardContent>
          </Card>
          <Card size="sm" className="rounded-2xl">
            <CardContent className="grid gap-1 py-4">
              <p className="text-2xl font-medium tabular-nums">
                {insights.overdueTasks.length}
              </p>
              <p className="text-xs text-muted-foreground">Overdue</p>
            </CardContent>
          </Card>
          <Card size="sm" className="rounded-2xl">
            <CardContent className="grid gap-1 py-4">
              <p className="text-2xl font-medium tabular-nums">
                {insights.completedRecurringTasks.length}
              </p>
              <p className="text-xs text-muted-foreground">
                Recurring completed
              </p>
            </CardContent>
          </Card>
          <Card size="sm" className="rounded-2xl">
            <CardContent className="grid gap-1 py-4">
              <p className="text-2xl font-medium tabular-nums">
                {Object.values(analytics.priorityDistribution).reduce(
                  (sum, count) => sum + count,
                  0,
                )}
              </p>
              <p className="text-xs text-muted-foreground">Open tasks</p>
            </CardContent>
          </Card>
        </div>
        <div className="grid gap-2.5 sm:grid-cols-2">
          <Card size="sm" className="rounded-2xl">
            <CardHeader className="gap-0.5">
              <CardTitle>Priority distribution</CardTitle>
            </CardHeader>
            <CardContent>
              <DistributionList
                rows={[
                  { key: "high", label: "High", value: analytics.priorityDistribution.high, total: Object.values(analytics.priorityDistribution).reduce((s, c) => s + c, 0), barClassName: "bg-rose-500/70" },
                  { key: "medium", label: "Medium", value: analytics.priorityDistribution.medium, total: Object.values(analytics.priorityDistribution).reduce((s, c) => s + c, 0), barClassName: "bg-amber-500/70" },
                  { key: "low", label: "Low", value: analytics.priorityDistribution.low, total: Object.values(analytics.priorityDistribution).reduce((s, c) => s + c, 0), barClassName: "bg-sky-500/70" },
                ]}
              />
            </CardContent>
          </Card>
          <Card size="sm" className="rounded-2xl">
            <CardHeader className="gap-0.5">
              <CardTitle>Completion by status</CardTitle>
            </CardHeader>
            <CardContent>
              <DistributionList
                rows={[
                  { key: "todo", label: "To do", value: analytics.statusDistribution.todo, total: Object.values(analytics.statusDistribution).reduce((s, c) => s + c, 0), barClassName: "bg-muted" },
                  { key: "inProgress", label: "In progress", value: analytics.statusDistribution.inProgress, total: Object.values(analytics.statusDistribution).reduce((s, c) => s + c, 0), barClassName: "bg-amber-500/70" },
                  { key: "completed", label: "Completed", value: analytics.statusDistribution.completed, total: Object.values(analytics.statusDistribution).reduce((s, c) => s + c, 0), barClassName: "bg-emerald-500/70" },
                ]}
              />
            </CardContent>
          </Card>
        </div>
      </section>

      {/* Section 4 — Activity */}
      <section aria-label="Activity" className="grid gap-3">
        <h2 className="text-sm font-medium text-muted-foreground">Activity</h2>
        {!analytics.hasHistoricalData ? (
          <Card className="rounded-2xl border-dashed">
            <CardContent className="grid gap-1 p-6 text-center">
              <p className="text-sm font-medium">No activity yet</p>
              <p className="text-xs text-muted-foreground">
                Complete habits and tasks to see your activity heatmap and
                weekly chart here.
              </p>
            </CardContent>
          </Card>
        ) : (
          <div className="grid gap-2.5 lg:grid-cols-2">
            <Card size="sm" className="rounded-2xl">
              <CardHeader className="gap-0.5">
                <CardTitle>Activity heatmap</CardTitle>
                <p className="text-xs text-muted-foreground">
                  Habit and task completions over the last 12 weeks.
                </p>
              </CardHeader>
              <CardContent>
                <Heatmap heatmap={analytics.heatmap} max={analytics.heatmapMax} />
              </CardContent>
            </Card>

            <div className="grid gap-2.5">
              <Card size="sm" className="rounded-2xl">
                <CardHeader className="gap-0.5">
                  <CardTitle>7-day score</CardTitle>
                  <p className="text-xs text-muted-foreground">
                    Daily productivity score, oldest to newest.
                  </p>
                </CardHeader>
                <CardContent>
                  <ChartLine
                    data={insights.history.map((day) => ({
                      label: shortDayLabel(day.date),
                      value: day.score,
                    }))}
                    config={{
                      value: { label: "Score", color: "var(--primary)" },
                    }}
                    formatValue={(value) => `${value}`}
                    className="h-40"
                  />
                </CardContent>
              </Card>
              <div className="grid gap-2.5 sm:grid-cols-2">
                <Card size="sm" className="rounded-2xl">
                  <CardContent className="grid gap-1 py-4">
                    <p className="text-2xl font-medium tabular-nums">
                      {insights.habits.reduce(
                        (sum, habitInsight) =>
                          sum + habitInsight.weeklyCompletions,
                        0,
                      )}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      Habit completions this week
                    </p>
                  </CardContent>
                </Card>
                <Card size="sm" className="rounded-2xl">
                  <CardContent className="grid gap-1 py-4">
                    <p className="text-2xl font-medium tabular-nums">
                      {insights.completedTasks.length}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      Tasks completed this week
                    </p>
                  </CardContent>
                </Card>
              </div>
            </div>
          </div>
        )}
      </section>

      {/* Section 5 — Productivity charts */}
      <section aria-label="Productivity charts" className="grid gap-3">
        <h2 className="text-sm font-medium text-muted-foreground">
          Productivity charts
        </h2>
        <div className="grid gap-2.5 sm:grid-cols-2">
          <Card size="sm" className="rounded-2xl">
            <CardHeader className="gap-0.5">
              <CardTitle>Weekly comparison</CardTitle>
              <p className="text-xs text-muted-foreground">
                This week vs last week.
              </p>
            </CardHeader>
            <CardContent>
              <ChartBar
                data={[
                  { label: "Score", value: analytics.weeklyTrends.score.current, value2: analytics.weeklyTrends.score.previous ?? 0 },
                  { label: "Habits", value: analytics.weeklyTrends.habitsCompleted.current, value2: analytics.weeklyTrends.habitsCompleted.previous ?? 0 },
                  { label: "Tasks", value: analytics.weeklyTrends.tasksCompleted.current, value2: analytics.weeklyTrends.tasksCompleted.previous ?? 0 },
                  { label: "Overdue", value: analytics.weeklyTrends.overdue.current, value2: analytics.weeklyTrends.overdue.previous ?? 0 },
                ]}
                config={{
                  value: { label: "This week", color: "var(--primary)" },
                  value2: { label: "Last week", color: "var(--secondary)" },
                }}
                valueKey="value"
                value2Key="value2"
                className="h-48"
              />
            </CardContent>
          </Card>

          <Card size="sm" className="rounded-2xl">
            <CardHeader className="gap-0.5">
              <CardTitle>Monthly comparison</CardTitle>
              <p className="text-xs text-muted-foreground">
                This month vs last month.
              </p>
            </CardHeader>
            <CardContent>
              <ChartBar
                data={[
                  { label: "Score", value: analytics.monthlyTrends.score.current, value2: analytics.monthlyTrends.score.previous ?? 0 },
                  { label: "Habits", value: analytics.monthlyTrends.habitsCompleted.current, value2: analytics.monthlyTrends.habitsCompleted.previous ?? 0 },
                  { label: "Tasks", value: analytics.monthlyTrends.tasksCompleted.current, value2: analytics.monthlyTrends.tasksCompleted.previous ?? 0 },
                  { label: "Overdue", value: analytics.monthlyTrends.overdue.current, value2: analytics.monthlyTrends.overdue.previous ?? 0 },
                ]}
                config={{
                  value: { label: "This month", color: "var(--primary)" },
                  value2: { label: "Last month", color: "var(--secondary)" },
                }}
                valueKey="value"
                value2Key="value2"
                className="h-48"
              />
            </CardContent>
          </Card>

          <Card size="sm" className="rounded-2xl">
            <CardHeader className="gap-0.5">
              <CardTitle>Score history</CardTitle>
              <p className="text-xs text-muted-foreground">
                Daily productivity score over the last 7 days.
              </p>
            </CardHeader>
            <CardContent>
              <ChartLine
                data={insights.history.map((day) => ({
                  label: shortDayLabel(day.date),
                  value: day.score,
                }))}
                config={{
                  value: { label: "Score", color: "var(--primary)" },
                }}
                formatValue={(value) => `${value}`}
                className="h-40"
              />
            </CardContent>
          </Card>
        </div>
      </section>

      {/* Section 6 — Trend analysis */}
      <section aria-label="Trend analysis" className="grid gap-3">
        <h2 className="text-sm font-medium text-muted-foreground">
          Trend analysis
        </h2>
        <p className="text-xs text-muted-foreground">
          This week vs last week, and this month vs last month.
        </p>
        <div className="grid gap-2.5 sm:grid-cols-2">
          <Card size="sm" className="rounded-2xl">
            <CardContent className="py-4">
              <TrendComparison
                label="Productivity score"
                weekly={analytics.weeklyTrends.score}
                monthly={analytics.monthlyTrends.score}
              />
            </CardContent>
          </Card>
          <Card size="sm" className="rounded-2xl">
            <CardContent className="py-4">
              <TrendComparison
                label="Habits completed"
                weekly={analytics.weeklyTrends.habitsCompleted}
                monthly={analytics.monthlyTrends.habitsCompleted}
              />
            </CardContent>
          </Card>
          <Card size="sm" className="rounded-2xl">
            <CardContent className="py-4">
              <TrendComparison
                label="Tasks completed"
                weekly={analytics.weeklyTrends.tasksCompleted}
                monthly={analytics.monthlyTrends.tasksCompleted}
              />
            </CardContent>
          </Card>
          <Card size="sm" className="rounded-2xl">
            <CardContent className="py-4">
              <TrendComparison
                label="Overdue tasks"
                weekly={analytics.weeklyTrends.overdue}
                monthly={analytics.monthlyTrends.overdue}
              />
            </CardContent>
          </Card>
        </div>
      </section>

      {/* Section 6 — Insights */}
      <section aria-label="Insights" className="grid gap-3">
        <h2 className="text-sm font-medium text-muted-foreground">Insights</h2>
        <Card size="sm" className="rounded-2xl">
          <CardContent className="py-4">
            <InsightList insights={analytics.insights} />
          </CardContent>
        </Card>
      </section>
    </div>
  );
}

/** A compact direction chip for a period trend. */
function TrendChip({ trend }: { trend: PeriodTrend }) {
  const direction = trend.direction;
  const improving = direction === "improving";
  const declining = direction === "declining";
  return (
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
  );
}

function shortDayLabel(date: string): string {
  const [year, month, day] = date.split("-").map(Number);
  return format(new Date(year, month - 1, day), "EEE");
}
