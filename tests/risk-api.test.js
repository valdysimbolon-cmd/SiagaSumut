import assert from 'node:assert/strict'
import test from 'node:test'

import { getRisks } from '../src/services/riskApi.js'

test('getRisks requests the configured filters and returns sample API records', async () => {
  let requestedUrl
  const risk = {
    regionCode: '1275',
    forecastDate: '2026-12-20',
    hazardType: 'flood',
    score: 68,
    dataStatus: 'simulation',
  }

  const results = await getRisks(
    { date: '2026-12-20', hazard: 'flood' },
    async (url) => {
      requestedUrl = url
      return { ok: true, json: async () => [risk] }
    },
  )

  assert.equal(requestedUrl.pathname, '/risks')
  assert.equal(requestedUrl.searchParams.get('date'), '2026-12-20')
  assert.equal(requestedUrl.searchParams.get('hazard'), 'flood')
  assert.deepEqual(results, [risk])
})

test('getRisks surfaces HTTP errors instead of treating them as empty data', async () => {
  await assert.rejects(
    getRisks({}, async () => ({ ok: false, status: 503 })),
    /HTTP 503/,
  )
})

test('getRisks rejects an invalid response shape', async () => {
  await assert.rejects(
    getRisks({}, async () => ({ ok: true, json: async () => ({ items: [] }) })),
    /invalid risk response/,
  )
})
