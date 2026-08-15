# Productivity Hub — Project State

Authoritative status document for AI sessions and contributors. Reflects the current implementation at HEAD; derived from code, not from roadmap ambitions.

## Project overview

A polished, student-focused productivity web app: habit tracking, task management, a daily dashboard, a unified calendar, statistics, a daily productivity score, an analytics dashboard, and a Pomodoro focus timer. V1 is local-first (IndexedDB on-device); cloud sync and auth are deliberately deferred.

## Repository architecture

```
app/              # Next.js App Router routes (thin page files)
components/       # reusable React components, organized by domain
components/ui/    # shadcn/ui primitives only
hooks/            # reusable React hooks (data loading, timer)
lib/              # pure domain logic + persistence infrastructure
lib/db/           # IndexedDB stores (habits, tasks, pomodoro)
types/            # shared TypeScript domain models
scripts/          # verification scripts (tsx + fake-indexeddb)
docs/             # ROADMAP.md, PROJECT_STATE.md
public/           # static assets
```

- **Stack:** Next.js 16 (App Router, Turbopack), React 19, TypeScript strict, Tailwind CSS v4, shadcn/ui (`base-nova`, Base UI), Lucide icons, Geist font, npm, Vercel.
- **Alias:** `@/*` maps to the repo root.
- **Pages are thin:** business logic lives in `lib/`, presentation in `components/`, route files only compose them.

## Feature matrix (commit-verified)

| Feature | Commit(s) | Module(s) |
| --- | --- | --- |
| Foundation/scaffold (Next.js, shadcn, scripts) | `6856a03` → `374707c` | — |
| Habit domain model + IndexedDB | `530d382`, `e04f315` | `types/habit.ts`, `lib/db/` |
| Habit CRUD + validation | `5148dab`, `0371a6a`, `18ae89d`, `427f7b4` | `lib/habits.ts` |
| Habit scheduling + streaks + grace days | `35a0355`, `8074dde`, `fb1764c`, `3c7b831` | `lib/schedule.ts`, `lib/streaks.ts` |
| Habit dashboard + shell | `40a9afc` | `components/dashboard/`, `components/layout/` |
| Task domain + CRUD + list UI | `29cc458`, `996719a` | `types/task.ts`, `lib/tasks.ts` |
| Recurring tasks + Today view | `f24d010` | `lib/tasks.ts`, `components/today/` |
| Unified calendar | `7a81223` | `lib/calendar.ts`, `components/calendar/` |
| Statistics + theming | `7a397df`, `2fe435c` | `lib/statistics.ts`, `lib/theme.tsx` |
| Daily productivity score | `61ea10c` | `lib/productivity.ts` |
| Weekly insights | `eed9f49`, `2bebe63`, `57c4a94`, `fb24245` | `lib/insights.ts` |
| Analytics dashboard | `db7d21d` | `lib/analytics.ts`, `components/productivity/` |
| Pomodoro timer | `6ede256` | `lib/pomodoro.ts`, `hooks/use-pomodoro.ts`, `components/pomodoro/` |
| Focus sessions | `4d1a152` | `lib/focus.ts`, `lib/db/focus.ts`, `components/pomodoro/focus-history-view.tsx` |
| Focus analytics | `8a87466` | `lib/focus-analytics.ts`, `components/focus/analytics/` |
| Chart visualizations | `21ca39d` | `components/ui/chart.tsx`, `components/charts/` |
| date-fns + lucide-react + sonner | `02d4db6` | `lib/dates.ts`, `components/layout/toaster.tsx` |
| PWA (offline support) | `3e41b59` | `app/manifest.ts`, `public/sw.js`, `public/icon-*.png` |
| Theme dropdown fix + 404 | `a59b27f` | `components/layout/theme-toggle*.tsx`, `app/not-found.tsx` |
| Versioned import/export | `793c5a3` | `lib/data-transfer.ts`, `lib/db/transfer.ts`, `components/layout/data-transfer.tsx` |
| Habit reminder notifications | `7b38299` | `lib/notifications.ts`, `components/layout/notification-settings.tsx`, `app/settings/` |

