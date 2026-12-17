<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { isTauri } from '@tauri-apps/api/core'

const auth = useExamTipsAuth() as any
const { subscribe } = usePush()

const show = ref(false)
const busy = ref(false)
const blocked = ref(false)
const error = ref('')

const LATER_KEY = 'push-later-until'

const userId = computed(() => {
  const user = auth.user?.value ?? auth.user
  return String(user?._id ?? user?.id ?? '')
})

function check() {
  show.value = false

  // The Android app asks for permission natively
  if (isTauri() || !userId.value) return
  if (!('Notification' in window) || !('PushManager' in window)) return
  if (Notification.permission === 'granted') return
  if (Date.now() < Number(localStorage.getItem(LATER_KEY) || 0)) return

  blocked.value = Notification.permission === 'denied'
  show.value = true
}

async function enable() {
  busy.value = true
  error.value = ''

  try {
    await subscribe()
    show.value = false
  } catch (e: any) {
    blocked.value = Notification.permission === 'denied'
    error.value = blocked.value ? '' : e.message
  } finally {
    busy.value = false
  }
}

function later() {
  // Ask again in 3 days
  localStorage.setItem(LATER_KEY, String(Date.now() + 3 * 86400000))
  show.value = false
}

onMounted(check)
watch(userId, check)
</script>

<template>
  <div
    v-if="show"
    class="fixed inset-x-3 bottom-20 z-50 mx-auto max-w-sm rounded-2xl bg-white p-4 shadow-xl ring-1 ring-slate-200"
  >
    <p class="font-semibold text-[#0B3A7A]">
      {{ blocked ? 'Notifications are blocked' : 'Turn on notifications' }}
    </p>

    <p class="mt-1 text-sm text-slate-600">
      {{ blocked
        ? 'Click the icon beside the address bar, allow Notifications, then reload.'
        : 'Get exam news and study reminders as soon as they are posted.' }}
    </p>

    <p v-if="error" class="mt-2 text-sm text-red-600">{{ error }}</p>

    <div class="mt-3 flex justify-end gap-2">
      <button type="button" class="px-3 py-2 text-sm text-slate-500" @click="later">
        Later
      </button>
      <button
        v-if="!blocked"
        type="button"
        :disabled="busy"
        class="rounded-lg bg-[#0B3A7A] px-4 py-2 text-sm font-semibold text-white disabled:opacity-60"
        @click="enable"
      >
        {{ busy ? 'Please wait…' : 'Allow' }}
      </button>
    </div>
  </div>
</template>