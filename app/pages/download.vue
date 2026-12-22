<script setup lang="ts">
definePageMeta({ layout: false });

const config = useRuntimeConfig();
const route = useRoute();

const { downloadSoftware, trackOpenClick } = useSoftwareDownloads();
const { platform } = useInstallPrompt();

// Add "com.virex.cbt.debug" to this list only when testing the debug build on the emulator
const APP_PACKAGES = ["com.virex.cbt"];
const APP_PACKAGE = APP_PACKAGES[0]!;
const APP_HOST = "www.app.examtips.abanise.com";

// Shown straight away. The API link replaces it when it arrives.
const DEFAULT_APK_URL =
  "https://github.com/alfaabanise-ctrl/examtips/releases/download/v1.1.0/app-universal-release.apk";

// Put your Windows download link here
const DESKTOP_URL = "https://www.examtips.abanise.com/";

// Remembers on this phone that the app opened successfully once
const REMEMBER_KEY = "examtips-app-opened";

// Only allow a path on this site, never another website
const next = computed(() => {
  const value = String(route.query.next || "/");
  return value.startsWith("/") && !value.startsWith("//") ? value : "/";
});

// null = still checking, true = app installed, false = not installed
const appInstalled = ref<boolean | null>(null);
// which package was found, used for the Open link
const installedPackage = ref<string>(APP_PACKAGE);

onMounted(async () => {
  // 1) remembered from an earlier successful open
  try {
    if (localStorage.getItem(REMEMBER_KEY) === "1") appInstalled.value = true;
  } catch {}

  // 2) ask Chrome which related apps are installed
  try {
    const nav = navigator as any;
    if (nav.getInstalledRelatedApps) {
      const apps = (await Promise.race([
        nav.getInstalledRelatedApps(),
        // never wait more than 2 seconds
        new Promise((resolve) => setTimeout(() => resolve([]), 2000)),
      ])) as any[];
      console.log("[app-check] related apps found:", apps);

      const found = apps.find(
        (a) => a.platform === "play" && APP_PACKAGES.includes(a.id),
      );
      if (found) {
        installedPackage.value = found.id;
        appInstalled.value = true;
      }
    } else {
      console.log("[app-check] getInstalledRelatedApps not supported");
    }
  } catch (e) {
    console.log("[app-check] failed:", e);
  }

  // not found anywhere: show Download (never overwrite a remembered true)
  if (appInstalled.value === null) appInstalled.value = false;
});

// Latest Android APK from your backend (lazy: the page shows straight away)
const { data: latestRelease } = useLazyAsyncData<{
  apkUrl?: string;
  versionName?: string;
} | null>(
  "latest-android-release-download-page",
  async () => {
    try {
      const res: any = await $fetch(`${config.public.apiUrl}/api/app/latest`, {
        query: { platform: "android" },
      });
      return res?.release ?? res?.data ?? res ?? null;
    } catch {
      return null;
    }
  },
  { server: false, default: () => null },
);

// API link first, then config, then the built-in default (never empty)
const androidLink = computed(
  () =>
    latestRelease.value?.apkUrl ||
    (config.public.apkUrl as string) ||
    DEFAULT_APK_URL,
);
const androidVersion = computed(() => latestRelease.value?.versionName || "");
const desktopLink = computed(
  () => DESKTOP_URL || (config.public.desktopUrl as string) || "",
);

// Opens the app if installed, otherwise downloads the APK.
// No `location` here, so the server and the browser render the same link.
const openInApp = computed(() => {
  const fallback = androidLink.value
    ? `S.browser_fallback_url=${encodeURIComponent(androidLink.value)};`
    : "";
  return `intent://${APP_HOST}${next.value}#Intent;scheme=https;package=${installedPackage.value};${fallback}end`;
});

// iPhone and iPad do not need this page
watch(platform, (value) => {
  if (value === "ios") navigateTo(next.value);
});

function downloadAndroid() {
  if (androidLink.value) void downloadSoftware("android", androidLink.value);
}

function downloadDesktop() {
  if (desktopLink.value) void downloadSoftware("windows", desktopLink.value);
}

// Called when the user taps an Open link. If the page goes to the background,
// the app really opened, so remember it for next time.
function onOpenClick() {
  trackOpenClick("android");
  const onHide = () => {
    if (document.visibilityState === "hidden") {
      try {
        localStorage.setItem(REMEMBER_KEY, "1");
      } catch {}
    }
  };
  document.addEventListener("visibilitychange", onHide, { once: true });
  setTimeout(
    () => document.removeEventListener("visibilitychange", onHide),
    3000,
  );
}
</script>

<template>
  <main
    class="relative flex min-h-dvh items-center justify-center bg-cover bg-center px-5 py-12 font-[Poppins]"
    style="background-image: url('/images/slider5.jpg')"
  >
    <div class="absolute inset-0 bg-slate-950/80"></div>

    <div class="relative z-10 w-full max-w-md text-center">
      <h1 class="text-3xl font-bold text-white">
        Get the Exam<span class="text-[#18b8e5]">Tips</span> app
      </h1>

      <p class="mx-auto mt-4 max-w-sm text-sm leading-7 text-slate-300">
        <template v-if="platform === 'android' && appInstalled">
          The app is installed. Tap the button below to open this page in it.
        </template>
        <template v-else>
          To open this page you need the app. Tap the button below to download
          it.
        </template>
      </p>

      <div class="mt-8 space-y-3">
        <!-- ANDROID -->
        <template v-if="platform === 'android'">
          <!-- App is installed: show Open only -->
          <a
            v-if="appInstalled"
            :href="openInApp"
            class="flex w-full items-center justify-center gap-2 rounded-xl bg-[#0794bd] px-5 py-4 font-semibold text-white shadow-lg"
            @click="onOpenClick"
          >
            <Icon name="lucide:external-link" class="h-5 w-5" />
            Open in ExamTips app
          </a>

          <!-- Not installed (or not sure): show Download -->
          <template v-else>
            <button
              type="button"
              class="flex w-full items-center justify-center gap-2 rounded-xl bg-[#0794bd] px-5 py-4 font-semibold text-white shadow-lg"
              @click="downloadAndroid"
            >
              <Icon name="lucide:download" class="h-5 w-5" />
              Download Android App
              <span v-if="androidVersion" class="text-xs opacity-80">
                v{{ androidVersion }}
              </span>
            </button>

            <!-- backup, in case detection is wrong -->
            <a
              :href="openInApp"
              class="block text-sm font-medium text-slate-300 underline"
              @click="onOpenClick"
            >
              I already have the app. Open it
            </a>
          </template>
        </template>

        <!-- LAPTOP / DESKTOP -->
        <button
          v-else-if="platform === 'desktop'"
          type="button"
          :disabled="!desktopLink"
          class="flex w-full items-center justify-center gap-2 rounded-xl bg-[#0794bd] px-5 py-4 font-semibold text-white shadow-lg disabled:opacity-60"
          @click="downloadDesktop"
        >
          <Icon name="lucide:monitor-down" class="h-5 w-5" />
          {{ desktopLink ? "Download for Windows" : "Link not added yet" }}
        </button>
      </div>

      <NuxtLink
        to="/"
        class="mt-8 inline-flex items-center gap-2 text-sm text-slate-300 hover:text-white"
      >
        <Icon name="lucide:arrow-left" class="h-4 w-4" />
        Back to home
      </NuxtLink>
    </div>
  </main>
</template>