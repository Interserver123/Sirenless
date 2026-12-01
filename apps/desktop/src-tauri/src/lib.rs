//! Sirenless desktop shell.
//! Phase 0: hosts the shared React UI (apps/ui).
//! Phase 4 adds the Guardian bridge to `guardian-svc` (Windows SYSTEM service).

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .run(tauri::generate_context!())
        .expect("error while running Sirenless");
}
