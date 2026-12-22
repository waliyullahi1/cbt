
<script setup lang="ts">
import { computed, onMounted, ref } from "vue";

definePageMeta({
  layout: false,
});

useHead({
  title: "Download Examtips",
  meta: [
    {
      name: "description",
      content: "Download Examtips and prepare for JAMB, WAEC and NECO.",
    },
  ],
});

const config = useRuntimeConfig();
const route = useRoute();

// Your existing app details
const APP_HOST = "www.app.examtips.abanise.com";

const APP_PACKAGES = [
  "com.virex.cbt",
  "com.virex.cbt.debug",
];

const DEFAULT_APK_URL =
  "https://github.com/alfaabanise-ctrl/examtips/releases/download/v1.1.0/app-universal-release.apk";

const WEBSITE_URL = "https://www.examtips.abanise.com/";

// Always use a safe internal destination.
const next = computed(() => {
  const value = route.query.next;

  if (typeof value !== "string") return "/";

  if (
    !value.startsWith("/") ||
    value.startsWith("//") ||
    value.includes("\\")
  ) {
    return "/";
  }

  return value;
});

// Platform detection
type Platform = "unknown" | "android" | "ios" | "desktop";

const platform = ref<Platform>("unknown");
const appInstalled = ref(false);
const installedPackage = ref(APP_PACKAGES[0]!);

// Download state
const apkUrl = ref(DEFAULT_APK_URL);
const appVersion = ref("");
const loadingRelease = ref(false);
const releaseError = ref(false);

// Detect device safely after page loads.
onMounted(async () => {
  try {
    const ua = navigator.userAgent;

    if (/android/i.test(ua)) {
      platform.value = "android";
    } else if (
      /iphone|ipad|ipod/i.test(ua) ||
      (/Macintosh/i.test(ua) && navigator.maxTouchPoints > 1)
    ) {
      platform.value = "ios";
    } else {
      platform.value = "desktop";
    }

    // Check whether Android app is installed.
    const nav = navigator as Navigator & {
      getInstalledRelatedApps?: () => Promise<
        Array<{ platform: string; id?: string }>
      >;
    };

    if (platform.value === "android" && nav.getInstalledRelatedApps) {
      try {
        const apps = await Promise.race([
          nav.getInstalledRelatedApps(),
          new Promise<Array<{ platform: string; id?: string }>>(
            (resolve) => setTimeout(() => resolve([]), 2000)
          ),
        ]);

        const found = apps.find(
          (app) =>
            app.platform === "play" &&
            !!app.id &&
            APP_PACKAGES.includes(app.id)
        );

        if (found?.id) {
          appInstalled.value = true;
          installedPackage.value = found.id;
        }
      } catch {
        // Detection failure must not break the download page.
        appInstalled.value = false;
      }
    }

    // Fetch latest APK information.
    await fetchLatestRelease();
  } catch (error) {
    console.error("Download page initialization error:", error);
  }
});

async function fetchLatestRelease() {
  loadingRelease.value = true;
  releaseError.value = false;

  try {
    const apiUrl = config.public.apiUrl;

    if (!apiUrl) {
      throw new Error("API URL is not configured");
    }

    const response: any = await $fetch(
      `${apiUrl}/api/app/latest`,
      {
        query: { platform: "android" },
        timeout: 8000,
      }
    );

    const release =
      response?.release ??
      response?.data ??
      response;

    if (release?.apkUrl) {
      apkUrl.value = release.apkUrl;
    }

    if (release?.versionName) {
      appVersion.value = release.versionName;
    }
  } catch (error) {
    console.warn("Could not fetch latest APK. Using default release.", error);
    releaseError.value = true;
  } finally {
    loadingRelease.value = false;
  }
}

// Android app launch link.
// If the app cannot open, Android uses the APK URL as fallback.
const openAppLink = computed(() => {
  const fallback = encodeURIComponent(apkUrl.value);

  return (
    `intent://${APP_HOST}${next.value}` +
    `#Intent;scheme=https;` +
    `package=${installedPackage.value};` +
    `S.browser_fallback_url=${fallback};end`
  );
});

function openApp() {
  if (import.meta.client) {
    window.location.href = openAppLink.value;
  }
}
</script>

