package com.suzi.ledger;

import android.app.Activity;
import android.app.ActivityManager;
import android.content.Context;
import android.content.Intent;
import android.database.Cursor;
import android.net.Uri;
import android.os.Build;
import android.os.StatFs;
import android.provider.OpenableColumns;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.BufferedInputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.Arrays;

/**
 * Optional 100% on-device LLM runtime (llama.cpp official Android arm64 build).
 * The signed APK ships no model weights. A GGUF model chosen by the user is copied
 * into app-private storage and evaluated on the phone CPU. This class only talks to
 * 127.0.0.1 loopback; it has no cloud API endpoint or API key.
 */
final class LocalAiManager {
    static final int REQ_MODEL_IMPORT = 1005;
    private static final int PORT = 18080;
    private static final long MIN_MODEL_BYTES = 64L * 1024L * 1024L;
    private final MainActivity activity;
    private volatile Process server;
    private volatile boolean ready = false;
    private volatile boolean starting = false;
    private volatile boolean importing = false;
    private volatile long copied = 0;
    private volatile long total = 0;
    private volatile String error = "";
    private final StringBuilder logTail = new StringBuilder();
    private final Object logLock = new Object();

    LocalAiManager(MainActivity a) { this.activity = a; }

    private File modelFile() { return new File(new File(activity.getFilesDir(), "models"), "model.gguf"); }
    private String nativeDir() { return activity.getApplicationInfo().nativeLibraryDir; }
    private boolean runtimePresent() { return new File(nativeDir(), "libllama_server.so").isFile() && new File(nativeDir(), "libllama.cpp.so.txt").exists() == false; }

    String statusJson() {
        JSONObject o = new JSONObject();
        try {
            File m = modelFile();
            File launcher = new File(nativeDir(), "libllama_server.so");
            Process p = server;
            boolean running = p != null && p.isAlive();
            o.put("nativeAvailable", launcher.isFile() && Arrays.asList(Build.SUPPORTED_ABIS).contains("arm64-v8a"));
            o.put("abi", String.join(",", Build.SUPPORTED_ABIS));
            o.put("modelReady", m.isFile() && m.length() >= MIN_MODEL_BYTES);
            o.put("modelBytes", m.isFile() ? m.length() : 0L);
            o.put("importing", importing);
            o.put("copiedBytes", copied);
            o.put("totalBytes", total);
            o.put("running", running);
            o.put("starting", starting);
            o.put("ready", ready && running);
            o.put("error", error == null ? "" : error);
            o.put("port", PORT);
            ActivityManager am = (ActivityManager) activity.getSystemService(Context.ACTIVITY_SERVICE);
            ActivityManager.MemoryInfo mi = new ActivityManager.MemoryInfo();
            if (am != null) am.getMemoryInfo(mi);
            o.put("totalMem", mi.totalMem);
            o.put("availMem", mi.availMem);
            o.put("lowMemory", mi.lowMemory);
            StatFs sf = new StatFs(activity.getFilesDir().getAbsolutePath());
            o.put("freeBytes", sf.getAvailableBytes());
            synchronized (logLock) { o.put("log", logTail.length() > 2400 ? logTail.substring(logTail.length() - 2400) : logTail.toString()); }
        } catch (Exception e) {
            try { o.put("error", "状态读取失败：" + e.getMessage()); } catch (Exception ignored) { }
        }
        return o.toString();
    }

