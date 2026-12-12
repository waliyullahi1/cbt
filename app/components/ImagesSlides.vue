<script setup>
import { ref, computed, nextTick, watch, onBeforeUnmount } from 'vue'

const props = defineProps({
  images: { type: Array, default: () => [] },
  purpose: { type: String, default: '' }
})

const track = ref(null)      // small slider
const viewer = ref(null)     // fullscreen slider
const active = ref(0)
const open = ref(false)
const failed = ref({})

const total = computed(() => props.images.length)
const label = computed(() =>
  props.purpose ? props.purpose.charAt(0).toUpperCase() + props.purpose.slice(1) : ''
)

// Show at most 7 dots so many photos don't overflow the screen
const dots = computed(() => {
  const n = total.value
  if (n <= 7) return Array.from({ length: n }, (_, i) => i)
  const start = Math.min(Math.max(active.value - 3, 0), n - 7)
  return Array.from({ length: 7 }, (_, i) => start + i)
})

function indexFrom(el) {
  return el && el.clientWidth ? Math.round(el.scrollLeft / el.clientWidth) : 0
}

function onScroll() {
  active.value = indexFrom(track.value)
}

function onViewerScroll() {
  active.value = indexFrom(viewer.value)
}

function jump(el, i, smooth = false) {
  if (!el) return
  el.scrollTo({ left: i * el.clientWidth, behavior: smooth ? 'smooth' : 'auto' })
}

async function openViewer() {
  open.value = true
  await nextTick()
  jump(viewer.value, active.value)
}

async function closeViewer() {
  open.value = false
  await nextTick()
  jump(track.value, active.value)
}

// Stop the page behind from scrolling while the viewer is open
watch(open, (v) => {
  document.documentElement.style.overflow = v ? 'hidden' : ''
})
onBeforeUnmount(() => {
  document.documentElement.style.overflow = ''
})
</script>

<template>
  <div class="w-full">
    <!-- No photos -->
    <div
      v-if="!total"
      class="flex aspect-[4/3] w-full items-center justify-center rounded-2xl bg-gray-200 text-sm text-gray-500"
    >
      No photos yet
    </div>

    <div v-else class="relative">
      <!-- Slider -->
      <div
        ref="track"
        class="no-bar flex aspect-[4/3] w-full snap-x snap-mandatory overflow-x-auto rounded-2xl bg-gray-200"
        @scroll.passive="onScroll"
      >
        <button
          v-for="(src, i) in images"
          :key="i"
          type="button"
          class="h-full w-full shrink-0 snap-center"
          @click="openViewer"
        >
          <img
            v-if="!failed[i]"
            :src="src"
            :loading="i === 0 ? 'eager' : 'lazy'"
            alt=""
            draggable="false"
            class="h-full w-full object-cover"
            @error="failed[i] = true"
          />
          <span v-else class="flex h-full w-full items-center justify-center text-sm text-gray-500">
            Image unavailable
          </span>
        </button>
      </div>

      <!-- Purpose badge -->
      <span
        v-if="label"
        class="pointer-events-none absolute left-3 top-3 rounded-full bg-white/95 px-3 py-1 text-xs font-semibold text-green-700 shadow"
      >
        For {{ label }}
      </span>

      <!-- Counter -->
      <span
        v-if="total > 1"
        class="pointer-events-none absolute right-3 top-3 rounded-full bg-black/55 px-2.5 py-1 text-xs font-medium text-white"
      >
        {{ active + 1 }}/{{ total }}
      </span>

      <!-- Dots -->
      <div
        v-if="total > 1"
        class="pointer-events-none absolute inset-x-0 bottom-3 flex items-center justify-center gap-1.5"
      >
        <span
          v-for="d in dots"
          :key="d"
          class="h-1.5 rounded-full bg-white transition-all duration-200"
          :class="d === active ? 'w-5 opacity-100' : 'w-1.5 opacity-60'"
        />
      </div>
    </div>

    <!-- Fullscreen viewer -->
    <Teleport to="body">
      <div v-if="open" class="fixed inset-0 z-[9999] bg-black">
        <div
          class="absolute inset-x-0 top-0 z-10 flex items-center justify-between px-4 pb-3"
          style="padding-top: calc(env(safe-area-inset-top, 0px) + 12px)"
        >
          <span class="rounded-full bg-white/15 px-3 py-1 text-sm text-white">
            {{ active + 1 }} / {{ total }}
          </span>
          <button
            type="button"
            class="flex h-10 w-10 items-center justify-center rounded-full bg-white/15 text-xl text-white"
            aria-label="Close"
            @click="closeViewer"
          >
            ✕
          </button>
        </div>

        <div
          ref="viewer"
          class="no-bar flex h-full w-full snap-x snap-mandatory overflow-x-auto"
          @scroll.passive="onViewerScroll"
        >
          <div
            v-for="(src, i) in images"
            :key="'v' + i"
            class="flex h-full w-full shrink-0 snap-center items-center justify-center"
          >
            <img
              v-if="!failed[i]"
              :src="src"
              alt=""
              draggable="false"
              class="max-h-full max-w-full object-contain"
              @error="failed[i] = true"
            />
            <span v-else class="text-sm text-white/70">Image unavailable</span>
          </div>
        </div>
      </div>
    </Teleport>
  </div>
</template>

<style scoped>
.no-bar {
  scrollbar-width: none;
  -webkit-overflow-scrolling: touch;
  overscroll-behavior-x: contain;
}
.no-bar::-webkit-scrollbar {
  display: none;
}
</style>