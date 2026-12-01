package com.sirenless.app.guardian;

import android.app.admin.DeviceAdminReceiver;
import android.app.admin.DevicePolicyManager;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.os.UserManager;

/**
 * Device Owner receiver. Set once over adb:
 *   adb shell dpm set-device-owner com.sirenless.app/.guardian.GuardianAdminReceiver
 * As owner, Sirenless can't be uninstalled and safe mode is disabled. Debugging stays enabled
 * (so the owner can still be removed over adb); hardenFully() adds that lock on request.
 */
public class GuardianAdminReceiver extends DeviceAdminReceiver {

    @Override
    public void onEnabled(Context context, Intent intent) {
        harden(context, false);
    }

    static void harden(Context c, boolean full) {
        DevicePolicyManager dpm = c.getSystemService(DevicePolicyManager.class);
        if (dpm == null || !dpm.isDeviceOwnerApp(c.getPackageName())) return;
        ComponentName admin = new ComponentName(c, GuardianAdminReceiver.class);
        dpm.setUninstallBlocked(admin, c.getPackageName(), true);
        dpm.addUserRestriction(admin, UserManager.DISALLOW_SAFE_BOOT);
        if (full) dpm.addUserRestriction(admin, UserManager.DISALLOW_DEBUGGING_FEATURES);
    }
}
