
<script setup>
import { ref, computed, onMounted, onBeforeUnmount } from "vue";
import { isTauri } from "@tauri-apps/api/core";

const { subscribe } = usePush();
const auth = useExamTipsAuth();

const mode = ref("");
const busy = ref(false);
const error = ref("");
const dismissed = ref(false);

const steps = [
  {
    title: "Open the menu ☰",
    text: "Tap the three-line menu at the top or bottom of the website.",
  },
  {
    title: "Find Download App",
    text: "Select the app installation or download option.",
  },
  {
    title: "Install ExamTips",
    text: "Follow the instructions to install the app.",
  },
  {
    title: "Start learning!",
    text: "Open ExamTips, sign up or log in, and start practising.",
  },
];

const loggedIn = computed(() => {
  const u = auth.user?.value ?? auth.user;
  return !!(u?._id ?? u?.id);
});

const show = computed(() =>
  !dismissed.value &&
  (mode.value === "install" || (!!mode.value && loggedIn.value))
);

const isIOS = () =>
  /iphone|ipad|ipod/i.test(navigator.userAgent) ||
  (navigator.userAgent.includes("Macintosh") &&
    navigator.maxTouchPoints > 1);

const isInstalled = () =>
  window.matchMedia("(display-mode: standalone)").matches ||
  navigator.standalone === true;

const check = () => {
  if (isTauri() || dismissed.value) return;

  mode.value = "";

  if (isIOS() && !isInstalled()) {
    mode.value = "install";
    return;
  }

  if (!("Notification" in window)) return;

  if (Notification.permission === "default") {
    mode.value = "allow";
  } else if (Notification.permission === "denied") {
    mode.value = "blocked";
  }
};

onMounted(() => {
  check();
  document.addEventListener("visibilitychange", check);
});

onBeforeUnmount(() => {
  document.removeEventListener("visibilitychange", check);
});

const close = () => {
  dismissed.value = true;
  mode.value = "";
};

const allow = async () => {
  busy.value = true;
  error.value = "";

  try {
    const result = await Notification.requestPermission();

    if (result === "granted") {
      await subscribe();
      mode.value = "";
    } else if (result === "denied") {
      mode.value = "blocked";
    }
  } catch (e) {
    console.error("Enable notifications failed:", e);
    error.value =
      "Something went wrong. Please check your internet connection and try again.";
  } finally {
    busy.value = false;
  }
};
</script>

