package com.sirenless.app.guardian;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;

import java.util.Arrays;
import java.util.Collections;
import java.util.List;
import java.util.Set;
import org.junit.Test;

public class RulesTest {
    private static Rules.Rule app(String pkg, String scope) {
        return new Rules.Rule("app", pkg, scope, null);
    }

    @Test
    public void sessionRulesOnlyDuringSession() {
        List<Rules.Rule> rules = Collections.singletonList(app("com.google.android.youtube", "session"));
        assertTrue(Rules.blockedPackages(rules, false, 1, 600).isEmpty());
        assertTrue(Rules.blockedPackages(rules, true, 1, 600).contains("com.google.android.youtube"));
    }

    @Test
    public void alwaysRulesAlwaysApply() {
        Set<String> s = Rules.blockedPackages(Collections.singletonList(app("com.zhiliaoapp.musically", "always")), false, 3, 0);
        assertEquals(1, s.size());
    }

    @Test
    public void ignoresNonAppKinds() {
        List<Rules.Rule> rules = Arrays.asList(
            new Rules.Rule("domain", "youtube.com", "always", null),
            new Rules.Rule("process", "WhatsApp.exe", "always", null));
        assertTrue(Rules.blockedPackages(rules, true, 0, 0).isEmpty());
    }

    @Test
    public void normalisesPackageNames() {
        Set<String> s = Rules.blockedPackages(Collections.singletonList(app("  Com.Instagram.Android ", "always")), false, 0, 0);
        assertTrue(s.contains("com.instagram.android"));
    }

    @Test
    public void scheduleSameDay() {
        List<Rules.Window> w = Collections.singletonList(new Rules.Window(new int[] {1}, 9 * 60, 12 * 60));
        assertTrue(Rules.inSchedule(w, 1, 10 * 60));
        assertFalse(Rules.inSchedule(w, 1, 12 * 60));
        assertFalse(Rules.inSchedule(w, 2, 10 * 60));
    }

    @Test
    public void scheduleCrossingMidnight() {
        List<Rules.Window> w = Collections.singletonList(new Rules.Window(new int[] {1}, 23 * 60, 7 * 60));
        assertTrue(Rules.inSchedule(w, 1, 23 * 60 + 30));
        assertTrue(Rules.inSchedule(w, 2, 6 * 60));
        assertFalse(Rules.inSchedule(w, 2, 8 * 60));
        assertFalse(Rules.inSchedule(w, 1, 6 * 60));
    }

    @Test
    public void offlineGrace() {
        assertTrue(Rules.sessionRunning(0, 50, 99 * 60_000L));
        assertFalse(Rules.sessionRunning(0, 50, 100 * 60_000L));
    }
}
