import test from 'node:test'
import assert from 'node:assert/strict'
import {
  decodeVapidPublicKey,
  normalizeRegionCodes,
  resyncPushSubscription,
} from '../src/utils/browserPush.js'

test('VAPID public key decodes to an uncompressed P-256 applicationServerKey', () => {
  const publicKey = `B${'A'.repeat(86)}`
  const decoded = decodeVapidPublicKey(publicKey)
  assert.equal(decoded.length, 65)
  assert.equal(decoded[0], 4)
})

test('invalid VAPID public keys are rejected before browser subscription', () => {
  assert.throws(() => decodeVapidPublicKey('not-a-key'), /Kunci notifikasi tidak valid/)
})

test('region selection accepts only unique Sumut kabupaten and kota codes', () => {
  assert.deepEqual(
    normalizeRegionCodes(['1275', '9999', '1275', '1206']),
    ['1275', '1206'],
  )
  assert.deepEqual(normalizeRegionCodes(null), [])
})

test('existing browser subscription is re-synced to the backend with saved regions', async () => {
  const calls = []
  const subscription = { endpoint: 'https://push.example/sub', keys: { p256dh: 'k', auth: 'a' } }
  const result = await resyncPushSubscription({
    subscription,
    regionCodes: ['1205', '9999', '1205'],
    save: async (sub, codes) => { calls.push([sub, codes]) },
  })
  assert.deepEqual(calls, [[subscription, ['1205']]])
  assert.deepEqual(result, { status: 'synced', regionCodes: ['1205'] })
})

test('re-sync is skipped without a subscription or saved regions', async () => {
  let saves = 0
  const save = async () => { saves += 1 }
  assert.equal(
    (await resyncPushSubscription({ subscription: null, regionCodes: ['1205'], save })).status,
    'skipped',
  )
  assert.equal(
    (await resyncPushSubscription({ subscription: { endpoint: 'x' }, regionCodes: [], save })).status,
    'skipped',
  )
  assert.equal(
    (await resyncPushSubscription({ subscription: { endpoint: 'x' }, regionCodes: ['9999'], save })).status,
    'skipped',
  )
  assert.equal(saves, 0)
})

test('re-sync failure propagates so the UI cannot claim alerts are active', async () => {
  await assert.rejects(
    resyncPushSubscription({
      subscription: { endpoint: 'https://push.example/sub' },
      regionCodes: ['1205'],
      save: async () => { throw new Error('backend unreachable') },
    }),
    /backend unreachable/,
  )
})
