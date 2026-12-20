import test from 'node:test'
import assert from 'node:assert/strict'
import {
  createNotificationSubscription,
  deleteNotificationSubscription,
  getNotificationSubscription,
} from '../src/services/notificationsApi.js'

test('notification setup sends selected settings and explicit consent', async () => {
  let request
  const response = {
    ok: true,
    status: 201,
    json: async () => ({ subscription: { id: 'sub-1' }, activationUrl: 'https://t.me/example' }),
  }
  const result = await createNotificationSubscription({
    regionCode: '1275',
    hazardType: 'flood',
    threshold: 'Tinggi',
    channel: 'telegram',
    consent: true,
  }, async (url, options) => {
    request = { url: String(url), options }
    return response
  })

  assert.equal(request.url, 'http://127.0.0.1:8000/notifications/subscriptions')
  assert.equal(request.options.method, 'POST')
  assert.deepEqual(JSON.parse(request.options.body), {
    regionCode: '1275',
    hazardType: 'flood',
    threshold: 'Tinggi',
    channel: 'telegram',
    consent: true,
  })
  assert.equal(result.subscription.id, 'sub-1')
})

test('subscription status and removal use the private management token', async () => {
  const requests = []
  const fetchImpl = async (url, options) => {
    requests.push({ url: String(url), options })
    return {
      ok: true,
      status: options.method === 'DELETE' ? 204 : 200,
      json: async () => ({ status: 'active' }),
    }
  }

  await getNotificationSubscription('sub/1', 'private-token', fetchImpl)
  await deleteNotificationSubscription('sub/1', 'private-token', fetchImpl)

  assert.match(requests[0].url, /sub%2F1$/)
  assert.equal(requests[0].options.headers.Authorization, 'Bearer private-token')
  assert.equal(requests[1].options.method, 'DELETE')
  assert.equal(requests[1].options.headers.Authorization, 'Bearer private-token')
})

test('notification API surfaces provider and server errors', async () => {
  await assert.rejects(
    createNotificationSubscription({}, async () => ({
      ok: false,
      status: 503,
      json: async () => ({ detail: 'Kanal resmi belum dikonfigurasi.' }),
    })),
    /Kanal resmi belum dikonfigurasi/,
  )
  await assert.rejects(
    createNotificationSubscription({}, async () => {
      throw new TypeError('Failed to fetch')
    }),
    /backend/,
  )
})
