# Sirenless — agent instructions

Product name: **Sirenless** (sirenless.com). "Guardian" = the focus-enforcement layer inside it (blockers, guardian-svc, Guardian Android plugin).

Personal deep-work + self-improvement OS (owner: Ratul). Design: `docs/01-system-design.md`. Plan: `docs/02-build-plan.md`.

Product = Windows desktop app (Tauri) + Android APK (Capacitor), sharing one React+Vite UI in `apps/ui`. Never deploy it as a website.

## Invariants (never break)
- Scores come only from SQL (`fn_compute_snapshot`). No AI-generated or client-computed scores persisted.
- Progress is written only as `progress_events`. Never write `key_results.current_value`.
- Focus tasks complete only via completed `focus_sessions` (DB trigger enforces). Don't add bypasses.
- `block_rules`: no deletes, no edits, retire only with `active_until` ≥ now+24h, frozen during active session.
- Session time is server time. Never trust client-provided minutes or timestamps.
- Scheduler/AI produce drafts. Writes need user approval. Set `app.actor` (`scheduler`/`ai`) for audit.
- Nothing is silently dropped: overflow, quota debt, and carry-over must be visible.
- OpenRouter key only in Edge Function secrets. Only the anon key goes in clients.
- Deterministic code first. AI only when code can't do it. Every AI call goes through `ai-gateway` (budget + logging).

## Workflow
- Inspect existing code before changing it. Schema changes go in a new numbered migration, never by editing applied ones.
- Every SQL change gets a PGlite test in `supabase/tests`. Scheduler/parser changes get vitest cases.
- Run `pnpm test` and typecheck before declaring done.
- UI follows docs/03-design-principles.md: night-watch palette (one lantern action per screen, siren color only for distraction), Instrument Serif numerals, tone not shadows. Must work at 360px width.
