package com.suzi.ledger;

import android.Manifest;
import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.ClipData;
import android.content.Intent;
import android.content.pm.ApplicationInfo;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.VibrationEffect;
import android.util.Base64;
import android.os.Vibrator;
import android.speech.RecognitionListener;
import android.speech.RecognizerIntent;
import android.speech.SpeechRecognizer;
import android.util.Log;
import android.view.View;
import android.view.Window;
import android.webkit.ConsoleMessage;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;

import org.json.JSONObject;

import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

/**
 * Native shell for Suzi Ledger, a local-first bookkeeping app.
 *
 * The UI is a bundled, offline-first WebView app (assets/www). Native code adds
 * system speech recognition, the document/photo picker for bill import and
 * receipt capture, haptics, and hardware back-button integration with the SPA.
 *
 * The helper classes are deliberately top-level package-private classes: this
 * keeps the APK buildable by the small d8 shipped with the local Android SDK.
 */
public class MainActivity extends Activity implements RecognitionListener {
    static final String TAG = "SuziLedger";
    static final int REQ_FILE_CHOOSER = 1001;
    static final int REQ_MIC_PERMISSION = 1002;
    static final int REQ_EXPORT_DOCUMENT = 1003;

    WebView webView;
    LocalAiManager localAi;
    private ValueCallback<Uri[]> pendingFileCallback;
    private String pendingExportContent = null;
    private byte[] pendingExportBytes = null;
    private String pendingExportName = "";
    private SpeechRecognizer speechRecognizer;
    boolean micPermissionPending = false;
    private boolean destroyed = false;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        Window window = getWindow();
        window.setStatusBarColor(Color.parseColor("#FFFAF7"));
        window.setNavigationBarColor(Color.parseColor("#FFFAF7"));
        window.getDecorView().setSystemUiVisibility(
                View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR | View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR);

        if ((getApplicationInfo().flags & ApplicationInfo.FLAG_DEBUGGABLE) != 0) {
            WebView.setWebContentsDebuggingEnabled(true);
        }
        // Offline edition: purge any LegacyAI session saved by earlier online builds.
        getSharedPreferences("suzi_direct_session_v1", MODE_PRIVATE).edit().clear().commit();

        webView = new WebView(this);
        webView.setBackgroundColor(Color.parseColor("#FFFAF7"));
        webView.setOverScrollMode(View.OVER_SCROLL_NEVER);
        WebSettings s = webView.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setAllowFileAccess(true);
        s.setAllowContentAccess(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setSupportZoom(false);
        s.setBuiltInZoomControls(false);
        s.setTextZoom(100);
        s.setCacheMode(WebSettings.LOAD_DEFAULT);
        s.setJavaScriptCanOpenWindowsAutomatically(false);
        s.setAllowFileAccessFromFileURLs(true);
        s.setAllowUniversalAccessFromFileURLs(false);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            s.setSafeBrowsingEnabled(false);
        }

