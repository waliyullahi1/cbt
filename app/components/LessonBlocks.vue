<script setup>
import { computed, onMounted } from "vue";
import { hasLicense } from "~/composables/useSoftwareSecurity";
import LessonBlock from "./LessonBlock.vue"; // keep both files in one folder

const props = defineProps({
  blocks: { type: Array, default: () => [] },
  freeBlocks: { type: Number, default: 4 }, // change to 3 if you like
});

const appLock = useAppLock();
const appState = useAppState();

const limited = computed(() => appLock.locked.value && !hasLicense());

const visibleBlocks = computed(() =>
  limited.value ? props.blocks.slice(0, props.freeBlocks) : props.blocks
);

const activate = () => {
  if (!appLock.restrictedByAdmin.value) return appLock.openUpdate();
  appState.value.currentPage = "ACTIVATEPRODUCT";
  appState.value.showSecond = true;
};

onMounted(() => appLock.init().then(appLock.refresh));
</script>

<template>
  <div class="min-w-0">
    <!-- your own LessonBlock.vue keeps the same design -->
    <LessonBlock v-for="(block, i) in visibleBlocks" :key="i" :block="block" />

    <div v-if="limited" class="mt-4 rounded-2xl bg-amber-50 p-4 text-center">
      <p class="text-[13px] font-bold text-amber-700">{{ appLock.policy.value.message }}</p>
      <button type="button" class="mt-3 rounded-full bg-[#1A66F5] px-5 py-2 text-[12px] font-bold text-white" @click="activate">
        {{ appLock.restrictedByAdmin.value ? "Activate" : "Update now" }}
      </button>
    </div>
  </div>
</template>