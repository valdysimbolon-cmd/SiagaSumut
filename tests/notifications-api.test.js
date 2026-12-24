import test from 'node:test'
import assert from 'node:assert/strict'
import {
  deletePushSubscription,
  getVapidPublicKey,
  savePushSubscription,
} from '../src/services/notificationsApi.js'

test('push API exposes only the public VAPID key', async () => {
  let requestUrl
  const result = await getVapidPublicKey(async (url) => {
    requestUrl = String(url)
    return { ok: true, status: 200, json: async () => ({ publicKey: 'public-key' }) }
  })
  assert.equal(requestUrl, 'http://127.0.0.1:8000/notifications/vapid-public-key')
  assert.deepEqual(result, { publicKey: 'public-key' })
})

test('push subscription posts selected regions without exposing endpoint in the URL', async () => {
  let request
  const result = await savePushSubscription({
    endpoint: 'https://push.example/secret-endpoint',
    keys: { p256dh: 'public-material', auth: 'auth-material' },
  }, ['1275', '1206'], async (url, options) => {
    request = { url: String(url), options }
    return { ok: true, status: 200, json: async () => ({ regionCodes: ['1275', '1206'] }) }
  })

  assert.equal(request.url, 'http://127.0.0.1:8000/notifications/push-subscriptions')
  assert.equal(request.options.method, 'POST')
  assert.deepEqual(JSON.parse(request.options.body), {
    subscription: {
      endpoint: 'https://push.example/secret-endpoint',
      keys: { p256dh: 'public-material', auth: 'auth-material' },
    },
    regionCodes: ['1275', '1206'],
  })
  assert.deepEqual(result.regionCodes, ['1275', '1206'])
  assert.equal(request.url.includes('secret-endpoint'), false)
})

test('push subscription removal sends the endpoint to the backend', async () => {
  let request
  await deletePushSubscription({ endpoint: 'https://push.example/secret-endpoint' }, async (url, options) => {
    request = { url: String(url), options }
    return { ok: true, status: 204, json: async () => null }
  })

  assert.equal(request.options.method, 'DELETE')
  assert.deepEqual(JSON.parse(request.options.body), {
    subscription: { endpoint: 'https://push.example/secret-endpoint' },
  })
})

test('push API surfaces server and connection errors', async () => {
  await assert.rejects(
    getVapidPublicKey(async () => ({
      ok: false,
      status: 503,
      json: async () => ({ detail: 'Notifikasi browser belum dikonfigurasi.' }),
    })),
    /Notifikasi browser belum dikonfigurasi/,
  )
  await assert.rejects(
    getVapidPublicKey(async () => {
      throw new TypeError('Failed to fetch')
    }),
    /backend/,
  )
})
