# Sirenless — System Design v1

> **Sirenless** — "Bound to the mast. Deaf to the sirens." Named after the Ulysses pact: commit while calm, so your future self can't give in.
> Naming: *Sirenless* = the product. *Guardian* = its focus-enforcement layer (Android plugin, Windows `guardian-svc`, extension).

Personal deep-work + self-improvement OS. Strict "guardian/coach": tasks complete only through proof-of-work focus sessions, distractions blocked at OS level on phone + laptop, progress measured against real time (pace), AI used sparingly and cheaply.

Status: design approved 2026-12-01. Single user (owner) first; schema multi-user-ready (every row has `user_id`, RLS everywhere).

---

## 1. Principles (non-negotiable)

1. **Scores are deterministic.** SQL computes every number. AI never produces or edits scores.
2. **Progress is logged only at the leaf.** `progress_events` (from focus sessions, manual entries, or automations) is the single source of truth. KR → Goal → Area → Overall are computed. No manual numbers at parent levels.
3. **Proof of work.** A task with `requires_focus = true` cannot become `done` without completed focus-session minutes ≥ 80% of its estimate (min 25 min). Enforced by DB trigger.
4. **Pre-commitment.** Block rules can't be weakened in the moment: changes take effect after 24 h, nothing changes during an active session, rules are never hard-deleted.
5. **Nothing disappears silently.** Unfinished tasks need an explicit decision (reschedule / shrink / drop + reason). Unmet weekly quota becomes visible debt. Overflow is shown, not dropped.
6. **Human approves.** Scheduler and AI produce drafts. The user approves. Manual edits pin items. Every change is in `audit_log`.
7. **Code first, AI last.** Deterministic code handles scheduling, nudges, parsing and rule checks. AI only for natural-language interviews, reviews, ambiguous parsing. Target cost: $1–2/month.
8. **Secrets server-side.** OpenRouter key lives only in a Supabase Edge Function secret.

---

## 2. Architecture

```
┌──── React + Vite UI (one codebase, bundled INSIDE the apps) ───────┐
│ Today │ Focus │ Plan (Y/6M/M/W/D) │ Goals │ Habits │ Clients │ Review │ Coach │
└──────┬───────────────────────┬───────────────────────┬────────────┘
       │ Capacitor (APK)       │ Tauri v2 (.exe)        │ (enforcement only)
┌──────▼──────────┐   ┌────────▼───────────────┐   ┌───▼──────────────────┐
│ Android app      │   │ Windows desktop app     │   │ Chrome/Edge MV3       │
│ Kotlin plugin:   │   │ + guardian-svc (Rust    │   │ extension (force-     │
│ • DeviceOwner    │   │   Windows SERVICE as    │   │ installed via HKLM    │
│   suspendPkgs    │   │   SYSTEM): kills        │   │ policy): URL blocks,  │
│ • DND calls-only │   │   blocked processes,    │   │ YouTube per-video     │
│ • NotifListener  │   │   non-allowed browsers  │   │ allowlist, incognito  │
│ • Fg service     │   │                         │   │ off                   │
│ • FCM wake       │   │                         │   │                       │
└──────┬──────────┘   └────────┬───────────────┘   └───┬──────────────────┘
       └──────── heartbeat 60s / realtime ─────────────┘
                              ▼
┌──────────────────────────── Supabase ─────────────────────────────┐
│ Postgres (RLS) • triggers (proof-of-work, pre-commit, auto-KRs)    │
│ SQL scoring → score_snapshots (nightly pg_cron)                     │
│ Tamper detector (pg_cron every minute)                              │
│ Realtime: focus_sessions                                            │
│ Edge Functions: ai-gateway (OpenRouter), plan-draft (scheduler),    │
│                 push (FCM)                                          │
└───────────────────────────────┬────────────────────────────────────┘
                                ▼
                 OpenRouter (model chain per task_key)
```

**Native software only. No website.** The product is a Windows installer (.exe, Tauri) and an Android APK (Capacitor). The UI is HTML/React rendered inside each app's built-in webview, the same way VS Code, Discord and Slack are built. Nothing is hosted at a URL. Supabase is an invisible sync backend between the two devices; the user never opens it. (Decision 2026-12-01: cloud sync chosen over LAN-only, because tamper detection must work when the laptop is off and sync must work on mobile data.)

Platform scope: Android + Windows. iOS out of scope (needs paid FamilyControls entitlement). Android APK is sideloaded (Play policy restricts these APIs).

