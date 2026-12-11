package com.virex.cbt

import android.content.Context
import android.webkit.JavascriptInterface

class PushBridge(private val context: Context) {
    @JavascriptInterface
    fun getToken(): String =
        context.getSharedPreferences("push", Context.MODE_PRIVATE)
            .getString("token", "") ?: ""
}