package com.sirenless.app.guardian;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/** Guardian comes back after every reboot (and after app updates). */
public class BootReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context context, Intent intent) {
        String a = intent.getAction();
        if (Intent.ACTION_BOOT_COMPLETED.equals(a) || Intent.ACTION_MY_PACKAGE_REPLACED.equals(a)) {
            if (GuardianState.load(context).ok()) GuardianService.start(context);
        }
    }
}