    void ensureStarted() {
        if (server != null && server.isAlive()) return;
        if (importing) return;
        if (!runtimePresent()) { error = "安装包缺少 arm64 本地推理引擎"; return; }
        File model = modelFile();
        if (!model.isFile() || model.length() < MIN_MODEL_BYTES) { error = "还没有导入 GGUF 离线模型"; return; }
        starting = true; ready = false; error = "";
        synchronized (logLock) { logTail.setLength(0); }
        try {
            int cores = Runtime.getRuntime().availableProcessors();
            int threads = Math.max(2, Math.min(6, cores / 2));
            String[] cmd = new String[]{
                    new File(nativeDir(), "libllama_server.so").getAbsolutePath(),
                    "-m", model.getAbsolutePath(),
                    "--host", "127.0.0.1", "--port", String.valueOf(PORT),
                    "-c", "4096", "-t", String.valueOf(threads), "-ngl", "0",
                    "--jinja", "--reasoning-budget", "0", "--reasoning-format", "none", "--no-webui"
            };
            ProcessBuilder pb = new ProcessBuilder(cmd);
            pb.directory(activity.getFilesDir());
            pb.redirectErrorStream(true);
            pb.environment().put("LD_LIBRARY_PATH", nativeDir());
            pb.environment().put("GGML_BACKEND_PATH", nativeDir());
            final Process proc = pb.start();
            server = proc;
            Thread logger = new Thread(() -> {
                try (InputStream is = proc.getInputStream()) {
                    byte[] buf = new byte[1024]; int n;
                    while ((n = is.read(buf)) != -1) {
                        String s = new String(buf, 0, n, StandardCharsets.UTF_8);
                        synchronized (logLock) {
                            logTail.append(s);
                            if (logTail.length() > 5000) logTail.delete(0, logTail.length() - 3500);
                        }
                    }
                } catch (Exception ignored) { }
                if (!ready && server == proc) {
                    starting = false;
                    try { int code = proc.waitFor(); if (error == null || error.isEmpty()) error = "本地引擎已退出（" + code + "）"; }
                    catch (Exception e) { error = "本地引擎已停止"; }
                }
            }, "suzi-local-llm-log");
            logger.setDaemon(true); logger.start();
            Thread waiter = new Thread(() -> {
                long deadline = System.currentTimeMillis() + 240000L;
                while (System.currentTimeMillis() < deadline) {
                    if (server != proc) return;
                    if (!proc.isAlive()) { starting = false; if (error == null || error.isEmpty()) error = "模型加载失败，请查看日志或换较小模型"; return; }
                    if (httpGetOk("http://127.0.0.1:" + PORT + "/health")) {
                        ready = true; starting = false; error = ""; return;
                    }
                    try { Thread.sleep(450); } catch (InterruptedException e) { return; }
                }
                starting = false; error = "模型加载超时，手机内存可能不足";
            }, "suzi-local-llm-wait");
            waiter.setDaemon(true); waiter.start();
        } catch (Exception e) {
            starting = false; ready = false;
            error = "启动本地引擎失败：" + e.getMessage();
        }
    }

    private static boolean httpGetOk(String url) {
        HttpURLConnection c = null;
        try {
            c = (HttpURLConnection) new URL(url).openConnection();
            c.setConnectTimeout(700); c.setReadTimeout(900); c.setRequestMethod("GET");
            int code = c.getResponseCode();
            InputStream is = code >= 400 ? c.getErrorStream() : c.getInputStream();
            if (is != null) { try { while (is.read() != -1) { } } finally { is.close(); } }
            return code == 200;
        } catch (Exception e) { return false; }
        finally { if (c != null) c.disconnect(); }
    }

    void stopServer() {
        ready = false; starting = false;
        Process p = server; server = null;
        if (p != null) { try { p.destroy(); } catch (Exception ignored) { } }
    }

    void pickModel() {
        if (importing) return;
        try {
            Intent i = new Intent(Intent.ACTION_OPEN_DOCUMENT);
            i.addCategory(Intent.CATEGORY_OPENABLE);
            // A single concrete MIME type keeps this in the system document picker instead of a photo picker.
            i.setType("application/octet-stream");
            i.putExtra(Intent.EXTRA_MIME_TYPES, new String[]{"application/octet-stream", "application/x-gguf", "application/gguf"});
            i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            activity.startActivityForResult(i, REQ_MODEL_IMPORT);
        } catch (Exception e) { error = "打开文件选择器失败：" + e.getMessage(); }
    }

