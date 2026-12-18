self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()))

// ---- Unread count (service workers have no localStorage, so use IndexedDB) ----
function badgeDb() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open('examtips-badge', 1)
    req.onupgradeneeded = () => req.result.createObjectStore('kv')
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
}

async function getCount() {
  try {
    const db = await badgeDb()
    return await new Promise((resolve) => {
      const r = db.transaction('kv').objectStore('kv').get('unread')
      r.onsuccess = () => resolve(r.result || 0)
      r.onerror = () => resolve(0)
    })
  } catch (e) {
    return 0
  }
}

async function setCount(n) {
  try {
    const db = await badgeDb()
    await new Promise((resolve) => {
      const tx = db.transaction('kv', 'readwrite')
      tx.objectStore('kv').put(n, 'unread')
      tx.oncomplete = () => resolve()
      tx.onerror = () => resolve()
    })
  } catch (e) {}
}

// ---- Push received ----
self.addEventListener('push', (event) => {
  console.log('PUSH RECEIVED', event.data?.text())

  let data = {}
  try {
    data = event.data?.json() ?? {}
  } catch (e) {}

  event.waitUntil((async () => {
    // Use the server's count if it sends one, otherwise count on this phone
    const serverCount = Number(data.badge)
    const count = Number.isFinite(serverCount) && data.badge !== undefined && data.badge !== null
      ? serverCount
      : (await getCount()) + 1
    await setCount(count)

    // iOS needs a visible notification for every push
    await self.registration.showNotification(data.title || 'ExamTips', {
      body: data.body,
      icon: '/pwa-192x192.png',
      image: data.image,
      data: { url: data.url || '/', nid: data.nid || null }
    })

    // Number on the app icon
    try {
      if (self.navigator.setAppBadge) await self.navigator.setAppBadge(count)
    } catch (e) {}
  })())
})

// ---- Notification tapped ----
self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const nid = event.notification.data?.nid || null
  const url = new URL(event.notification.data?.url || '/', self.location.origin)

  event.waitUntil((async () => {
    if (url.origin === self.location.origin) {
      const windows = await clients.matchAll({ type: 'window', includeUncontrolled: true })

      if (windows.length) {
        windows[0].postMessage({
          type: 'push-nav',
          path: url.pathname + url.search + url.hash,
          nid
        })
        return windows[0].focus()
      }
    }

    return clients.openWindow(url.href)
  })())
})

// ---- The app tells the worker to reset the count when it opens ----
self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'clear-badge') {
    event.waitUntil(setCount(0))
  }
})