import assert from 'node:assert/strict'
import test from 'node:test'

import { getAnnualMlComparison, getRegionHistory, getRisks } from '../src/services/riskApi.js'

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

test('getAnnualMlComparison requests one region and validates both experimental scores', async () => {
  let requestedUrl
  const record = {
    regionCode: '1275',
    hazardType: 'flood',
    targetCalendarYear: 2026,
    available: true,
    unavailableReason: null,
    scores: { logistic_regression: 43.2, random_forest: 52.1 },
  }
  const result = await getAnnualMlComparison(
    '1275',
    { hazard: 'flood' },
    async (url) => {
      requestedUrl = url
      return { ok: true, json: async () => [record] }
    },
  )

  assert.equal(requestedUrl.pathname, '/models/annual-comparison')
  assert.equal(requestedUrl.searchParams.get('region_code'), '1275')
  assert.equal(requestedUrl.searchParams.get('hazard'), 'flood')
  assert.deepEqual(result, [record])
})

test('getAnnualMlComparison rejects unavailable or malformed API responses explicitly', async () => {
  await assert.rejects(
    getAnnualMlComparison('1275', {}, async () => ({ ok: false, status: 503 })),
    /HTTP 503/,
  )
  await assert.rejects(
    getAnnualMlComparison('1275', {}, async () => ({ ok: true, json: async () => ({}) })),
    /invalid annual ML comparison response/,
  )
})

test('getRegionHistory requests the selected BPS region and returns dated DIBI records', async () => {
  let requestedUrl
  const history = {
    regionCode: '1201',
    source: 'BNPB DIBI',
    sourceUrl: 'https://dibi.bnpb.go.id/',
    attribution: 'BNPB DIBI',
    licenseName: 'ODC-By 1.0',
    licenseUrl: 'https://opendatacommons.org/licenses/by/1-0/',
    limitations: [],
    events: [{
      id: 'source-id',
      date: '2025-01-02',
      sourceDateTime: '2025-01-02 12:00:00',
      year: 2025,
      hazardType: 'flood',
      reportedEventCount: 1,
    }],
  }

  const result = await getRegionHistory(
    '1201',
    {},
    async (url) => {
      requestedUrl = url
      return { ok: true, json: async () => history }
    },
  )

  assert.equal(requestedUrl.pathname, '/regions/1201/history')
  assert.deepEqual(result, history)
})

test('getRegionHistory surfaces API and response-shape errors', async () => {
  await assert.rejects(
    getRegionHistory('1201', {}, async () => ({ ok: false, status: 503 })),
    /HTTP 503/,
  )
  await assert.rejects(
    getRegionHistory('1201', {}, async () => ({ ok: true, json: async () => ({ events: [] }) })),
    /invalid DIBI history response/,
  )
  await assert.rejects(
    getRegionHistory('1201', {}, async () => ({
      ok: true,
      json: async () => ({
        source: 'BNPB DIBI',
        sourceUrl: 'https://dibi.bnpb.go.id/',
        attribution: 'BNPB DIBI',
        licenseName: 'ODC-By 1.0',
        licenseUrl: 'https://opendatacommons.org/licenses/by/1-0/',
        limitations: [],
        events: [{
          id: 'missing-source-time',
          date: '2025-01-02',
          year: 2025,
          hazardType: 'flood',
          reportedEventCount: 1,
        }],
      }),
    })),
    /invalid DIBI history response/,
  )
})