    void openDownloadPage() {
        try {
            Intent i = new Intent(Intent.ACTION_VIEW, Uri.parse("https://modelscope.cn/models/Qwen/Qwen3-4B-GGUF/files"));
            activity.startActivity(i);
        } catch (Exception e) { error = "没有可用的浏览器：" + e.getMessage(); }
    }

    void handleImportResult(int resultCode, Intent data) {
        if (resultCode != Activity.RESULT_OK || data == null || data.getData() == null) {
            activity.evalJs("window.SuziLocalAi&&window.SuziLocalAi.onImportDone(false,'已取消导入');");
            return;
        }
        final Uri uri = data.getData();
        importing = true; copied = 0; total = 0; error = "";
        stopServer();
        new Thread(() -> importModel(uri), "suzi-local-model-import").start();
    }

    private void importModel(Uri uri) {
        File tmp = new File(activity.getFilesDir(), "models/model.importing");
        File dir = new File(activity.getFilesDir(), "models");
        if (!dir.isDirectory() && !dir.mkdirs()) { finishImport(false, "无法创建模型目录"); return; }
        try {
            String display = "model.gguf";
            Cursor cur = activity.getContentResolver().query(uri, null, null, null, null);
            if (cur != null) {
                try { if (cur.moveToFirst()) { int ix = cur.getColumnIndex(OpenableColumns.DISPLAY_NAME); if (ix >= 0) display = cur.getString(ix); } } finally { cur.close(); }
            }
            long declared = -1;
            cur = activity.getContentResolver().query(uri, null, null, null, null);
            if (cur != null) { try { if (cur.moveToFirst()) { int ix = cur.getColumnIndex(OpenableColumns.SIZE); if (ix >= 0 && !cur.isNull(ix)) declared = cur.getLong(ix); } } finally { cur.close(); } }
            total = Math.max(0, declared);
            if (declared > 0) {
                StatFs sf = new StatFs(dir.getAbsolutePath());
                if (sf.getAvailableBytes() < declared + 80L * 1024L * 1024L) { finishImport(false, "手机可用空间不足，还需要约 " + ((declared + 80L * 1024L * 1024L - sf.getAvailableBytes()) / (1024 * 1024)) + " MB"); return; }
            }
            InputStream raw = activity.getContentResolver().openInputStream(uri);
            if (raw == null) { finishImport(false, "无法读取所选文件"); return; }
            try (InputStream in = new BufferedInputStream(raw, 1024 * 1024); FileOutputStream out = new FileOutputStream(tmp)) {
                byte[] head = new byte[4];
                int got = 0;
                while (got < 4) { int n = in.read(head, got, 4 - got); if (n < 0) break; got += n; }
                if (got < 4 || head[0] != 'G' || head[1] != 'G' || head[2] != 'U' || head[3] != 'F') { finishImport(false, "这不是有效的 GGUF 模型文件（请选择 .gguf 文件）"); return; }
                out.write(head);
                copied = 4;
                byte[] buf = new byte[1024 * 1024]; int n; long lastPush = 0;
                while ((n = in.read(buf)) != -1) {
                    out.write(buf, 0, n); copied += n;
                    long now = System.currentTimeMillis();
                    if (now - lastPush > 350) { lastPush = now; pushProgress(); }
                }
                out.flush();
            }
            if (copied < MIN_MODEL_BYTES) { tmp.delete(); finishImport(false, "模型文件太小（" + (copied / 1048576) + " MB），请选择完整的 Qwen3-4B GGUF"); return; }
            if (declared > 0 && copied != declared) { tmp.delete(); finishImport(false, "复制不完整：应为 " + declared + " 字节，实际 " + copied); return; }
            File dst = modelFile();
            if (dst.exists()) dst.delete();
            if (!tmp.renameTo(dst)) { finishImport(false, "保存模型失败，请检查存储空间"); return; }
            total = copied;
            importing = false;
            pushProgress();
            finishImport(true, "已导入 " + display + "，" + (copied / 1048576) + " MB。模型只保存在本机。");
            ensureStarted();
        } catch (Exception e) {
            try { tmp.delete(); } catch (Exception ignored) { }
            finishImport(false, "导入失败：" + e.getMessage());
        }
    }

