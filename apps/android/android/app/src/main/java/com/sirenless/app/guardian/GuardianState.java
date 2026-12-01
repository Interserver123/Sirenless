package com.sirenless.app.guardian;

import android.content.Context;
import android.content.SharedPreferences;
import java.util.Collections;
import java.util.HashMap;
import java.util.Map;
import java.util.Set;
import java.util.TreeSet;

/** Shared in-process state + device credentials. The service writes it; the blocker reads it. */
public final class GuardianState {
    private GuardianState() {}

    private static final String PREFS = "sirenless_guardian";
    private static final long URGE_DEDUPE_MS = 60_000L;

    static volatile boolean sessionActive = false;
    static volatile Set<String> blocked = Collections.emptySet();
    static volatile boolean accessibilityConnected = false;
    /** Last app seen in front (from accessibility events), so a session can evict it on start. */
    static volatile String foregroundPkg = null;
    static volatile java.lang.ref.WeakReference<GuardianAccessibilityService> blocker = new java.lang.ref.WeakReference<>(null);
    private static final Map<String, Long> lastUrge = new HashMap<>();

    /** Called whenever the blocked set changes: evict a blocked app that is already open. */
    static void enforceNow() {
        GuardianAccessibilityService s = blocker.get();
        String fg = foregroundPkg;
        if (s != null && fg != null && isBlocked(fg)) s.kick(fg);
    }

    public static boolean isBlocked(String pkg) {
        return pkg != null && blocked.contains(pkg.toLowerCase());
    }

    static synchronized boolean shouldReportUrge(String pkg) {
        long now = System.currentTimeMillis();
        Long t = lastUrge.get(pkg);
        if (t != null && now - t < URGE_DEDUPE_MS) return false;
        lastUrge.put(pkg, now);
        return true;
    }

    static void setBlocked(Set<String> pkgs) {
        blocked = Collections.unmodifiableSet(new TreeSet<>(pkgs));
    }

    // ───────── credentials (app-private storage) ─────────
    public static final class Config {
        public final String url;
        public final String key;
        public final String deviceId;
        public final String secret;

        Config(String url, String key, String deviceId, String secret) {
            this.url = url;
            this.key = key;
            this.deviceId = deviceId;
            this.secret = secret;
        }

        boolean ok() {
            return url != null && key != null && deviceId != null && secret != null;
        }
    }

    public static boolean configured(Context c) {
        return load(c).ok();
    }

    static Config load(Context c) {
        SharedPreferences p = c.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        return new Config(p.getString("url", null), p.getString("key", null), p.getString("device_id", null), p.getString("secret", null));
    }

    static void save(Context c, String url, String key, String deviceId, String secret) {
        c.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit()
            .putString("url", url).putString("key", key)
            .putString("device_id", deviceId).putString("secret", secret)
            .apply();
    }
}
