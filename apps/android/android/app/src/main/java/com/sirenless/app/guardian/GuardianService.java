package com.sirenless.app.guardian;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.app.admin.DevicePolicyManager;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.os.Build;
import android.os.Handler;
import android.os.HandlerThread;
import android.os.IBinder;
import androidx.core.app.NotificationCompat;
import androidx.core.app.ServiceCompat;
import com.sirenless.app.MainActivity;
import java.util.ArrayList;
import java.util.Calendar;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Foreground service: every 15 s polls guardian_poll (heartbeat + rules + active session), then
 *  - Device Owner: suspends blocked packages system-wide (strongest; icon greys out, can't open)
 *  - always: publishes the blocked set for the AccessibilityService fallback + notification listener
 *  - DND "priority": only phone calls ring during a session (restored afterwards)
 */
public class GuardianService extends Service {
    private static final String CHANNEL = "guardian";
    private static final int NOTIF_ID = 7001;
    private static final long POLL_MS = 15_000L;

    private HandlerThread thread;
    private Handler handler;
    private final Set<String> suspended = new HashSet<>();
    private String sessionId = null;
    private String reportedBlindFor = null;
    private long sessionFirstSeen = 0;
    private int sessionPlanned = 0;
    private List<Rules.Rule> lastRules = new ArrayList<>();
    private Integer savedFilter = null;
    private NotificationManager.Policy savedPolicy = null;

    public static void start(Context c) {
        Intent i = new Intent(c, GuardianService.class);
        if (Build.VERSION.SDK_INT >= 26) c.startForegroundService(i);
        else c.startService(i);
    }

    @Override
    public void onCreate() {
        super.onCreate();
        NotificationManager nm = getSystemService(NotificationManager.class);
        if (Build.VERSION.SDK_INT >= 26 && nm.getNotificationChannel(CHANNEL) == null) {
            NotificationChannel ch = new NotificationChannel(CHANNEL, "Guardian", NotificationManager.IMPORTANCE_LOW);
            ch.setDescription("Shows when Sirenless Guardian is on watch");
            nm.createNotificationChannel(ch);
        }
        int type = Build.VERSION.SDK_INT >= 34 ? ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE : 0;
        ServiceCompat.startForeground(this, NOTIF_ID, notification("On watch", "Waiting for your next focus session"), type);
        thread = new HandlerThread("guardian");
        thread.start();
        handler = new Handler(thread.getLooper());
        handler.post(this::tick);
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        return START_STICKY; // restarted by the system if killed
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }

    @Override
    public void onDestroy() {
        GuardianState.Config cfg = GuardianState.load(this);
        if (GuardianState.sessionActive && cfg.ok()) {
            new Thread(() -> Api.report(cfg, "service_stopped", "android", "Guardian service stopped during an active session")).start();
        }
        if (thread != null) thread.quitSafely();
        super.onDestroy();
    }

    private Notification notification(String title, String text) {
        PendingIntent open = PendingIntent.getActivity(this, 0, new Intent(this, MainActivity.class), PendingIntent.FLAG_IMMUTABLE);
        return new NotificationCompat.Builder(this, CHANNEL)
            .setSmallIcon(android.R.drawable.ic_lock_idle_lock)
            .setContentTitle("Sirenless · " + title)
            .setContentText(text)
            .setOngoing(true)
            .setContentIntent(open)
            .setForegroundServiceBehavior(NotificationCompat.FOREGROUND_SERVICE_IMMEDIATE)
            .build();
    }

    private void tick() {
        try {
            GuardianState.Config cfg = GuardianState.load(this);
            if (cfg.ok()) {
                try {
                    JSONObject st = Api.poll(cfg);
                    JSONObject s = st.optJSONObject("session");
                    if (s != null) {
                        String id = s.optString("id");
                        if (!id.equals(sessionId)) {
                            sessionId = id;
                            sessionFirstSeen = System.currentTimeMillis();
                        }
                        sessionPlanned = s.optInt("planned_minutes", 50);
                    } else {
                        sessionId = null;
                    }
                    lastRules = parseRules(st.optJSONArray("rules"));
                } catch (Exception offline) {
                    // keep the last known state; Rules.sessionRunning bounds how long we enforce offline
                }
                apply(cfg);
            }
        } finally {
            handler.postDelayed(this::tick, POLL_MS);
        }
    }

    private void apply(GuardianState.Config cfg) {
        boolean active = sessionId != null && Rules.sessionRunning(sessionFirstSeen, sessionPlanned, System.currentTimeMillis());
        Calendar now = Calendar.getInstance();
        int weekday = now.get(Calendar.DAY_OF_WEEK) - 1; // Calendar: 1 = Sunday
        int minute = now.get(Calendar.HOUR_OF_DAY) * 60 + now.get(Calendar.MINUTE);
        Set<String> pkgs = Rules.blockedPackages(lastRules, active, weekday, minute);
        pkgs.remove(getPackageName());

        boolean changed = active != GuardianState.sessionActive || !pkgs.equals(GuardianState.blocked);
        GuardianState.sessionActive = active;
        GuardianState.setBlocked(pkgs);
        if (changed) GuardianState.enforceNow(); // evict a blocked app that was already open when the session began
        applySuspension(pkgs);
        applyDnd(active);

        NotificationManager nm = getSystemService(NotificationManager.class);
        nm.notify(NOTIF_ID, active
            ? notification("Focus session", pkgs.size() + " apps blocked · only calls ring")
            : notification("On watch", "Waiting for your next focus session"));
        if (active && !GuardianState.accessibilityConnected && !isDeviceOwner(this) && !sessionId.equals(reportedBlindFor)) {
            reportedBlindFor = sessionId; // once per session
            Api.report(cfg, "accessibility_disabled", "android", "no blocker active during session");
        }
    }

    static boolean isDeviceOwner(Context c) {
        DevicePolicyManager dpm = c.getSystemService(DevicePolicyManager.class);
        return dpm != null && dpm.isDeviceOwnerApp(c.getPackageName());
    }

    private void applySuspension(Set<String> want) {
        if (Build.VERSION.SDK_INT < 24 || !isDeviceOwner(this)) return;
        DevicePolicyManager dpm = getSystemService(DevicePolicyManager.class);
        ComponentName admin = new ComponentName(this, GuardianAdminReceiver.class);
        Set<String> toSuspend = new HashSet<>(want);
        toSuspend.removeAll(suspended);
        Set<String> toRelease = new HashSet<>(suspended);
        toRelease.removeAll(want);
        try {
            if (!toSuspend.isEmpty()) {
                String[] failed = dpm.setPackagesSuspended(admin, toSuspend.toArray(new String[0]), true);
                toSuspend.removeAll(java.util.Arrays.asList(failed)); // not installed
                suspended.addAll(toSuspend);
            }
            if (!toRelease.isEmpty()) {
                dpm.setPackagesSuspended(admin, toRelease.toArray(new String[0]), false);
                suspended.removeAll(toRelease);
            }
        } catch (SecurityException ignored) {
            // lost device-owner status; accessibility fallback still works
        }
    }

    private void applyDnd(boolean active) {
        NotificationManager nm = getSystemService(NotificationManager.class);
        if (Build.VERSION.SDK_INT < 23 || !nm.isNotificationPolicyAccessGranted()) return;
        if (active && savedFilter == null) {
            savedFilter = nm.getCurrentInterruptionFilter();
            savedPolicy = nm.getNotificationPolicy();
            int cats = NotificationManager.Policy.PRIORITY_CATEGORY_CALLS | NotificationManager.Policy.PRIORITY_CATEGORY_REPEAT_CALLERS;
            nm.setNotificationPolicy(new NotificationManager.Policy(cats, NotificationManager.Policy.PRIORITY_SENDERS_ANY, NotificationManager.Policy.PRIORITY_SENDERS_ANY));
            nm.setInterruptionFilter(NotificationManager.INTERRUPTION_FILTER_PRIORITY);
        } else if (!active && savedFilter != null) {
            if (savedPolicy != null) nm.setNotificationPolicy(savedPolicy);
            nm.setInterruptionFilter(savedFilter);
            savedFilter = null;
            savedPolicy = null;
        }
    }

    private static List<Rules.Rule> parseRules(JSONArray arr) {
        List<Rules.Rule> out = new ArrayList<>();
        if (arr == null) return out;
        for (int i = 0; i < arr.length(); i++) {
            JSONObject r = arr.optJSONObject(i);
            if (r == null) continue;
            List<Rules.Window> sched = null;
            JSONArray s = r.optJSONArray("schedule");
            if (s != null) {
                sched = new ArrayList<>();
                for (int j = 0; j < s.length(); j++) {
                    JSONObject w = s.optJSONObject(j);
                    if (w == null) continue;
                    JSONArray d = w.optJSONArray("days");
                    int[] days = new int[d == null ? 0 : d.length()];
                    for (int k = 0; k < days.length; k++) days[k] = d.optInt(k);
                    sched.add(new Rules.Window(days, hhmm(w.optString("from")), hhmm(w.optString("to"))));
                }
            }
            out.add(new Rules.Rule(r.optString("kind"), r.optString("value"), r.optString("scope"), sched));
        }
        return out;
    }

    private static int hhmm(String s) {
        try {
            String[] p = s.split(":");
            return Integer.parseInt(p[0]) * 60 + Integer.parseInt(p[1]);
        } catch (Exception e) {
            return -1;
        }
    }
}
