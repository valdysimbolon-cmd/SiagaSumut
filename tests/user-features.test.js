import assert from 'node:assert/strict'
import test from 'node:test'
import {
  getSnapshotDates,
  markRiskRecordsAsCached,
  readRiskSnapshot,
  saveRiskSnapshot,
  RISK_SNAPSHOT_STORAGE_KEY,
} from '../src/services/riskCache.js'
import { findRegionAtCoordinates } from '../src/utils/regionLocation.js'
import { buildRiskShare } from '../src/utils/riskSharing.js'
import {
  FAVORITE_REGIONS_STORAGE_KEY,
  getPreparednessItems,
  getPreparednessStorageKey,
  parseFavoriteRegions,
  readPreparednessChecks,
  readFavoriteRegions,
  saveFavoriteRegions,
  savePreparednessChecks,
} from '../src/utils/userPreferences.js'

function createStorage(initialEntries = []) {
  const values = new Map(initialEntries)
  return {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, String(value)),
    values,
  }
}

test('location lookup matches polygon and multipolygon locally', () => {
  const features = [
    {
      properties: { CC_2: '1201' },
      geometry: {
        type: 'Polygon',
        coordinates: [[[97, 1], [98, 1], [98, 2], [97, 2], [97, 1]]],
      },
    },
    {
      properties: { CC_2: '1202' },
      geometry: {
        type: 'MultiPolygon',
        coordinates: [
          [[[99, 1], [100, 1], [100, 2], [99, 2], [99, 1]]],
          [[[101, 1], [102, 1], [102, 2], [101, 2], [101, 1]]],
        ],
      },
    },
  ]

  assert.equal(findRegionAtCoordinates(features, 1.5, 97.5), features[0])
  assert.equal(findRegionAtCoordinates(features, 1.5, 101.5), features[1])
  assert.equal(findRegionAtCoordinates(features, 3, 97.5), null)
  assert.equal(findRegionAtCoordinates(features, Number.NaN, 97.5), null)
})

test('risk snapshots are validated, timestamped and marked as fallback on reuse', () => {
  const storage = createStorage()
  const records = [
    {
      regionCode: '1201',
      forecastDate: '2026-12-20',
      hazardType: 'flood',
      score: 60,
      mainFactors: [],
      actions: [],
      dataStatus: 'live',
    },
    {
      regionCode: '1201',
      forecastDate: '2026-12-21',
      hazardType: 'landslide',
      score: 50,
      mainFactors: [],
      actions: [],
      dataStatus: 'live',
    },
  ]

  assert.deepEqual(saveRiskSnapshot(storage, records, '2026-12-20T10:00:00Z'), {
    savedAt: '2026-12-20T10:00:00Z',
    error: null,
  })
  const result = readRiskSnapshot(storage)
  assert.equal(result.snapshot.savedAt, '2026-12-20T10:00:00Z')
  assert.deepEqual(getSnapshotDates(result.snapshot.records), ['2026-12-20', '2026-12-21'])
  assert.deepEqual(markRiskRecordsAsCached(result.snapshot.records).map(({ dataStatus }) => dataStatus), [
    'fallback',
    'fallback',
  ])
  assert.equal(records[0].dataStatus, 'live')
  assert.ok(storage.values.has(RISK_SNAPSHOT_STORAGE_KEY))
  assert.match(saveRiskSnapshot(storage, [{ ...records[0], hazardType: 'wind' }]).error, /tidak valid/)
  assert.match(saveRiskSnapshot(storage, [{ ...records[0], forecastDate: '2026-99-99' }]).error, /tidak valid/)
  assert.match(saveRiskSnapshot(storage, [{ ...records[0], generatedAt: 'not-a-time' }]).error, /tidak valid/)
})

test('favorite preferences remove invalid codes and preserve checklist choices', () => {
  const parsed = parseFavoriteRegions('["1201","missing","1201",null]', ['1201', '1202'])
  assert.deepEqual(parsed, { codes: ['1201'], removedCount: 3, error: null })

  const storage = createStorage()
  storage.values.set(FAVORITE_REGIONS_STORAGE_KEY, '["1201","old-code"]')
  assert.deepEqual(readFavoriteRegions(storage, ['1201', '1202']), {
    codes: ['1201'],
    removedCount: 1,
    error: null,
  })
  assert.equal(saveFavoriteRegions(storage, ['1201']), null)
  assert.deepEqual(JSON.parse(storage.values.get(FAVORITE_REGIONS_STORAGE_KEY)), ['1201'])

  const key = getPreparednessStorageKey('1201', 'flood')
  const checklist = getPreparednessItems('flood', 'Tinggi')
  assert.equal(checklist.length, 5)
  assert.equal(savePreparednessChecks(storage, key, { 'safe-route': true }), null)
  assert.deepEqual(readPreparednessChecks(storage, key), {
    checks: { 'safe-route': true },
    error: null,
  })
  assert.deepEqual(readPreparednessChecks(storage, getPreparednessStorageKey('1202', 'flood')).checks, {})
})

test('shared risk links restore the selected region, date and hazard', () => {
  const share = buildRiskShare({
    origin: 'https://siagasumut.example',
    regionCode: '1201',
    regionName: 'Kab. Nias',
    date: '2026-12-20',
    hazardType: 'flood',
    urlHazardType: 'all',
    level: 'Tinggi',
    score: 65,
  })
  const url = new URL(share.url)

  assert.equal(url.searchParams.get('region'), '1201')
  assert.equal(url.searchParams.get('date'), '2026-12-20')
  assert.equal(url.searchParams.get('hazard'), 'all')
  assert.match(decodeURIComponent(share.whatsappUrl), /Kab\. Nias/)
  assert.match(decodeURIComponent(share.whatsappUrl), /65\/100/)
})
