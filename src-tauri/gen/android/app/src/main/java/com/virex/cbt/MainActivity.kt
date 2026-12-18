package com.virex.cbt

import android.Manifest
import android.app.NotificationManager
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.content.res.Configuration
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.util.DisplayMetrics
import android.util.Log
import android.view.View
import android.webkit.JavascriptInterface
import android.webkit.WebView
import android.widget.Toast
import androidx.activity.OnBackPressedCallback
import androidx.activity.enableEdgeToEdge
import androidx.activity.result.contract.ActivityResultContracts
import androidx.core.content.ContextCompat
import androidx.core.splashscreen.SplashScreen.Companion.installSplashScreen
import androidx.core.view.ViewCompat
import androidx.core.view.WindowInsetsCompat
import com.google.firebase.messaging.FirebaseMessaging
import me.leolin.shortcutbadger.ShortcutBadger
import org.json.JSONObject

class MainActivity : TauriActivity() {
  @Volatile private var appReady = false

  // true while an exam is running. Back does nothing.
  @Volatile private var backLocked = false

  // Notification tap / web link support
  private var webView: WebView? = null
  private var pendingUrl: String? = null
  private var pendingNid: String? = null   // id of the tapped notification, reported to the backend

  inner class SplashBridge {
    @JavascriptInterface
    fun ready() { appReady = true }
  }

  inner class NavBridge {
    @JavascriptInterface
    fun getPendingUrl(): String? {
      val u = pendingUrl
      pendingUrl = null
      return u
    }

    // Notification id from a tap that launched the app (read once)
    @JavascriptInterface
    fun getPendingNid(): String? {
      val n = pendingNid
      pendingNid = null
      return n
    }

    // Opens an external https link in the phone's browser
    @JavascriptInterface
    fun openExternal(url: String) {
      if (url.startsWith("https://")) runOnUiThread { openExternalUrl(url) }
    }

    // Closes the app (the web page calls this after the second Back press at home)
    @JavascriptInterface
    fun exitApp() {
      runOnUiThread { finish() }
    }

    // Short message at the bottom of the screen
    @JavascriptInterface
    fun toast(message: String) {
      runOnUiThread {
        Toast.makeText(this@MainActivity, message, Toast.LENGTH_SHORT).show()
      }
    }

    // The web page turns this on when an exam starts and off when it ends
    @JavascriptInterface
    fun setBackLocked(locked: Boolean) {
      backLocked = locked
      Log.d("BACK", "back locked: $locked")
    }
  }

  // Result of the system "Allow notifications?" dialog
  private val notifPermissionLauncher =
    registerForActivityResult(ActivityResultContracts.RequestPermission()) { granted ->
      Log.d("FCM", "notification permission granted: $granted")
    }

  // Ignore the phone's Font size and Display size settings
  override fun attachBaseContext(newBase: Context) {
    val config = Configuration(newBase.resources.configuration)
    config.fontScale = 1.0f
    config.densityDpi = DisplayMetrics.DENSITY_DEVICE_STABLE
    super.attachBaseContext(newBase.createConfigurationContext(config))
  }

