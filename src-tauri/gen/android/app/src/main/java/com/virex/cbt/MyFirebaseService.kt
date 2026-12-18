package com.virex.cbt

import android.app.Activity
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.os.Build
import android.util.Log
import android.webkit.JavascriptInterface
import androidx.core.app.NotificationCompat
import androidx.core.content.ContextCompat
import com.google.firebase.messaging.FirebaseMessaging
import com.google.firebase.messaging.FirebaseMessagingService
import com.google.firebase.messaging.RemoteMessage
import me.leolin.shortcutbadger.ShortcutBadger
import java.net.URL

const val PUSH_CHANNEL_ID = "examtips-reminders"

// Creates the notification channel (safe to call many times)
fun createPushChannel(context: Context) {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
        val manager = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        val channel = NotificationChannel(
            PUSH_CHANNEL_ID,
            "ExamTips Reminders",
            NotificationManager.IMPORTANCE_HIGH
        ).apply {
            description = "Study reminders and examination updates"
            setShowBadge(true)
        }
        manager.createNotificationChannel(channel)
    }
}

class MyFirebaseService : FirebaseMessagingService() {

    override fun onNewToken(token: String) {
        getSharedPreferences("push", Context.MODE_PRIVATE)
            .edit().putString("token", token).apply()
        try {
            FirebaseMessaging.getInstance().subscribeToTopic("all")
        } catch (e: Exception) {
            Log.w("FCM", "topic failed", e)
        }
    }

    // Runs for data-only messages, whether the app is open, in the background or closed
    override fun onMessageReceived(message: RemoteMessage) {
        val title = message.data["title"] ?: message.notification?.title ?: return
        val body = message.data["body"] ?: message.notification?.body ?: ""
        val imageUrl = message.data["image"] ?: message.notification?.imageUrl?.toString()
        val url = message.data["url"]   // in-app path or external https link
        val nid = message.data["nid"]   // saved notification id, reported when tapped

        val prefs = getSharedPreferences("push", Context.MODE_PRIVATE)

        // App is open: the web side already shows the news, so no tray item or badge
        if (prefs.getBoolean("foreground", false)) return

        // The count is kept on this phone, so every user gets their own number
        val unread = prefs.getInt("unread", 0) + 1
        prefs.edit().putInt("unread", unread).apply()

        createPushChannel(this)

        // Tap opens the app and passes the page path and the notification id
        val intent = packageManager.getLaunchIntentForPackage(packageName)?.apply {
            flags = Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP
            if (!url.isNullOrEmpty()) putExtra("url", url)
            if (!nid.isNullOrEmpty()) putExtra("nid", nid)
        } ?: return

        val id = (System.currentTimeMillis() % Int.MAX_VALUE).toInt()

        val pending = PendingIntent.getActivity(
            this, id, intent,
            PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT
        )

        val builder = NotificationCompat.Builder(this, PUSH_CHANNEL_ID)
            .setSmallIcon(R.drawable.icon_notifcation) // white-on-transparent icon
            .setColor(ContextCompat.getColor(this, R.color.notification_color))
            .setContentTitle(title)
            .setContentText(body)
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setNumber(unread)
            .setBadgeIconType(NotificationCompat.BADGE_ICON_SMALL)
            .setAutoCancel(true)
            .setContentIntent(pending)

        // Large icon on the right side of the notification
        BitmapFactory.decodeResource(resources, R.drawable.icon_notifcation)?.let {
            builder.setLargeIcon(it)
        }

        // Big picture if an image was sent and it downloads, otherwise long text
        val picture = imageUrl?.takeIf { it.isNotEmpty() }?.let { loadBitmap(it) }
        if (picture != null) {
            builder.setStyle(
                NotificationCompat.BigPictureStyle()
                    .bigPicture(picture)
                    .bigLargeIcon(null as Bitmap?)
            )
        } else {
            builder.setStyle(NotificationCompat.BigTextStyle().bigText(body))
        }

        val manager = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        manager.notify(id, builder.build())

        // Number badge on Samsung, Xiaomi, Huawei, Oppo, Tecno, etc.
        try {
            ShortcutBadger.applyCount(applicationContext, unread)
        } catch (e: Exception) {
            Log.w("FCM", "badge failed", e)
        }
    }

    // Runs on a background thread. Timeouts stop a slow image from blocking the notification.
    private fun loadBitmap(url: String): Bitmap? = try {
        val connection = URL(url).openConnection()
        connection.connectTimeout = 5000
        connection.readTimeout = 5000
        connection.getInputStream().use { BitmapFactory.decodeStream(it) }
    } catch (e: Exception) {
        null
    }
}

class PushBridge(private val activity: Activity) {

    private val prefs = activity.getSharedPreferences("push", Context.MODE_PRIVATE)

    @JavascriptInterface
    fun register() {
        // Create the channel early, before any message arrives
        createPushChannel(activity)

        if (Build.VERSION.SDK_INT >= 33) {
            activity.runOnUiThread {
                activity.requestPermissions(arrayOf("android.permission.POST_NOTIFICATIONS"), 1001)
            }
        }

        val fcm = FirebaseMessaging.getInstance()
        fcm.subscribeToTopic("all")
        fcm.token.addOnSuccessListener {
            prefs.edit().putString("token", it).apply()
        }
    }

    @JavascriptInterface
    fun getToken(): String = prefs.getString("token", "") ?: ""
}