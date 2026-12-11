package com.virex.cbt  // must match your package

import android.content.Context
import android.webkit.JavascriptInterface
import java.io.File

class DbInstaller(private val context: Context) {

    @JavascriptInterface
    fun copyAsset(assetPath: String, destinationPath: String): String {
        return try {
            val dest = File(destinationPath)
            dest.parentFile?.mkdirs()

            val tmp = File(dest.path + ".tmp")
            context.assets.open(assetPath).use { input ->
                tmp.outputStream().use { output ->
                    input.copyTo(output, 64 * 1024)
                }
            }

            if (dest.exists()) dest.delete()
            if (!tmp.renameTo(dest)) "error: rename failed" else "ok"
        } catch (e: Exception) {
            "error: ${e.message}"
        }
    }
}