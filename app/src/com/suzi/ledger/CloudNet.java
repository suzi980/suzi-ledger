package com.suzi.ledger;

import android.util.Base64;
import org.json.JSONObject;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;

/** Minimal HTTPS WebDAV file transport: GET / PUT / DELETE. Nutstore files live under the configured dav base URL. */
public final class CloudNet {
    private CloudNet() {}
    public static JSONObject request(JSONObject req) {
        JSONObject out = new JSONObject(); String id = req.optString("id"); String op = req.optString("op");
        try {
            out.put("id", id); String url = req.optString("url"); if (!url.startsWith("https://")) throw new IllegalArgumentException("只允许 HTTPS WebDAV 地址");
            HttpURLConnection c = (HttpURLConnection) new URL(url).openConnection(); c.setConnectTimeout(15000); c.setReadTimeout(45000); c.setUseCaches(false); c.setInstanceFollowRedirects(true);
            String auth = req.optString("user") + ":" + req.optString("password");
            c.setRequestProperty("Authorization", "Basic " + Base64.encodeToString(auth.getBytes(StandardCharsets.UTF_8), Base64.NO_WRAP));
            c.setRequestProperty("User-Agent", "SuziLedger/2.22 WebDAV Backup");
            if ("put".equals(op)) {
                c.setRequestMethod("PUT"); c.setDoOutput(true); c.setRequestProperty("Content-Type", "application/octet-stream"); byte[] data = Base64.decode(req.optString("dataBase64"), Base64.DEFAULT); c.setFixedLengthStreamingMode(data.length);
                try (OutputStream os = c.getOutputStream()) { os.write(data); os.flush(); }
            } else if ("delete".equals(op)) { c.setRequestMethod("DELETE"); }
            else { c.setRequestMethod("GET"); }
            int code = c.getResponseCode(); out.put("status", code);
            InputStream is = code >= 200 && code < 300 ? c.getInputStream() : c.getErrorStream(); ByteArrayOutputStream bos = new ByteArrayOutputStream(); if (is != null) { byte[] buf = new byte[16384]; int n; while ((n = is.read(buf)) > 0) bos.write(buf, 0, n); is.close(); }
            byte[] body = bos.toByteArray(); if (code >= 200 && code < 300) { out.put("ok", true); if ("get".equals(op)) out.put("dataBase64", Base64.encodeToString(body, Base64.NO_WRAP)); }
            else { out.put("ok", false); String msg = new String(body, StandardCharsets.UTF_8); if (msg.length() > 180) msg = msg.substring(0, 180); out.put("error", "WebDAV 返回 HTTP " + code + (code == 401 ? "（账号或应用密码不正确）" : code == 404 ? "（云端文件不存在）" : code == 507 ? "（云盘空间不足）" : "")); }
            c.disconnect();
        } catch (Exception e) { try { out.put("ok", false); out.put("error", e.getClass().getSimpleName() + ": " + String.valueOf(e.getMessage())); } catch (Exception ignored) {} }
        return out;
    }
}