<template>
  <main class="min-h-screen bg-slate-50 px-5 py-10 flex items-center justify-center">
    <section class="w-full max-w-lg">

      <!-- Brand -->
      <div class="text-center mb-8">
        <div class="mx-auto mb-4 flex h-20 w-20 items-center justify-center rounded-2xl bg-blue-900 text-white text-3xl font-bold shadow-lg">
          E
        </div>

        <h1 class="text-3xl font-extrabold text-slate-900">
          Examtips
        </h1>

        <p class="mt-2 text-slate-600">
          Study and Learn Smart with ExamTips
        </p>
      </div>

      <!-- Main download card -->
      <div class="rounded-3xl bg-white p-6 shadow-xl border border-slate-100">

        <div class="text-center mb-6">
          <h2 class="text-xl font-bold text-slate-900">
            Get the Examtips App
          </h2>

          <p class="mt-2 text-sm text-slate-500">
            Prepare for JAMB, WAEC and NECO with practice questions,
            past questions and learning resources.
          </p>
        </div>

        <!-- Android -->
        <div class="rounded-2xl bg-blue-50 p-5 mb-4">
          <div class="flex items-center gap-3 mb-4">
            <div class="rounded-xl bg-blue-900 p-3 text-white">
              <span class="text-xl">📱</span>
            </div>

            <div>
              <h3 class="font-bold text-slate-900">
                Android App
              </h3>

              <p class="text-xs text-slate-500">
                Android phones and tablets
              </p>
            </div>
          </div>

          <p
            v-if="appInstalled"
            class="mb-3 text-sm text-green-700"
          >
            Examtips appears to be installed on your device.
          </p>

          <button
            v-if="appInstalled"
            type="button"
            @click="openApp"
            class="w-full rounded-xl bg-blue-900 px-5 py-4 font-bold text-white hover:bg-blue-800"
          >
            Open Examtips
          </button>

          <a
            :href="apkUrl"
            class="block w-full rounded-xl bg-blue-900 px-5 py-4 text-center font-bold text-white hover:bg-blue-800"
          >
            {{ loadingRelease ? "Download Examtips APK" : "Download Android App" }}
          </a>

          <p class="mt-3 text-center text-xs text-slate-500">
            <span v-if="appVersion">Version {{ appVersion }}</span>
            <span v-else>Android APK installation</span>
          </p>

          <p
            v-if="releaseError"
            class="mt-2 text-center text-xs text-amber-700"
          >
            Using the available backup download link.
          </p>

          <p class="mt-2 text-center text-xs text-slate-500">
            If your browser asks for permission to download the APK,
            allow the download.
          </p>
        </div>

        <!-- iPhone -->
        <div
          v-if="platform === 'ios'"
          class="rounded-2xl border border-slate-200 p-5 mb-4"
        >
          <h3 class="font-bold text-slate-900 mb-2">
            Using an iPhone?
          </h3>

          <p class="text-sm text-slate-600 mb-3">
            You can use Examtips directly from your browser.
          </p>

          <a
            :href="next"
            class="block w-full rounded-xl bg-slate-900 px-5 py-3 text-center font-semibold text-white"
          >
            Continue to Examtips
          </a>

          <p class="mt-3 text-xs text-slate-500">
            You can also add the website to your Home Screen
            using Safari's Share menu.
          </p>
        </div>

        <!-- Desktop -->
        <div
          v-if="platform === 'desktop'"
          class="rounded-2xl border border-slate-200 p-5 mb-4"
        >
          <h3 class="font-bold text-slate-900 mb-2">
            Using a computer?
          </h3>

          <p class="text-sm text-slate-600 mb-3">
            Continue using Examtips on the web.
          </p>

          <a
            :href="WEBSITE_URL"
            class="block w-full rounded-xl bg-slate-900 px-5 py-3 text-center font-semibold text-white"
          >
            Visit Examtips Website
          </a>
        </div>

        <!-- Always available website link -->
        <div class="text-center mt-6">
          <a
            :href="WEBSITE_URL"
            class="text-sm font-semibold text-blue-900 underline"
          >
            Visit Examtips Website
          </a>
        </div>

      </div>

      <p class="mt-6 text-center text-xs text-slate-400">
        © {{ new Date().getFullYear() }} Examtips by Abanise.
        All rights reserved.
      </p>

    </section>
  </main>
</template>
