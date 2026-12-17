self.addEventListener('install', () => self.skipWaiting())

self.addEventListener('push', (event) => {
  console.log('PUSH RECEIVED', event.data?.text())

  const data = event.data?.json() ?? {}

  event.waitUntil(
    self.registration.showNotification(data.title || 'ExamTips', {
      body: data.body,
      icon: '/pwa-192x192.png',
      image: data.image,
      data: { url: data.url || '/' }
    })
  )
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const url = new URL(event.notification.data?.url || '/', self.location.origin)

  event.waitUntil((async () => {
    if (url.origin === self.location.origin) {
      const windows = await clients.matchAll({ type: 'window', includeUncontrolled: true })

      if (windows.length) {
        windows[0].postMessage({ type: 'push-nav', path: url.pathname + url.search + url.hash })
        return windows[0].focus()
      }
    }

    return clients.openWindow(url.href)
  })())
})