        webView.setWebViewClient(new SuziWebViewClient(this));
        webView.setWebChromeClient(new SuziChromeClient(this));
        webView.addJavascriptInterface(new SuziNativeBridge(this), "SuziNative");
        setContentView(webView);
        webView.loadUrl("file:///android_asset/www/index.html");
        localAi = new LocalAiManager(this);
    }

    boolean openFileChooser(ValueCallback<Uri[]> filePathCallback, WebChromeClient.FileChooserParams params) {
        if (pendingFileCallback != null) pendingFileCallback.onReceiveValue(null);
        pendingFileCallback = filePathCallback;
        boolean imageOnly = true;
        String[] accepts = params.getAcceptTypes();
        if (accepts != null && accepts.length > 0) {
            boolean sawOne = false;
            for (String accept : accepts) {
                if (accept == null || accept.trim().isEmpty()) continue;
                sawOne = true;
                if (!accept.toLowerCase(Locale.ROOT).contains("image")) imageOnly = false;
            }
            if (!sawOne) imageOnly = false;
        }
        Intent intent = new Intent(Intent.ACTION_GET_CONTENT);
        intent.addCategory(Intent.CATEGORY_OPENABLE);
        intent.setType(imageOnly ? "image/*" : "*/*");
        if (!imageOnly) {
            intent.putExtra(Intent.EXTRA_MIME_TYPES, new String[]{
                    "text/csv", "text/comma-separated-values", "text/plain", "application/csv",
                    "application/vnd.ms-excel", "application/octet-stream"
            });
        }
        try {
            startActivityForResult(Intent.createChooser(intent, imageOnly ? "选择票据或截图" : "选择账单 CSV 文件"), REQ_FILE_CHOOSER);
            return true;
        } catch (ActivityNotFoundException e) {
            pendingFileCallback = null;
            Toast.makeText(this, "没有找到可用的文件选择器", Toast.LENGTH_SHORT).show();
            return false;
        }
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        if (requestCode == LocalAiManager.REQ_MODEL_IMPORT) {
            if (localAi != null) localAi.handleImportResult(resultCode, data);
            return;
        }
        if (requestCode == REQ_EXPORT_DOCUMENT) {
            final String content = pendingExportContent;
            final byte[] binary = pendingExportBytes;
            final String name = pendingExportName;
            pendingExportContent = null;
            pendingExportBytes = null;
            pendingExportName = "";
            if (content == null) return;
            if (resultCode != RESULT_OK || data == null || data.getData() == null) {
                deliverExportResult(false, true, name);
                return;
            }
            try (OutputStream os = getContentResolver().openOutputStream(data.getData())) {
                if (os == null) throw new java.io.IOException("empty output stream");
                os.write(binary != null ? binary : content.getBytes(StandardCharsets.UTF_8));
                os.flush();
                deliverExportResult(true, false, name);
            } catch (Exception e) {
                Log.e(TAG, "export write failed", e);
                deliverExportResult(false, false, "保存文件失败，请重新选择保存位置");
            }
            return;
        }
        if (requestCode == REQ_FILE_CHOOSER) {
            if (pendingFileCallback == null) {
                super.onActivityResult(requestCode, resultCode, data);
                return;
            }
            Uri[] results = null;
            if (resultCode == RESULT_OK && data != null) {
                if (data.getClipData() != null) {
                    ClipData clip = data.getClipData();
                    List<Uri> list = new ArrayList<>();
                    for (int i = 0; i < clip.getItemCount(); i++) {
                        Uri uri = clip.getItemAt(i).getUri();
                        if (uri != null) list.add(uri);
                    }
                    if (!list.isEmpty()) results = list.toArray(new Uri[0]);
                } else if (data.getData() != null) {
                    results = new Uri[]{data.getData()};
                }
            }
            pendingFileCallback.onReceiveValue(results);
            pendingFileCallback = null;
            return;
        }
        super.onActivityResult(requestCode, resultCode, data);
    }

    @Override
    public void onRequestPermissionsResult(int requestCode, String[] permissions, int[] grantResults) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults);
        if (requestCode == REQ_MIC_PERMISSION) {
            micPermissionPending = false;
            boolean granted = grantResults.length > 0 && grantResults[0] == PackageManager.PERMISSION_GRANTED;
            if (granted) startVoiceInternal();
            else sendVoiceEvent("onError", "需要麦克风权限才能语音记账，请在系统设置里允许录音");
        }
    }

    void startVoiceInternal() {
        if (destroyed) return;
        runOnUiThread(() -> {
            if (checkSelfPermission(Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) {
                micPermissionPending = true;
                requestPermissions(new String[]{Manifest.permission.RECORD_AUDIO}, REQ_MIC_PERMISSION);
                return;
            }
            if (!SpeechRecognizer.isRecognitionAvailable(this)) {
                sendVoiceEvent("onError", "这台手机没有可用的语音识别服务，可以直接打字记账");
                return;
            }
            try {
                if (speechRecognizer != null) {
                    speechRecognizer.destroy();
                    speechRecognizer = null;
                }
                speechRecognizer = SpeechRecognizer.createSpeechRecognizer(this);
                speechRecognizer.setRecognitionListener(this);
                Intent intent = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH);
                intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM);
                intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE, "zh-CN");
                intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE_PREFERENCE, "zh-CN");
                intent.putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, false);
                intent.putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 1);
                intent.putExtra(RecognizerIntent.EXTRA_CALLING_PACKAGE, getPackageName());
                speechRecognizer.startListening(intent);
            } catch (Exception e) {
                Log.e(TAG, "startVoice failed", e);
                sendVoiceEvent("onError", "语音识别启动失败，可以直接打字记账");
            }
        });
    }

    @Override public void onReadyForSpeech(Bundle params) { sendVoiceEvent("onStart"); }
    @Override public void onBeginningOfSpeech() { }
    @Override public void onRmsChanged(float rmsdB) { }
    @Override public void onBufferReceived(byte[] buffer) { }
    @Override public void onEndOfSpeech() { }
    @Override public void onEvent(int eventType, Bundle params) { }
    @Override public void onPartialResults(Bundle partialResults) { }

    @Override
    public void onError(int error) {
        String msg;
        switch (error) {
            case SpeechRecognizer.ERROR_NO_MATCH:
            case SpeechRecognizer.ERROR_SPEECH_TIMEOUT:
                msg = "没有听清，再说一次吧"; break;
            case SpeechRecognizer.ERROR_AUDIO:
                msg = "录音出了点问题，再试一次"; break;
            case SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS:
                msg = "需要麦克风权限才能语音记账"; break;
            case SpeechRecognizer.ERROR_NETWORK:
            case SpeechRecognizer.ERROR_NETWORK_TIMEOUT:
            case SpeechRecognizer.ERROR_SERVER:
                msg = "语音识别服务暂时连不上，可以直接打字记账"; break;
            default:
                msg = "语音识别暂时不可用，可以直接打字记账"; break;
        }
        sendVoiceEvent("onError", msg);
    }

    @Override
    public void onResults(Bundle results) {
        ArrayList<String> matches = results.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION);
        String text = (matches != null && !matches.isEmpty()) ? matches.get(0) : "";
        sendVoiceEvent("onResult", text);
    }

    private void sendVoiceEvent(String method, String... args) {
        if (webView == null || destroyed) return;
        StringBuilder js = new StringBuilder("window.SuziVoice && window.SuziVoice.").append(method).append('(');
        for (int i = 0; i < args.length; i++) {
            if (i > 0) js.append(',');
            js.append(JSONObject.quote(args[i] == null ? "" : args[i]));
        }
        js.append(");");
        final String script = js.toString();
        runOnUiThread(() -> {
            if (webView != null && !destroyed) webView.evaluateJavascript(script, null);
        });
    }

    void vibrateBriefly(int milliseconds) {
        try {
            Vibrator v = (Vibrator) getSystemService(VIBRATOR_SERVICE);
            if (v == null || !v.hasVibrator()) return;
            int ms = Math.max(10, Math.min(200, milliseconds));
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                v.vibrate(VibrationEffect.createOneShot(ms, VibrationEffect.DEFAULT_AMPLITUDE));
            } else {
                v.vibrate(ms);
            }
        } catch (Exception ignored) { }
    }

    void beginExport(String filename, String content) {
        if (pendingExportContent != null) {
            deliverExportResult(false, false, "已有一个导出任务正在进行，请先完成或取消");
            return;
        }
        pendingExportContent = content;
        pendingExportBytes = null;
        pendingExportName = filename;
        runOnUiThread(() -> {
            Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT);
            intent.addCategory(Intent.CATEGORY_OPENABLE);
            intent.setType("text/csv");
            intent.putExtra(Intent.EXTRA_TITLE, filename);
            try {
                startActivityForResult(intent, REQ_EXPORT_DOCUMENT);
            } catch (Exception e) {
                pendingExportContent = null;
                pendingExportName = "";
                deliverExportResult(false, false, "这台手机没有可用的文件保存器");
            }
        });
    }

    void beginBinaryExport(String filename, String base64) {
        if (pendingExportContent != null) { deliverExportResult(false, false, "已有一个导出任务正在进行，请先完成或取消"); return; }
        pendingExportBytes = Base64.decode(base64, Base64.DEFAULT);
        pendingExportContent = "";
        pendingExportName = filename;
        runOnUiThread(() -> {
            Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT);
            intent.addCategory(Intent.CATEGORY_OPENABLE);
            intent.setType("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
            intent.putExtra(Intent.EXTRA_TITLE, filename);
            try { startActivityForResult(intent, REQ_EXPORT_DOCUMENT); }
            catch (Exception e) { pendingExportContent = null; pendingExportBytes = null; deliverExportResult(false, false, "这台手机没有可用的文件保存器"); }
        });
    }

    void deliverExportResult(final boolean ok, final boolean cancelled, final String message) {
        runOnUiThread(() -> {
            if (webView == null || destroyed) return;
            final String script = "window.SuziExport&&window.SuziExport.onResult(" + ok + "," + cancelled + "," + JSONObject.quote(message == null ? "" : message) + ");";
            webView.evaluateJavascript(script, null);
        });
    }

    void evalJs(final String script) {
        runOnUiThread(() -> {
            if (webView != null && !destroyed) webView.evaluateJavascript(script, null);
        });
    }

    void cloudRequest(final String requestJson) {
        new Thread(() -> {
            String js;
            try {
                JSONObject req = new JSONObject(requestJson); String id = req.optString("id");
                JSONObject result = CloudNet.request(req);
                js = "window.SuziCloud&&window.SuziCloud.onResult(" + JSONObject.quote(id) + "," + JSONObject.quote(result.toString()) + ");";
            } catch (Exception e) { js = "window.SuziCloud&&window.SuziCloud.onResult(''," + JSONObject.quote("{\"ok\":false,\"error\":\"请求格式错误\"}") + ");"; }
            final String script = js;
            runOnUiThread(() -> { if (webView != null && !destroyed) webView.evaluateJavascript(script, null); });
        }, "suzi-cloud-backup").start();
    }

    @SuppressWarnings("deprecation")
    @Override
    public void onBackPressed() {
        if (webView == null) {
            super.onBackPressed();
            return;
        }
        webView.evaluateJavascript("(function(){try{return !!(window.SuziBack&&window.SuziBack());}catch(e){return false;}})()", value -> {
            if (!"true".equals(value)) {
                MainActivity.super.onBackPressed();
            }
        });
    }

    @Override
    protected void onDestroy() {
        destroyed = true;
        if (localAi != null) { try { localAi.stopServer(); } catch (Exception ignored) { } }
        if (speechRecognizer != null) {
            try { speechRecognizer.destroy(); } catch (Exception ignored) { }
            speechRecognizer = null;
        }
        if (pendingFileCallback != null) {
            pendingFileCallback.onReceiveValue(null);
            pendingFileCallback = null;
        }
        if (webView != null) {
            webView.removeJavascriptInterface("SuziNative");
            webView.stopLoading();
            webView.loadUrl("about:blank");
            webView.destroy();
            webView = null;
        }
        super.onDestroy();
    }
}

