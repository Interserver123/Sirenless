package com.sirenless.app.guardian;

import java.util.Collection;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.TreeSet;

/**
 * Pure rule evaluation (no Android or org.json types) so it runs in plain JUnit tests.
 * Mirrors apps/guardian-svc/src/rules.rs: scope "always" | "session" | "schedule".
 * On Android, rules of kind "app" carry package names (e.g. com.google.android.youtube).
 */
public final class Rules {
    private Rules() {}

    public static final class Window {
        public final int[] days; // 0 = Sunday
        public final int from;   // minutes since midnight
        public final int to;

        public Window(int[] days, int from, int to) {
            this.days = days;
            this.from = from;
            this.to = to;
        }
    }

    public static final class Rule {
        public final String kind;
        public final String value;
        public final String scope;
        public final List<Window> schedule;

        public Rule(String kind, String value, String scope, List<Window> schedule) {
            this.kind = kind;
            this.value = value;
            this.scope = scope;
            this.schedule = schedule;
        }
    }

    private static boolean has(int[] days, int d) {
        for (int x : days) if (x == d) return true;
        return false;
    }

    /** Windows may cross midnight: the morning part belongs to the previous day's window. */
    public static boolean inSchedule(Collection<Window> schedule, int weekday, int minute) {
        if (schedule == null) return false;
        for (Window w : schedule) {
            if (w.from <= w.to) {
                if (has(w.days, weekday) && minute >= w.from && minute < w.to) return true;
            } else {
                int prev = (weekday + 6) % 7;
                if ((has(w.days, weekday) && minute >= w.from) || (has(w.days, prev) && minute < w.to)) return true;
            }
        }
        return false;
    }

    /** Package names to block right now. */
    public static Set<String> blockedPackages(List<Rule> rules, boolean sessionActive, int weekday, int minute) {
        Set<String> out = new TreeSet<>();
        for (Rule r : rules) {
            if (!"app".equals(r.kind)) continue; // domains need a VPN filter (not in v1); exes are Windows-only
            boolean applies;
            switch (r.scope) {
                case "always": applies = true; break;
                case "session": applies = sessionActive; break;
                case "schedule": applies = inSchedule(r.schedule, weekday, minute); break;
                default: applies = false;
            }
            if (applies && r.value != null && !r.value.trim().isEmpty()) out.add(r.value.trim().toLowerCase(Locale.ROOT));
        }
        return out;
    }

    /** Offline fallback: keep enforcing until 2× planned minutes after we first saw the session. */
    public static boolean sessionRunning(long firstSeenMs, int plannedMinutes, long nowMs) {
        return nowMs < firstSeenMs + plannedMinutes * 2L * 60_000L;
    }
}