## Routes

| Route | Page | Client component |
| --- | --- | --- |
| `/` | Dashboard | `DashboardView` |
| `/today` | Today (overdue / due today / recurring / completed) | `TodayView` |
| `/habits` | Habits list | `HabitsListView` |
| `/habits/new` | Create habit | `HabitForm` |
| `/habits/[id]` | Habit detail + history | `CompletionCard`, `HistoryView` |
| `/habits/[id]/edit` | Edit habit | `HabitForm` |
| `/tasks` | Tasks list | `TasksListView` |
| `/focus` | Pomodoro timer | `PomodoroView` |
| `/focus/history` | Focus-session history | `FocusHistoryView` |
| `/focus/analytics` | Focus analytics | `FocusAnalyticsView` |
| `/calendar` | Unified calendar | `CalendarView` |
| `/statistics` | Habit statistics | `StatisticsView` |
| `/productivity` | Analytics dashboard | `ProductivityView` |
| `/settings` | Notification/reminder settings | `NotificationSettings` |
| (404) | Not found | `app/not-found.tsx` |

## Domain modules

- **`lib/habits.ts`** — habit repository + validation + lifecycle (create/update/archive/restore/delete/completions). Depends on `lib/db/habits.ts`.
- **`lib/schedule.ts`** — pure scheduling: `isHabitRelevantOnDate`, `isHabitScheduledForDate`, `getWeekCompletionCount`.
- **`lib/streaks.ts`** — pure streak engine with grace days (0/1) for daily, weekday, and times-per-week habits; `isHabitSuccessfulOnDate`.
- **`lib/statistics.ts`** — per-habit and aggregate statistics: completion rates, streaks, weekly/monthly successes, `getHabitPerformanceStats` ranking.
- **`lib/tasks.ts`** — task repository + validation + lifecycle + recurrence windows + Today grouping (`getTodaysTasks`, `resetRecurringTaskIfNeeded`).
- **`lib/calendar.ts`** — Monday-start month grid combining habit and task cells.
- **`lib/productivity.ts`** — daily 0–100 score (habits 50 / tasks 50), weekly history, `hasProductivityData`.
- **`lib/insights.ts`** — weekly window aggregates, best/lowest day, per-habit weekly consistency, priority distribution, week-over-week trends.
- **`lib/analytics.ts`** — analytics dashboard aggregate: activity heatmap, habit/task distributions, rankings, weekly + monthly trends, rule-based insights.
- **`lib/pomodoro.ts`** — pure timer engine: modes, state machine (idle/running/paused/completed), start/pause/resume/reset/skip, cycle (4 focus → long break), derived elapsed/remaining/progress.
- **`lib/focus.ts`** — focus-session history domain: `createFocusSession`, period filtering (today/week/month/all), daily/weekly totals, duration/time formatters.
- **`lib/focus-analytics.ts`** — pure focus metrics: totals, averages, longest session, heatmap, week/month trends, weekday/monthly distributions, focus streaks, peak hour, rule-based insights.
- **`lib/notifications.ts`** — notification/reminder domain: permission states, foreground scheduler (30s tick while the app is open), due-reminder calculation, persisted fired-occurrence markers (`habitId:date:time`), service-worker-routed display.
- **`lib/data-transfer.ts`** — versioned import/export envelope (`app`/`version`/`exportedAt`/`data`), Zod validation of untrusted input, version gating.
- **`lib/db/transfer.ts`** — `readAllData` (full dataset + theme) and `replaceAllData` (atomic multi-store replace for import).
- **`lib/theme.tsx` + `lib/theme-utils.ts`** — light/dark/system theming with FOUC guard.
- **`lib/dates.ts`** — local-date helpers built on `date-fns` (Monday-start weeks, `YYYY-MM-DD` keys; local semantics preserved, UTC deliberately avoided).