<template>
  <div
    v-if="show"
    class="fixed inset-0 z-[90] flex items-center justify-center bg-black/60 p-4"
  >
    <div
      class="relative max-h-[90dvh] w-full max-w-md overflow-y-auto rounded-3xl bg-white text-[#0A2A66] shadow-2xl"
    >
      <!-- Close -->
      <button
        type="button"
        @click="close"
        class="absolute right-4 top-4 z-10 flex h-9 w-9 items-center justify-center rounded-full bg-slate-100 text-slate-500"
        aria-label="Close popup"
      >
        <Icon name="lucide:x" class="h-5 w-5" />
      </button>

      <!-- GET STARTED -->
      <template v-if="mode === 'install'">
        <div
          class="bg-gradient-to-br from-[#1F319D] to-[#2865E8] px-6 pb-6 pt-12 text-center text-white"
        >
          <div
            class="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-white/15"
          >
            <Icon name="lucide:graduation-cap" class="h-8 w-8" />
          </div>

          <h2 class="text-xl font-extrabold">
            Welcome to ExamTips! 🎓
          </h2>

          <p class="mt-2 text-sm text-blue-100">
            Get started in just a few steps.
          </p>
        </div>

        <div class="p-5">
          <div class="space-y-4">
            <div
              v-for="(step, i) in steps"
              :key="step.title"
              class="flex gap-3"
            >
              <span
                class="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-blue-100 text-sm font-bold text-blue-700"
              >
                {{ i + 1 }}
              </span>

              <div>
                <p class="text-sm font-bold">{{ step.title }}</p>
                <p class="text-xs leading-relaxed text-slate-500">
                  {{ step.text }}
                </p>
              </div>
            </div>
          </div>

          <div class="mt-5 rounded-xl bg-blue-50 p-3">
            <p class="text-xs leading-relaxed text-blue-800">
              📚 Access 100,000+ practice questions and prepare for
              JAMB, WAEC and NECO.
            </p>

            <p class="mt-2 text-xs font-bold text-[#1F319D]">
              Don't just visit. Start learning today! 🚀
            </p>
          </div>

          <button
            type="button"
            @click="close"
            class="mt-5 w-full rounded-full bg-[#1F319D] py-3 text-sm font-bold text-white"
          >
            Got it, let's go!
          </button>
        </div>
      </template>

      <!-- ALLOW NOTIFICATIONS -->
      <template v-else-if="mode === 'allow'">
        <div class="px-6 pb-5 pt-9 text-center">
          <div
            class="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-blue-50 text-[#1F319D]"
          >
            <Icon name="lucide:bell-ring" class="h-9 w-9" />
          </div>

          <h2 class="text-xl font-extrabold">
            Stay updated with ExamTips!
          </h2>

          <p class="mt-2 text-sm leading-relaxed text-slate-500">
            Turn on notifications to receive study reminders,
            new lessons and important exam updates.
          </p>
        </div>

        <div class="mx-6 space-y-3 rounded-2xl bg-slate-50 p-4">
          <div class="flex items-center gap-3">
            <Icon name="lucide:book-open" class="h-5 w-5 text-blue-600" />
            <span class="text-sm text-slate-700">
              New lessons and study materials
            </span>
          </div>

          <div class="flex items-center gap-3">
            <Icon name="lucide:graduation-cap" class="h-5 w-5 text-blue-600" />
            <span class="text-sm text-slate-700">
              JAMB, WAEC and NECO updates
            </span>
          </div>

          <div class="flex items-center gap-3">
            <Icon name="lucide:bell" class="h-5 w-5 text-blue-600" />
            <span class="text-sm text-slate-700">
              Study reminders and announcements
            </span>
          </div>
        </div>

        <div class="p-6 pt-5">
          <button
            type="button"
            :disabled="busy"
            @click="allow"
            class="w-full rounded-full bg-[#1F319D] py-3.5 text-sm font-bold text-white shadow-lg shadow-blue-200 disabled:opacity-60"
          >
            {{ busy ? "Please wait..." : "Turn on notifications" }}
          </button>

          <button
            type="button"
            @click="close"
            class="mt-3 w-full py-2 text-sm font-semibold text-slate-400"
          >
            Maybe later
          </button>
        </div>
      </template>

      <!-- BLOCKED NOTIFICATIONS -->
      <template v-else>
        <div class="px-6 pb-4 pt-9 text-center">
          <div
            class="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-orange-50 text-orange-500"
          >
            <Icon name="lucide:bell-off" class="h-9 w-9" />
          </div>

          <h2 class="text-xl font-extrabold">
            Notifications are turned off
          </h2>

          <p class="mt-2 text-sm leading-relaxed text-slate-500">
            Enable ExamTips notifications in your device settings
            to receive important updates.
          </p>
        </div>

        <div class="mx-6 rounded-2xl bg-slate-50 p-4">
          <h3 class="mb-3 text-sm font-bold">
            How to enable notifications
          </h3>

          <div class="space-y-3 text-sm text-slate-600">
            <p>
              <b>iPhone:</b> Settings → Notifications → ExamTips
              → Allow Notifications.
            </p>

            <p>
              <b>Android:</b> Settings → Apps → ExamTips
              → Notifications → Allow.
            </p>

            <p>
              <b>Computer:</b> Browser settings → Site settings
              → ExamTips → Notifications → Allow.
            </p>
          </div>
        </div>

        <div class="p-6">
          <button
            type="button"
            @click="check"
            class="w-full rounded-full bg-[#1F319D] py-3 text-sm font-bold text-white"
          >
            I've enabled notifications
          </button>

          <button
            type="button"
            @click="close"
            class="mt-3 w-full py-2 text-sm font-semibold text-slate-400"
          >
            Maybe later
          </button>
        </div>
      </template>

      <p
        v-if="error"
        class="mx-6 mb-5 rounded-xl bg-red-50 p-3 text-xs text-red-600"
      >
        {{ error }}
      </p>
    </div>
  </div>
</template>
