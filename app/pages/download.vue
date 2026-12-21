<script setup lang="ts">
definePageMeta({ layout: false });

const config = useRuntimeConfig();
const route = useRoute();

const { downloadSoftware } = useSoftwareDownloads();
const { platform } = useInstallPrompt();

// Use "com.virex.cbt.debug" when testing the debug build on the emulator
const APP_PACKAGE = "com.virex.cbt.debug";
const APP_HOST = "www.app.examtips.abanise.com";

// Put your Windows download link here
const DESKTOP_URL = "https://www.examtips.abanise.com/";

// Only allow a path on this site, never another website
const next = computed(() => {
  const value = String(route.query.next || "/");
  return value.startsWith("/") && !value.startsWith("//") ? value : "/";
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

const androidLink = computed(
  () => latestRelease.value?.apkUrl || (config.public.apkUrl as string) || "",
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
  return `intent://${APP_HOST}${next.value}#Intent;scheme=https;package=${APP_PACKAGE};${fallback}end`;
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
        To open this page you need the app. Tap the button below to download
        it.
      </p>

      <div class="mt-8 space-y-3">
        <!-- ANDROID -->
        <template v-if="platform === 'android'">
          <button
            type="button"
            :disabled="!androidLink"
            class="flex w-full items-center justify-center gap-2 rounded-xl bg-[#0794bd] px-5 py-4 font-semibold text-white shadow-lg disabled:opacity-60"
            @click="downloadAndroid"
          >
            <Icon name="lucide:download" class="h-5 w-5" />
            {{ androidLink ? "Download Android App" : "Loading link..." }}
            <span v-if="androidVersion" class="text-xs opacity-80">
              v{{ androidVersion }}
            </span>
          </button>

          <a
            :href="openInApp"
            class="flex items-center justify-center gap-2 rounded-xl border border-white/30 bg-white/10 px-5 py-4 text-sm font-semibold text-white"
          >
            <Icon name="lucide:external-link" class="h-4 w-4" />
            I already  fdhave dssdsa the app. Open it
          </a>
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
        Back to homeddddddddddddd
      </NuxtLink>
    </div>
  </main>
</template>