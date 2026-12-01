# Sirenless — Build Plan

Read `docs/01-system-design.md` first. The database is already designed and tested: `supabase/migrations/0001_init.sql` (24/24 tests pass in `supabase/tests/schema.test.mjs`).

**Rule for the owner:** spend at most 6–8 h/week on this. Start using the MVP daily as soon as Phase 1 ships. You can't tune the algorithm without real data.

## Repo layout (target)

```
PGMASTER/
├─ CLAUDE.md                      # invariants for coding agents
├─ docs/                          # design + build plan
├─ supabase/
│  ├─ migrations/                 # 0001_init.sql, 0002_cron.sql, ...
│  ├─ functions/                  # Edge Functions (Deno): ai-gateway, plan-draft, push
│  └─ tests/                      # PGlite schema tests
├─ packages/
│  ├─ db-types/                   # generated Supabase types
│  ├─ scheduler/                  # pure TS deterministic planner (+ vitest)
│  ├─ parser/                     # quick-add parser (chrono-node + Bangla/Banglish rules)
│  └─ coach/                      # nudge templates (zero-AI)
├─ apps/
│  ├─ ui/                         # React + Vite — UI bundled into desktop + android (no website)
│  ├─ android/                    # Capacitor shell + Kotlin plugin "guardian-android"
│  ├─ desktop/                    # Tauri v2 shell + Rust "guardian-svc" Windows service
│  └─ extension/                  # Chrome/Edge MV3 extension
└─ .github/workflows/ci.yml
```

Tooling: pnpm workspaces + Turborepo, TypeScript strict, Zod, Tailwind + shadcn/ui (dark navy/black, blue accents), vitest, Playwright (smoke), Sentry.

## Phases

| # | Phase | Outcome | Owner hours (approx.) |
|---|---|---|---|
| 0 | Bootstrap | Monorepo, Supabase project, migrations applied, CI green | 3–4 |
| 1 | **MVP core** | Areas/Goals/KRs/Tasks, Today view, focus timer (log only), nightly review, dashboard with scores | 12–16 |
| 2 | Planner | Scheduler package, nightly plan ritual + Lock, quota debt, Plan Health, Y/6M/M/W/D views | 10–12 |
| 3 | **Guardian Android** | Device Owner blocking, DND, heartbeat, cross-device session sync | 14–18 |
| 4 | Guardian Windows | SYSTEM service, extension, Standard-user setup guide | 12–16 |
| 5 | AI layer | ai-gateway, coach chat, quick-add fallback, YouTube approval + in-app player | 8–10 |
| 6 | Life data | Onboarding interview, syllabus PDF import, clients/projects, books, habits engine, urge analytics | 12–16 |
| 7 | Hardening | Offline queue, notifications, Sentry, backups, multi-user polish | 8–10 |

"Owner hours" means your time to prompt, review and test. Claude Code writes the code. These numbers are rough estimates.

---

## Phase prompts for Claude Code

Paste one phase at a time. Each prompt follows the same structure: objective → inspect → steps → acceptance → tests → security.

### Phase 0: Bootstrap

```
Objective: Bootstrap the Sirenless monorepo (package scope @sirenless/*, app id com.sirenless.app) per docs/02-build-plan.md "Repo layout".

Inspect first: read CLAUDE.md, docs/01-system-design.md, supabase/migrations/*, supabase/tests/*.
Do NOT modify 0001_init.sql semantics; new schema changes go in new numbered migrations.

Steps:
1. git init, .gitignore (node, .env*, supabase/.temp, target/, android build dirs).
2. pnpm workspace + turbo; packages/db-types, packages/scheduler, packages/parser, packages/coach (empty, with vitest).
3. apps/ui: React + Vite + TypeScript strict, React Router (hash), Tailwind, shadcn/ui, dark theme tokens (navy/black, blue accent).
   apps/desktop: Tauri v2 shell loading apps/ui build → produces Windows installer (.exe/.msi). This is the product; no website is deployed.
4. Supabase CLI config; link project (ask me for project ref, never guess); `supabase db push`; enable pg_cron then apply 0002_cron.sql.
5. Generate types into packages/db-types.
6. Move schema test to run under `pnpm test` (PGlite).
7. GitHub Actions: install, typecheck, lint, test.
8. GitHub Action (weekly cron): `pg_dump` of the Supabase DB → encrypted artifact (free tier has NO automatic backups). DB URL in repo secrets only.

Acceptance: `pnpm build` and `pnpm test` pass locally and in CI; types generated; migrations applied to remote.
Security: no keys in repo; .env.example only; Supabase anon key is the only client-side key.
```

