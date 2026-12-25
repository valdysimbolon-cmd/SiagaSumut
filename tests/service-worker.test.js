import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import vm from 'node:vm'

async function loadServiceWorker({ clients = [] } = {}) {
  const source = await readFile(new URL('../public/service-worker.js', import.meta.url), 'utf8')
  const listeners = new Map()
  const shownNotifications = []
  const openedWindows = []
  const self = {
    location: { origin: 'http://localhost:5173' },
    registration: {
      showNotification: async (title, options) => shownNotifications.push({ title, options }),
    },
    clients: {
      matchAll: async () => clients,
      openWindow: async (url) => openedWindows.push(url),
      claim: async () => {},
    },
    skipWaiting: async () => {},
    addEventListener: (type, handler) => listeners.set(type, handler),
  }
  vm.runInNewContext(source, { self, URL })
  return { listeners, shownNotifications, openedWindows }
}

test('push event displays the backend alert and click opens its region link', async () => {
  const worker = await loadServiceWorker()
  let pending
  worker.listeners.get('push')({
    data: { json: () => ({
      title: 'Peringatan SiagaSumut',
      body: 'Kab. Toba: risiko banjir naik ke level Sedang (skor 52/100).',
      url: 'http://localhost:5173/?region=1206&hazard=flood',
    }) },
    waitUntil: (promise) => { pending = promise },
  })
  await pending
  assert.equal(worker.shownNotifications[0].title, 'Peringatan SiagaSumut')
  assert.match(worker.shownNotifications[0].options.body, /Kab\. Toba/)

  worker.listeners.get('notificationclick')({
    notification: {
      data: { url: 'http://localhost:5173/?region=1206&hazard=flood' },
      close() {},
    },
    waitUntil: (promise) => { pending = promise },
  })
  await pending
  assert.deepEqual(worker.openedWindows, ['http://localhost:5173/?region=1206&hazard=flood'])
})

test('notification click rewrites a loopback-alias URL to the site origin', async () => {
  // Regression: NOTIFICATION_APP_URL=http://127.0.0.1:5173 while the site was
  // opened via http://localhost:5173 made the click silently do nothing.
  const worker = await loadServiceWorker()
  let pending
  worker.listeners.get('notificationclick')({
    notification: {
      data: { url: 'http://127.0.0.1:5173/?region=1205' },
      close() {},
    },
    waitUntil: (promise) => { pending = promise },
  })
  await pending
  assert.deepEqual(worker.openedWindows, ['http://localhost:5173/?region=1205'])
})

test('notification click focuses and navigates an existing site tab', async () => {
  const calls = []
  const worker = await loadServiceWorker({
    clients: [{
      navigate: async (url) => calls.push(['navigate', url]),
      focus: async () => calls.push(['focus']),
    }],
  })
  let pending
  worker.listeners.get('notificationclick')({
    notification: {
      data: { url: 'http://127.0.0.1:5173/?region=1205' },
      close() {},
    },
    waitUntil: (promise) => { pending = promise },
  })
  await pending
  assert.deepEqual(calls, [['navigate', 'http://localhost:5173/?region=1205'], ['focus']])
  assert.deepEqual(worker.openedWindows, [])
})

test('notification click opens a new window when navigating the tab fails', async () => {
  const worker = await loadServiceWorker({
    clients: [{
      navigate: async () => { throw new Error('uncontrolled client') },
      focus: async () => {},
    }],
  })
  let pending
  worker.listeners.get('notificationclick')({
    notification: {
      data: { url: 'http://localhost:5173/?region=1205' },
      close() {},
    },
    waitUntil: (promise) => { pending = promise },
  })
  await pending
  assert.deepEqual(worker.openedWindows, ['http://localhost:5173/?region=1205'])
})

test('notification click refuses to open an external URL', async () => {
  const worker = await loadServiceWorker()
  worker.listeners.get('notificationclick')({
    notification: {
      data: { url: 'https://attacker.example/' },
      close() {},
    },
    waitUntil() {},
  })
  assert.deepEqual(worker.openedWindows, [])
})