## Persistence schema

IndexedDB (`DB_VERSION = 4`, `lib/db/client.ts`):

| Store | Key | Shape |
| --- | --- | --- |
| `habits` | `id` (uuid) | `Habit` — completions nested, optional `reminder` (`{ enabled, time }`) |
| `tasks` | `id` (uuid) | `Task` — due date, recurrence tagged union |
| `pomodoro` | `"active"` (fixed) | `PomodoroSession` — mode, status, duration, anchors; no derived fields |
| `focusSessions` | `id` (uuid) | `FocusSession` — append-only history; separate from timer state |

Only source state is persisted. Derived values (streaks, scores, remaining timer time, progress) are computed on demand and never stored. Domain modules never touch IndexedDB directly — they go through the `lib/db/` repository functions.

localStorage keys (non-domain preferences): theme (`productivity-hub:theme`), reminders master switch + fired-occurrence markers (`lib/notifications.ts`), and import/export is fully covered by the versioned envelope.

## Design system

- **Feel:** calm, clean, neutral; minimal gradients, no glassmorphism, no visual noise.
- **Tokens:** Tailwind v4 CSS-first config in `app/globals.css`; semantic utilities (`bg-muted`, `text-muted-foreground`, `bg-primary`, `text-destructive`) used throughout, with `dark:` variants for dark mode.
- **Components:** shadcn/ui primitives in `components/ui/` (Button, Card, Dialog, etc.), extended via `className`/variants. `cn()` from `@/lib/utils` for composition.
- **Icons:** Lucide only. **Fonts:** Geist via `next/font/google`.
- **Layout:** persistent sidebar ≥ `lg`; fixed bottom nav below `lg` (curated subset: Dashboard, Today, Habits, Calendar, Statistics + theme toggle). Focus, Tasks, and Productivity are desktop-sidebar-only.
- **Cards:** `rounded-2xl` with `size="sm"`; page content capped at `max-w-2xl`.

## Testing commands

```bash
npm run lint              # ESLint
npm run typecheck         # tsc --noEmit
npm run build             # next build
npm run verify:persistence  # tsx + fake-indexeddb smoke tests (all domain + persistence)
```

No test framework is installed by design; `verify:persistence` is the regression suite. It covers habits, tasks, scheduling, streaks, grace days, statistics, calendar, productivity score, weekly insights, analytics, the pomodoro engine + reload persistence, focus sessions, import/export, and notification scheduling + duplicate prevention.

## Current position

- **Completed phases:** foundation → habits (CRUD/scheduling/streaks/grace/history/dashboard) → tasks + Today + recurring → overview (calendar/statistics/theme/productivity score) → weekly insights → analytics dashboard → Pomodoro timer → focus-session history → focus analytics → charts → library integration (date-fns/lucide/sonner) → PWA → import/export → habit reminder notifications.
- **Current phase:** Phase 5.4 (Notifications) — implemented. V1 feature set is complete per the roadmap; remaining phases (performance, accessibility, deployment, polish) are out of scope.

## Known limitations

- **Reminders are foreground-only.** The scheduler runs while the app/PWA is open; closed-app background delivery requires push infrastructure and is not faked (no backend in V1).
- Notifications depend on the browser Notification API: permission state is per-origin, unsupported browsers show a clear message, and OS-level display varies by platform.
- Focus-session history records only completed focus sessions; abandoned/partial focus sessions are not recorded (only breaks can record `completed: false` via the model).
- The timer's `startedAt` is the session creation time; recorded `startTime` is reconstructed from the planned duration so `duration = end − start`.
- Analytics insights are rule-based only (no AI, by design).
- No authentication, cloud sync, or multi-device support (V1 is local-first).
- The `verify:persistence` script's earlier "same-day recurring" check was made date-independent; it previously flaked on non-08-14 runs.
