//! Sirenless Guardian — Windows service.
//!
//! Every 15 s: poll Supabase (`guardian_poll`) with this device's secret → heartbeat + rules + active session.
//! Every 2 s: enforce — kill blocked processes, keep Chrome/Edge URLBlocklist policies in sync.
//! Offline: keeps enforcing the last known session until its planned end (×2 grace).
//! Stop during a session: reports `service_stopped`, and leaves browser policies in place.
//!
//! Usage:
//!   guardian-svc.exe            (started by the Service Control Manager)
//!   guardian-svc.exe console    (foreground, for debugging; needs an elevated shell)

mod rules;

use anyhow::{Context, Result};
use rules::{blocked_by, evaluate,session_still_running, Enforcement, PollState};
use serde::Deserialize;
use std::collections::{BTreeSet, HashMap};
use std::fs::OpenOptions;
use std::io::Write;
use std::path::PathBuf;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Arc;
use std::time::{Duration, Instant};

pub const SERVICE_NAME: &str = "SirenlessGuardian";
const POLL_EVERY: Duration = Duration::from_secs(15);
const ENFORCE_EVERY: Duration = Duration::from_secs(2);
const URGE_DEDUPE: Duration = Duration::from_secs(60);
/// Browsers governed by the URL blocklist policy (restarted when blocking begins).
const BROWSERS: [&str; 2] = ["chrome.exe", "msedge.exe"];

fn data_dir() -> PathBuf {
    let base = std::env::var("ProgramData").unwrap_or_else(|_| r"C:\ProgramData".into());
    PathBuf::from(base).join("Sirenless")
}

fn log(msg: &str) {
    let line = format!("{} {}\n", chrono::Local::now().format("%Y-%m-%d %H:%M:%S"), msg);
    if let Ok(mut f) = OpenOptions::new().create(true).append(true).open(data_dir().join("guardian.log")) {
        let _ = f.write_all(line.as_bytes());
    }
    eprint!("{line}");
}

#[derive(Debug, Deserialize, Clone)]
struct Config {
    supabase_url: String,
    publishable_key: String,
    device_id: String,
    device_secret: String,
}

fn load_config() -> Result<Config> {
    let p = data_dir().join("guardian.json");
    let raw = std::fs::read_to_string(&p).with_context(|| format!("reading {}", p.display()))?;
    Ok(serde_json::from_str(&raw)?)
}

// ───────────────────────── Supabase RPC ─────────────────────────
fn rpc(cfg: &Config, name: &str, body: serde_json::Value) -> Result<serde_json::Value> {
    let url = format!("{}/rest/v1/rpc/{}", cfg.supabase_url.trim_end_matches('/'), name);
    let resp = ureq::post(&url)
        .timeout(Duration::from_secs(10))
        .set("apikey", &cfg.publishable_key)
        .set("Content-Type", "application/json")
        .send_json(body)
        .map_err(|e| anyhow::anyhow!("rpc {name}: {e}"))?;
    let text = resp.into_string()?;
    Ok(if text.trim().is_empty() { serde_json::Value::Null } else { serde_json::from_str(&text)? })
}

fn poll(cfg: &Config) -> Result<PollState> {
    let v = rpc(cfg, "guardian_poll", serde_json::json!({ "p_device_id": cfg.device_id, "p_secret": cfg.device_secret }))?;
    Ok(serde_json::from_value(v)?)
}

fn report(cfg: &Config, kind: &str, target: &str, detail: &str) {
    let r = rpc(cfg, "guardian_report", serde_json::json!({
        "p_device_id": cfg.device_id, "p_secret": cfg.device_secret,
        "p_type": kind, "p_target": target, "p_detail": detail,
    }));
    if let Err(e) = r {
        log(&format!("report failed: {e}"));
    }
}

// ───────────────────────── Enforcement ─────────────────────────
struct Enforcer {
    sys: sysinfo::System,
    applied_urls: Option<BTreeSet<String>>,
    last_urge: HashMap<String, Instant>,
}

impl Enforcer {
    fn new() -> Self {
        Self { sys: sysinfo::System::new(), applied_urls: None, last_urge: HashMap::new() }
    }

