package com.sirenless.app.guardian;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import org.json.JSONObject;

/** Minimal Supabase RPC client: publishable key + per-device secret (same channel as guardian-svc). */
final class Api {
    private Api() {}

    static String rpc(GuardianState.Config cfg, String fn, JSONObject body) throws Exception {
        URL url = new URL(cfg.url.replaceAll("/+$", "") + "/rest/v1/rpc/" + fn);
        HttpURLConnection c = (HttpURLConnection) url.openConnection();
        c.setConnectTimeout(10_000);
        c.setReadTimeout(10_000);
        c.setRequestMethod("POST");
        c.setDoOutput(true);
        c.setRequestProperty("apikey", cfg.key);
        c.setRequestProperty("Content-Type", "application/json");
        try (OutputStream os = c.getOutputStream()) {
            os.write(body.toString().getBytes(StandardCharsets.UTF_8));
        }
        int code = c.getResponseCode();
        InputStream is = code < 400 ? c.getInputStream() : c.getErrorStream();
        ByteArrayOutputStream buf = new ByteArrayOutputStream();
        if (is != null) {
            byte[] b = new byte[4096];
            int n;
            while ((n = is.read(b)) > 0) buf.write(b, 0, n);
            is.close();
        }
        String text = buf.toString("UTF-8");
        if (code >= 400) throw new Exception("rpc " + fn + " → " + code + ": " + text);
        return text;
    }

    static JSONObject poll(GuardianState.Config cfg) throws Exception {
        JSONObject b = new JSONObject().put("p_device_id", cfg.deviceId).put("p_secret", cfg.secret);
        return new JSONObject(rpc(cfg, "guardian_poll", b));
    }

    static void report(GuardianState.Config cfg, String type, String target, String detail) {
        try {
            JSONObject b = new JSONObject()
                .put("p_device_id", cfg.deviceId).put("p_secret", cfg.secret)
                .put("p_type", type).put("p_target", target).put("p_detail", detail == null ? "" : detail);
            rpc(cfg, "guardian_report", b);
        } catch (Exception ignored) {
            // best effort; the heartbeat gap is the authoritative tamper signal
        }
    }
}
