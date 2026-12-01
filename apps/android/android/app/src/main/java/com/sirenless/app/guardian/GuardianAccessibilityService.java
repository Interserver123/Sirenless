package com.sirenless.app.guardian;

import android.accessibilityservice.AccessibilityService;
import android.content.Intent;
import android.os.Handler;
import android.os.Looper;
import android.view.accessibility.AccessibilityEvent;
import android.widget.Toast;
import java.lang.ref.WeakReference;

/**
 * Fallback blocker when Sirenless is not Device Owner: the moment a blocked app comes to the
 * foreground during a session, send the user to the home screen and log the urge.
 * Reads only the package name of the foreground window. No screen content is read.
 */
public class GuardianAccessibilityService extends AccessibilityService {
    private static final long TOAST_EVERY_MS = 4_000L;
    private final Handler main = new Handler(Looper.getMainLooper());
    private long lastToast = 0;

    @Override
    protected void onServiceConnected() {
        GuardianState.accessibilityConnected = true;
        GuardianState.blocker = new WeakReference<>(this);
        GuardianState.enforceNow();
    }

    @Override
    public void onAccessibilityEvent(AccessibilityEvent e) {
        if (e.getEventType() != AccessibilityEvent.TYPE_WINDOW_STATE_CHANGED || e.getPackageName() == null) return;
        String pkg = e.getPackageName().toString();
        if (pkg.equals(getPackageName())) return;
        GuardianState.foregroundPkg = pkg;
        if (GuardianState.isBlocked(pkg)) kick(pkg);
    }

    /** Send the user home. Safe to call from any thread. */
    void kick(String pkg) {
        main.post(() -> {
            performGlobalAction(GLOBAL_ACTION_HOME);
            long now = System.currentTimeMillis();
            if (now - lastToast > TOAST_EVERY_MS) { // one toast per attempt, not a burst
                lastToast = now;
                Toast.makeText(this, "Sirenless: blocked during focus. Back to work.", Toast.LENGTH_SHORT).show();
            }
        });
        if (GuardianState.shouldReportUrge(pkg)) {
            GuardianState.Config cfg = GuardianState.load(this);
            if (cfg.ok()) new Thread(() -> Api.report(cfg, "urge", pkg, "")).start();
        }
    }

    @Override
    public void onInterrupt() {}

    @Override
    public boolean onUnbind(Intent intent) {
        GuardianState.accessibilityConnected = false;
        GuardianState.blocker = new WeakReference<>(null);
        if (GuardianState.sessionActive) {
            GuardianState.Config cfg = GuardianState.load(this);
            if (cfg.ok()) new Thread(() -> Api.report(cfg, "accessibility_disabled", "android", "accessibility turned off during a session")).start();
        }
        return super.onUnbind(intent);
    }
}
