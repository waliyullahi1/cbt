// ~/composables/useNotifications.ts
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

export function useNotifications() {
  const auth = useExamTipsAuth()

  // useState is shared, so the dashboard badge and the list see the same data
  const items = useState<NotificationItem[]>('notifications', () => [])
  const loading = useState('notifications-loading', () => true)
  const loadError = useState('notifications-error', () => '')

  const unreadTotal = computed(() => items.value.filter(n => !n.read).length)

  const authHeaders = (): Record<string, string> => {
    const token = (auth as any).token?.value ?? (auth as any).token
    return token ? { Authorization: `Bearer ${token}` } : {}
  }

  async function load() {
    const res = await useApiFetch<NotificationItem[]>(`${API}/notifications`, {
      headers: authHeaders()
    })

    if (res.success) {
      console.log('Loaded notifications:', res.data)
      items.value = res.data ?? []
      loadError.value = ''
    } else {
      if (res.status === 401) items.value = []   // logged out: clear the old user's list
      loadError.value = res.message || 'Could not load notifications.'
    }

    loading.value = false
  }

  async function markRead(item: NotificationItem) {
    if (item.read) return
    item.read = true   // badge and dot update immediately

    const res = await useApiFetch(`${API}/notifications/${item.id}/read`, {
      method: 'POST',
      headers: authHeaders()
    })
    if (!res.success) item.read = false
  }

  return { items, loading, loadError, unreadTotal, load, markRead }
}