import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import vm from 'node:vm'

async function loadServiceWorker() {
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
      matchAll: async () => [],
      openWindow: async (url) => openedWindows.push(url),
    },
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
