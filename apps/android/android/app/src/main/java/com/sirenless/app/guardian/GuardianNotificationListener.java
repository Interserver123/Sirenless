package com.sirenless.app.guardian;

import android.service.notification.NotificationListenerService;
import android.service.notification.StatusBarNotification;

/** During a session, notifications from blocked apps are removed the moment they arrive. */
public class GuardianNotificationListener extends NotificationListenerService {
    @Override
    public void onNotificationPosted(StatusBarNotification sbn) {
        if (GuardianState.sessionActive && GuardianState.isBlocked(sbn.getPackageName())) {
            cancelNotification(sbn.getKey());
        }
    }
}
