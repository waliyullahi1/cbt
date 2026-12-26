// ~/composables/useAppLock.ts
import { getSystemId } from '~/utils/softwareSecurity'
import { getAppVersion, getPlatform } from '~/utils/deviceInfo'

const POLICY_KEY = 'app-lock-policy'
const ACCESS_KEY = 'app-access'

const DEFAULTS = {
  enabled: false, minVersion: '1.0.0', lockSubscribers: false,
  questionLimit: 10, maxSubjects: 0, allowTopics: false, allowYearChange: false,
  message: 'Please update the app to continue with all features.', updateUrl: ''
}

function isOlder(a: string, b: string) {
  const x = a.split('.').map((n) => parseInt(n, 10) || 0)
  const y = b.split('.').map((n) => parseInt(n, 10) || 0)
  for (let i = 0; i < Math.max(x.length, y.length); i++) {
    const diff = (x[i] ?? 0) - (y[i] ?? 0)
    if (diff !== 0) return diff < 0
  }
  return false
}

export function useAppLock() {
  const auth = useExamTipsAuth()
  const saved = useState<any>('app-lock-policy', () => null)
  const access = useState('app-access', () => ({ restricted: false, activated: false }))
  const version = useState<string>('app-lock-version', () => '')

  const restrictedByAdmin = computed(() => access.value.restricted)

  const versionLocked = computed(() =>
    !!saved.value?.enabled && !!version.value &&
    isOlder(version.value, saved.value.minVersion))

  const locked = computed(() => restrictedByAdmin.value || versionLocked.value)

  const policy = computed(() => ({
    ...DEFAULTS,
    ...saved.value,
    ...(restrictedByAdmin.value
      ? { message: 'Activate the software to get full access.' }
      : {})
  }))

  // Saved on the phone, so it works offline
  async function init() {
    if (!import.meta.client) return
    try {
      saved.value = JSON.parse(localStorage.getItem(POLICY_KEY) || 'null')
      const a = JSON.parse(localStorage.getItem(ACCESS_KEY) || 'null')
      if (a) access.value = a
      version.value = (await getPlatform()) === 'web' ? '' : await getAppVersion()
    } catch (error) {
      console.error('Read app lock failed:', error)
    }
  }

  async function pull(url: string, key: string, apply: (data: any) => void) {
    try {
      const user = (auth as any).user
      const u = user?.value ?? user
      const userId = String(u?._id ?? u?.id ?? '')
      const res: any = await useApiFetch(url, {
        headers: { 'X-Device-Id': await getSystemId(), ...(userId ? { Userid: userId } : {}) }
      })
      // useApiFetch may wrap the server reply in res.data
      const body = res?.data?.success !== undefined ? res.data : res
      if (!res?.success || !body?.success || !body.data) return
      apply(body.data)
      localStorage.setItem(key, JSON.stringify(body.data))
    } catch (error) {
      console.error('Refresh app lock failed:', error)
    }
  }

  async function refresh() {
    if (!import.meta.client) return
    await Promise.all([
      pull('/api/device/policy', POLICY_KEY, (d) => (saved.value = d)),
      pull('/api/device/access', ACCESS_KEY, (d) => (access.value = d))
    ])
  }

  function openUpdate() {
    const url = policy.value.updateUrl
    if (!url) return
    const bridge = (window as any).AndroidBridge
    if (bridge?.openExternal) bridge.openExternal(url)
    else window.open(url, '_blank', 'noopener')
  }

  return { policy, locked, restrictedByAdmin, init, refresh, openUpdate }
}