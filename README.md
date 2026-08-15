# Productivity Hub

A polished, student-focused productivity web app for tracking habits and tasks, staying consistent, and getting focused work done.

## What it is

Productivity Hub is a daily companion for students: habit tracking, task management, a daily dashboard, a unified calendar, progress statistics, and a daily productivity score — designed to feel calm, clean, and fast rather than gamified and noisy.

## What problem it solves

Students juggle habits, assignments, and study sessions across scattered tools. Productivity Hub brings the essential ones together in one quiet, local-first place: you know what to do today, what you've been consistent at, and how productive your day was.

## Features

- **Habits** — create, edit, archive, and restore habits; binary and numerical targets; weekly/monthly history views; streaks with grace days.
- **Tasks** — create, edit, complete, reopen, and archive tasks; priorities; due dates; recurring tasks (daily, weekly, monthly).
- **Today** — a focused view of what's on your plate: overdue, due today, available recurring tasks, and completed today.
- **Calendar** — a unified monthly calendar combining habit completion and task due dates, with per-day detail.
- **Statistics** — per-habit completion rates, streaks, and weekly/monthly metrics, plus aggregate insights.
- **Productivity score** — a daily 0–100 score from habit and task contributions, with a seven-day history.
- **Focus** — a Pomodoro timer with focus sessions and short/long breaks; the active session survives page reloads, completed sessions build a filterable history, and focus analytics reveal your focus patterns.
- **Dashboard** — a landing page summarizing your habits and what's on your plate.
- **Theming** — light, dark, and system themes with local persistence.
- **Charts** — Recharts visualizations across Statistics, Productivity, and Focus analytics.
- **Reminders** — per-habit reminder notifications at a time you choose (foreground scheduler using the browser Notification API).
- **Import/export** — versioned, validated JSON backups with a safe replace-mode import.
- **PWA** — installable, offline-capable; your data works without a connection.
- **Local-first storage** — all data lives in IndexedDB on your device; no account or network required.

## Technology stack

- **Next.js 16** — App Router, Turbopack (no `src/` dir; `app/` at repo root)
- **React 19** + **TypeScript** (strict)
- **Tailwind CSS v4** — CSS-first config, no `tailwind.config.*`
- **shadcn/ui** — `base-nova` style on Base UI primitives
- **Recharts** — charts (shadcn chart primitives); **date-fns** — dates; **Sonner** — toasts
- **Lucide** — icons
- **Geist** — typography via `next/font/google`
- **PWA** — native manifest route + static service worker (no `next-pwa`)
- **npm** — package manager; deploy target: Vercel

## Local development setup

Requirements: Node.js (LTS). npm is bundled.

```bash
npm install        # install dependencies
npm run dev        # start the dev server at http://localhost:3000
```

Useful commands:

```bash
npm run lint       # ESLint
npm run typecheck  # TypeScript (tsc --noEmit)
npm run build      # production build
npm run verify:persistence  # smoke-test the IndexedDB persistence layer
```

## Project structure

```
app/              # Next.js App Router routes and page files
components/       # reusable React components
  ui/             # shadcn/ui primitives only
lib/              # utilities, business logic, persistence, infrastructure
hooks/            # reusable React hooks
types/            # shared TypeScript domain types
docs/             # project documentation (see ROADMAP.md)
public/           # static assets
```

Imports use the `@/*` alias mapped to the repo root (e.g. `@/components/ui/button`).

## Development workflow

- Keep commits small and focused; one logical change per commit (`chore:`, `feat:` prefix style).
- Prefer server components; add `"use client"` only where interactivity is needed.
- Keep domain logic in `lib/`, UI in `components/`, page files thin.
- Before any feature work, review [AGENTS.md](AGENTS.md) — the project conventions and change checklist.
- Verify with `npm run lint`, `npm run typecheck`, and `npm run build` before finishing a task.

## Roadmap

See [docs/ROADMAP.md](docs/ROADMAP.md) for the phased plan.
