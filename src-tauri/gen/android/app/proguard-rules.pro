# Add project specific ProGuard rules here.
# You can control the set of applied configuration files using the
# proguardFiles setting in build.gradle.
#
# For more details, see
#   http://developer.android.com/guide/developing/tools/proguard.html

# If your project uses WebView with JS, uncomment the following
# and specify the fully qualified class name to the JavaScript interface
# class:
#-keepclassmembers class fqcn.of.javascript.interface.for.webview {
#   public *;
#}

# Preserve line number information for readable release stack traces.
-keepattributes SourceFile,LineNumberTable

# Hide the original source file name in stack traces.
-renamesourcefileattribute SourceFile

# ---- Push notifications ----

# Firebase messaging service (called by name from AndroidManifest.xml)
-keep class com.yourpackage.MyFirebaseService { *; }

# Bridge between the push service and the app
-keep class com.yourpackage.PushBridge { *; }

# ShortcutBadger (app icon badge counts, uses reflection per launcher)
-keep class me.leolin.shortcutbadger.** { *; }