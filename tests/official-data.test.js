import assert from 'node:assert/strict'
import test from 'node:test'
import {
  OFFICIAL_DATA_REGISTRY,
  getOfficialDataStatus,
} from '../src/data/officialDataRegistry.js'

test('official sensor and evacuation registries stay empty until verified data arrives', () => {
  assert.deepEqual(OFFICIAL_DATA_REGISTRY.sensors, [])
  assert.deepEqual(OFFICIAL_DATA_REGISTRY.evacuations, [])
  assert.equal(OFFICIAL_DATA_REGISTRY.requiredSensorFields.includes('thresholds'), true)
  assert.equal(OFFICIAL_DATA_REGISTRY.requiredEvacuationFields.includes('verifiedAt'), true)
})

test('official data status reports unavailable without showing sample values', () => {
  const status = getOfficialDataStatus('1208')
  assert.equal(status.sensorStatus, 'unavailable')
  assert.equal(status.evacuationStatus, 'unavailable')
  assert.deepEqual(status.sensors, [])
  assert.deepEqual(status.evacuations, [])
})
