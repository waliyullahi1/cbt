// ~/composables/useAds.ts

export interface AdItem {
  id: string
  image: string
  tag: string
  title: string
  description: string
  link: string
}

interface AdsApiResponse {
  success?: boolean
  message?: string
  status?: number
  data?: unknown
}

const API = '/api/device'

// Reload the ads at most once every 5 minutes
const CACHE_MS = 5 * 60_000
let lastLoad = 0

// Ads already counted as viewed in this session (shared by every carousel)
const viewed = new Set<string>()

const isHttpUrl = (value: unknown): value is string => {
  if (typeof value !== 'string') return false

  try {
    return ['http:', 'https:'].includes(new URL(value).protocol)
  } catch {
    return false
  }
}

// Ensure the response contains a valid ads array.
function normalizeAds(data: unknown): any[] {
  if (Array.isArray(data)) return data

  if (data && typeof data === 'object') {
    const nested = (data as Record<string, unknown>).data
    if (Array.isArray(nested)) return nested
  }

  return []
}

export function useAds() {
  const { requestHeaders } = useDeviceHeaders()

  // Shared ads state (every carousel on the page uses the same list).
  const ads = useState<AdItem[]>('ads', () => [])
  const loading = useState<boolean>('ads-loading', () => false)

  // Load ads from the backend. Silent: never shows an error,
  // the carousel simply keeps its default slides.
  async function load(force = false): Promise<void> {
    if (!import.meta.client) return
    if (loading.value) return
    if (!force && Date.now() - lastLoad < CACHE_MS) return

    loading.value = true

    try {
      const res = await useApiFetch<AdsApiResponse>(`${API}/ads`, {
        method: 'GET',
        headers: await requestHeaders()
      })

      // Handle a response wrapped inside another data property.
      const response = res as any

      const payload =
        response?.data &&
        !Array.isArray(response.data) &&
        typeof response.data === 'object' &&
        'success' in response.data
          ? response.data
          : response

      // Error, or the server did not say success: keep the current ads
      if (payload?.success !== true) return

      ads.value = normalizeAds(payload.data)
        .filter((a: any) => a?._id && a?.title && isHttpUrl(a?.image))
        .map((a: any): AdItem => ({
          id: String(a._id),
          image: a.image,
          tag: a.tag || 'SPONSORED',
          title: a.title,
          description: a.description || '',
          link: isHttpUrl(a.link) ? a.link : ''
        }))

      lastLoad = Date.now()
    } catch (error) {
      console.error('Load ads error:', error)
    } finally {
      loading.value = false
    }
  }

  // Count one view per ad per session. Silent.
  async function trackView(id?: string): Promise<void> {
    if (!import.meta.client || !id || viewed.has(id)) return

    viewed.add(id)

    try {
      const res = await useApiFetch(`${API}/ads/${id}/view`, {
        method: 'POST',
        headers: await requestHeaders()
      })

      // Allow a retry later if the ping failed (offline, server error)
      if (!res?.success) viewed.delete(id)
    } catch {
      viewed.delete(id)
    }
  }

  // Count a click. Silent.
  async function trackClick(id?: string): Promise<void> {
    if (!import.meta.client || !id) return

    try {
      await useApiFetch(`${API}/ads/${id}/click`, {
        method: 'POST',
        headers: await requestHeaders()
      })
    } catch {
      // never show an error for tracking
    }
  }

  // Drop an ad whose image cannot load.
  function removeAd(id?: string): void {
    if (!id) return
    ads.value = ads.value.filter((ad) => ad.id !== id)
  }

  return { ads, loading, load, trackView, trackClick, removeAd }
}