    private void finishImport(boolean ok, String msg) {
        importing = false;
        if (!ok) error = msg;
        activity.evalJs("window.SuziLocalAi&&window.SuziLocalAi.onImportDone(" + ok + "," + JSONObject.quote(msg) + ");");
    }
    private void pushProgress() {
        activity.evalJs("window.SuziLocalAi&&window.SuziLocalAi.onImportProgress(" + copied + "," + total + ");");
    }

    void chat(String requestJson) {
        new Thread(() -> {
            String id = "";
            try {
                JSONObject req = new JSONObject(requestJson);
                id = req.optString("id", "");
                if (!ready || server == null || !server.isAlive()) { deliverChat(id, false, "", error == null || error.isEmpty() ? "本地模型尚未就绪" : error); return; }
                JSONArray inMsgs = req.optJSONArray("messages");
                JSONArray msgs = new JSONArray();
                if (inMsgs != null) for (int i = 0; i < inMsgs.length(); i++) {
                    JSONObject m = inMsgs.getJSONObject(i);
                    JSONObject x = new JSONObject(); x.put("role", m.optString("role", "user")); x.put("content", m.optString("content", "")); msgs.put(x);
                }
                JSONObject body = new JSONObject();
                body.put("model", "local-gguf"); body.put("messages", msgs); body.put("stream", false);
                body.put("max_tokens", Math.max(32, Math.min(1024, req.optInt("maxTokens", 360))));
                body.put("temperature", req.optDouble("temperature", 0.35));
                body.put("top_p", 0.9);
                byte[] bytes = body.toString().getBytes(StandardCharsets.UTF_8);
                HttpURLConnection c = (HttpURLConnection) new URL("http://127.0.0.1:" + PORT + "/v1/chat/completions").openConnection();
                c.setConnectTimeout(5000); c.setReadTimeout(360000); c.setRequestMethod("POST"); c.setDoOutput(true);
                c.setRequestProperty("Content-Type", "application/json; charset=utf-8"); c.setFixedLengthStreamingMode(bytes.length);
                try (OutputStream os = c.getOutputStream()) { os.write(bytes); }
                int code = c.getResponseCode();
                InputStream is = code >= 400 ? c.getErrorStream() : c.getInputStream();
                StringBuilder sb = new StringBuilder();
                if (is != null) { try (java.io.BufferedReader br = new java.io.BufferedReader(new java.io.InputStreamReader(is, StandardCharsets.UTF_8))) { String line; while ((line = br.readLine()) != null) sb.append(line); } }
                c.disconnect();
                if (code != 200) throw new Exception("engine HTTP " + code + ": " + sb.toString().substring(0, Math.min(300, sb.length())));
                JSONObject root = new JSONObject(sb.toString());
                String content = root.optJSONArray("choices").getJSONObject(0).getJSONObject("message").optString("content", "");
                // Qwen3 templates may emit an empty <think></think> plus a stray closing tag.
                // Keep only the final user-facing answer after the last closing think marker.
                int lastThinkEnd = content.lastIndexOf("</think>");
                if (lastThinkEnd >= 0) content = content.substring(lastThinkEnd + "</think>".length());
                content = content.replaceAll("(?s)<think>.*?</think>", "").trim();
                if (content.isEmpty()) throw new Exception("模型没有返回内容");
                deliverChat(id, true, content, "");
            } catch (Exception e) {
                deliverChat(id, false, "", e.getMessage() == null ? "本地推理失败" : e.getMessage());
            }
        }, "suzi-local-llm-chat").start();
    }

    private void deliverChat(String id, boolean ok, String content, String msg) {
        String js = "window.SuziLocalAi&&window.SuziLocalAi.onResult(" + JSONObject.quote(id) + "," + ok + "," + JSONObject.quote(content) + "," + JSONObject.quote(msg) + ");";
        activity.evalJs(js);
    }
}
