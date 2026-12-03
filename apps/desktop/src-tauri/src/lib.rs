//! Sirenless desktop shell.
//! Hosts the shared React UI (apps/ui) and bridges to the Guardian Windows service.

use std::path::PathBuf;
use std::process::Command;
use tauri::Manager;

#[cfg(windows)]
use std::os::windows::process::CommandExt;
#[cfg(windows)]
const CREATE_NO_WINDOW: u32 = 0x0800_0000;

fn hidden(cmd: &mut Command) -> &mut Command {
    #[cfg(windows)]
    cmd.creation_flags(CREATE_NO_WINDOW);
    cmd
}

/// The service runs its own copy in Program Files\Sirenless\Guardian. An app update replaces only the
/// copy next to the app, so compare the two: if they differ, the running Guardian is an older build.
fn guardian_outdated() -> bool {
    let Some(shipped) = std::env::current_exe().ok().and_then(|p| p.parent().map(|d| d.join("guardian-svc.exe"))) else { return false };
    let installed = PathBuf::from(std::env::var("ProgramFiles").unwrap_or_else(|_| r"C:\Program Files".into()))
        .join(r"Sirenless\Guardian\guardian-svc.exe");
    match (std::fs::read(&shipped), std::fs::read(&installed)) {
        (Ok(a), Ok(b)) => a != b,
        _ => false,
    }
}

/// Current state of the SirenlessGuardian service: "running", "stopped", "not_installed", …
#[tauri::command]
fn guardian_status() -> String {
    let out = hidden(&mut Command::new("sc.exe")).args(["query", "SirenlessGuardian"]).output();
    let Ok(out) = out else { return "unknown".into() };
    let text = String::from_utf8_lossy(&out.stdout).to_lowercase();
    if text.contains("1060") || text.contains("does not exist") {
        "not_installed".into()
    } else if text.contains("running") {
        if guardian_outdated() { "outdated".into() } else { "running".into() }
    } else if text.contains("stopped") {
        "stopped".into()
    } else if text.contains("pending") {
        "starting".into()
    } else {
        "unknown".into()
    }
}

/// Install/upgrade the Guardian service. Shows one UAC prompt. `config_json` holds the device secret,
/// written to a temp file only for the installer and deleted right after.
#[tauri::command]
fn guardian_install(app: tauri::AppHandle, config_json: String) -> Result<String, String> {
    let exe_dir = std::env::current_exe().map_err(|e| e.to_string())?.parent().map(PathBuf::from).ok_or("no exe dir")?;
    let svc = exe_dir.join("guardian-svc.exe");
    if !svc.exists() {
        return Err(format!("guardian-svc.exe not found next to the app ({})", svc.display()));
    }
    let script = app
        .path()
        .resolve("resources/install-guardian.ps1", tauri::path::BaseDirectory::Resource)
        .map_err(|e| e.to_string())?;

    let cfg_path = std::env::temp_dir().join(format!("sirenless-guardian-{}.json", std::process::id()));
    std::fs::write(&cfg_path, config_json).map_err(|e| e.to_string())?;

    // Single-quote escape for PowerShell
    let q = |p: &PathBuf| p.display().to_string().replace('\'', "''");
    let inner = format!(
        "-NoProfile -ExecutionPolicy Bypass -File \"{}\" -ExePath \"{}\" -ConfigPath \"{}\"",
        q(&script), q(&svc), q(&cfg_path)
    );
    let outer = format!(
        "$p = Start-Process powershell -Verb RunAs -Wait -PassThru -WindowStyle Hidden -ArgumentList '{}'; exit $p.ExitCode",
        inner.replace('\'', "''")
    );
    let status = hidden(&mut Command::new("powershell")).args(["-NoProfile", "-Command", &outer]).status();
    let _ = std::fs::remove_file(&cfg_path);

    match status {
        Ok(s) if s.success() => Ok(guardian_status()),
        Ok(s) => Err(format!("installer exited with {s} (UAC declined or install failed; see %TEMP%\\sirenless-guardian-install.log)")),
        Err(e) => Err(e.to_string()),
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_notification::init())
        .invoke_handler(tauri::generate_handler![guardian_status, guardian_install])
        .run(tauri::generate_context!())
        .expect("error while running Sirenless");
}
