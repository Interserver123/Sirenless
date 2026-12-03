//! Pure rule evaluation: (poll state, local time) → what to enforce right now. Unit-tested.

use serde::Deserialize;
use std::collections::BTreeSet;

#[derive(Debug, Clone, Deserialize, PartialEq)]
pub struct Rule {
    pub kind: String,  // app | domain | url_pattern | process
    pub value: String,
    pub scope: String, // session | schedule | always
    #[serde(default)]
    pub schedule: Option<serde_json::Value>,
}

#[derive(Debug, Clone, Deserialize, PartialEq)]
pub struct Session {
    pub id: String,
    pub started_at: String,
    pub planned_minutes: i64,
}

#[derive(Debug, Clone, Deserialize, PartialEq, Default)]
pub struct PollState {
    pub session: Option<Session>,
    #[serde(default)]
    pub rules: Vec<Rule>,
    #[serde(default)]
    pub approved_videos: Vec<String>,
}

#[derive(Debug, Default, PartialEq)]
pub struct Enforcement {
    /// lowercase exe names, e.g. "whatsapp.exe"
    pub processes: BTreeSet<String>,
    /// URL blocklist patterns for Chrome/Edge policy, e.g. "youtube.com"
    pub urls: BTreeSet<String>,
}

impl Enforcement {
    pub fn is_empty(&self) -> bool {
        self.processes.is_empty() && self.urls.is_empty()
    }
}

/// Is `now` (weekday 0=Sun, minutes since midnight) inside any window of a schedule rule?
/// Schedule format: [{"days":[0..6],"from":"23:00","to":"07:00"}]; windows may cross midnight.
pub fn in_schedule(schedule: &serde_json::Value, weekday: u32, minute: u32) -> bool {
    let Some(windows) = schedule.as_array() else { return false };
    windows.iter().any(|w| {
        let days: Vec<u32> = w["days"].as_array().map(|a| a.iter().filter_map(|d| d.as_u64().map(|x| x as u32)).collect()).unwrap_or_default();
        let (Some(from), Some(to)) = (w["from"].as_str().and_then(hhmm), w["to"].as_str().and_then(hhmm)) else { return false };
        if from <= to {
            days.contains(&weekday) && minute >= from && minute < to
        } else {
            // crosses midnight: evening part belongs to `weekday`, morning part to the previous day
            let prev = (weekday + 6) % 7;
            (days.contains(&weekday) && minute >= from) || (days.contains(&prev) && minute < to)
        }
    })
}

fn hhmm(s: &str) -> Option<u32> {
    let (h, m) = s.split_once(':')?;
    Some(h.parse::<u32>().ok()? * 60 + m.parse::<u32>().ok()?)
}

/// Normalise a domain rule into a Chrome URLBlocklist pattern.
fn url_pattern(v: &str) -> String {
    v.trim().trim_start_matches("https://").trim_start_matches("http://").trim_start_matches("www.").trim_end_matches('/').to_lowercase()
}

pub fn evaluate(state: &PollState, session_active: bool, weekday: u32, minute: u32) -> Enforcement {
    let mut e = Enforcement::default();
    for r in &state.rules {
        let applies = match r.scope.as_str() {
            "always" => true,
            "session" => session_active,
            "schedule" => r.schedule.as_ref().map(|s| in_schedule(s, weekday, minute)).unwrap_or(false),
            _ => false,
        };
        if !applies {
            continue;
        }
        match r.kind.as_str() {
            "process" | "app" => {
                let mut name = r.value.trim().to_lowercase();
                if !name.ends_with(".exe") {
                    name.push_str(".exe");
                }
                e.processes.insert(name);
            }
            "domain" | "url_pattern" => {
                let p = url_pattern(&r.value);
                if !p.is_empty() {
                    e.urls.insert(p);
                }
            }
            _ => {}
        }
    }
    e
}

/// The blocked rule a running process (lowercase exe name) falls under, if any.
/// Store builds of some apps run as "<name>.root.exe" (WhatsApp: "WhatsApp.Root.exe").
pub fn blocked_by<'a>(blocked: &'a BTreeSet<String>, process: &str) -> Option<&'a String> {
    blocked.get(process).or_else(|| {
        let base = process.strip_suffix(".root.exe")?;
        blocked.get(&format!("{base}.exe"))
    })
}

/// A session counts as active until planned end + 2× grace (matches the DB cap of 2× planned).
pub fn session_still_running(started_at_unix: i64, planned_minutes: i64, now_unix: i64) -> bool {
    now_unix < started_at_unix + planned_minutes * 2 * 60
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    fn rule(kind: &str, value: &str, scope: &str) -> Rule {
        Rule { kind: kind.into(), value: value.into(), scope: scope.into(), schedule: None }
    }

    #[test]
    fn session_rules_only_apply_during_session() {
        let st = PollState { rules: vec![rule("domain", "youtube.com", "session")], ..Default::default() };
        assert!(evaluate(&st, false, 1, 600).is_empty());
        assert!(evaluate(&st, true, 1, 600).urls.contains("youtube.com"));
    }

    #[test]
    fn always_rules_always_apply() {
        let st = PollState { rules: vec![rule("process", "Discord", "always")], ..Default::default() };
        assert!(evaluate(&st, false, 1, 600).processes.contains("discord.exe"));
    }

    #[test]
    fn normalises_domains_and_exe_names() {
        let st = PollState {
            rules: vec![rule("domain", "https://www.Facebook.com/", "always"), rule("app", "WhatsApp.exe", "always")],
            ..Default::default()
        };
        let e = evaluate(&st, false, 0, 0);
        assert!(e.urls.contains("facebook.com"));
        assert!(e.processes.contains("whatsapp.exe"));
    }

    #[test]
    fn matches_store_root_processes() {
        let blocked = BTreeSet::from(["whatsapp.exe".to_string()]);
        assert!(blocked_by(&blocked, "whatsapp.exe").is_some());
        assert!(blocked_by(&blocked, "whatsapp.root.exe").is_some());
        assert!(blocked_by(&blocked, "other.root.exe").is_none());
        assert!(blocked_by(&blocked, "whatsapphelper.exe").is_none());
    }

    #[test]
    fn schedule_same_day_window() {
        let s = json!([{"days": [1], "from": "09:00", "to": "12:00"}]);
        assert!(in_schedule(&s, 1, 10 * 60));
        assert!(!in_schedule(&s, 1, 12 * 60));
        assert!(!in_schedule(&s, 2, 10 * 60));
    }

    #[test]
    fn schedule_crossing_midnight() {
        let s = json!([{"days": [1], "from": "23:00", "to": "07:00"}]);
        assert!(in_schedule(&s, 1, 23 * 60 + 30)); // Monday night
        assert!(in_schedule(&s, 2, 6 * 60)); // Tuesday early morning
        assert!(!in_schedule(&s, 2, 8 * 60));
        assert!(!in_schedule(&s, 1, 6 * 60)); // Monday early morning belongs to Sunday's window
    }

    #[test]
    fn bad_schedule_is_ignored() {
        assert!(!in_schedule(&json!({"oops": 1}), 1, 0));
        assert!(!in_schedule(&json!([{"days": [1], "from": "x", "to": "y"}]), 1, 0));
    }

    #[test]
    fn session_end_with_grace() {
        assert!(session_still_running(0, 50, 50 * 60));
        assert!(session_still_running(0, 50, 99 * 60));
        assert!(!session_still_running(0, 50, 100 * 60));
    }
}