### Phase 1: MVP core

```
Objective: Usable daily MVP as the installed Windows desktop app (Tauri). Android APK shell comes in Phase 3. No web deployment.

Inspect: CLAUDE.md, design doc sections 1, 3, 4; existing apps/ui, apps/desktop; db-types.

Build:
- Auth (email magic link). First login creates profiles row + default life areas
  (Professional .30, Academic .25, Skills .25, Reading .10, Health .10), editable.
- Goals tree page: Year → Half → Month → Week, create/edit, parent selection, curve, weight.
- Key results: create/edit (start/target/unit/auto_source); progress only via "Log progress" (inserts progress_events). Never write current_value.
- Tasks: CRUD with kind, intent, requires_focus, effort, estimate, due/scheduled date, pin.
- Today view: tasks for today, start focus session (planned minutes), full-screen timer, distraction parking lot, complete/emergency-exit (3-min wait UI, reason).
  Surface DB errors from proof-of-work trigger as friendly messages.
- Nightly review form: wins/misses/reason categories; carry-over dialog for unfinished tasks (reschedule / shrink / drop+reason).
- Dashboard: overall score + 30-day trend (score_snapshots), area cards with pace badge, goal bars with "expected" marker, alignment + grow share, warnings (rescheduled>3, idle area 14d).
- "Recompute now" button for development → RPC calling fn_compute_snapshot via a service-role Edge Function (not exposed directly).

Acceptance:
- Can't mark a focus task done without enough session minutes (UI shows remaining minutes).
- Dashboard numbers match SQL (add a test that seeds data in PGlite and checks fn_compute_snapshot output).
- Works on mobile width 360px and desktop.
Tests: vitest for UI logic; PGlite tests for any new SQL.
Security: RLS relied on; no service key in client.
```

### Phase 2: Planner

```
Objective: Deterministic planning engine + nightly ritual.

Inspect: design doc section 5; packages/scheduler; tasks/quota_ledger/day_plans tables.

Build packages/scheduler (pure functions, no IO):
- input: tasks, goals, capacity per day, fixed blocks (classes/meetings), pinned items, quota ledger, date range.
- order: routine → deadline (least slack first) → quota (spaced, ≥ min_session_minutes, non-adjacent days) → habit → one_off; ties by area weight, neglected areas first.
- output: placements, overflow list, plan-health findings (orphans, child-sum < parent target, over-capacity days, infeasible deadlines, reschedule>3, idle areas).
- feasibility(goal|course): required minutes/day vs capacity ×0.8 → ok | at_risk(options).
Edge Function plan-draft: loads data, runs scheduler, writes day_plans(status=draft) with set_config('app.actor','scheduler').
UI: Plan views (Year/6M/Month/Week/Day), draft diff vs current, approve, manual edits pin items, Lock day.
Weekly quota roll: on Sunday, unmet minutes become carried_in_minutes for next week (visible debt).

Acceptance: ≥ 30 vitest cases incl. edge cases (no capacity, all pinned, deadline tomorrow, 6-month quota with 2 weeks lost).
Scheduler never drops a task silently; overflow always reported. Same input → same output (deterministic).
```

### Phase 3: Guardian Android

```
Objective: Android enforcement layer in apps/android (Capacitor + Kotlin plugin).

Inspect: design doc section 6; focus_sessions, session_devices, devices, block_rules, tamper_events, urge_events.

Build:
- Capacitor app bundling the apps/ui build → signed APK.
- Kotlin plugin "guardian-android":
  * DeviceAdminReceiver; Device Owner setup guide (adb `dpm set-device-owner`), detect mode, fall back to AccessibilityService if not owner.
  * On session start: setPackagesSuspended(blocked packages from active block_rules), DND priority mode with calls from anyone,
    NotificationListenerService cancels notifications from blocked packages, foreground service with persistent notification.
  * Device Owner restrictions: block uninstall of self, DISALLOW_SAFE_BOOT, DISALLOW_DEBUGGING_FEATURES.
  * Heartbeat every 60 s → update session_devices.last_heartbeat_at (supabase-kt, user session token stored encrypted).
  * FCM high-priority data message "session_start" wakes the device and starts enforcement even if the app is closed.
  * Report tamper_events (accessibility disabled, service killed) on next start.
  * Log urge_events when a suspended app is tapped (via suspended-package dialog callback / accessibility event).
- Edge Function push: on focus_sessions insert → FCM to user's other devices.

Acceptance (manual test checklist in docs/03-android-test.md):
start on desktop → phone blocks ≤ 10 s; Facebook/YouTube/Instagram can't open; SIM call rings; WhatsApp call silent;
uninstall impossible in Device Owner mode; phone off 4 min → session tampered.
Distribution: sideload signed APK (no Play Store).
```

