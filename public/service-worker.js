self.addEventListener('push', (event) => {
  let payload
  try {
    payload = event.data ? event.data.json() : {}
  } catch {
    payload = { body: event.data ? event.data.text() : '' }
  }

  const title = typeof payload.title === 'string' && payload.title
    ? payload.title
    : 'Peringatan SiagaSumut'
  const body = typeof payload.body === 'string' ? payload.body : 'Ada pembaruan risiko wilayah.'
  const targetUrl = typeof payload.url === 'string' ? payload.url : '/'

  event.waitUntil(self.registration.showNotification(title, {
    body,
    icon: '/favicon.svg',
    badge: '/favicon.svg',
    data: { url: targetUrl },
  }))
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const target = new URL(event.notification.data?.url || '/', self.location.origin)
  if (target.origin !== self.location.origin) return

  event.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true })
    .then((clients) => {
      const existingClient = clients.find((client) => 'focus' in client)
      if (existingClient) {
        return existingClient.navigate(target.href).then(() => existingClient.focus())
      }
      return self.clients.openWindow(target.href)
    }))
})
