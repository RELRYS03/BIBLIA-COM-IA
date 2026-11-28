package dev.biblechat.reconstrucao;

import android.Manifest;
import android.app.Activity;
import android.app.WallpaperManager;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Paint;
import android.graphics.Rect;
import android.graphics.Typeface;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.speech.RecognizerIntent;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import android.text.Layout;
import android.text.StaticLayout;
import android.text.TextPaint;
import android.view.View;
import android.webkit.JavascriptInterface;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.URI;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Locale;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

import javax.net.ssl.HttpsURLConnection;

public class MainActivity extends Activity {
    private static final String HOST = "appassets.androidplatform.net";
    private static final String APP_URL = "https://" + HOST + "/assets/index.html";
    private final ExecutorService network = Executors.newFixedThreadPool(2);
    private final ExecutorService artwork = Executors.newSingleThreadExecutor();
    private WebView web;
    private AccountVault accountVault;
    private TextToSpeech speech;
    private boolean speechReady;
    private int reminderHour, reminderMinute;
    private String reminderText;

    @Override public void onCreate(Bundle saved) {
        super.onCreate(saved);
        getWindow().setStatusBarColor(0xFFFDFBF6);
        getWindow().setNavigationBarColor(Color.WHITE);
        getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR
            | View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR);
        accountVault = new AccountVault(this);
        web = new WebView(this);
        web.setBackgroundColor(0xFFFDFBF6);
        web.getSettings().setJavaScriptEnabled(true);
        web.getSettings().setDomStorageEnabled(true);
        web.getSettings().setAllowFileAccess(false);
        web.getSettings().setAllowContentAccess(false);
        web.addJavascriptInterface(new Device(), "Device");
        web.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                return true;
            }
            @Override public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                android.net.Uri uri = request.getUrl();
                String path = uri.getPath();
                if (!"https".equals(uri.getScheme()) || !HOST.equals(uri.getHost()) || path == null
                        || !path.startsWith("/assets/") || path.contains("..")) {
                    return new WebResourceResponse("text/plain", "UTF-8", null);
                }
                try {
                    return new WebResourceResponse(type(path), "UTF-8", getAssets().open(path.substring(8)));
                } catch (IOException e) {
                    return new WebResourceResponse("text/plain", "UTF-8", 404, "Not Found", null, null);
                }
            }
        });
        setContentView(web);
        web.loadUrl(APP_URL);
        speech = new TextToSpeech(this, status -> speechReady = status == TextToSpeech.SUCCESS);
        speech.setOnUtteranceProgressListener(new UtteranceProgressListener() {
            @Override public void onStart(String id) { }
            @Override public void onDone(String id) { event("speech", "done", id); }
            @Override public void onError(String id) { event("speech", "error", id); }
        });
    }

    private String type(String path) {
        String ext = path.substring(path.lastIndexOf('.') + 1);
        switch (ext) {
            case "js": return "application/javascript";
            case "css": return "text/css";
            case "json": return "application/json";
            case "png": case "webp": return "image/" + ext;
            case "jpg": return "image/jpeg";
            case "svg": return "image/svg+xml";
            case "ttf": return "font/ttf";
            default: return "text/html";
        }
    }

    private void event(String channel, String status, String text) {
        runOnUiThread(() -> {
            if (isDestroyed()) return;
            web.evaluateJavascript("window.nativeEvent?.(" + JSONObject.quote(channel) + ","
                + JSONObject.quote(status) + "," + JSONObject.quote(text) + ");", null);
        });
    }

    @Override public void onBackPressed() {
        web.evaluateJavascript("Boolean(window.appBack?.())", handled -> {
            if (!"true".equals(handled)) super.onBackPressed();
        });
    }

    @Override protected void onDestroy() {
        speech.shutdown();
        network.shutdownNow();
        artwork.shutdownNow();
        web.destroy();
        super.onDestroy();
    }

    @Override protected void onActivityResult(int request, int result, Intent data) {
        super.onActivityResult(request, result, data);
        if (request != 12 || result != RESULT_OK || data == null) return;
        ArrayList<String> matches = data.getStringArrayListExtra(RecognizerIntent.EXTRA_RESULTS);
        if (matches != null && !matches.isEmpty()) event("dictation", "ok", matches.get(0));
    }

    private void scheduleReminder() {
        ReminderReceiver.enable(this, reminderHour, reminderMinute, reminderText);
        event("reminder", "ok", "");
    }

    @Override public void onRequestPermissionsResult(int code, String[] permissions, int[] results) {
        super.onRequestPermissionsResult(code, permissions, results);
        if (code != 11) return;
        if (results.length > 0 && results[0] == PackageManager.PERMISSION_GRANTED) scheduleReminder();
        else event("reminder", "error", "");
    }

    public final class Device {
        @JavascriptInterface public void share(String text) {
            runOnUiThread(() -> startActivity(Intent.createChooser(new Intent(Intent.ACTION_SEND)
                .setType("text/plain").putExtra(Intent.EXTRA_TEXT, text), null)));
        }

        @JavascriptInterface public void say(String text, String language, String id, float rate) {
            runOnUiThread(() -> {
                if (!speechReady || speech.setLanguage(Locale.forLanguageTag(language)) < 0) {
                    event("speech", "unavailable", id);
                    return;
                }
                speech.setSpeechRate(rate);
                if (speech.speak(text, TextToSpeech.QUEUE_FLUSH, null, id) == TextToSpeech.ERROR)
                    event("speech", "error", id);
            });
        }

        @JavascriptInterface public void dictate(String language) {
            runOnUiThread(() -> {
                Intent intent = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH)
                    .putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
                    .putExtra(RecognizerIntent.EXTRA_LANGUAGE, language);
                try { startActivityForResult(intent, 12); }
                catch (android.content.ActivityNotFoundException e) { event("dictation", "unavailable", ""); }
            });
        }

        @JavascriptInterface public void stop() { runOnUiThread(() -> speech.stop()); }

        @JavascriptInterface public void reminder(int hour, int minute, String body) {
            runOnUiThread(() -> {
                if (hour < 0 || hour > 23 || minute < 0 || minute > 59) return;
                reminderHour = hour;
                reminderMinute = minute;
                reminderText = body;
                if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS)
                        != PackageManager.PERMISSION_GRANTED) {
                    requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS}, 11);
                } else scheduleReminder();
            });
        }

        @JavascriptInterface public void cancelReminder() {
            runOnUiThread(() -> {
                ReminderReceiver.disable(MainActivity.this);
                event("reminder", "cancelled", "");
            });
        }

        @JavascriptInterface public void wallpaper(String art, String verse, String ref) {
            artwork.execute(() -> applyWallpaper(art, verse, ref));
        }

        @JavascriptInterface public void journeyTheme(boolean active) {
            runOnUiThread(() -> {
                getWindow().setStatusBarColor(active ? 0xFF1D172B : 0xFFFDFBF6);
                getWindow().setNavigationBarColor(active ? 0xFF241139 : Color.WHITE);
                getWindow().getInsetsController().setSystemBarsAppearance(active ? 0 :
                    android.view.WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS |
                    android.view.WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS,
                    android.view.WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS |
                    android.view.WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS);
            });
        }

        @JavascriptInterface public String session(String origin) {
            return accountVault.read(origin);
        }

        @JavascriptInterface public boolean saveSession(String origin, String token) {
            return (token.isEmpty() || token.matches("[a-f0-9]{64}")) && accountVault.save(origin, token);
        }

        @JavascriptInterface public void api(String origin, String path, String token, String id, String body) {
            network.execute(() -> requestAccount(origin, path, token, id, body));
        }

        @JavascriptInterface public void external(String url) {
            runOnUiThread(() -> {
                Uri uri = Uri.parse(url);
                if (!"https".equals(uri.getScheme()) || uri.getHost() == null || uri.getUserInfo() != null) return;
                try { startActivity(new Intent(Intent.ACTION_VIEW, uri)); }
                catch (android.content.ActivityNotFoundException ignored) { }
            });
        }

        @JavascriptInterface public void dial(String number) {
            if (!number.equals("188") && !number.equals("192")) return;
            runOnUiThread(() -> {
                try { startActivity(new Intent(Intent.ACTION_DIAL, Uri.fromParts("tel", number, null))); }
                catch (android.content.ActivityNotFoundException ignored) { }
            });
        }

        @JavascriptInterface public void ask(String endpoint, String bearer, String request) {
            network.execute(() -> requestChat(endpoint, bearer, request));
        }
    }

    private void applyWallpaper(String art, String verse, String ref) {
        if (!art.matches("[a-zA-Z0-9_]+\\.(webp|jpg)")) return;
        try (InputStream input = getAssets().open("art/" + art)) {
            Bitmap image = BitmapFactory.decodeStream(input);
            if (image == null) throw new IOException("Invalid image");
            Bitmap result = Bitmap.createBitmap(720, 1600, Bitmap.Config.ARGB_8888);
            Canvas canvas = new Canvas(result);
            Rect bounds = new Rect(0, 0, result.getWidth(), result.getHeight());
            canvas.drawBitmap(image, null, bounds, new Paint(Paint.FILTER_BITMAP_FLAG));
            image.recycle();
            canvas.drawColor(0x65000000);
            TextPaint paint = new TextPaint(Paint.ANTI_ALIAS_FLAG);
            paint.setColor(Color.WHITE);
            paint.setTextSize(44);
            paint.setTypeface(Typeface.create("serif", Typeface.ITALIC));
            StaticLayout quote = StaticLayout.Builder.obtain(verse, 0, verse.length(), paint, 590)
                .setAlignment(Layout.Alignment.ALIGN_CENTER).build();
            canvas.translate(65, Math.max(235, (1600 - quote.getHeight()) / 2));
            quote.draw(canvas);
            paint.setTextSize(26);
            paint.setTextAlign(Paint.Align.CENTER);
            canvas.drawText(ref, 295, quote.getHeight() + 44, paint);
            WallpaperManager.getInstance(this).setBitmap(result, null, true, WallpaperManager.FLAG_LOCK);
            result.recycle();
            event("wallpaper", "ok", "");
        } catch (Exception e) {
            event("wallpaper", "error", "");
        }
    }

    private void requestAccount(String origin, String path, String token, String id, String request) {
        HttpsURLConnection connection = null;
        try {
            URI server = URI.create(origin);
            if (!"https".equals(server.getScheme()) || server.getHost() == null || server.getUserInfo() != null
                    || !server.getPath().isEmpty() || server.getQuery() != null || server.getFragment() != null
                    || !path.matches("/api/(health|session|register|login|recover|logout|delete|library|chat|explain|memory|journey|google/start|google/poll)")) {
                throw new IOException("Invalid service address");
            }
            connection = (HttpsURLConnection) server.resolve(path).toURL().openConnection();
            connection.setConnectTimeout(12000);
            connection.setReadTimeout(30000);
            connection.setInstanceFollowRedirects(false);
            connection.setRequestProperty("X-Bible-Client", "android");
            connection.setRequestProperty("Accept", "application/json");
            if (token.matches("[a-f0-9]{64}")) connection.setRequestProperty("Authorization", "Bearer " + token);
            if (!request.isEmpty()) {
                connection.setRequestMethod("POST");
                connection.setRequestProperty("Content-Type", "application/json; charset=UTF-8");
                connection.setDoOutput(true);
                try (OutputStream out = connection.getOutputStream()) {
                    out.write(request.getBytes(StandardCharsets.UTF_8));
                }
            }
            int status = connection.getResponseCode();
            try (InputStream in = status < 400 ? connection.getInputStream() : connection.getErrorStream();
                 ByteArrayOutputStream bytes = new ByteArrayOutputStream()) {
                if (in == null) throw new IOException("No response body");
                byte[] buffer = new byte[4096];
                for (int count; (count = in.read(buffer)) != -1;) {
                    if (bytes.size() + count > 262144) throw new IOException("Response too large");
                    bytes.write(buffer, 0, count);
                }
                event("api", id, status + "\n" + bytes.toString("UTF-8"));
            }
        } catch (Exception e) {
            event("api", id, "503\n{\"error\":\"unavailable\"}");
        } finally {
            if (connection != null) connection.disconnect();
        }
    }

    private void requestChat(String endpoint, String bearer, String request) {
        HttpsURLConnection connection = null;
        try {
            URL url = new URL(endpoint);
            if (!"https".equals(url.getProtocol()) || url.getHost().isEmpty()) throw new IOException("HTTPS required");
            connection = (HttpsURLConnection) url.openConnection();
            connection.setInstanceFollowRedirects(false);
            connection.setConnectTimeout(12000);
            connection.setReadTimeout(25000);
            connection.setRequestMethod("POST");
            connection.setRequestProperty("Content-Type", "application/json; charset=UTF-8");
            if (!bearer.isEmpty()) connection.setRequestProperty("Authorization", "Bearer " + bearer);
            connection.setDoOutput(true);
            try (OutputStream out = connection.getOutputStream()) {
                out.write(request.getBytes(StandardCharsets.UTF_8));
            }
            if (connection.getResponseCode() != 200) throw new IOException("Unexpected HTTP status");
            try (InputStream in = connection.getInputStream(); ByteArrayOutputStream bytes = new ByteArrayOutputStream()) {
                byte[] buffer = new byte[4096];
                for (int count; (count = in.read(buffer)) != -1;) {
                    if (bytes.size() + count > 262144) throw new IOException("Response too large");
                    bytes.write(buffer, 0, count);
                }
                String reply = new JSONObject(bytes.toString("UTF-8")).getString("reply").trim();
                if (reply.isEmpty()) throw new IOException("Empty reply");
                event("chat", "ok", reply);
            }
        } catch (Exception e) {
            event("chat", "error", "");
        } finally {
            if (connection != null) connection.disconnect();
        }
    }
}
