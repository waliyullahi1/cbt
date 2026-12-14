// ~/composables/useNotifications.ts
import { getSystemId } from '~/utils/softwareSecurity' // change to your security file's name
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

const API = '/api/device'

// Shared, so two calls on first launch cannot create two different IDs
let deviceIdPromise: Promise<string> | null = null

// Reads the saved ID. On first launch getSystemId creates and saves it
// (abanise-security.json on Tauri, IndexedDB on web).
function getDeviceId() {
  if (!deviceIdPromise) {
    deviceIdPromise = getSystemId().catch((err) => {
      deviceIdPromise = null
      throw err
    })
  }
  return deviceIdPromise
}

export function useNotifications() {
  const auth = useExamTipsAuth()

  const items = useState<NotificationItem[]>('notifications', () => [])
  const loading = useState('notifications-loading', () => true)
  const loadError = useState('notifications-error', () => '')

  const unreadTotal = computed(() => items.value.filter(n => !n.read).length)

  async function requestHeaders(): Promise<Record<string, string>> {
    const token = (auth as any).token?.value ?? (auth as any).token
    return {
      'X-Device-Id': await getDeviceId(),
      'X-Platform': await getPlatform(),
      'X-App-Version': await getAppVersion(),
      ...(token ? { Authorization: `Bearer ${token}` } : {})
    }
  }

  async function load() {
    if (!import.meta.client) return // the device ID only exists on the device

    try {
      const res = await useApiFetch<NotificationItem[]>(`${API}/notifications`, {
        headers: await requestHeaders()
      })

      if (res.success) {
        items.value = res.data ?? []
        loadError.value = ''
      } else {
        if (res.status === 401) items.value = []
        loadError.value = res.message || 'Could not load notifications.'
      }
    } catch {
      loadError.value = 'Could not load notifications.'
    } finally {
      loading.value = false
    }
  }

  async function markRead(item: NotificationItem) {
    if (item.read) return
    item.read = true

    try {
      const res = await useApiFetch(`${API}/notifications/${item.id}/read`, {
        method: 'POST',
        headers: await requestHeaders()
      })
      if (!res.success) item.read = false
    } catch {
      item.read = false
    }
  }

  // Call this once you have a push (FCM) token
  async function registerPushToken(token: string) {
    return useApiFetch(`${API}/devices/register`, {
      method: 'POST',
      body: { token },
      headers: await requestHeaders()
    })
  }

  return { items, loading, loadError, unreadTotal, load, markRead, registerPushToken }
}