### Phase 4: Guardian Windows

```
Objective: Windows enforcement (apps/desktop + apps/extension).

Build:
- Extend the Tauri app from Phase 1 (installer now also installs guardian-svc + browser policies).
- guardian-svc (Rust, windows-service crate) installed as LocalSystem service:
  subscribes to Supabase realtime for the user's sessions; during sessions kills blocked processes + any browser not in allowlist every 2 s;
  heartbeat 60 s; stores refresh token with DPAPI (machine scope); auto-restart on failure.
- Installer writes HKLM Chrome/Edge policies: ExtensionInstallForcelist (our extension), IncognitoModeAvailability=1,
  DeveloperToolsAvailability=2 during sessions optional.
- MV3 extension: declarativeNetRequest dynamic rules from block_rules; YouTube: block all except approved video ids for current session
  (redirect to in-app player page); reports urge_events.
- docs/04-windows-setup.md: create Standard user for daily use, move admin password to time-lock vault / trusted person.

Acceptance: as Standard user, can't kill service, can't remove extension, incognito disabled, Firefox/other browsers closed during session, blocked sites show the Sirenless block page.
```

### Phase 5: AI layer

```
Objective: Cost-minimised AI via OpenRouter.

Build Edge Function ai-gateway:
- verify JWT; month-to-date cost from ai_logs vs profiles.settings.ai_budget_usd (default 10) → 402 if over;
- route = ai_model_routes[task_key]; try chain in order; log every attempt (tokens, cost from OpenRouter usage field, latency);
- context = profiles.context_summary + task-specific SQL summary (never raw tables); prompt caching for static prefix;
- tools return PROPOSALS only; client shows approve/reject; writes happen after approval with app.actor='ai'.
Features: coach chat (strict persona, no unlock capability), quick-add fallback (only when packages/parser fails),
media approval (rule check via YouTube oEmbed + channel allowlist first; AI only if ambiguous), in-app YouTube IFrame player with watched-seconds logging, daily 2-line summary.
packages/coach: template nudges (never-miss-twice, neglected area, overplanning, cost framing) — zero AI.

Acceptance: monthly cost dashboard; budget cap enforced; with AI disabled the app still works fully.
Security: OPENROUTER_API_KEY only in Edge Function secrets. Verify model slugs and prices on openrouter.ai before go-live.
```

### Phase 6: Life data

```
Objective: Fill the system with real life data.

Build: onboarding interview (Sonnet route, structured output → draft vision/areas/goals/KRs/routine → user edits → seed);
courses + syllabus PDF import (syllabus_extract route → editable list with est_minutes); exam dates feed feasibility;
clients/projects/deliverables (client won → KR auto); resources/books with unit progress;
habits engine (implementation intention, stack, two-minute version, never-miss-twice, identity votes, break-habit trigger/replacement/relapse);
urge analytics heatmap; optional weekly accountability email.
Acceptance: onboarding to first locked day plan in < 30 min; adding "নতুন client পেলাম: ABC Dental, Dubai" updates the clients KR.
```

### Phase 7: Hardening

```
Offline mutation queue (IndexedDB) with replay + conflict rules; local notifications (morning check-in, night ritual, session start);
Sentry (web, Android, Tauri); weekly pg_dump export; Playwright smoke tests; multi-user polish (invite-only signup);
performance pass; security review (RLS audit, function grants, secrets).
```

---

## Before Phase 0: owner checklist

- [ ] Register sirenless.com (it was available on 2026-12-01; register soon)
- [x] Supabase project created 2026-12-01: `guardian` (dashboard display name can be renamed to "sirenless" in Project Settings; the ref doesn't change), ref `wfdyyhemhijrhnqitgel`, region ap-southeast-1 (Singapore). Migrations 0001–0003 applied, security advisor clean, live smoke test passed.
- [ ] Create a GitHub repo (private)
- [ ] Get an OpenRouter account and key (needed in Phase 5; store only as an Edge Function secret)
- [ ] Android phone: back up data (Device Owner setup in Phase 3)
- [ ] Firebase project for FCM (Phase 3)
