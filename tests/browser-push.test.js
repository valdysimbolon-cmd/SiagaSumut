import test from 'node:test'
import assert from 'node:assert/strict'
import { decodeVapidPublicKey, normalizeRegionCodes } from '../src/utils/browserPush.js'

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
