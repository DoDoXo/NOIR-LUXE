package com.dodoxo.noirluxe

import android.annotation.SuppressLint
import android.app.DownloadManager
import android.content.Context
import android.content.Intent
import android.content.pm.PackageInfo
import android.graphics.Bitmap
import android.graphics.Color
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Environment
import android.provider.Settings
import android.view.View
import android.view.ViewGroup
import android.webkit.CookieManager
import android.webkit.DownloadListener
import android.webkit.JavascriptInterface
import android.webkit.URLUtil
import android.webkit.WebChromeClient
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.activity.OnBackPressedCallback
import androidx.appcompat.app.AppCompatActivity
import androidx.core.content.FileProvider
import androidx.core.content.pm.PackageInfoCompat
import androidx.core.splashscreen.SplashScreen.Companion.installSplashScreen
import androidx.core.view.WindowCompat
import androidx.webkit.WebViewCompat
import androidx.webkit.WebViewFeature
import org.json.JSONArray
import java.io.File
import java.io.FileOutputStream
import java.io.InputStream
import java.net.HttpURLConnection
import java.net.URL
import java.util.concurrent.ExecutorService
import java.util.concurrent.Executors

/**
 * 声匣 · SONORA 安卓原生壳（v1）
 *
 * 纯 Kotlin + 系统 WebView：
 *  - 直接热更加载 https://noirluxe.dpdns.org/ ，界面与音源解析逻辑全部在网页层（推 main 即生效）
 *  - 保留旧版 Capacitor 壳的 NoirAndroid JS 桥（版本号 / 应用内下载并安装 APK / 清缓存重载）
 *  - 兼容旧版网页使用的 window.Capacitor 判定（isNativePlatform / getPlatform / App.addListener backButton / minimizeApp / exitApp）
 *  - 系统返回手势、启动闪屏、离线兜底页、站外链接交系统浏览器、安全基线（禁明文 / 禁备份 / Safe Browsing）
 */
class MainActivity : AppCompatActivity() {

    companion object {
        private const val START_URL = "https://noirluxe.dpdns.org/"
        private const val BG_COLOR = "#07080f"
        private val ALLOWED_HOSTS = setOf(
            "noirluxe.dpdns.org",
            "www.noirluxe.dpdns.org",
            "api.noirluxe.dpdns.org"
        )

        /**
         * 在网页脚本执行前注入：模拟旧版 Capacitor 运行时所需的最小 API，
         * 让网页的 isNativeApp() / 安卓返回键处理逻辑无需改动即可工作。
         */
        private const val SHIM_JS = """
(function(){
  try {
    if (window.Capacitor && typeof window.Capacitor.isNativePlatform === 'function' && window.Capacitor.isNativePlatform()) return;
    window.Capacitor = {
      isNativePlatform: function(){ return true; },
      getPlatform: function(){ return 'android'; },
      Plugins: {
        App: {
          addListener: function(ev, cb){
            if (ev === 'backButton' && typeof cb === 'function') { window.__nativeBackHandler = cb; }
            return { remove: function(){} };
          },
          removeAllListeners: function(){},
          minimizeApp: function(){ try { if (window.NoirAndroid) window.NoirAndroid.minimizeApp(); } catch(e){} },
          exitApp: function(){ try { if (window.NoirAndroid) window.NoirAndroid.exitApp(); } catch(e){} }
        }
      }
    };
  } catch(e) {}
})();
"""
    }

    private var webView: WebView? = null
    private val apkExecutor: ExecutorService = Executors.newSingleThreadExecutor()
    @Volatile private var pendingApkFile: File? = null
    @Volatile private var isDownloadingApk = false
    private var shimSupported = false

    /** 断网时的本地兜底页（不依赖网络，可一键重载） */
    private val offlineHtml: String = """
<!doctype html><html lang="zh-CN"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>声匣 · SONORA</title><style>
html,body{margin:0;height:100%;background:#07080f;color:#fff;font-family:-apple-system,BlinkMacSystemFont,'PingFang SC','Noto Sans CJK SC',sans-serif}
.wrap{height:100%;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;padding:24px;text-align:center}
.logo{width:78px;height:78px;border-radius:22px;background:radial-gradient(circle at 30% 25%,#ff6a83,#fa2d55 60%,#7a0f24);display:flex;align-items:center;justify-content:center;font-size:32px;font-weight:800;color:#fff}
h1{font-size:19px;margin:6px 0 0;font-weight:700}p{font-size:13px;color:#9aa0b4;margin:0;line-height:1.7}
button{margin-top:12px;padding:12px 30px;border-radius:999px;border:0;background:#fa2d55;color:#fff;font-size:14px;font-weight:700}
</style></head>
<body><div class="wrap"><div class="logo">声</div><h1>声匣 · SONORA</h1>
<p>网络连接不可用<br>请检查网络后重试</p>
<button onclick="try{NativeReload.reload()}catch(e){location.href='https://noirluxe.dpdns.org/'}">重新加载</button>
</div></body></html>
""".trimIndent()