    /// Kill blocked processes. Returns names that were killed (for urge reports).
    fn kill_blocked(&mut self, blocked: &BTreeSet<String>) -> Vec<String> {
        if blocked.is_empty() {
            return vec![];
        }
        self.sys.refresh_processes();
        let mut killed = vec![];
        for p in self.sys.processes().values() {
            let name = p.name().to_lowercase();
            if blocked_by(blocked, &name).is_some() && p.kill() {
                killed.push(name);
            }
        }
        killed.sort();
        killed.dedup();
        killed
    }

    fn should_report(&mut self, name: &str) -> bool {
        let now = Instant::now();
        match self.last_urge.get(name) {
            Some(t) if now.duration_since(*t) < URGE_DEDUPE => false,
            _ => {
                self.last_urge.insert(name.to_string(), now);
                true
            }
        }
    }

    /// Write the URL blocklist, then make browsers actually apply it:
    /// 1. signal a Group Policy refresh (Chrome/Edge reload policy on that signal, otherwise only every ~15 min);
    /// 2. when blocking *starts*, restart Chrome/Edge: an already-open YouTube tab never re-checks policy
    ///    (in-page navigation isn't a new navigation), so it must be reloaded. Tabs come back via "Restore".
    fn sync_browser_policy(&mut self, urls: &BTreeSet<String>) {
        if self.applied_urls.as_ref() == Some(urls) {
            return;
        }
        let was_blocking = self.applied_urls.as_ref().is_some_and(|u| !u.is_empty());
        match policy::set_url_blocklist(urls) {
            Ok(()) => {
                policy::refresh();
                log(&format!("browser blocklist set: {} pattern(s), policy refresh signalled", urls.len()));
                if !was_blocking && !urls.is_empty() {
                    let killed = self.kill_blocked(&BROWSERS.iter().map(|s| s.to_string()).collect());
                    if !killed.is_empty() {
                        log(&format!("restarted browsers so open tabs pick up the blocklist: {killed:?}"));
                    }
                }
                self.applied_urls = Some(urls.clone());
            }
            Err(e) => log(&format!("browser policy failed: {e}")),
        }
    }
}

#[cfg(windows)]
mod policy {
    use anyhow::Result;
    use std::collections::BTreeSet;
    use winreg::enums::{HKEY_LOCAL_MACHINE, KEY_ALL_ACCESS};
    use winreg::RegKey;

    const KEYS: [&str; 2] = [
        r"SOFTWARE\Policies\Google\Chrome\URLBlocklist",
        r"SOFTWARE\Policies\Microsoft\Edge\URLBlocklist",
    ];

    /// Chrome/Edge watch these keys and apply changes within seconds. Empty set → keys removed.
    pub fn set_url_blocklist(urls: &BTreeSet<String>) -> Result<()> {
        let hklm = RegKey::predef(HKEY_LOCAL_MACHINE);
        for k in KEYS {
            let _ = hklm.delete_subkey_all(k);
            if urls.is_empty() {
                continue;
            }
            let (key, _) = hklm.create_subkey_with_flags(k, KEY_ALL_ACCESS)?;
            for (i, u) in urls.iter().enumerate() {
                key.set_value((i + 1).to_string(), u)?;
            }
        }
        Ok(())
    }

    #[link(name = "userenv")]
    extern "system" {
        fn RefreshPolicyEx(b_machine: i32, dw_options: u32) -> i32;
    }
    const RP_FORCE: u32 = 1;

    /// Fire the machine Group Policy "changed" notification that Chrome and Edge listen for,
    /// so they reload policy now instead of on their ~15-minute timer.
    pub fn refresh() {
        // SAFETY: plain Win32 call with value arguments.
        unsafe {
            RefreshPolicyEx(1, RP_FORCE);
        }
    }
}

#[cfg(not(windows))]
mod policy {
    pub fn set_url_blocklist(_: &std::collections::BTreeSet<String>) -> anyhow::Result<()> {
        Ok(())
    }
    pub fn refresh() {}
}

fn unix_of(rfc3339: &str) -> Option<i64> {
    chrono::DateTime::parse_from_rfc3339(rfc3339).ok().map(|d| d.timestamp())
}

