<script setup lang="ts">
import type { NotificationItem } from '~/composables/useNotifications'
import { isConnectionProblem } from '~/utils/friendlyError'

type NotificationType = NotificationItem['type']

const emit = defineEmits<{ (e: 'gohome'): void }>()

/* ---------------- Data (shared with the dashboard badge) ---------------- */
const { items, loading, loadError, loadErrorInfo, load, markRead } = useNotifications()
const brokenImages = reactive<Record<string, boolean>>({})   // hide an image that fails to load

// Blue-grey icon for connection problems, red for everything else
const errorIconClass = computed(() =>
  loadErrorInfo.value && isConnectionProblem(loadErrorInfo.value.kind)
    ? 'text-[#4a8af4]'
    : 'text-[#f01a1a]'
)

// The dashboard already refreshes when the app comes back from the background
onMounted(load)

/* ---------------- Categories ---------------- */
const activeCategory = ref<NotificationType | null>(null)

const categories = [
  { key: 'news', label: 'News', icon: 'lucide:newspaper', color: '#2ed3a3' },
  { key: 'property', label: 'Properties', icon: 'lucide:building-2', color: '#4a8af4' }
] as const

const unreadCount = (type: NotificationType) =>
  items.value.filter(n => n.type === type && !n.read).length

const formatCount = (n: number) => (n > 99 ? '99+' : n)

const filteredNotifications = computed(() =>
  activeCategory.value
    ? items.value.filter(n => n.type === activeCategory.value)
    : items.value
)

function toggleCategory(key: NotificationType) {
  activeCategory.value = activeCategory.value === key ? null : key
}

/* ---------------- Dates ---------------- */
function formatDate(iso: string) {
  const d = new Date(iso)
  const now = new Date()
  const yesterday = new Date(now)
  yesterday.setDate(now.getDate() - 1)

  const time = d.toLocaleTimeString('en-NG', { hour: '2-digit', minute: '2-digit' })
  if (d.toDateString() === now.toDateString()) return `Today ${time}`
  if (d.toDateString() === yesterday.toDateString()) return `Yesterday ${time}`
  return `${d.toLocaleDateString('en-NG', { month: 'short', day: 'numeric' })}, ${time}`
}

/* ---------------- Open a notification ---------------- */
const isExternal = (url?: string) => /^https?:\/\//i.test(url || '')

// In-app path -> router. Full link -> the phone's browser.
async function openLink(url: string) {
  if (!isExternal(url)) return navigateTo(url)

  // Android app: MainActivity's NavBridge opens it in the default browser
  const bridge = (window as any).AndroidBridge
  if (bridge?.openExternal) {
    bridge.openExternal(url)
    return
  }

  // Plain browser / desktop fallback
  window.open(url, '_blank', 'noopener')
}

async function openNotification(item: NotificationItem) {
  markRead(item)   // not awaited, so the link opens straight away
  if (item.path) await openLink(item.path)
}
</script>

