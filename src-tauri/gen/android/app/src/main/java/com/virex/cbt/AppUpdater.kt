package com.virex.cbt

import android.app.Activity
import android.app.DownloadManager
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.Environment
import android.provider.Settings
import android.webkit.JavascriptInterface
import androidx.core.content.FileProvider
import org.json.JSONObject
import java.io.File

class AppUpdater(private val activity: Activity) {

    private val prefs = activity.getSharedPreferences("app_updater", Context.MODE_PRIVATE)
    private val dm = activity.getSystemService(Context.DOWNLOAD_SERVICE) as DownloadManager

    private fun dir(): File? = activity.getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS)
    private fun apkFor(code: Int) = File(dir(), "update-$code.apk")

    // Returns (DownloadManager status, percent) or null if the download no longer exists
    private fun statusOf(id: Long): Pair<Int, Int>? {
        dm.query(DownloadManager.Query().setFilterById(id)).use { c ->
            if (!c.moveToFirst()) return null
            val status = c.getInt(c.getColumnIndexOrThrow(DownloadManager.COLUMN_STATUS))
            val done = c.getLong(c.getColumnIndexOrThrow(DownloadManager.COLUMN_BYTES_DOWNLOADED_SO_FAR))
            val total = c.getLong(c.getColumnIndexOrThrow(DownloadManager.COLUMN_TOTAL_SIZE_BYTES))
            val percent = if (total > 0) (done * 100 / total).toInt() else 0
            return status to percent
        }
    }

    @JavascriptInterface
    fun currentVersionCode(): Int {
        val info = activity.packageManager.getPackageInfo(activity.packageName, 0)
        return if (Build.VERSION.SDK_INT >= 28) info.longVersionCode.toInt()
        else @Suppress("DEPRECATION") info.versionCode
    }

    @JavascriptInterface
    fun start(url: String, versionCode: Int): Boolean {
        return try {
            val oldId = prefs.getLong("id", -1L)
            val oldCode = prefs.getInt("code", -1)

            // Same version already downloading or downloaded: reuse it
            if (oldId != -1L && oldCode == versionCode) {
                val st = statusOf(oldId)
                if (st != null) {
                    val s = st.first
                    if (s == DownloadManager.STATUS_RUNNING ||
                        s == DownloadManager.STATUS_PENDING ||
                        s == DownloadManager.STATUS_PAUSED) return true
                    if (s == DownloadManager.STATUS_SUCCESSFUL && apkFor(versionCode).exists()) return true
                }
            }

            if (oldId != -1L) dm.remove(oldId)
            apkFor(versionCode).delete()

            val request = DownloadManager.Request(Uri.parse(url)).apply {
                setTitle("ExamTips update")
                setDescription("Downloading new version")
                setMimeType("application/vnd.android.package-archive")
                setNotificationVisibility(
                    DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED
                )
                setAllowedOverMetered(true)
                setAllowedOverRoaming(true)
                setDestinationInExternalFilesDir(
                    activity, Environment.DIRECTORY_DOWNLOADS, "update-$versionCode.apk"
                )
            }

            val id = dm.enqueue(request)
            prefs.edit().putLong("id", id).putInt("code", versionCode).apply()
            true
        } catch (e: Exception) {
           android.util.Log.e("AppUpdater", "start failed", e)
            false
        }
    }

    // JSON: { "state": "idle|downloading|ready|failed", "progress": 0-100 }
    @JavascriptInterface
    fun status(): String {
        val id = prefs.getLong("id", -1L)
        val code = prefs.getInt("code", -1)
        val json = JSONObject().put("code", code)

        if (id == -1L) return json.put("state", "idle").put("progress", 0).toString()

        // The download no longer exists: the user cancelled it from the notification
        val st = statusOf(id)
            ?: return json.put("state", "cancelled").put("progress", 0).toString()

        return when (st.first) {
            DownloadManager.STATUS_SUCCESSFUL ->
                if (apkFor(code).exists())
                    json.put("state", "ready").put("progress", 100).toString()
                else
                    json.put("state", "cancelled").put("progress", 0).toString()
            DownloadManager.STATUS_FAILED ->
                json.put("state", "failed").put("progress", 0).toString()
            else ->
                json.put("state", "downloading").put("progress", st.second).toString()
        }
    }

    // false = nothing to install, or the user was sent to allow "install unknown apps"
    @JavascriptInterface
    fun install(): Boolean {
        val file = apkFor(prefs.getInt("code", -1))
        if (!file.exists()) return false

        if (Build.VERSION.SDK_INT >= 26 && !activity.packageManager.canRequestPackageInstalls()) {
            activity.runOnUiThread {
                activity.startActivity(
                    Intent(
                        Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                        Uri.parse("package:${activity.packageName}")
                    )
                )
            }
            return false
        }

        return try {
            val uri = FileProvider.getUriForFile(
                activity, "${activity.packageName}.fileprovider", file
            )
            val intent = Intent(Intent.ACTION_VIEW).apply {
                setDataAndType(uri, "application/vnd.android.package-archive")
                addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_ACTIVITY_NEW_TASK)
            }
            activity.runOnUiThread { activity.startActivity(intent) }
            true
        } catch (e: Exception) {
            false
        }
    }

    // keep = version to keep; -1 deletes everything (used when already up to date)
    @JavascriptInterface
    fun cleanup(keep: Int) {
        dir()?.listFiles()?.forEach { f ->
            if (f.name.startsWith("update-") && f.name != "update-$keep.apk") f.delete()
        }
        if (keep == -1) {
            val id = prefs.getLong("id", -1L)
            if (id != -1L) dm.remove(id)
            prefs.edit().clear().apply()
        }
    }
}