package com.virex.cbt

import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.core.content.ContextCompat
import com.google.firebase.messaging.FirebaseMessagingService
import com.google.firebase.messaging.RemoteMessage
import java.net.URL

class MyFirebaseService : FirebaseMessagingService() {

    override fun onNewToken(token: String) {
        getSharedPreferences("push", Context.MODE_PRIVATE)
            .edit().putString("token", token).apply()
    }

    // Runs when a message arrives while the app is open
    override fun onMessageReceived(message: RemoteMessage) {
        val title = message.notification?.title ?: message.data["title"] ?: return
        val body = message.notification?.body ?: message.data["body"] ?: ""
        val imageUrl = message.notification?.imageUrl?.toString() ?: message.data["image"]
        val url = message.data["url"]   // in-app path or external https link
        val nid = message.data["nid"]   // saved notification id, reported when tapped
        val channelId = "examtips-reminders"

        val manager = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            manager.createNotificationChannel(
                NotificationChannel(channelId, "ExamTips Reminders", NotificationManager.IMPORTANCE_HIGH)
            )
        }

        // Tap opens the app and passes the page path and the notification id
        val intent = packageManager.getLaunchIntentForPackage(packageName)?.apply {
            flags = Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP
            if (!url.isNullOrEmpty()) putExtra("url", url)
            if (!nid.isNullOrEmpty()) putExtra("nid", nid)
        } ?: return

        val pending = PendingIntent.getActivity(
            this, System.currentTimeMillis().toInt(), intent,
            PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT
        )

        val builder = NotificationCompat.Builder(this, channelId)
            .setSmallIcon(R.drawable.icon_notifcation) // white-on-transparent icon
            .setColor(ContextCompat.getColor(this, R.color.notification_color))
            .setContentTitle(title)
            .setContentText(body)
            .setAutoCancel(true)
            .setContentIntent(pending)

        // Large icon on the right side of the notification
        BitmapFactory.decodeResource(resources, R.drawable.icon_notifcation)?.let {
            builder.setLargeIcon(it)
        }

        // Optional: big picture from the push payload (works if you send an image URL)
        if (!imageUrl.isNullOrEmpty()) {
            loadBitmap(imageUrl)?.let { bmp ->
                builder.setStyle(
                    NotificationCompat.BigPictureStyle()
                        .bigPicture(bmp)
                        .bigLargeIcon(null as Bitmap?)
                )
            }
        } else {
            builder.setStyle(NotificationCompat.BigTextStyle().bigText(body))
        }

        manager.notify(System.currentTimeMillis().toInt(), builder.build())
    }

    // onMessageReceived runs on a background thread, so a network call is fine here
    private fun loadBitmap(url: String): Bitmap? = try {
        URL(url).openStream().use { BitmapFactory.decodeStream(it) }
    } catch (e: Exception) {
        null
    }
}