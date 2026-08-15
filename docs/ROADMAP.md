# Productivity Hub — Roadmap

Status document for the current state of the application. It reflects what is implemented today and what is deliberately out of scope; it is not a wishlist of future features.

## Implemented

### Habits
- Habit CRUD (create, edit, archive, restore, delete), binary and numerical targets
- Daily check-off and completion recording
- Weekly/monthly history views
- Streak engine with grace days (0 or 1)

### Tasks
- Task CRUD (create, edit, complete, reopen, archive, delete), priorities, due dates
- Recurring tasks (daily, weekly, monthly) as single source records with window-aware availability
- Today view: overdue, due today, available recurring, completed today

### Overview
- Unified monthly calendar combining habits and tasks, with per-day detail
- Statistics: per-habit completion rates, streaks, weekly/monthly metrics, aggregates, best habit
- Daily productivity score (0–100) with a seven-day history
- Analytics dashboard: activity heatmap, habit/task distributions, rankings, weekly/monthly trends, rule-based insights
- Chart visualizations (Recharts) on Statistics, Productivity, and Focus analytics pages
- Dashboard landing page and application shell (sidebar + bottom nav)
- Theming: light, dark, and system, persisted locally

### Focus
- Pomodoro timer with focus (25 min), short break (5 min), and long break (15 min) modes
- Session lifecycle: idle, running, paused, completed
- Start, pause, resume, reset, and skip-break controls
- Automatic cycling: every fourth focus session is followed by a long break
- Active session persisted in IndexedDB; reloads resume the timer from its anchor timestamps
- Focus-session history: completed sessions recorded as first-class entities
- History page with Today / This week / This month / All time filters
- Daily and weekly totals, completed-session count, and optional task association
- Focus analytics: focus-time metrics, activity heatmap, week/month trends, weekday/monthly distributions, focus streaks, and rule-based insights

### Platform
- Installable PWA: manifest route (`app/manifest.ts`), 192/512/maskable/apple-touch icons, static service worker with app-shell caching, offline-first navigation fallback, and cache-first runtime assets
- Native `Notification`-API reminders: per-habit `enabled` + local time, foreground scheduler (runs while the app is open), permission handling (granted/denied/unsupported), duplicate-prevention markers, service-worker notification click to focus/open the app
- Versioned import/export: validated (Zod) JSON envelope with version gating; replace-mode import with confirmation
- 404 page and theme-toggle dropdown fix

## Explicitly out of scope

The following are not being implemented in V1:

- Background/closed-app notification delivery (requires push infrastructure; no backend in V1)
- Sounds
- Authentication and cloud sync (optional, much later)
- Performance optimization, accessibility audit, deployment, and final UI polish (planned later phases)