    @SuppressLint("SetJavaScriptEnabled")
    @Suppress("DEPRECATION")
    override fun onCreate(savedInstanceState: Bundle?) {
        installSplashScreen()
        super.onCreate(savedInstanceState)

        // 与旧 Capacitor 壳一致的深色系统栏（内容区交给系统栏 inset，不重叠网页）
        WindowCompat.setDecorFitsSystemWindows(window, true)
        window.statusBarColor = Color.parseColor(BG_COLOR)
        window.navigationBarColor = Color.parseColor(BG_COLOR)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            window.navigationBarDividerColor = Color.parseColor(BG_COLOR)
        }
        WindowCompat.getInsetsController(window, window.decorView).apply {
            isAppearanceLightStatusBars = false
            isAppearanceLightNavigationBars = false
        }

        val wv = WebView(this)
        webView = wv
        wv.layoutParams = ViewGroup.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT,
            ViewGroup.LayoutParams.MATCH_PARENT
        )
        wv.setBackgroundColor(Color.parseColor(BG_COLOR))
        wv.overScrollMode = View.OVER_SCROLL_NEVER
        wv.setLayerType(View.LAYER_TYPE_HARDWARE, null)
        wv.isVerticalScrollBarEnabled = false
        wv.isHorizontalScrollBarEnabled = false
        wv.setDownloadListener(downloadListener)

        with(wv.settings) {
            javaScriptEnabled = true
            domStorageEnabled = true
            databaseEnabled = true
            mediaPlaybackRequiresUserGesture = false
            mixedContentMode = WebSettings.MIXED_CONTENT_COMPATIBILITY_MODE
            cacheMode = WebSettings.LOAD_DEFAULT
            useWideViewPort = true
            loadWithOverviewMode = true
            textZoom = 100
            setSupportZoom(false)
            builtInZoomControls = false
            displayZoomControls = false
            javaScriptCanOpenWindowsAutomatically = false
            allowFileAccess = false
            allowContentAccess = false
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                setSafeBrowsingEnabled(true)
            }
        }

        CookieManager.getInstance().apply {
            setAcceptCookie(true)
            setAcceptThirdPartyCookies(wv, true)
        }

        wv.addJavascriptInterface(NoirAndroidBridge(), "NoirAndroid")
        wv.addJavascriptInterface(ReloadBridge(), "NativeReload")

        shimSupported = try {
            WebViewFeature.isFeatureSupported(WebViewFeature.DOCUMENT_START_SCRIPT)
        } catch (_: Throwable) {
            false
        }
        if (shimSupported) {
            try {
                WebViewCompat.addDocumentStartJavaScript(
                    wv,
                    SHIM_JS,
                    setOf("https://noirluxe.dpdns.org", "https://www.noirluxe.dpdns.org")
                )
            } catch (_: Throwable) {
                shimSupported = false
            }
        }

        wv.webViewClient = ShellWebViewClient()
        wv.webChromeClient = WebChromeClient()

        setContentView(wv)

        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                handleBack()
            }
        })

        val restored = if (savedInstanceState != null) wv.restoreState(savedInstanceState) else null
        if (restored == null) {
            wv.loadUrl(START_URL)
        }
    }

    override fun onSaveInstanceState(outState: Bundle) {
        super.onSaveInstanceState(outState)
        webView?.saveState(outState)
    }

    override fun onResume() {
        super.onResume()
        emitJs("window.__onNativeApkResume && window.__onNativeApkResume()")
    }

    override fun onDestroy() {
        apkExecutor.shutdownNow()
        try {
            webView?.destroy()
        } catch (_: Throwable) {
        }
        webView = null
        super.onDestroy()
    }

    /** 系统返回：先交给网页（关闭播放页/抽屉/弹层），网页不处理则退到后台（音乐继续播放） */
    private fun handleBack() {
        val wv = webView
        if (wv == null) {
            moveTaskToBack(true)
            return
        }
        wv.evaluateJavascript(
            "(function(){try{if(typeof window.__nativeBackHandler==='function'){window.__nativeBackHandler({canGoBack:false});return '1';}return '0';}catch(e){return '0';}})()"
        ) { result ->
            val handled = result != null && result.trim('"', ' ') == "1"
            if (!handled) {
                moveTaskToBack(true)
            }
        }
    }

    private fun isValidHost(host: String?): Boolean {
        val h = (host ?: "").lowercase()
        return h in ALLOWED_HOSTS || h.endsWith(".noirluxe.dpdns.org")
    }

    /** 返回值 true 表示已被外侧接管（系统浏览器等），false 交给 WebView 自己加载 */
    private fun interceptUri(uri: Uri): Boolean {
        val scheme = (uri.scheme ?: "").lowercase()
        val host = uri.host
        if ((scheme == "https" || scheme == "http") && isValidHost(host)) return false
        if (scheme == "about" || scheme == "javascript" || scheme == "data" || scheme == "blob") return false
        return try {
            val intent: Intent = when (scheme) {
                "intent" -> Intent.parseUri(uri.toString(), Intent.URI_INTENT_SCHEME).apply {
                    addCategory(Intent.CATEGORY_BROWSABLE)
                    component = null
                }
                else -> Intent(Intent.ACTION_VIEW, uri)
            }
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            startActivity(intent)
            true
        } catch (_: Throwable) {
            true
        }
    }

    private inner class ShellWebViewClient : WebViewClient() {
        override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
            return interceptUri(request.url)
        }

        @Deprecated("Deprecated in Java")
        override fun shouldOverrideUrlLoading(view: WebView, url: String): Boolean {
            return try {
                interceptUri(Uri.parse(url))
            } catch (_: Throwable) {
                false
            }
        }

        override fun onPageStarted(view: WebView, url: String?, favicon: Bitmap?) {
            super.onPageStarted(view, url, favicon)
            // 兜底注入（老 WebView 不支持 document-start 脚本时，在页面脚本执行前的最大努力时机注入）
            if (!shimSupported) {
                view.evaluateJavascript(SHIM_JS, null)
            }
        }

        @Deprecated("Deprecated in Java")
        override fun onReceivedError(view: WebView, errorCode: Int, description: String?, failingUrl: String?) {
            super.onReceivedError(view, errorCode, description, failingUrl)
            if (errorCode == ERROR_HOST_LOOKUP || errorCode == ERROR_CONNECT || errorCode == ERROR_TIMEOUT || errorCode == ERROR_FAILED_SSL_HANDSHAKE) {
                try {
                    view.loadDataWithBaseURL(null, offlineHtml, "text/html", "utf-8", null)
                } catch (_: Throwable) {
                }
            }
        }

        override fun onReceivedError(view: WebView, request: WebResourceRequest, error: WebResourceError) {
            super.onReceivedError(view, request, error)
            // 仅主文档加载失败才展示离线页；子资源失败不影响
            if (!request.isForMainFrame) return
            val failed = request.url
            if (failed != null && failed.scheme != null && (failed.scheme == "http" || failed.scheme == "https") && !isValidHost(failed.host)) return
            try {
                view.loadDataWithBaseURL(null, offlineHtml, "text/html", "utf-8", null)
            } catch (_: Throwable) {
            }
        }
    }

    private val downloadListener = DownloadListener { url, userAgent, contentDisposition, mimetype, _ ->
        if (url.startsWith("http://") || url.startsWith("https://")) {
            try {
                val fileName = URLUtil.guessFileName(url, contentDisposition, mimetype)
                val dm = getSystemService(Context.DOWNLOAD_SERVICE) as DownloadManager
                val req = DownloadManager.Request(Uri.parse(url)).apply {
                    setMimeType(mimetype)
                    addRequestHeader("User-Agent", userAgent)
                    setTitle(fileName)
                    setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED)
                    setDestinationInExternalPublicDir(Environment.DIRECTORY_DOWNLOADS, fileName)
                }
                dm.enqueue(req)
            } catch (_: Throwable) {
            }
        }
    }

    private fun emitJs(script: String) {
        val wv = webView ?: return
        wv.post {
            try {
                wv.evaluateJavascript(script, null)
            } catch (_: Throwable) {
            }
        }
    }

    private fun emitProgress(pct: Int, msg: String) {
        val safeMsg = msg.replace("\\", "\\\\").replace("'", "\\'").replace("\n", " ")
        emitJs("window.__onNativeApkProgress && window.__onNativeApkProgress($pct,'$safeMsg')")
    }

    private fun canInstall(): Boolean {
        return Build.VERSION.SDK_INT < Build.VERSION_CODES.O || packageManager.canRequestPackageInstalls()
    }

    private fun launchApkInstaller(apkFile: File?) {
        if (apkFile == null || !apkFile.exists()) return
        pendingApkFile = apkFile
        if (!canInstall()) {
            emitProgress(100, "NEED_PERMISSION")
            try {
                val permIntent = Intent(
                    Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                    Uri.parse("package:$packageName")
                )
                permIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                startActivity(permIntent)
            } catch (_: Throwable) {
            }
            return
        }
        try {
            val uri = FileProvider.getUriForFile(this, "$packageName.fileprovider", apkFile)
            val intent = Intent(Intent.ACTION_VIEW).apply {
                setDataAndType(uri, "application/vnd.android.package-archive")
                addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_ACTIVITY_NEW_TASK)
            }
            startActivity(intent)
            emitProgress(100, "DONE_PROMPT")
        } catch (_: Throwable) {
            emitProgress(-1, "ERROR")
        }
    }

    @Throws(Exception::class)
    private fun downloadFromUrl(rawUrl: String, targetFile: File): File {
        var currentUrl = rawUrl
        var conn: HttpURLConnection? = null
        for (hops in 0 until 6) {
            val url = URL(currentUrl)
            conn = (url.openConnection() as HttpURLConnection).apply {
                instanceFollowRedirects = false
                connectTimeout = 8000
                readTimeout = 20000
                setRequestProperty("User-Agent", "NOIR-LUXE-Updater/2.0 Android")
            }
            val code = conn.responseCode
            if (code == HttpURLConnection.HTTP_MOVED_PERM || code == HttpURLConnection.HTTP_MOVED_TEMP || code == 307 || code == 308) {
                val next = conn.getHeaderField("Location")
                conn.disconnect()
                if (next.isNullOrEmpty()) throw Exception("Empty redirect")
                currentUrl = URL(url, next).toString()
                continue
            }
            if (code < 200 || code >= 300) {
                conn.disconnect()
                throw Exception("HTTP $code")
            }
            break
        }
        val c = conn ?: throw Exception("No connection")

        val total: Long = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
            c.contentLengthLong
        } else {
            c.contentLength.toLong()
        }
        val tmpFile = File(targetFile.parentFile, targetFile.name + ".part")
        if (tmpFile.exists()) tmpFile.delete()

        try {
            c.inputStream.use { input: InputStream ->
                FileOutputStream(tmpFile).use { out: FileOutputStream ->
                    val buf = ByteArray(32768)
                    var read = 0L
                    val startMs = System.currentTimeMillis()
                    var lastPct = -1
                    var headerChecked = false
                    while (true) {
                        val n = input.read(buf)
                        if (n == -1) break
                        if (!headerChecked) {
                            if (n < 2 || buf[0] != 0x50.toByte() || buf[1] != 0x4B.toByte()) {
                                throw Exception("Not a valid APK archive")
                            }
                            headerChecked = true
                        }
                        out.write(buf, 0, n)
                        read += n
                        val elapsed = System.currentTimeMillis() - startMs
                        if (elapsed > 4000 && read < 120 * 1024) {
                            throw Exception("Mirror too slow (<30KB/s), switching")
                        }
                        if (total > 0) {
                            val pct = Math.min(99, ((read * 100L) / total).toInt())
                            if (pct != lastPct) {
                                lastPct = pct
                                val mbRead = read / (1024.0 * 1024.0)
                                val mbTotal = Math.max(mbRead, total / (1024.0 * 1024.0))
                                val kbPerSec = if (elapsed > 200) (read / 1024.0) / (elapsed / 1000.0) else 0.0
                                val speedStr = if (kbPerSec >= 1024) String.format("%.1fMB/s", kbPerSec / 1024.0) else String.format("%.0fKB/s", kbPerSec)
                                emitProgress(pct, String.format("下载中 %.1f / %.1fMB (%s)", mbRead, mbTotal, speedStr))
                            }
                        } else if (lastPct < 0 || read % (256 * 1024) < 32768) {
                            lastPct = 50
                            emitProgress(50, String.format("正在高速下载 %.1fMB…", read / (1024.0 * 1024.0)))
                        }
                    }
                    out.flush()
                }
            }
        } finally {
            c.disconnect()
        }

        if (tmpFile.length() < 1024 * 1024) {
            tmpFile.delete()
            throw Exception("APK size invalid")
        }
        if (targetFile.exists()) targetFile.delete()
        if (!tmpFile.renameTo(targetFile)) {
            throw Exception("Failed to finalize APK file")
        }
        return targetFile
    }

    private inner class ReloadBridge {
        @JavascriptInterface
        fun reload() {
            runOnUiThread {
                webView?.loadUrl(START_URL)
            }
        }
    }

    /** 与旧版 Capacitor 壳完全同名的 JS 桥：网页里的自更新/清缓存/版本检测代码零改动即可工作 */
    inner class NoirAndroidBridge {
        @JavascriptInterface
        fun setSystemBarsColor(topColor: String?, bottomColor: String?) {
            runOnUiThread {
                try {
                    val topStr = topColor ?: "#07080f"
                    val bottomStr = bottomColor ?: topStr
                    val top = Color.parseColor(topStr)
                    val bottom = try { Color.parseColor(bottomStr) } catch (_: Throwable) { top }
                    window.statusBarColor = top
                    window.navigationBarColor = bottom
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                        window.navigationBarDividerColor = bottom
                    }
                    val lum = { c: Int -> (0.299 * Color.red(c) + 0.587 * Color.green(c) + 0.114 * Color.blue(c)) / 255.0 }
                    WindowCompat.getInsetsController(window, window.decorView).apply {
                        isAppearanceLightStatusBars = lum(top) > 0.62
                        isAppearanceLightNavigationBars = lum(bottom) > 0.62
                    }
                } catch (_: Throwable) {}
            }
        }

        @JavascriptInterface
        fun getNativeVersionCode(): Long {
            return try {
                val info: PackageInfo = packageManager.getPackageInfo(packageName, 0)
                PackageInfoCompat.getLongVersionCode(info)
            } catch (_: Throwable) {
                1L
            }
        }

        @JavascriptInterface
        fun getNativeVersionName(): String {
            return try {
                val info: PackageInfo = packageManager.getPackageInfo(packageName, 0)
                info.versionName ?: "1.0"
            } catch (_: Throwable) {
                "1.0"
            }
        }

        @JavascriptInterface
        fun canInstallPackages(): Boolean = canInstall()

        @JavascriptInterface
        fun openInstallPermissionSettings() {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                try {
                    val permIntent = Intent(
                        Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                        Uri.parse("package:$packageName")
                    )
                    permIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                    startActivity(permIntent)
                } catch (_: Throwable) {
                }
            }
        }

        @JavascriptInterface
        fun installPendingApk() {
            runOnUiThread { launchApkInstaller(pendingApkFile) }
        }

        @JavascriptInterface
        fun clearWebViewCacheAndReload(targetUrl: String?) {
            runOnUiThread {
                val wv = webView ?: return@runOnUiThread
                try {
                    wv.clearCache(true)
                } catch (_: Throwable) {
                }
                if (!targetUrl.isNullOrEmpty()) wv.loadUrl(targetUrl) else wv.reload()
            }
        }

        @JavascriptInterface
        fun cleanupOldApks() {
            if (isDownloadingApk || pendingApkFile != null) return
            apkExecutor.execute {
                try {
                    val dir = File(cacheDir, "updates")
                    if (dir.exists() && dir.isDirectory) {
                        dir.listFiles()?.forEach { it.delete() }
                    }
                } catch (_: Throwable) {
                }
            }
        }

        @JavascriptInterface
        fun downloadAndInstallApk(urlsJson: String) {
            if (isDownloadingApk) return
            isDownloadingApk = true
            apkExecutor.execute {
                try {
                    val arr = JSONArray(urlsJson)
                    val dir = File(cacheDir, "updates")
                    if (!dir.exists()) dir.mkdirs()
                    val target = File(dir, "NOIR-LUXE-update.apk")

                    var lastErr: Exception? = null
                    for (i in 0 until arr.length()) {
                        val u = arr.optString(i, "").trim()
                        if (u.isEmpty()) continue
                        try {
                            emitProgress(3, if (i == 0) "正在连接高速节点下载…" else "当前节点较慢，已自动切换备用线路…")
                            val downloaded = downloadFromUrl(u, target)
                            emitProgress(100, "下载完成，正在拉起系统安装器…")
                            runOnUiThread { launchApkInstaller(downloaded) }
                            return@execute
                        } catch (ex: Exception) {
                            lastErr = ex
                        }
                    }
                    throw lastErr ?: Exception("All mirrors failed")
                } catch (_: Exception) {
                    emitProgress(-1, "ERROR")
                } finally {
                    isDownloadingApk = false
                }
            }
        }

        @JavascriptInterface
        fun minimizeApp() {
            runOnUiThread { moveTaskToBack(true) }
        }

        @JavascriptInterface
        fun exitApp() {
            runOnUiThread { finishAndRemoveTask() }
        }

        @JavascriptInterface
        fun reload() {
            runOnUiThread { webView?.loadUrl(START_URL) }
        }
    }
}