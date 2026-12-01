package com.sirenless.app.guardian;

import android.app.NotificationManager;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.os.PowerManager;
import android.provider.Settings;
import androidx.core.app.NotificationManagerCompat;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/** JS bridge: `registerPlugin('Guardian')` in apps/ui/src/lib/android.ts. */
@CapacitorPlugin(name = "Guardian")
public class GuardianPlugin extends Plugin {

    @PluginMethod
    public void configure(PluginCall call) {
        String url = call.getString("supabaseUrl");
        String key = call.getString("publishableKey");
        String id = call.getString("deviceId");
        String secret = call.getString("deviceSecret");
        if (url == null || key == null || id == null || secret == null) {
            call.reject("missing configuration");
            return;
        }
        GuardianState.save(getContext(), url, key, id, secret);
        GuardianService.start(getContext());
        call.resolve(statusObject());
    }

    @PluginMethod
    public void start(PluginCall call) {
        if (!GuardianState.load(getContext()).ok()) {
            call.reject("not configured");
            return;
        }
        GuardianService.start(getContext());
        call.resolve(statusObject());
    }

    @PluginMethod
    public void status(PluginCall call) {
        call.resolve(statusObject());
    }

    /** which: accessibility | dnd | listener | battery | notifications */
    @PluginMethod
    public void openSettings(PluginCall call) {
        String which = call.getString("which", "");
        Context c = getContext();
        Intent i;
        switch (which) {
            case "accessibility":
                i = new Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS);
                break;
            case "dnd":
                i = new Intent(Settings.ACTION_NOTIFICATION_POLICY_ACCESS_SETTINGS);
                break;
            case "listener":
                i = new Intent("android.settings.ACTION_NOTIFICATION_LISTENER_SETTINGS");
                break;
            case "battery":
                i = new Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, Uri.parse("package:" + c.getPackageName()));
                break;
            case "notifications":
                i = new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE, c.getPackageName());
                break;
            default:
                call.reject("unknown settings page");
                return;
        }
        i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        c.startActivity(i);
        call.resolve();
    }

    /** Device Owner only: also block USB debugging (adb). Removing the owner then needs a factory reset. */
    @PluginMethod
    public void hardenFully(PluginCall call) {
        if (!GuardianService.isDeviceOwner(getContext())) {
            call.reject("Sirenless is not Device Owner");
            return;
        }
        GuardianAdminReceiver.harden(getContext(), true);
        call.resolve(statusObject());
    }

    private JSObject statusObject() {
        Context c = getContext();
        JSObject o = new JSObject();
        o.put("configured", GuardianState.load(c).ok());
        o.put("deviceOwner", GuardianService.isDeviceOwner(c));
        o.put("accessibility", accessibilityEnabled(c));
        o.put("listener", NotificationManagerCompat.getEnabledListenerPackages(c).contains(c.getPackageName()));
        NotificationManager nm = c.getSystemService(NotificationManager.class);
        o.put("dnd", Build.VERSION.SDK_INT >= 23 && nm.isNotificationPolicyAccessGranted());
        o.put("notifications", NotificationManagerCompat.from(c).areNotificationsEnabled());
        PowerManager pm = c.getSystemService(PowerManager.class);
        o.put("battery", pm != null && pm.isIgnoringBatteryOptimizations(c.getPackageName()));
        o.put("sessionActive", GuardianState.sessionActive);
        o.put("blockedCount", GuardianState.blocked.size());
        o.put("ownerCommand", "adb shell dpm set-device-owner " + c.getPackageName() + "/.guardian.GuardianAdminReceiver");
        return o;
    }

    private static boolean accessibilityEnabled(Context c) {
        String enabled = Settings.Secure.getString(c.getContentResolver(), Settings.Secure.ENABLED_ACCESSIBILITY_SERVICES);
        if (enabled == null) return false;
        String me = new ComponentName(c, GuardianAccessibilityService.class).flattenToString();
        for (String s : enabled.split(":")) if (s.equalsIgnoreCase(me)) return true;
        return false;
    }
}
