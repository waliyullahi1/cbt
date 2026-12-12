export default defineNuxtPlugin((nuxtApp) => {
  const router = useRouter()

  const go = async (url?: string | null) => {
    if (!url || !url.startsWith('/') || url.startsWith('//')) return
    try {
      await router.push(url)
    } catch {
      await router.replace('/')
    }
  }

  // Cold start: the app was closed when the notification was tapped
  nuxtApp.hook('app:mounted', () => {
    go((window as any).AndroidBridge?.getPendingUrl?.())
  })

  // App already running
  window.addEventListener('push-nav', (e: any) => go(e.detail))
})