<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

# Productivity Hub — Agent Manual

## 1. Project overview
A polished, student-focused productivity web app: habit tracking, task management, a daily dashboard, unified calendar, statistics, a productivity score, an analytics dashboard, a Pomodoro focus system (timer, session history, and focus analytics), an installable offline-capable PWA, versioned import/export, and per-habit reminder notifications. V1 is local-first; cloud sync/auth comes much later.

## 2. Technology stack
- Next.js 16 (App Router, Turbopack) — no `src/` dir, `app/` at repo root
- React 19 + TypeScript (strict)
- Tailwind CSS v4 (CSS-first config; no `tailwind.config.*`)
- shadcn/ui (`base-nova` style, Base UI) + Lucide icons
- Recharts (shadcn chart primitives), `date-fns`, Sonner (toasts)
- PWA via native manifest route (`app/manifest.ts`) + static service worker (`public/sw.js`); no `next-pwa`
- Geist font via `next/font/google`
- npm; deploy target: Vercel

## 3. Architecture
- Routes live in `app/`. Page files stay thin: colocate a page's layout, but keep business logic and non-trivial reusable UI out of route files.
- `components/` — shared reusable components, organized by domain when the project grows.
- `components/ui/` — shadcn UI primitives only.
- `lib/` — utilities, business logic, persistence, infrastructure.
- `hooks/` — reusable React hooks.
- `types/` — shared TypeScript types.
- `docs/` — project documentation.
- `public/` — static assets.

## 4. Directory responsibilities
- `app/page.tsx` → top-level dashboard/home route.
- `components/` → presentational + domain components; never route files.
- `lib/` → framework-agnostic logic that could be tested independently of React.
- `types/` → domain models shared across the app.

## 5. TypeScript rules
- `strict: true` is already enabled — keep it on. Never weaken strictness to make a build pass.
- Use explicit types for domain models; define them in `types/`.
- Avoid `any`. If a type is genuinely unknown, narrow it with a type guard.
- No `@ts-ignore` / `@ts-expect-error` unless absolutely unavoidable, and only with an inline reason.
- Prefer type-safe functions: typed params and return values, no implicit `any`.
- Alias `@/*` maps to the repo root: `@/components/...`, `@/lib/...`, `@/types/...`.

## 6. React/Next.js rules
- Prefer server components by default; add `"use client"` only where interactivity/state/effects are needed.
- Before writing any Next.js/React code, read the relevant guide in `node_modules/next/dist/docs/`. This app is on a much newer Next.js than most training data.
- Keep components reasonably small and composable; avoid giant files.
- Use `next/font` for fonts; assets in `public/`.
- Do not introduce a backend, API routes, or third-party services yet.

## 7. UI rules
- Use shadcn primitives from `components/ui/` for standard UI; extend via their `className`/variants instead of forking the files.
- Lucide is the only icon library.
- Stay within the design language in `app/globals.css`: calm, clean, neutral; minimal gradients, no glassmorphism, no visual noise.
- Match existing component conventions (export shape, `cn()` usage) when you add to `components/ui/`.

## 8. Dependency rules
- Keep dependencies minimal. Do not add a package unless the feature genuinely requires it.
- No animation libraries, icon libraries, or chart libraries (incl. Recharts) until a feature needs them.
- Do not add Supabase, authentication, analytics, or any third-party service yet.

## 9. State-management principles
- No global state library. Start with local component state and colocation.
- Lift state only when actually shared; prefer React context/props for small, well-scoped cases.
- Avoid hidden global state and mutable module-level singletons.

## 10. Data/persistence principles
- V1 persistence is local-first only (e.g. localStorage/IndexedDB) behind a small persistence interface in `lib/`.
- IndexedDB (`lib/db/`) holds four stores: `habits`, `tasks`, `pomodoro` (a single active timer session), and `focusSessions` (append-only focus history). Bump `DB_VERSION` in `lib/db/client.ts` when adding a store.
- Only source state is persisted — derived values (streaks, scores, remaining timer time) are computed on demand and never stored.
- Timer state and session history are separate stores: the `pomodoro` store holds the live session; the `focusSessions` store holds completed-session records.
- Per-habit reminder config (`enabled` + local `HH:MM` time) lives on the `Habit` record in IndexedDB. The reminders master switch and fired-occurrence markers (`habitId:date:time`) are localStorage keys managed by `lib/notifications.ts`.
- Reminders are foreground-only: the scheduler runs while the app is open; closed-app background delivery is not possible without push infrastructure and is not faked.
- Do not couple domain code to a storage implementation; keep the interface swappable for later cloud sync.
- No database, no backend, no auth in V1.

## 11. Git/change-management rules
- Make small, focused commits; one logical change per commit. Match existing message style (lowercase `chore:`/`feat:` convention).
- Commit only what is related to the current task. Never commit secrets or `.env*` files.
- Do not push, amend, force-push, or merge without explicit instruction.

## 12. Testing expectations
- No test framework is installed. Do not add one unless explicitly requested.
- After changes, verify with `npm run lint`, `npm run typecheck`, and `npm run build`.
- Persistence logic can be smoke-tested with `npm run verify:persistence` (tsx + fake-indexeddb; not a test framework).
- Keep logic in `lib/` so it is easily testable later without heavy React harnesses.

## 13. Security principles
- Never put secrets, API keys, or credentials in source code.
- `.env*` files are gitignored; never commit them.
- Sanitize/escape any user-provided content before rendering/deduping into the DOM.

## 14. Performance principles
- Prefer static rendering; use dynamic features only where needed.
- Avoid importing heavy libraries client-side if a lighter/server approach exists.
- Watch bundle size when adding dependencies; keep page loads fast and responsive.

## 15. Rules for modifying existing code
- Inspect the file(s) and their callers before modifying.
- Make the smallest reasonable change for the task.
- Preserve existing behavior unless the requested feature requires changing it.
- Avoid unrelated refactors and whole-file rewrites unless necessary.
- Avoid creating duplicate utilities or components — reuse what exists.
- Do not change architecture without explaining why.

## AI-safety checklist (every task)
- [ ] Read the relevant files first, including AGENTS.md + Next.js docs for version-specific APIs.
- [ ] Make the smallest reasonable change; report files changed.
- [ ] Avoid adding dependencies, deleting working functionality, or creating duplicates.
- [ ] Verify: `npm run lint`, `npm run typecheck`, `npm run build`.
- [ ] Report status clearly (files changed + verification results).
- [ ] Stop and ask if a change would require a major architectural decision not already approved.