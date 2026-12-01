# Sirenless

> Bound to the mast. Deaf to the sirens.

A personal deep-work and self-improvement system for **Windows + Android**. Tasks complete only through proof-of-work focus sessions. Distractions are blocked at the OS level on both devices. Progress is measured against real time (pace), not busyness.

Native software only: a Tauri desktop app and a Capacitor APK sharing one React UI. Supabase is the invisible sync backend.

## Docs
- [System design](docs/01-system-design.md)
- [Build plan (phases + prompts)](docs/02-build-plan.md)
- [Agent rules](CLAUDE.md)

## Layout
```
apps/ui        React + Vite UI (bundled into both apps)
apps/desktop   Tauri v2 Windows app
packages/*     scheduler, coach, parser, db-types
supabase/      migrations + PGlite schema tests
```

## Develop
```bash
pnpm install
cp apps/ui/.env.example apps/ui/.env.local   # fill in Supabase URL + publishable key
pnpm dev        # UI in a browser tab, for quick iteration only
pnpm desktop    # real desktop window (needs Rust, see apps/desktop/README.md)
pnpm test       # schema + unit tests
pnpm typecheck
```

Status: **Phases 0–2 done**: MVP core (goals, proof-of-work tasks, focus sessions, nightly review, SQL-scored dashboard) and the deterministic planner (draft → approve → lock, spaced quota sessions, deadline feasibility, plan health). Next is Phase 3 (Guardian Android).
