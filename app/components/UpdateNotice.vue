<script setup>
import { ref, onMounted } from "vue";

const config = useRuntimeConfig();
const version = config.public.uiVersion;
const notes = config.public.uiNotes;
const show = ref(false);

onMounted(() => {
  try {
    const seen = localStorage.getItem("ui-version");
    // Nothing saved means a fresh install, so there is nothing to announce
    if (!seen) localStorage.setItem("ui-version", version);
    else show.value = seen !== version;
  } catch (error) {
    console.error("Update notice failed:", error);
  }
});

const close = () => {
  localStorage.setItem("ui-version", version);
  show.value = false;
};
</script>

<template>
  <div v-if="show" class="fixed inset-0 z-[100] flex items-end justify-center bg-black/50 p-3 sm:items-center">
    <div class="w-full max-w-sm rounded-2xl bg-white p-5 text-center text-[#0A2A66] shadow-2xl">
      <h2 class="text-[16px] font-extrabold">App updated 🎉</h2>
      <p class="mt-2 text-[13px] text-[#5B6E8F]">{{ notes }}</p>
      <button type="button" class="mt-4 w-full rounded-full bg-[#1A66F5] py-2.5 text-[13px] font-bold text-white" @click="close">
        Got it
      </button>
    </div>
  </div>
</template>