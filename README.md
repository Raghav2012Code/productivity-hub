# Productivity Hub

A polished, student-focused productivity web app for tracking habits and tasks, staying consistent, and getting focused work done.

## What it is

Productivity Hub is a daily companion for students: habit tracking, task management, a daily dashboard, focus/Pomodoro timer, and progress analytics — designed to feel calm, clean, and fast rather than gamified and noisy.

## What problem it solves

Students juggle habits, assignments, and study sessions across scattered tools. Productivity Hub brings the essential ones together in one quiet, local-first place: you know what to do today, what you've been consistent at, and where your focus time goes.

## Current development status

**Phase 0 — Foundation.** The project is scaffolded but has **no user-facing features yet**:

- Next.js 16 (App Router, Turbopack), TypeScript strict, Tailwind CSS v4
- shadcn/ui primitives installed (`components/ui/`) and design tokens in place
- Verified pipeline: `lint`, `typecheck`, `build`, dev server all green

No habits, tasks, dashboard, timer, or analytics exist yet. See [docs/ROADMAP.md](docs/ROADMAP.md) for the planned phases.

## Planned features

- Habit tracking with daily check-off and streaks
- Task management with due dates and priorities
- Daily dashboard summarizing today at a glance
- Focus/Pomodoro timer with session tracking
- Productivity analytics and a calendar/heatmap
- Settings, appearance, and UX polish
- Local-first persistence, with optional cloud sync/auth much later

## Technology stack

- **Next.js 16** — App Router, Turbopack (no `src/` dir; `app/` at repo root)
- **React 19** + **TypeScript** (strict)
- **Tailwind CSS v4** — CSS-first config, no `tailwind.config.*`
- **shadcn/ui** — `base-nova` style on Base UI primitives
- **Lucide** — icons
- **Geist** — typography via `next/font/google`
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
- Before any feature work, review [AGENTS.md](AGENTS.md) — it is the persistent instruction manual for this codebase.
- Verify with `npm run lint`, `npm run typecheck`, and `npm run build` before finishing a task.

## How AI coding agents are used

This repository is maintained with the help of AI coding agents (e.g. OpenCode). [AGENTS.md](AGENTS.md) is the authoritative instruction manual for agents: project conventions, architecture rules, TypeScript/React/UI guidelines, and an AI-safety checklist. Agents are expected to read it (and the Next.js docs for version-specific APIs) before writing code, make the smallest reasonable change, and report verification results.

## Roadmap

See [docs/ROADMAP.md](docs/ROADMAP.md) for the phased plan from Foundation through production hardening. The roadmap is a planning document; only approved phases are implemented.