---

## 3. Data model (summary — full DDL in `supabase/migrations/0001_init.sql`)

Hierarchy: `visions → life_areas → goals (level: year/half/month/week, parent_id) → key_results → tasks / habits`

| Group | Tables |
|---|---|
| Identity | `profiles` (timezone, capacity, settings jsonb incl. score weights + AI budget), `devices` |
| Goals | `visions`, `life_areas` (weight), `goals` (level, parent, dates, expected_curve), `key_results` (type, auto_source), `progress_events` (leaf truth) |
| Execution | `tasks` (kind: routine/deadline/quota/habit/one_off, requires_focus, intent maintain/grow, pinned, reschedule_count), `quota_ledger`, `day_plans` (draft/locked) |
| Focus | `focus_sessions`, `session_devices` (heartbeats), `tamper_events`, `distraction_notes`, `media_requests` |
| Guardian | `block_rules` (24h pre-commit), `urge_events` |
| Habits | `habits` (build/break, implementation intention, stack, 2-min version, identity), `habit_logs` |
| Work | `clients`, `projects`, `deliverables` |
| Study | `courses` (exam_date), `syllabus_items`, `resources` (books/courses) |
| Reflection | `reviews` (day/week/month/half/year, reason categories) |
| Analytics | `score_snapshots`, `audit_log` |
| AI | `ai_model_routes`, `ai_logs` |

Automations (triggers):
- New client with `won_at` → +1 on KRs with `auto_source='clients_won'` whose goal window covers the date.
- Syllabus item done → +1 on KRs `auto_source='syllabus'` filtered by course.
- Resource `done_units` change → delta on linked KR.
- Focus session completed → `actual_minutes` (if KR `auto_source='focus_minutes'`) or `units_done` to the task's KR.

---

## 4. Scoring

Per KR: `p = clamp((current − start) / (target − start), 0, 1)`

Expected fraction `e` from goal dates and curve: linear `t`, back_loaded `t²`, front_loaded `√t`. Pace = `p / e`; **null while e < 0.10** (grace period, avoids divide-by-zero noise at period start).

Per area (7-day window), components that exist are averaged with weights (default, tunable in `profiles.settings`):

| Component | Formula | Weight |
|---|---|---|
| Pace | weighted avg goal pace → `min(pace,1.2)/1.2` | 0.55 |
| Execution | Σ weight(done) / Σ weight(planned); weight = effort × (1.5 if goal-linked) | 0.25 |
| Consistency | habit adherence (done=1, minimal=0.5) vs target_per_week | 0.20 |

Also stored (not in score, shown on dashboard): **Alignment** = goal-linked focus minutes / all focus minutes (warn < 40%); **Grow share** = `intent='grow'` minutes / all.

Overall = Σ(area_weight × area_score) / Σ(area_weight with data) − penalty (broken session −3, tampered −5, cap −30). 0–100.

Pace bands: ≥1.0 on track · 0.7–1.0 behind · <0.7 at risk.

ETA projection (UI, from snapshots): velocity = progress gained over last 14 days ÷ 14 → days needed for remaining → projected finish vs end date → "N days behind".

---

## 5. Planning engine (deterministic, `packages/scheduler`)

Levels: Year → 6-Month → Month → Week → Day. Every task traces to a goal (orphans flagged).

Task kinds and placement order:
1. **routine** — recurring (RRULE), fixed slot, placed first.
2. **deadline** — backward planned: `required/day = remaining_minutes / remaining_days`; ordered by least slack (EDF + slack).
3. **quota** — long-horizon: `weekly_quota = total_remaining / weeks_left (+ carried debt)`, split into 2–3 sessions, spaced (non-adjacent days), each ≥ `min_session_minutes` (default 60).
4. **habit** — at its implementation-intention time.
5. **one_off** — fill free capacity.
Ties → area weight, neglected areas first. Pinned items never move. Anything that doesn't fit → **overflow list** (user decides).

Daily capacity = available minutes − sleep − classes − fixed meetings, × 0.8 buffer.

Feasibility: at goal creation and nightly, if required hours > capacity before a deadline → red alert with options: cut scope / borrow time from area X / accept risk.

**Plan Health** (nightly invariants): orphan tasks · child targets sum < parent target · day over capacity · infeasible deadlines · tasks rescheduled > 3× · areas idle 14 days.

