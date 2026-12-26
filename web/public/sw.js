// Push only. No caching.
self.addEventListener('push', (event) => {
  const { title, body, url, push_id } = event.data.json()
  event.waitUntil(
    self.registration.showNotification(title, {
      body,
      icon: '/icons/icon-192.png',
      data: { url, push_id },
    }),
  )
})

self.addEventListener('notificationclick', (event) => {
  const { url, push_id } = event.notification.data
  event.notification.close()
  // Only that it was opened, so that a quiet spell of chai nudges ends.
  const told = fetch('/api/push/opened', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ push_id }),
  }).catch(() => {})
  const shown = self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windows) => {
    if (!windows.length) return self.clients.openWindow(url)
    windows[0].postMessage({ type: 'koodu_open', url })
    return windows[0].focus()
  })
  event.waitUntil(Promise.all([told, shown]))
})
