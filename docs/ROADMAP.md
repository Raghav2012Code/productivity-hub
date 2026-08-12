# Productivity Hub — Roadmap

Planning document only. It defines the development phases of this application; it is not an instruction to implement any phase. Phases may be reordered or merged as requirements change.

## Phase 0 — Foundation
- **Goal:** A clean, verified base the app can grow on without rework.
- **Major features:** App scaffolding (Next.js App Router, TypeScript strict, Tailwind v4), shadcn/ui primitives, Geist fonts, neutral design tokens, agent instruction manual (AGENTS.md).
- **Important technical considerations:** Path alias `@/*`; no `src/` dir; component/library decisions locked early (shadcn Base UI, Lucide) so later phases compose, not migrate.
- **Completion criteria:** `npm run lint`, `npm run typecheck`, `npm run build`, and dev server all pass; architecture documented in AGENTS.md.

## Phase 1 — Habit System
- **Goal:** Let students define habits and check them off day by day.
- **Major features:** Habit CRUD, daily check-off (today), weekly/monthly views, habit detail, streak calculation.
- **Important technical considerations:** Domain types live in `types/`; persistence behind a swappable interface in `lib/` so storage can change later; streak math stays pure and in `lib/`.
- **Completion criteria:** Habits can be created, edited, deleted and checked off; streaks computed correctly across gaps; data survives reloads via local-first storage.

## Phase 2 — Task System
- **Goal:** Lightweight task management alongside habits.
- **Major features:** Task CRUD, due dates, priorities, completion state, simple list/filter views.
- **Important technical considerations:** Keep task model minimal; share date/formatting utilities with habits; avoid duplicating list patterns already built for habits.
- **Completion criteria:** Tasks can be managed end to end and integrate with the local-first store without breaking habits.

## Phase 3 — Dashboard
- **Goal:** A daily landing page that summarizes what matters today.
- **Major features:** Today's habits, upcoming tasks, quick stats (streaks, completion), minimal navigation shell.
- **Important technical considerations:** Server components by default; wire client interactivity only where needed; load data through the persistence interface.
- **Completion criteria:** The dashboard shows accurate today-data from persisted state; navigation shell works across routes.

## Phase 4 — Focus/Pomodoro
- **Goal:** A focused work timer students can trust.
- **Major features:** Timer with configurable focus/break intervals, start/pause/reset, session tracking.
- **Important technical considerations:** Timer correctness matters (background tab throttling); record completed focus sessions as data for later analytics; no animation-library dependency.
- **Completion criteria:** Timer runs accurately in background tabs; sessions persist and appear on the dashboard.

## Phase 5 — Analytics
- **Goal:** Show progress over time so students see the payoff of consistency.
- **Major features:** Charts for habit completion and focus time, streak statistics, calendar/heatmap view.
- **Important technical considerations:** Introduce a chart library (Recharts) only here, when actually needed; derive all stats in `lib/` from persisted data; keep client bundle lean.
- **Completion criteria:** Charts render from real data; stats match hand-checked values; heatmap covers a year.

## Phase 6 — Settings and UX Polish
- **Goal:** Make the app personal and pleasant to use daily.
- **Major features:** Settings screen (units, defaults, appearance), light/dark mode, empty/error/loading states, responsive polish, accessibility pass.
- **Important technical considerations:** Appearance should leverage existing CSS variables; keep settings in local storage; no visual-noise patterns.
- **Completion criteria:** Settings persist and apply; app is responsive and keyboard-accessible; no dead-end UI states.

## Phase 7 — Local-first data improvements
- **Goal:** Make local data robust before any cloud work.
- **Major features:** Storage versioning/migrations, backup & restore (export/import), cross-tab sync (BroadcastChannel), data integrity checks.
- **Important technical considerations:** Persistence interface must stay behind `lib/`; migrations need a versioned schema; a corrupted store must never crash the app.
- **Completion criteria:** Old stored data migrates cleanly; exported data round-trips; edits sync across tabs.

## Phase 8 — Optional Supabase authentication and cloud sync
- **Goal:** Optional accounts and sync across devices.
- **Major features:** Email/password sign-in, optional cloud sync toggle, conflict resolution strategy.
- **Important technical considerations:** Keep the app usable fully offline; sync via the existing persistence interface rather than rewriting domain code; auth config lives in `.env` (never committed); handle merge conflicts explicitly.
- **Completion criteria:** Users can sign in, sync, and recover data; offline-first behavior preserved; existing local data merges safely.

## Phase 9 — PWA/mobile improvements
- **Goal:** Feel like a real app on phones.
- **Major features:** Installable PWA, offline caching of core routes, touch-optimized layouts, share targets if useful.
- **Important technical considerations:** Offline caching must respect the local-first data model; avoid pulling a heavy PWA framework; keep Lighthouse scores high.
- **Completion criteria:** Lighhouse audit acceptable; core app usable offline; clean install/update experience.

## Phase 10 — Production hardening
- **Goal:** Ship confidently.
- **Major features:** Error boundaries and robust error reporting, observability (RUM/analytics), performance budgeting, security review, release playbook.
- **Important technical considerations:** No third-party service is added before this phase is actually reached; any analytics added here must respect privacy (student data); CI gates on lint/typecheck/build.
- **Completion criteria:** Deployed app monitored, errors visible, budgets enforced in CI, deployable by any maintainer via documented playbook.