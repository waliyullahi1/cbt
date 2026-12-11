<script setup lang="ts">
const { state, startDownload, install } = useAppUpdate()

// How long the top bar stays visible when the user does nothing
const HIDE_AFTER_FAILED_MS = 10_000 // download failed
const HIDE_AFTER_OTHER_MS = 5_000   // ready to install, or update available

const dismissed = ref(false)
const barHidden = ref(false)
let hideTimer: ReturnType<typeof setTimeout> | null = null

const active = computed(() => !!state.value.latest && state.value.phase !== "idle")
const force = computed(() => !!state.value.latest?.force)

// Dialog for ready / cancelled / failed. Hidden for the session after "Later".
const showDialog = computed(
  () =>
    active.value &&
    state.value.phase !== "downloading" &&
    (!dismissed.value || force.value),
)

// Top bar: while downloading, or after the dialog was dismissed.
// It hides itself after a few seconds when nobody touches it.
const showBar = computed(
  () => active.value && !showDialog.value && !barHidden.value,
)

const title = computed(() => {
  const v = state.value.latest?.versionName
  if (state.value.phase === "ready") return `Version ${v} is ready`
  if (state.value.phase === "failed") return "Update download failed"
  return `Version ${v} is available`
})

const message = computed(() => {
  if (state.value.phase === "ready") return "The update has been downloaded. Tap Install to update ExamTips."
  if (state.value.phase === "failed") return "Check your internet connection and try again."
  return "A new version of ExamTips is available. Tap Download to get it."
})

const actionLabel = computed(() => {
  if (state.value.phase === "ready") return "Install"
  if (state.value.phase === "failed") return "Retry"
  return "Download"
})

function clearHideTimer() {
  if (hideTimer) {
    clearTimeout(hideTimer)
    hideTimer = null
  }
}

function startHideTimer() {
  clearHideTimer()

  // Never auto-hide a forced update or a running download
  if (force.value || state.value.phase === "downloading") return

  const ms =
    state.value.phase === "failed" ? HIDE_AFTER_FAILED_MS : HIDE_AFTER_OTHER_MS

  hideTimer = setTimeout(() => {
    barHidden.value = true
  }, ms)
}

// A new phase (downloading, ready, failed) brings the bar back and restarts the timer
watch(
  () => state.value.phase,
  () => {
    barHidden.value = false
    startHideTimer()
  },
)

// Start the timer whenever the bar appears (for example after tapping "Later")
watch(showBar, (visible) => {
  if (visible) startHideTimer()
  else clearHideTimer()
})

onBeforeUnmount(clearHideTimer)

function action() {
  clearHideTimer()
  if (state.value.phase === "ready") install()
  else startDownload()
}

function closeBar() {
  clearHideTimer()
  barHidden.value = true
}
</script>

<template>
  <!-- Dialog -->
  <div
    v-if="showDialog"
    class="fixed inset-0 z-[9999] flex items-end justify-center bg-black/40 p-4 sm:items-center"
  >
    <div class="w-full max-w-sm rounded-2xl bg-white p-5 shadow-xl">
      <h2 class="text-base font-bold text-blue-900">{{ title }}</h2>
      <p class="mt-1.5 text-sm text-slate-600">{{ message }}</p>

      <p
        v-if="state.latest?.notes"
        class="mt-3 max-h-28 overflow-auto rounded-lg bg-slate-50 p-2.5 text-xs text-slate-600"
      >
        {{ state.latest.notes }}
      </p>

      <div class="mt-5 flex gap-3">
        <button
          v-if="!force"
          class="flex-1 rounded-xl bg-slate-100 py-2.5 text-sm font-semibold text-slate-700"
          @click="dismissed = true"
        >
          Later
        </button>
        <button
          class="flex-1 rounded-xl bg-blue-900 py-2.5 text-sm font-semibold text-white"
          @click="action"
        >
          {{ actionLabel }}
        </button>
      </div>
    </div>
  </div>

  <!-- Floating notification bar -->
  <Transition
    enter-active-class="transition duration-300 ease-out"
    enter-from-class="-translate-y-4 opacity-0"
    leave-active-class="transition duration-300 ease-in"
    leave-to-class="-translate-y-4 opacity-0"
  >
    <div
      v-if="showBar"
      class="fixed inset-x-3 top-[calc(env(safe-area-inset-top)+8px)] z-[9997] rounded-xl bg-blue-900 px-4 py-2.5 text-white shadow-lg"
      @pointerdown="startHideTimer"
    >
      <div class="flex items-center gap-3">
        <p class="min-w-0 flex-1 truncate text-xs font-semibold">
          <template v-if="state.phase === 'downloading'">
            Downloading update... {{ state.progress }}%
          </template>
          <template v-else>{{ title }}</template>
        </p>

        <button
          v-if="state.phase !== 'downloading'"
          class="shrink-0 rounded-md bg-white px-2.5 py-1 text-xs font-semibold text-blue-900"
          @click="action"
        >
          {{ actionLabel }}
        </button>

        <button
          v-if="state.phase !== 'downloading' && !force"
          class="shrink-0 px-1 text-lg leading-none text-white/70"
          aria-label="Dismiss"
          @click="closeBar"
        >
          ×
        </button>
      </div>

      <div
        v-if="state.phase === 'downloading'"
        class="mt-1.5 h-1 overflow-hidden rounded bg-blue-700"
      >
        <div
          class="h-full bg-white transition-all"
          :style="{ width: state.progress + '%' }"
        />
      </div>
    </div>
  </Transition>
</template>