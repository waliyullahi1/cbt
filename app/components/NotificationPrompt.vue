<script setup lang="ts">
import { computed, onMounted, onBeforeUnmount, ref, watch } from 'vue'
import { isTauri } from '@tauri-apps/api/core'

const auth = useExamTipsAuth() as any
const { subscribe } = usePush()

const show = ref(false)
const busy = ref(false)
const blocked = ref(false)
const error = ref('')

let permissionStatus: PermissionStatus | null = null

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

function reload() {
  window.location.reload()
}

// Lock page scroll while the overlay is open
watch(show, (open) => {
  document.body.style.overflow = open ? 'hidden' : ''
})

// If the user changes the permission in browser settings, react immediately
async function watchPermission() {
  try {
    if (!navigator.permissions?.query) return
    permissionStatus = await navigator.permissions.query({
      name: 'notifications' as PermissionName,
    })
    permissionStatus.onchange = () => {
      if (permissionStatus?.state === 'granted') {
        // Make sure the push subscription exists, then close
        enable()
      } else {
        check()
      }
    }
  } catch {
    /* permissions API not supported, ignore */
  }
}

onMounted(() => {
  check()
  watchPermission()
})

onBeforeUnmount(() => {
  document.body.style.overflow = ''
  if (permissionStatus) permissionStatus.onchange = null
})

watch(userId, check)
</script>

<template>
  <Teleport to="body">
    <div
      v-if="show"
      class="fixed inset-0 z-[9999] flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-labelledby="push-title"
    >
      <div class="w-full max-w-sm rounded-2xl bg-white p-5 shadow-2xl ring-1 ring-slate-200">
        <div
          class="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-[#0B3A7A]/10 text-[#0B3A7A]"
        >
          <Icon name="lucide:bell-ring" class="h-6 w-6" />
        </div>

        <p id="push-title" class="text-center text-lg font-semibold text-[#0B3A7A]">
          {{ blocked ? 'Notifications are blocked' : 'Turn on notifications' }}
        </p>

        <p class="mt-2 text-center text-sm text-slate-600">
          {{ blocked
            ? 'Click the icon beside the address bar, allow Notifications, then reload.'
            : 'Get exam news and study reminders as soon as they are posted.' }}
        </p>

        <p v-if="error" class="mt-2 text-center text-sm text-red-600">{{ error }}</p>

        <div class="mt-5">
          <button
            v-if="!blocked"
            type="button"
            :disabled="busy"
            class="w-full rounded-xl bg-[#0B3A7A] px-4 py-3 text-sm font-semibold text-white transition active:scale-[0.98] disabled:opacity-60"
            @click="enable"
          >
            {{ busy ? 'Please wait…' : 'Allow notifications' }}
          </button>

          <button
            v-else
            type="button"
            class="w-full rounded-xl bg-[#0B3A7A] px-4 py-3 text-sm font-semibold text-white transition active:scale-[0.98]"
            @click="reload"
          >
            I've allowed it, reload
          </button>
        </div>
      </div>
    </div>
  </Teleport>
</template>