package com.dodoxo.noirluxe;

import android.content.Intent;
import android.content.pm.PackageInfo;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.Settings;
import android.view.View;
import android.webkit.JavascriptInterface;
import android.webkit.WebSettings;
import android.webkit.WebView;
import androidx.core.content.FileProvider;
import androidx.core.content.pm.PackageInfoCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.BridgeActivity;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import org.json.JSONArray;

public class MainActivity extends BridgeActivity {
    private final ExecutorService apkExecutor = Executors.newSingleThreadExecutor();
    private volatile File pendingApkFile = null;
    private volatile boolean isDownloadingApk = false;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        // Enforce consistent dark #07080f system bars across Android OEMs
        WindowCompat.setDecorFitsSystemWindows(getWindow(), true);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            getWindow().setNavigationBarDividerColor(Color.parseColor("#07080f"));
        }
        WindowInsetsControllerCompat controller = WindowCompat.getInsetsController(getWindow(), getWindow().getDecorView());
        if (controller != null) {
            controller.setAppearanceLightStatusBars(false);
            controller.setAppearanceLightNavigationBars(false);
        }

        if (this.bridge != null && this.bridge.getWebView() != null) {
            WebView wv = this.bridge.getWebView();
            wv.setOverScrollMode(View.OVER_SCROLL_NEVER);
            wv.setLayerType(View.LAYER_TYPE_HARDWARE, null);
            wv.setBackgroundColor(Color.parseColor("#07080f"));

            WebSettings s = wv.getSettings();
            s.setMediaPlaybackRequiresUserGesture(false);
            s.setUseWideViewPort(true);
            s.setLoadWithOverviewMode(true);
            s.setTextZoom(100);
            s.setDomStorageEnabled(true);
            s.setDatabaseEnabled(true);
            s.setCacheMode(WebSettings.LOAD_DEFAULT);
            s.setMixedContentMode(WebSettings.MIXED_CONTENT_COMPATIBILITY_MODE);

            wv.addJavascriptInterface(new NoirAndroidBridge(), "NoirAndroid");
        }
    }

    @Override
    public void onResume() {
        super.onResume();
        emitJs("window.__onNativeApkResume && window.__onNativeApkResume()");
    }

    @Override
    public void onDestroy() {
        apkExecutor.shutdownNow();
        super.onDestroy();
    }

    private void emitJs(String script) {
        if (this.bridge == null || this.bridge.getWebView() == null) return;
        WebView wv = this.bridge.getWebView();
        wv.post(() -> {
            try {
                wv.evaluateJavascript(script, null);
            } catch (Exception ignored) {}
        });
    }

    private void emitProgress(int pct, String msg) {
        String safeMsg = String.valueOf(msg).replace("\\", "\\\\").replace("'", "\\'").replace("\n", " ");
        emitJs("window.__onNativeApkProgress && window.__onNativeApkProgress(" + pct + ",'" + safeMsg + "')");
    }

    private boolean canInstall() {
        return Build.VERSION.SDK_INT < Build.VERSION_CODES.O || getPackageManager().canRequestPackageInstalls();
    }

    private void launchApkInstaller(File apkFile) {
        if (apkFile == null || !apkFile.exists()) return;
        pendingApkFile = apkFile;
        if (!canInstall()) {
            emitProgress(100, "NEED_PERMISSION");
            try {
                Intent permIntent = new Intent(
                    Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                    Uri.parse("package:" + getPackageName())
                );
                permIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                startActivity(permIntent);
            } catch (Exception ignored) {}
            return;
        }
        try {
            Uri uri = FileProvider.getUriForFile(this, getPackageName() + ".fileprovider", apkFile);
            Intent intent = new Intent(Intent.ACTION_VIEW);
            intent.setDataAndType(uri, "application/vnd.android.package-archive");
            intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
            startActivity(intent);
            emitProgress(100, "DONE_PROMPT");
        } catch (Exception e) {
            emitProgress(-1, "ERROR");
        }
    }

    private File downloadFromUrl(String rawUrl, File targetFile) throws Exception {
        String currentUrl = rawUrl;
        HttpURLConnection conn = null;
        for (int hops = 0; hops < 6; hops++) {
            URL url = new URL(currentUrl);
            conn = (HttpURLConnection) url.openConnection();
            conn.setInstanceFollowRedirects(false);
            conn.setConnectTimeout(8000);
            conn.setReadTimeout(20000);
            conn.setRequestProperty("User-Agent", "NOIR-LUXE-Updater/2.0 Android");
            int code = conn.getResponseCode();
            if (code == HttpURLConnection.HTTP_MOVED_PERM || code == HttpURLConnection.HTTP_MOVED_TEMP
                || code == 307 || code == 308) {
                String next = conn.getHeaderField("Location");
                conn.disconnect();
                if (next == null || next.isEmpty()) throw new Exception("Empty redirect");
                currentUrl = new URL(url, next).toString();
                continue;
            }
            if (code < 200 || code >= 300) {
                conn.disconnect();
                throw new Exception("HTTP " + code);
            }
            break;
        }
        if (conn == null) throw new Exception("No connection");

        long total = conn.getContentLengthLong();
        File tmpFile = new File(targetFile.getParentFile(), targetFile.getName() + ".part");
        if (tmpFile.exists()) tmpFile.delete();

        try (InputStream in = conn.getInputStream(); FileOutputStream out = new FileOutputStream(tmpFile)) {
            byte[] buf = new byte[32768];
            int n;
            long read = 0;
            long startMs = System.currentTimeMillis();
            int lastPct = -1;
            boolean headerChecked = false;
            while ((n = in.read(buf)) != -1) {
                if (!headerChecked) {
                    if (n < 2 || buf[0] != 0x50 || buf[1] != 0x4B) {
                        throw new Exception("Not a valid APK archive");
                    }
                    headerChecked = true;
                }
                out.write(buf, 0, n);
                read += n;
                long elapsed = System.currentTimeMillis() - startMs;
                if (elapsed > 4000 && read < 120 * 1024) {
                    throw new Exception("Mirror too slow (<30KB/s), switching");
                }
                if (total > 0) {
                    int pct = (int) Math.min(99, (read * 100L) / total);
                    if (pct != lastPct) {
                        lastPct = pct;
                        double mbRead = read / (1024.0 * 1024.0);
                        double mbTotal = Math.max(mbRead, total / (1024.0 * 1024.0));
                        double kbPerSec = elapsed > 200 ? (read / 1024.0) / (elapsed / 1000.0) : 0;
                        String speedStr = kbPerSec >= 1024 ? String.format("%.1fMB/s", kbPerSec / 1024.0) : String.format("%.0fKB/s", kbPerSec);
                        emitProgress(pct, String.format("下载中 %.1f / %.1fMB (%s)", mbRead, mbTotal, speedStr));
                    }
                } else if (lastPct < 0 || read % (256 * 1024) < 32768) {
                    lastPct = 50;
                    emitProgress(50, String.format("正在高速下载 %.1fMB…", read / (1024.0 * 1024.0)));
                }
            }
            out.flush();
        } finally {
            conn.disconnect();
        }

        if (tmpFile.length() < 1024 * 1024) {
            tmpFile.delete();
            throw new Exception("APK size invalid");
        }
        if (targetFile.exists()) targetFile.delete();
        if (!tmpFile.renameTo(targetFile)) {
            throw new Exception("Failed to finalize APK file");
        }
        return targetFile;
    }

    public class NoirAndroidBridge {
        @JavascriptInterface
        public long getNativeVersionCode() {
            try {
                PackageInfo info = getPackageManager().getPackageInfo(getPackageName(), 0);
                return PackageInfoCompat.getLongVersionCode(info);
            } catch (Exception e) {
                return 1L;
            }
        }

        @JavascriptInterface
        public String getNativeVersionName() {
            try {
                PackageInfo info = getPackageManager().getPackageInfo(getPackageName(), 0);
                return info.versionName != null ? info.versionName : "1.0";
            } catch (Exception e) {
                return "1.0";
            }
        }

        @JavascriptInterface
        public boolean canInstallPackages() {
            return canInstall();
        }

        @JavascriptInterface
        public void openInstallPermissionSettings() {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                Intent permIntent = new Intent(
                    Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                    Uri.parse("package:" + getPackageName())
                );
                permIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                startActivity(permIntent);
            }
        }

        @JavascriptInterface
        public void installPendingApk() {
            runOnUiThread(() -> launchApkInstaller(pendingApkFile));
        }

        @JavascriptInterface
        public void clearWebViewCacheAndReload(String targetUrl) {
            runOnUiThread(() -> {
                if (bridge != null && bridge.getWebView() != null) {
                    WebView wv = bridge.getWebView();
                    wv.clearCache(true);
                    if (targetUrl != null && !targetUrl.isEmpty()) {
                        wv.loadUrl(targetUrl);
                    } else {
                        wv.reload();
                    }
                }
            });
        }

        @JavascriptInterface
        public void cleanupOldApks() {
            if (isDownloadingApk || pendingApkFile != null) return;
            apkExecutor.execute(() -> {
                try {
                    File dir = new File(getCacheDir(), "updates");
                    if (dir.exists() && dir.isDirectory()) {
                        File[] files = dir.listFiles();
                        if (files != null) {
                            for (File f : files) f.delete();
                        }
                    }
                } catch (Exception ignored) {}
            });
        }

        @JavascriptInterface
        public void downloadAndInstallApk(String urlsJson) {
            if (isDownloadingApk) return;
            isDownloadingApk = true;
            apkExecutor.execute(() -> {
                try {
                    JSONArray arr = new JSONArray(urlsJson);
                    File dir = new File(getCacheDir(), "updates");
                    if (!dir.exists()) dir.mkdirs();
                    File target = new File(dir, "NOIR-LUXE-update.apk");

                    Exception lastErr = null;
                    for (int i = 0; i < arr.length(); i++) {
                        String u = arr.optString(i, "").trim();
                        if (u.isEmpty()) continue;
                        try {
                            emitProgress(3, i == 0 ? "正在连接高速节点下载…" : "当前节点较慢，已自动切换备用线路…");
                            File downloaded = downloadFromUrl(u, target);
                            emitProgress(100, "下载完成，正在拉起系统安装器…");
                            runOnUiThread(() -> launchApkInstaller(downloaded));
                            return;
                        } catch (Exception ex) {
                            lastErr = ex;
                        }
                    }
                    throw lastErr != null ? lastErr : new Exception("All mirrors failed");
                } catch (Exception e) {
                    emitProgress(-1, "ERROR");
                } finally {
                    isDownloadingApk = false;
                }
            });
        }
    }
}