/** Opens external http(s) links in the system browser; keeps asset pages inside the WebView. */
class SuziWebViewClient extends WebViewClient {
    private final MainActivity activity;
    SuziWebViewClient(MainActivity activity) { this.activity = activity; }

    @Override
    public boolean shouldOverrideUrlLoading(WebView view, String url) {
        if (url == null) return false;
        if (url.startsWith("file:///android_asset/")) return false;
        if (url.startsWith("https://") || url.startsWith("http://")) {
            try {
                activity.startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(url)));
            } catch (ActivityNotFoundException ignored) { }
            return true;
        }
        return true;
    }
}

/** Bridges the HTML file inputs to Android's document picker and logs JS errors. */
class SuziChromeClient extends WebChromeClient {
    private final MainActivity activity;
    SuziChromeClient(MainActivity activity) { this.activity = activity; }

    @Override
    public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> filePathCallback, FileChooserParams params) {
        return activity.openFileChooser(filePathCallback, params);
    }

    @Override
    public boolean onConsoleMessage(ConsoleMessage message) {
        if (message.messageLevel() == ConsoleMessage.MessageLevel.ERROR) {
            Log.e(MainActivity.TAG, message.message() + " @" + message.lineNumber());
        }
        return true;
    }
}

/** JavaScript interface exposed as window.SuziNative. */
class SuziNativeBridge {
    private final MainActivity activity;
    SuziNativeBridge(MainActivity activity) { this.activity = activity; }

