// ~/composables/useNotifications.ts

import { getSystemId } from '~/utils/softwareSecurity'
import { getPlatform, getAppVersion } from '~/utils/deviceInfo'
import { describeError, type FriendlyError } from '~/utils/friendlyError'

export interface NotificationItem {
  id: string
  title: string
  body: string
  path: string
  type: 'news' | 'property'
  createdAt: string
  read: boolean
  image?: string
}

interface NotificationApiResponse {
  success?: boolean
  message?: string
  status?: number
  data?: unknown
}

const API = '/api/device'

// Shared device ID promise to prevent generating multiple IDs.
let deviceIdPromise: Promise<string> | null = null

// Time of the last "app opened" ping, so quick repeats are skipped on the phone too.
let lastOpenPing = 0

function getDeviceId(): Promise<string> {
  if (!deviceIdPromise) {
    deviceIdPromise = getSystemId().catch((error) => {
      deviceIdPromise = null
      throw error
    })
  }

  return deviceIdPromise
}

// Ensure the response contains a valid notification array.
function normalizeNotifications(data: unknown): NotificationItem[] {
  if (Array.isArray(data)) {
    return data
  }

  if (data && typeof data === 'object') {
    const nested = (data as Record<string, unknown>).data

    if (Array.isArray(nested)) {
      return nested
    }
  }

  return []
}

export function useNotifications() {
  const auth = useExamTipsAuth()

  // Shared notification state.
  const items = useState<NotificationItem[]>('notifications', () => [])
  const loading = useState<boolean>('notifications-loading', () => true)

  // Plain message (kept so existing components keep working).
  const loadError = useState<string>('notifications-error', () => '')

  // Friendly error details: { kind, icon, title, message }.
  const loadErrorInfo = useState<FriendlyError | null>(
    'notifications-error-info',
    () => null
  )

  // Keep notification state safe even if another component changes it.
  const unreadTotal = computed(() => {
    if (!Array.isArray(items.value)) return 0

    return items.value.filter(item => !item.read).length
  })

  // Also expose unreadCount for components using that name.
  const unreadCount = computed(() => unreadTotal.value)

  // Get the currently logged-in user ID.
  function getUserId(): string {
    const authUser = (auth as any).user

    const user = authUser?.value ?? authUser

    return String(user?._id ?? user?.id ?? '')
  }

  // Headers required by the backend.
  async function requestHeaders(userId = getUserId()): Promise<Record<string, string>> {
    return {
      'X-Device-Id': await getDeviceId(),
      'X-Platform': await getPlatform(),
      'X-App-Version': await getAppVersion(),

      ...(userId ? { Userid: userId } : {})
    }
  }

  function setError(info: FriendlyError) {
    loadErrorInfo.value = info
    loadError.value = info.message
  }

  function clearError() {
    loadErrorInfo.value = null
    loadError.value = ''
  }

  // Load notifications from the backend.
  async function load(): Promise<void> {
    if (!import.meta.client) return

    loading.value = true
    clearError()

    try {
      const res = await useApiFetch<NotificationApiResponse>(
        `${API}/notifications`,
        {
          headers: await requestHeaders()
        }
      )

      // Handle a response wrapped inside another data property.
      const response = res as any

      const payload =
        response?.data &&
        !Array.isArray(response.data) &&
        typeof response.data === 'object' &&
        'success' in response.data
          ? response.data
          : response

      if (payload?.success) {
        items.value = normalizeNotifications(payload.data)
        clearError()
      } else {
        const status = payload?.status ?? response?.status

        if (status === 401) {
          items.value = []
        }

        // The request itself failed: useApiFetch already built a friendly error.
        // Otherwise the backend answered with success: false, so describe that.
        const info: FriendlyError =
          response?.friendly ??
          describeError({
            status,
            data: { message: payload?.message || response?.message }
          })

        setError(info)
      }
    } catch (error) {
      console.error('Load notifications error:', error)

      setError(describeError(error))

      // Never allow items.value to become an object or undefined.
      if (!Array.isArray(items.value)) {
        items.value = []
      }
    } finally {
      loading.value = false
    }
  }

  // Mark a notification as read.
  async function markRead(item: NotificationItem): Promise<void> {
    if (!item || item.read) return

    // Protect against invalid notification state.
    if (!Array.isArray(items.value)) {
      items.value = []
      return
    }

    // Optimistically update the UI.
    const notification = items.value.find(n => n.id === item.id)

    if (!notification) return

    notification.read = true

    try {
      const res = await useApiFetch<NotificationApiResponse>(
        `${API}/notifications/${item.id}/read`,
        {
          method: 'POST',
          headers: await requestHeaders()
        }
      )

      if (!res?.success) {
        notification.read = false
      }
    } catch (error) {
      console.error('Mark notification read error:', error)

      // Restore unread state if the request fails.
      notification.read = false
    }
  }

  // Tell the backend the app was opened. Silent: never shows an error.
  async function markAppOpened(): Promise<void> {
    if (!import.meta.client) return

    const userId = getUserId()
    if (!userId) return // guests are not tracked

    if (Date.now() - lastOpenPing < 60_000) return
    lastOpenPing = Date.now()

    try {
      const res = await useApiFetch(`${API}/devices/opened`, {
        method: 'POST',
        headers: await requestHeaders(userId)
      })

      // Allow a retry soon if the ping failed (offline, server error)
      if (!res?.success) lastOpenPing = 0
    } catch (error) {
      lastOpenPing = 0
      console.error('App open ping failed:', error)
    }
  }

  // Register or update the device's Firebase push token.
   // Register or update the device's Firebase push token (Tauri app).
  async function registerPushToken(token: string, userId = getUserId()) {
    if (!token?.trim()) {
      throw new Error('A valid FCM token is required.')
    }

    return useApiFetch<NotificationApiResponse>(`${API}/devices/register`, {
      method: 'POST',
      body: { token: token.trim() },
      headers: await requestHeaders(userId)
    })
  }

  // Register or update the browser's web push subscription (PWA).
  async function registerWebPush(
    subscription: PushSubscriptionJSON,
    userId = getUserId()
  ) {
    if (!subscription?.endpoint) {
      throw new Error('A valid push subscription is required.')
    }

    return useApiFetch<NotificationApiResponse>(`${API}/devices/register`, {
      method: 'POST',
      body: { subscription },
      headers: await requestHeaders(userId)
    })
  }

  return {
    items,
    loading,
    loadError,
    loadErrorInfo,
    unreadTotal,
    unreadCount,
    load,
    markRead,
    markAppOpened,
    registerPushToken,
    registerWebPush
  }
}