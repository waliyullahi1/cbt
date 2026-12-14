
// ~/composables/useNotifications.ts

import { getSystemId } from '~/utils/softwareSecurity'
import { getPlatform, getAppVersion } from '~/utils/deviceInfo'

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
  const items = useState<NotificationItem[]>(
    'notifications',
    () => []
  )

  const loading = useState<boolean>(
    'notifications-loading',
    () => true
  )

  const loadError = useState<string>(
    'notifications-error',
    () => ''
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

    const user =
      authUser?.value ??
      authUser

    return String(
      user?._id ??
      user?.id ??
      ''
    )
  }

  // Headers required by the backend.
  async function requestHeaders(): Promise<Record<string, string>> {
    const userId = getUserId()

    return {
      'X-Device-Id': await getDeviceId(),
      'X-Platform': await getPlatform(),
      'X-App-Version': await getAppVersion(),

      ...(userId ? { Userid: userId } : {})
    }
  }

  // Load notifications from the backend.
  async function load(): Promise<void> {
    if (!import.meta.client) return

    loading.value = true
    loadError.value = ''

    try {
      const res = await useApiFetch<NotificationApiResponse>(
        `${API}/notifications`,
        {
          headers: await requestHeaders()
        }
      )

      console.log('Notifications API response:', res)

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

        loadError.value = ''
      } else {
        if (payload?.status === 401 || response?.status === 401) {
          items.value = []
        }

        loadError.value =
          payload?.message ||
          response?.message ||
          'Could not load notifications.'
      }
    } catch (error) {
      console.error('Load notifications error:', error)

      loadError.value = 'Could not load notifications.'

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
    const notification = items.value.find(
      notification => notification.id === item.id
    )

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

  // Register or update the device's Firebase push token.
  async function registerPushToken(token: string) {
    if (!token?.trim()) {
      throw new Error('A valid FCM token is required.')
    }

    return useApiFetch<NotificationApiResponse>(
      `${API}/devices/register`,
      {
        method: 'POST',
        body: {
          token: token.trim()
        },
        headers: await requestHeaders()
      }
    )
  }

  return {
    items,
    loading,
    loadError,
    unreadTotal,
    unreadCount,
    load,
    markRead,
    registerPushToken
  }
}