<template>
  <div
    class="flex h-dvh w-full min-w-0 flex-col overflow-hidden bg-gradient-to-b from-[#ece8fb] via-[#f4f2fc] to-[#f7f7fb] text-[#1c1b3a]"
  >
    <!-- ================= HEADER ================= -->
    <header class="shrink-0">
      <div class="flex h-12 items-center justify-between px-2">
        <div class="flex min-w-0 items-center gap-1">
          <button
            type="button"
            class="flex h-9 w-9 shrink-0 items-center justify-center rounded-full active:bg-white/60"
            aria-label="Back"
            @click="emit('gohome')"
          >
            <Icon name="lucide:arrow-left" class="h-5 w-5 text-[#1c1b3a]" />
          </button>
          <h1 class="truncate text-[15px] font-bold tracking-tight">Notifications</h1>
        </div>

        <button
          type="button"
          class="flex h-10 w-10 shrink-0 items-center justify-center rounded-full active:bg-white/60"
          aria-label="Settings"
        >
          <svg
            class="h-5 w-5 text-[#1c1b3a]" viewBox="0 0 24 24" fill="none"
            stroke="currentColor" stroke-width="2"
            stroke-linecap="round" stroke-linejoin="round"
          >
            <path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z" />
            <circle cx="12" cy="12" r="3" />
          </svg>
        </button>
      </div>

      <!-- Categories -->
      <div class="flex items-center justify-around px-2 pb-3 pt-2">
        <button
          v-for="cat in categories"
          :key="cat.key"
          type="button"
          class="flex items-center gap-2 transition-opacity"
          :class="activeCategory && activeCategory !== cat.key ? 'opacity-50' : ''"
          @click="toggleCategory(cat.key)"
        >
          <span class="relative">
            <span
              class="flex h-8 w-8 items-center justify-center rounded-full text-white"
              :style="{ backgroundColor: cat.color }"
            >
              <Icon :name="cat.icon" class="h-4 w-4" />
            </span>

            <span
              v-if="unreadCount(cat.key) > 0"
              class="absolute -right-1.5 -top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#f01a1a] px-1 text-[9px] font-bold leading-none text-white"
            >
              {{ formatCount(unreadCount(cat.key)) }}
            </span>
          </span>

          <span class="text-[13px] font-medium">{{ cat.label }}</span>
        </button>
      </div>
    </header>

    <!-- ================= LIST ================= -->
    <main
      class="min-h-0 flex-1 space-y-3 overflow-y-auto px-2 pb-[calc(4rem+env(safe-area-inset-bottom,0px))] pt-1"
    >
      <!-- Loading -->
      <p v-if="loading" class="py-12 text-center text-[11px] text-[#8c8b96]">
        Loading notifications...
      </p>

      <!-- Error -->
      <div
        v-else-if="loadError"
        class="flex flex-col items-center py-12 text-center"
      >
        <span class="flex h-14 w-14 items-center justify-center rounded-full bg-white">
          <Icon
            :name="loadErrorInfo?.icon ?? 'lucide:triangle-alert'"
            class="h-7 w-7"
            :class="errorIconClass"
          />
        </span>

        <p class="mt-3 text-[13px] font-bold">
          {{ loadErrorInfo?.title ?? 'Something went wrong' }}
        </p>

        <p class="mt-1 max-w-[16rem] text-[11px] leading-snug text-[#6b6a76]">
          {{ loadError }}
        </p>

        <button
          type="button"
          class="mt-4 rounded-full bg-[#1A66F5] px-4 py-2 text-[11px] font-bold text-white active:brightness-90"
          @click="load"
        >
          Try again
        </button>
      </div>

      <template v-else>
        <article
          v-for="item in filteredNotifications"
          :key="item.id"
          class="overflow-hidden rounded-2xl bg-white"
          @click="openNotification(item)"
        >
          <!-- Banner image (optional) -->
          <img
            v-if="item.image && !brokenImages[item.id]"
            :src="item.image"
            :alt="item.title"
            loading="lazy"
            class="block h-20 w-full bg-[#f0eff4] object-cover"
            @error="brokenImages[item.id] = true"
          />

          <div class="px-3 py-3">
            <!-- Title row -->
            <div class="flex items-center gap-2">
              <span
                v-if="!item.image || brokenImages[item.id]"
                class="relative flex h-7 w-7 shrink-0 items-center justify-center"
              >
                <span class="flex h-7 w-7 items-center justify-center rounded-full  bg-[#032B64]">
                 <img src="/images/white_logo.svg"  alt="" class="h-5 w-5" />
                </span>

                <span
                  v-if="!item.read"
                  class="absolute -right-0.5 -top-0.5 h-2 w-2 rounded-full bg-[#f01a1a] ring-2 ring-white"
                />
              </span>

              <h2 class="min-w-0 text-[13px] leading-snug" :class="item.read ? 'font-semibold' : 'font-bold'">
                {{ item.title }}
              </h2>
            </div>

            <p class="mt-2 text-[11px] leading-snug text-[#6b6a76]">
              {{ item.body }}
            </p>

            <div class="mt-3 flex items-center justify-between border-t border-gray-100 pt-2.5">
              <span class="text-[10px] text-[#a4a3ad]">{{ formatDate(item.createdAt) }}</span>

              <span class="flex items-center gap-0.5 text-[11px] text-[#8c8b96]">
                {{ isExternal(item.path) ? 'Open' : 'View' }}
                <Icon
                  :name="isExternal(item.path) ? 'lucide:external-link' : 'lucide:chevron-right'"
                  class="h-3 w-3"
                />
              </span>
            </div>
          </div>
        </article>

        <p
          v-if="filteredNotifications.length === 0"
          class="py-12 text-center text-[11px] text-[#8c8b96]"
        >
          No notifications yet.
        </p>
      </template>
    </main>
  </div>
</template>