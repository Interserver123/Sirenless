# Sirenless

> Bound to the mast. Deaf to the sirens.

A personal deep-work and self-improvement system for **Windows + Android**. Tasks complete only through proof-of-work focus sessions. Distractions are blocked at the OS level on both devices. Progress is measured against real time (pace), not busyness.

Native software only: a Tauri desktop app and a Capacitor APK sharing one React UI. Supabase is the invisible sync backend.

## Docs
- [System design](docs/01-system-design.md)
- [Build plan (phases + prompts)](docs/02-build-plan.md)
- [Design principles](docs/03-design-principles.md)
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

Status: **Phases 0–4 done**: MVP core, planner, Guardian for Windows and Android (system service / foreground service, app blocking, Chrome/Edge URL blocklist, DND calls-only on phone, tamper heartbeat, 24 h rule changes). Design system: docs/03-design-principles.md. Open: Chrome site-blocking not yet confirmed on the owner's PC. Next: Phase 5 (AI layer).

## Android
```bash
# needs JDK 17+ (JAVA_HOME) and the Android SDK
pnpm --filter @sirenless/android apk   # → apps/android/android/app/build/outputs/apk/debug/app-debug.apk
```
Sideload the APK (Play Store policy doesn't allow this kind of app blocking). Phone Guardian v1 blocks **apps** (including browsers during sessions); per-site filtering on Android needs a local VPN filter and is planned later.