    @JavascriptInterface
    public void startVoice() {
        activity.runOnUiThread(() -> {
            if (!activity.micPermissionPending) activity.startVoiceInternal();
        });
    }

    @JavascriptInterface
    public void vibrate(int milliseconds) {
        activity.runOnUiThread(() -> activity.vibrateBriefly(milliseconds));
    }

    @JavascriptInterface
    public boolean isAvailable() { return true; }

    @JavascriptInterface
    public String platform() { return "android"; }

    @JavascriptInterface
    public void exportCsv(final String filename, final String content) {
        activity.beginExport(filename == null ? "suzi-bills.csv" : filename, content == null ? "" : content);
    }

    @JavascriptInterface
    public void exportBinary(final String filename, final String base64) {
        activity.beginBinaryExport(filename == null ? "suzi-backup.xlsx" : filename, base64 == null ? "" : base64);
    }

    /* -------- Encrypted cloud backup: HTTPS WebDAV transport, encryption and Keystore vault -------- */
    @JavascriptInterface
    public boolean securePut(final String name, final String value) { return SecureStore.put(activity, name, value); }

    @JavascriptInterface
    public String secureGet(final String name) { return SecureStore.get(activity, name); }

    @JavascriptInterface
    public String cloudEncrypt(final String plain, final String password) {
        try { return CloudBackupCodec.encrypt(plain, password); }
        catch (Exception e) { return "ERROR:" + (e.getMessage() == null ? "加密失败" : e.getMessage()); }
    }

    @JavascriptInterface
    public String cloudDecrypt(final String encryptedBase64, final String password) {
        try { return CloudBackupCodec.decrypt(encryptedBase64, password); }
        catch (Exception e) { return "ERROR:解密失败，备份密码不正确或文件已损坏"; }
    }

    @JavascriptInterface
    public void cloudRequest(final String requestJson) { activity.cloudRequest(requestJson); }

    /* -------- Optional on-device llama.cpp runtime: loopback only, no cloud calls -------- */
    @JavascriptInterface
    public String localAiStatus() { return activity.localAi.statusJson(); }

    @JavascriptInterface
    public void localAiStart() { activity.localAi.ensureStarted(); }

    @JavascriptInterface
    public void localAiStop() { activity.localAi.stopServer(); }

    @JavascriptInterface
    public void localAiImportModel() { activity.localAi.pickModel(); }

    @JavascriptInterface
    public void localAiOpenDownload() { activity.localAi.openDownloadPage(); }

    @JavascriptInterface
    public void localAiChat(final String requestJson) { activity.localAi.chat(requestJson); }
}
