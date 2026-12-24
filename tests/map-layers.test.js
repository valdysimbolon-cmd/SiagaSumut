import assert from 'node:assert/strict'
import test from 'node:test'
import {
  getMapLegendVisibility,
  INITIAL_MAP_LAYERS,
  toggleMapLayerVisibility,
} from '../src/utils/mapLayers.js'

test('map layers can be toggled independently and enabled together', () => {
  const reportsOnly = toggleMapLayerVisibility(INITIAL_MAP_LAYERS, 'reports')
  assert.deepEqual(reportsOnly, { risk: true, reports: true, cameras: false })

  const allLayers = toggleMapLayerVisibility(reportsOnly, 'cameras')
  assert.deepEqual(allLayers, { risk: true, reports: true, cameras: true })

  const withoutRisk = toggleMapLayerVisibility(allLayers, 'risk')
  assert.deepEqual(withoutRisk, { risk: false, reports: true, cameras: true })
  assert.deepEqual(INITIAL_MAP_LAYERS, { risk: true, reports: false, cameras: false })
})

test('map legend visibility follows enabled layers and map scale', () => {
  assert.deepEqual(
    getMapLegendVisibility(
      { risk: true, reports: false, cameras: false },
      'kabkota',
    ),
    { risk: true, reports: false, cameras: false, administrative: false },
  )
  assert.deepEqual(
    getMapLegendVisibility(
      { risk: true, reports: true, cameras: true },
      'kecamatan',
    ),
    { risk: false, reports: true, cameras: true, administrative: true },
  )
})
