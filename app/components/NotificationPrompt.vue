<script setup lang="ts">
import { generateFCMToken } from "~/utils/firebase-messaging.client";

const auth = useExamTipsAuth();
const { registerPushToken } = useNotifications();

const permission = ref<NotificationPermission>("default");
const showPrompt = ref(false);
const isDenied = computed(() => permission.value === "denied");
const isRegistering = ref(false);
const registrationError = ref("");

const currentUserId = () =>
  String(auth.user.value?._id ?? auth.user.value?.id ?? "");
const ownerUserId = computed(currentUserId);
let syncQueue: Promise<boolean> = Promise.resolve(true);

function isTauri() {
  return (
    typeof window !== "undefined" &&
    ("__TAURI_INTERNALS__" in window || "__TAURI__" in window)
  );
}

// Re-register every app start and when login state changes; the backend upserts by device ID.
function syncToken(userId = currentUserId()): Promise<boolean> {
  const register = async (): Promise<boolean> => {
    isRegistering.value = true;
    registrationError.value = "";

    try {
      const token = await generateFCMToken();
      if (!token) {
        registrationError.value =
          "The browser did not create a push token. Check the Firebase web/VAPID configuration and service worker.";
        showPrompt.value = true;
        return false;
      }

      const res: any = await registerPushToken(token, userId);
      const ok = res?.success || res?.data?.success;

      if (ok) {
        console.info("FCM token registered for device", {
          pushEnabled: res?.data?.data?.pushEnabled ?? res?.data?.pushEnabled,
        });
        showPrompt.value = false;
        return true;
      } else {
        registrationError.value =
          res?.message || "The backend did not save this device's push token.";
      }
    } catch (error) {
      console.error("FCM token registration failed:", error);
      registrationError.value =
        error instanceof Error ? error.message : "Could not register this device for push notifications.";
    } finally {
      isRegistering.value = false;
    }

    showPrompt.value = true;
    return false;
  };

  syncQueue = syncQueue.then(register, register);
  return syncQueue;
}

watch(ownerUserId, (userId, previousUserId) => {
  if (
    userId !== previousUserId &&
    permission.value === "granted" &&
    !isTauri()
  ) {
    void syncToken(userId);
  }
});

onMounted(async () => {
  if (isTauri()) return;
  if (!("Notification" in window)) return;

  await auth.initialize();
  permission.value = Notification.permission;

  if (permission.value === "granted") {
    await syncToken(currentUserId());
    return;
  }

  setTimeout(() => {
    showPrompt.value = true;
  }, 1500);
});

async function enableNotifications() {
  if (!("Notification" in window)) return;

  if (Notification.permission === "denied") {
    permission.value = "denied";
    return;
  }

  permission.value = await Notification.requestPermission();

  if (permission.value === "granted") {
    await syncToken(currentUserId());
  }
}

function checkPermission() {
  if (!("Notification" in window)) return;
  permission.value = Notification.permission;

  if (permission.value === "granted") {
    showPrompt.value = false;
    void syncToken(currentUserId());
  }
}
</script>

<template>
  <Teleport to="body">
    <Transition name="fade">
      <div
        v-if="showPrompt"
        class="fixed inset-0 flex items-center justify-center bg-black/50 px-5 backdrop-blur-sm"
        style="z-index: 2147483647"
      >
        <div
          class="w-full max-w-[340px] rounded-3xl bg-white p-7 text-center shadow-2xl dark:bg-gray-900"
        >
          <!-- Icon -->
          <div
            class="mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-full bg-indigo-50 dark:bg-indigo-950"
          >
            <Icon name="lucide:bell-ring" class="h-8 w-8 text-indigo-600" />
          </div>

          <h2 class="text-xl font-bold text-gray-900 dark:text-white">
            {{
              isDenied
                ? "Notifications are blocked"
                : permission === "granted"
                  ? "Finish notification setup"
                  : "Stay connected!"
            }}
          </h2>

          <p class="mt-3 text-sm leading-6 text-gray-500 dark:text-gray-400">
            {{
              isDenied
                ? "Please allow notifications for ExamTips in your browser settings so you can receive important announcements and study reminders."
                : permission === "granted"
                  ? "Browser permission is on, but this device is not yet registered with the server. Retry setup."
                : "Enable notifications to receive important ExamTips announcements, study reminders and updates."
            }}
          </p>

          <p
            v-if="registrationError"
            class="mt-3 rounded-xl bg-red-50 p-3 text-left text-xs leading-5 text-red-700"
            role="alert"
          >
            {{ registrationError }}
          </p>

          <!-- Permission button -->
          <button
            v-if="!isDenied"
            @click="enableNotifications"
            :disabled="isRegistering"
            class="mt-7 w-full rounded-xl bg-indigo-600 py-3.5 text-sm font-semibold text-white transition hover:bg-indigo-700 active:scale-[0.98]"
          >
            {{
              isRegistering
                ? "Registering device…"
                : permission === "granted"
                  ? "Retry setup"
                  : "Enable Notifications"
            }}
          </button>

          <!-- Denied state -->
          <div v-else class="mt-7 space-y-3">
            <div
              class="rounded-xl bg-gray-100 p-3 text-left text-xs leading-5 text-gray-600 dark:bg-gray-800 dark:text-gray-300"
            >
              Open your browser's site settings, find Notifications, and change the permission to Allow.
            </div>

            <button
              @click="checkPermission"
              class="w-full rounded-xl bg-indigo-600 py-3.5 text-sm font-semibold text-white transition hover:bg-indigo-700"
            >
              I've enabled it
            </button>
          </div>

          <p class="mt-4 text-xs text-gray-400">
            ExamTips · Learn · Practice · Succeed
          </p>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<style scoped>
.fade-enter-active,
.fade-leave-active {
  transition: opacity 0.25s ease;
}

.fade-enter-from,
.fade-leave-to {
  opacity: 0;
}
</style>