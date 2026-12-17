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
self.addEventListener('notificationclick', (event) => {
  console.log('NOTIFICATION CLICKED', event.notification.data.url)
  event.notification.close()
  event.waitUntil(clients.openWindow(event.notification.data.url))
})
