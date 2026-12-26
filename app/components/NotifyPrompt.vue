<script setup>
import { ref, onMounted } from "vue";
import { isTauri } from "@tauri-apps/api/core";

const { subscribe } = usePush();
const mode = ref(""); // "install" | "allow" | "blocked"
const busy = ref(false);
const error = ref("");
const SNOOZE_KEY = "notify-prompt-later";
const THREE_DAYS = 3 * 24 * 60 * 60 * 1000;

onMounted(() => {
  if (isTauri()) return;
  if (Date.now() - Number(localStorage.getItem(SNOOZE_KEY) || 0) < THREE_DAYS) return;

  const isIOS =
    /iphone|ipad|ipod/i.test(navigator.userAgent) ||
    (navigator.userAgent.includes("Macintosh") && navigator.maxTouchPoints > 1);
  const installed =
    window.matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;

  // iPhone only allows web notifications from the Home Screen app
  if (isIOS && !installed) mode.value = "install";
  else if ("Notification" in window) {
    if (Notification.permission === "default") mode.value = "allow";
    else if (Notification.permission === "denied") mode.value = "blocked";
  }
});

const later = () => {
  localStorage.setItem(SNOOZE_KEY, String(Date.now()));
  mode.value = "";
};

const allow = async () => {
  busy.value = true;
  error.value = "";
  try {
    // must run directly from the tap
    const result = await Notification.requestPermission();
    if (result === "granted") {
      await subscribe();
      mode.value = "";
    } else if (result === "denied") mode.value = "blocked";
  } catch (e) {
    console.error("Enable notifications failed:", e);
    error.value = "Could not turn on notifications. Please log in and try again.";
  } finally {
    busy.value = false;
  }
};
</script>

<template>
  <div v-if="mode" class="fixed inset-0 z-[90] flex items-end justify-center bg-black/50 p-3 sm:items-center">
    <div class="w-full max-w-sm rounded-2xl bg-white p-5 text-[#0A2A66] shadow-2xl">
      <template v-if="mode === 'install'">
        <h2 class="text-[16px] font-extrabold">Add ExamTips to your Home Screen</h2>
        <p class="mt-1 text-[12px] text-[#5B6E8F]">Then you can receive exam updates on your iPhone.</p>
        <ol class="mt-3 list-decimal space-y-2 pl-5 text-[13px]">
          <li>Open this page in <b>Safari</b> (not inside WhatsApp or Facebook).</li>
          <li>Tap the <b>Share</b> button <Icon name="lucide:share" class="inline h-4 w-4" />. You may need to tap <b>•••</b> first.</li>
          <li>Scroll down and tap <b>Add to Home Screen</b>, then <b>Add</b>.</li>
          <li>Open ExamTips from your Home Screen, log in and tap <b>Allow notifications</b>.</li>
        </ol>
      </template>

      <template v-else-if="mode === 'allow'">
        <h2 class="text-[16px] font-extrabold">Turn on notifications</h2>
        <p class="mt-1 text-[12px] text-[#5B6E8F]">Get exam news and new lessons.</p>
        <button type="button" :disabled="busy" class="mt-4 w-full rounded-full bg-[#1A66F5] py-2.5 text-[13px] font-bold text-white disabled:opacity-60" @click="allow">
          {{ busy ? "Please wait..." : "Allow notifications" }}
        </button>
      </template>

      <template v-else>
        <h2 class="text-[16px] font-extrabold">Notifications are off</h2>
        <p class="mt-2 text-[13px]">Open your phone or browser <b>Settings</b>, find notifications for ExamTips and switch them on.</p>
      </template>

      <p v-if="error" class="mt-2 text-[12px] text-red-600">{{ error }}</p>
      <button type="button" class="mt-3 w-full text-[12px] font-bold text-[#5B6E8F]" @click="later">Remind me later</button>
    </div>
  </div>
</template>