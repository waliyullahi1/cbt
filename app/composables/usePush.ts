import { toUint8Array } from "~/utils/toUint8Array";

// Change this whenever old users need to register again
const PUSH_VERSION = '2'
const VERSION_KEY = 'push-version'

export const usePush = () => {
  const config = useRuntimeConfig()
  const { registerPushToken, registerWebPush } = useNotifications()

  const isTauri = () => import.meta.client && '__TAURI_INTERNALS__' in window

  async function subscribeTauri() {
    const bridge = (window as any).PushBridge
    if (!bridge) throw new Error('Push is not available in this app version')

    bridge.register()

    // Android fetches the token asynchronously
    for (let i = 0; i < 20; i++) {
      const token = bridge.getToken()
      if (token) return registerPushToken(token)
      await new Promise(r => setTimeout(r, 500))
    }
    throw new Error('Could not get the Firebase token')
  }

  async function subscribeWeb() {
    if (!('serviceWorker' in navigator) || !('PushManager' in window)) {
      throw new Error('Push is not supported on this browser')
    }
    if (await Notification.requestPermission() !== 'granted') {
      throw new Error('Permission not granted')
    }

    const reg = await navigator.serviceWorker.register('/push-sw.js', { scope: '/push/' })
    const oldSubscription = await reg.pushManager.getSubscription()
    if (oldSubscription) {
      await oldSubscription.unsubscribe()
    }

    const worker = reg.active || reg.waiting || reg.installing
    if (!worker) throw new Error('The web push service worker did not start.')

    if (worker.state !== 'activated') {
      await new Promise<void>((resolve, reject) => {
        const timeout = setTimeout(() => {
          worker.removeEventListener('statechange', onStateChange)
          reject(new Error('Timed out while activating the web push service worker.'))
        }, 15000)

        const onStateChange = () => {
          if (worker.state === 'activated') {
            clearTimeout(timeout)
            worker.removeEventListener('statechange', onStateChange)
            resolve()
          } else if (worker.state === 'redundant') {
            clearTimeout(timeout)
            worker.removeEventListener('statechange', onStateChange)
            reject(new Error('The web push service worker failed to activate.'))
          }
        }

        worker.addEventListener('statechange', onStateChange)
        onStateChange()
      })
    }

    const subscription = await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: toUint8Array(config.public.vapidPublicKey as string)
    })

    return registerWebPush(subscription.toJSON())
  }

  const subscribe = async () => {
    const res: any = await (isTauri() ? subscribeTauri() : subscribeWeb())
    if (!res?.success) throw new Error(res?.message || 'Could not enable notifications')
    if (!isTauri()) localStorage.setItem(VERSION_KEY, PUSH_VERSION)
    return res
  }

  // Silently re-register users who enabled notifications before
  const refreshOldUser = async () => {
    if (!import.meta.client) return

    try {
      if (isTauri()) {
        // Older app builds don't have PushBridge; they must update first
        if (!(window as any).PushBridge) return
      } else {
        if (!('Notification' in window) || Notification.permission !== 'granted') return
        if (localStorage.getItem(VERSION_KEY) === PUSH_VERSION) return
      }

      await subscribe()
    } catch (err) {
      // It tries again on the next launch
      console.warn('Could not refresh push subscription', err)
    }
  }

  return { subscribe, refreshOldUser }
}