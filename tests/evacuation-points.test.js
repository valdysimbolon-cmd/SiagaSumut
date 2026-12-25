import assert from 'node:assert/strict'
import test from 'node:test'
import { EVACUATION_POINTS, getEvacuationPointsForRegion } from '../src/data/evacuationPoints.js'
import { getOfficialDataStatus } from '../src/data/officialDataRegistry.js'

test('every evacuation point has official source, coordinates, and verification date', () => {
  assert.ok(EVACUATION_POINTS.length >= 4)
  for (const point of EVACUATION_POINTS) {
    assert.ok(point.name && point.regionCode && point.regionName)
    assert.ok(Number.isFinite(point.latitude) && point.latitude > 0.8 && point.latitude < 4.4)
    assert.ok(Number.isFinite(point.longitude) && point.longitude > 96.9 && point.longitude < 100.3)
    assert.match(point.sourceUrl, /^https:\/\/(diskominfo\.sumutprov|sumutprov|sibolgakota)\.go\.id\//)
    assert.match(point.verifiedAt, /^\d{4}-\d{2}-\d{2}$/)
    assert.match(point.recordedAt, /^\d{4}-\d{2}-\d{2}$/)
    assert.ok(point.coordinateSource)
  }
})

test('region without verified points is labelled unavailable, covered region lists points', () => {
  assert.equal(getOfficialDataStatus('1208').evacuationStatus, 'unavailable')
  assert.deepEqual(getEvacuationPointsForRegion('1208'), [])
  assert.equal(getOfficialDataStatus('1271').evacuationStatus, 'available')
  assert.equal(getEvacuationPointsForRegion('1271').length, 2)
})
