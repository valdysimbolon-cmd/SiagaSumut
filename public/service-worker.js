const LOOPBACK_HOSTS = new Set(['localhost', '127.0.0.1', '::1', '[::1]', '0.0.0.0'])

function resolveTargetUrl(rawUrl) {
  const target = new URL(rawUrl || '/', self.location.origin)
  if (target.origin === self.location.origin) return target

  // NOTIFICATION_APP_URL may use a different loopback alias than the origin
  // the site was opened from (127.0.0.1 vs localhost). Those are the same
  // local site, so rewrite to this origin instead of dropping the click.
  const own = new URL(self.location.origin)
  if (
    LOOPBACK_HOSTS.has(target.hostname)
    && LOOPBACK_HOSTS.has(own.hostname)
    && target.port === own.port
  ) {
    return new URL(`${target.pathname}${target.search}${target.hash}`, self.location.origin)
  }
  return null
}

self.addEventListener('install', () => {
  self.skipWaiting()
})

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim())
})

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
  const target = resolveTargetUrl(event.notification.data?.url)
  if (!target) return

  event.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true })
    .then(async (clients) => {
      const existingClient = clients.find((client) => 'focus' in client)
      if (existingClient) {
        try {
          if ('navigate' in existingClient) await existingClient.navigate(target.href)
          return await existingClient.focus()
        } catch {
          // Navigating an uncontrolled or cross-origin client can reject;
          // fall through and open a fresh window instead of doing nothing.
        }
      }
      return self.clients.openWindow(target.href)
    }))
})
