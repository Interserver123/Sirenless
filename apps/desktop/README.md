# @sirenless/desktop

Tauri v2 shell for Windows. It loads the shared UI from `apps/ui`.

## Prerequisites (one-time)
1. Microsoft C++ Build Tools ("Desktop development with C++" workload)
2. Rust: `winget install Rustlang.Rustup`, then `rustup default stable-msvc`
3. WebView2 (already on Windows 11)

## Run
- Dev window: `pnpm desktop` (from the repo root)
- Installer: `pnpm --filter @sirenless/desktop bundle` → `src-tauri/target/release/bundle/{nsis,msi}`