  override fun onCreate(savedInstanceState: Bundle?) {
    val splash = installSplashScreen()
    splash.setKeepOnScreenCondition { !appReady }

    // Safety net: never keep the splash longer than 15 seconds
    Handler(Looper.getMainLooper()).postDelayed({ appReady = true }, 15000)

    enableEdgeToEdge()
    super.onCreate(savedInstanceState)

    // The web page decides what Back does. Android never closes the app by itself.
    onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
      override fun handleOnBackPressed() {
        // During an exam, Back does nothing
        if (backLocked) {
          Toast.makeText(
            this@MainActivity,
            "Back is disabled during the exam",
            Toast.LENGTH_SHORT
          ).show()
          return
        }

        val wv = webView
        if (wv == null) {
          finish()
          return
        }

        Log.d("BACK", "Back pressed, sending to the web page")
        wv.evaluateJavascript(
          "window.dispatchEvent(new CustomEvent('android-back', { cancelable: true }))",
          null
        )
      }
    })

    // Page to open if the app was launched by a notification tap or a web link.
    // Only on a fresh start, so a screen rotation does not repeat it.
    if (savedInstanceState == null) {
      pendingUrl = extractPath(intent)
      pendingNid = intent?.getStringExtra("nid")
    }

    // Push the whole app below the status bar and above the navigation
    // bar / gesture bar, the camera cut-out and the keyboard
    val content = findViewById<View>(android.R.id.content)
    ViewCompat.setOnApplyWindowInsetsListener(content) { view, insets ->
      val bars = insets.getInsets(
        WindowInsetsCompat.Type.systemBars() or
          WindowInsetsCompat.Type.displayCutout() or
          WindowInsetsCompat.Type.ime()
      )
      view.setPadding(bars.left, bars.top, bars.right, bars.bottom)
      WindowInsetsCompat.CONSUMED
    }
    ViewCompat.requestApplyInsets(content)

    // Notifications: channel, permission (first launch only) and Firebase token
    createNotificationChannel()
    askNotificationPermissionOnce()
    setupPushToken()
  }

  // App is in the foreground: reset the unread count, clear the tray and the badge
  override fun onResume() {
    super.onResume()
    getSharedPreferences("push", MODE_PRIVATE).edit()
      .putBoolean("foreground", true)
      .putInt("unread", 0)
      .apply()

    val nm = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
    nm.cancelAll()
    try {
      ShortcutBadger.removeCount(applicationContext)
    } catch (e: Exception) {
      Log.w("FCM", "badge clear failed", e)
    }
  }

  // App left the foreground: new pushes build up the badge again
  override fun onPause() {
    super.onPause()
    getSharedPreferences("push", MODE_PRIVATE).edit()
      .putBoolean("foreground", false)
      .apply()
  }

  // App already running: a notification tap or web link arrives here
  override fun onNewIntent(intent: Intent) {
    super.onNewIntent(intent)
    setIntent(intent)

    // Tell the web side which notification was tapped (must come before the early return below)
    intent.getStringExtra("nid")?.takeIf { it.isNotEmpty() }?.let { nid ->
      val safeNid = JSONObject.quote(nid)
      webView?.post {
        webView?.evaluateJavascript(
          "window.dispatchEvent(new CustomEvent('push-click', { detail: $safeNid }))", null
        )
      }
    }

    val url = extractPath(intent) ?: return
    val safe = JSONObject.quote(url)
    webView?.post {
      webView?.evaluateJavascript(
        "window.dispatchEvent(new CustomEvent('push-nav', { detail: $safe }))", null
      )
    }
  }

  // Path from a notification tap (extra "url") or from a tapped web link.
  // An external https link is opened in the browser and returns null.
  private fun extractPath(i: Intent?): String? {
    if (i == null) return null
    i.getStringExtra("url")?.let {
      if (it.startsWith("https://")) {
        openExternalUrl(it)
        return null
      }
      return it
    }
    val data = i.data ?: return null
    val path = data.encodedPath ?: return null
    if (!path.startsWith("/") || path.startsWith("//")) return null
    return path + (data.encodedQuery?.let { "?$it" } ?: "")
  }

  // Opens a link in the default browser
  private fun openExternalUrl(url: String) {
    try {
      startActivity(
        Intent(Intent.ACTION_VIEW, Uri.parse(url)).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
      )
    } catch (e: Exception) {
      Log.w("FCM", "cannot open link", e)
    }
  }

  private fun createNotificationChannel() {
    createPushChannel(this)
  }

  // Shows the system permission dialog only the first time the app opens
  private fun askNotificationPermissionOnce() {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) return

    val granted = ContextCompat.checkSelfPermission(
      this, Manifest.permission.POST_NOTIFICATIONS
    ) == PackageManager.PERMISSION_GRANTED
    if (granted) return

    val prefs = getSharedPreferences("push", MODE_PRIVATE)
    if (prefs.getBoolean("asked", false)) return
    prefs.edit().putBoolean("asked", true).apply()

    notifPermissionLauncher.launch(Manifest.permission.POST_NOTIFICATIONS)
  }

  // Gets the Firebase token, keeps it for the web side, joins the "all" topic
  private fun setupPushToken() {
    try {
      FirebaseMessaging.getInstance().token
        .addOnSuccessListener { token ->
          Log.d("FCM", "token: $token")
          getSharedPreferences("push", MODE_PRIVATE)
            .edit().putString("token", token).apply()
          FirebaseMessaging.getInstance().subscribeToTopic("all")
        }
        .addOnFailureListener { e -> Log.w("FCM", "token failed", e) }
    } catch (e: Exception) {
      Log.w("FCM", "Firebase not ready", e)
    }
  }

  override fun onWebViewCreate(webView: WebView) {
    super.onWebViewCreate(webView)
    this.webView = webView

    // Ignore the phone's font size setting inside the web content
    webView.settings.textZoom = 100

    // Removes the white or black flash while the page is loading
    webView.setBackgroundColor(0xFFEEF5FF.toInt())
    webView.addJavascriptInterface(SplashBridge(), "SplashBridge")

    // Copies bundled databases out of the APK (used by databaseBootstrap.ts)
    webView.addJavascriptInterface(DbInstaller(this), "DbInstaller")

    // Background update download + install
    webView.addJavascriptInterface(AppUpdater(this), "AppUpdater")

    // Push token for the web side
    webView.addJavascriptInterface(PushBridge(this), "PushBridge")

    // Navigation from notification taps and web links (read by plugins/push-nav.client.ts)
    webView.addJavascriptInterface(NavBridge(), "AndroidBridge")
  }
}