Daily loop:
- **Night (~22:00):** review today (what/why not, reason category) → carry-over decisions → scheduler drafts tomorrow → user edits → **Lock**. Locked focus blocks auto-trigger Guardian at their start time.
- **Morning (~07:00):** check-in ("any problem today?") + Google Calendar conflict scan → re-plan draft if needed; changes to a locked day are logged as plan changes with reason.
- **Sunday:** weekly review + next week allocation. **Month end:** recalibrate, cascade 6-month → next month targets.

---

## 6. Guardian (focus enforcement)

Session start (any device) → `focus_sessions` row → Realtime + FCM high-priority push → all registered devices enter enforcement → each sends heartbeat every 60 s.

| Layer | Android | Windows |
|---|---|---|
| Block apps | `DevicePolicyManager.setPackagesSuspended` (Device Owner) — fallback: AccessibilityService kicks to home | `guardian-svc` (SYSTEM service) kills blocked processes + non-allowed browsers every 2 s |
| Block sites | (apps suspended; browser restricted to allowlist) | MV3 extension (HKLM `ExtensionInstallForcelist`, `IncognitoModeAvailability=1`) |
| Notifications | DND priority = calls from anyone; NotificationListener cancels blocked packages | Blocked apps not running |
| Anti-bypass | Device Owner: block uninstall, `DISALLOW_SAFE_BOOT`, `DISALLOW_DEBUGGING_FEATURES` | Daily use = Standard user; admin password in time-lock vault / trusted person |

Honest limit: only factory reset / OS reinstall escapes. Goal: bypass cost ≫ temptation.

- **Emergency exit:** 3-minute wait + written reason → session `broken` (score penalty, task not done).
- **Tamper:** 3 missed heartbeats → server marks `tampered` + `tamper_events` row (catches uninstall, power off, network cut, service kill).
- **YouTube tutorial:** request (URL + task + reason ≥ 20 chars) → rule check (oEmbed title/channel allowlist) → AI only if ambiguous → plays **inside app** (IFrame player, no feed/autoplay) → watched seconds logged.
- **In-session aids:** full-screen focus view, built-in ambient player (lofi/piano/rain + generated brown/white noise) — music only plays during sessions (temptation bundling), distraction parking lot, break timer (social still blocked on break).
- **Outside sessions:** scheduled blocks (e.g. 23:00–07:00, first hour of day), daily reels budget, 90 s wait + reason to exceed; every attempt → `urge_events`.

---

## 7. Habits (Atomic Habits engine)

Build: implementation intention (time + place), habit stacking ("after X"), two-minute version (counts as `minimal`, keeps streak), never-miss-twice (1 miss yellow, 2 consecutive red + coach), identity votes (each completion = vote for linked identity), temptation bundling.

Break: invisible (scheduled blocks), difficult (budget + friction), unattractive (cost framing: "45 min reels = 1 physics chapter"), unsatisfying (urge analytics heatmap, optional weekly accountability email). Bad-habit clean streak, trigger, replacement, relapse log.

---

## 8. AI layer (cost-minimised)

`ai-gateway` Edge Function: auth check → budget check (`ai_logs` month sum vs `settings.ai_budget_usd`, default $10) → route lookup `ai_model_routes.task_key` → model chain with fallback → log tokens + cost. Context = precomputed SQL summary, never raw tables. Prompt caching for the static profile block. AI proposes via tool calls; writes only after user approval.

| task_key | Default chain | Note |
|---|---|---|
| onboarding_interview, monthly_plan, weekly_review | Sonnet-class → Gemini Flash | rare, deep |
| coach_chat | DeepSeek Flash → Gemini Flash | daily |
| quick_add_fallback, media_check_fallback, daily_summary | DeepSeek Flash | only after deterministic step fails / 2-line summary |
| syllabus_extract | Gemini Flash (long context) | one-off per course |

Coach nudges are templates filled from data (zero AI). Coach persona: strict, data-driven, no excuses, cannot unlock blocks (no such tool exists).

No `:free` models by default (data may be used for training; client data present).

---

## 9. Production-grade checklist

Migrations in git · RLS on every table · generated DB types · Zod validation at boundaries · unit tests for scheduler + parser + SQL scoring (pgTAP or PGlite) · GitHub Actions CI · Sentry · Supabase daily backups (+ weekly `pg_dump` export) · offline mutation queue with replay · structured audit log · secrets only in Edge Function env.