/// Main loop. Returns when `stop` is set.
pub fn run_loop(stop: Arc<AtomicBool>) {
    log("guardian starting");
    let mut enf = Enforcer::new();
    let mut state = PollState::default();
    let mut last_poll: Option<Instant> = None;
    let mut cfg: Option<Config> = None;

    while !stop.load(Ordering::SeqCst) {
        if cfg.is_none() {
            match load_config() {
                Ok(c) => cfg = Some(c),
                Err(e) => {
                    log(&format!("no config yet: {e}"));
                    sleep_unless_stopped(&stop, Duration::from_secs(30));
                    continue;
                }
            }
        }
        let c = cfg.as_ref().unwrap();

        if last_poll.map_or(true, |t| t.elapsed() >= POLL_EVERY) {
            match poll(c) {
                Ok(s) => state = s,
                Err(e) => log(&format!("poll failed (keeping last state): {e}")),
            }
            last_poll = Some(Instant::now());
        }

        let now = chrono::Local::now();
        let active = state
            .session
            .as_ref()
            .and_then(|s| unix_of(&s.started_at).map(|t| session_still_running(t, s.planned_minutes, now.timestamp())))
            .unwrap_or(false);
        use chrono::{Datelike, Timelike};
        let e: Enforcement = evaluate(&state, active, now.weekday().num_days_from_sunday(), now.hour() * 60 + now.minute());

        for name in enf.kill_blocked(&e.processes) {
            log(&format!("closed blocked app: {name}"));
            if enf.should_report(&name) {
                report(c, "urge", &name, "");
            }
        }
        enf.sync_browser_policy(&e.urls);

        sleep_unless_stopped(&stop, ENFORCE_EVERY);
    }

    // Stopping mid-session is a tamper signal; keep browser policies so stopping doesn't unblock.
    if let Some(c) = &cfg {
        if state.session.is_some() {
            report(c, "service_stopped", SERVICE_NAME, "service stopped during an active session");
            log("stopped during active session: policies left in place");
            return;
        }
    }
    let _ = policy::set_url_blocklist(&BTreeSet::new());
    log("guardian stopped");
}

fn sleep_unless_stopped(stop: &AtomicBool, d: Duration) {
    let until = Instant::now() + d;
    while Instant::now() < until && !stop.load(Ordering::SeqCst) {
        std::thread::sleep(Duration::from_millis(250));
    }
}

// ───────────────────────── Windows service plumbing ─────────────────────────
#[cfg(windows)]
mod service {
    use super::*;
    use windows_service::service::{
        ServiceControl, ServiceControlAccept, ServiceExitCode, ServiceState, ServiceStatus, ServiceType,
    };
    use windows_service::service_control_handler::{self, ServiceControlHandlerResult};
    use windows_service::{define_windows_service, service_dispatcher};

    define_windows_service!(ffi_service_main, service_main);

    pub fn start() -> windows_service::Result<()> {
        service_dispatcher::start(SERVICE_NAME, ffi_service_main)
    }

    fn service_main(_args: Vec<std::ffi::OsString>) {
        let stop = Arc::new(AtomicBool::new(false));
        let stop2 = stop.clone();
        let handler = move |ev| match ev {
            ServiceControl::Stop | ServiceControl::Shutdown => {
                stop2.store(true, Ordering::SeqCst);
                ServiceControlHandlerResult::NoError
            }
            ServiceControl::Interrogate => ServiceControlHandlerResult::NoError,
            _ => ServiceControlHandlerResult::NotImplemented,
        };
        let Ok(h) = service_control_handler::register(SERVICE_NAME, handler) else { return };
        let status = |state, accept| ServiceStatus {
            service_type: ServiceType::OWN_PROCESS,
            current_state: state,
            controls_accepted: accept,
            exit_code: ServiceExitCode::Win32(0),
            checkpoint: 0,
            wait_hint: Duration::from_secs(5),
            process_id: None,
        };
        let _ = h.set_service_status(status(ServiceState::Running, ServiceControlAccept::STOP | ServiceControlAccept::SHUTDOWN));
        run_loop(stop);
        let _ = h.set_service_status(status(ServiceState::Stopped, ServiceControlAccept::empty()));
    }
}

fn main() {
    let _ = std::fs::create_dir_all(data_dir());
    let arg = std::env::args().nth(1).unwrap_or_default();
    if arg == "console" {
        let stop = Arc::new(AtomicBool::new(false));
        run_loop(stop);
        return;
    }
    #[cfg(windows)]
    if let Err(e) = service::start() {
        log(&format!("not started by the service manager ({e}). Use `guardian-svc console` to run in the foreground."));
    }
}
