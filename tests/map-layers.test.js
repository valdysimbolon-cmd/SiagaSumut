import assert from 'node:assert/strict'
import test from 'node:test'
import {
  getMapLegendVisibility,
  INITIAL_MAP_LAYERS,
  toggleMapLayerVisibility,
} from '../src/utils/mapLayers.js'

test('map layers can be toggled independently and enabled together', () => {
  const reportsOnly = toggleMapLayerVisibility(INITIAL_MAP_LAYERS, 'reports')
  assert.deepEqual(reportsOnly, { risk: true, reports: true, cameras: false, evacuation: false })

  const allLayers = toggleMapLayerVisibility(reportsOnly, 'cameras')
  assert.deepEqual(allLayers, { risk: true, reports: true, cameras: true, evacuation: false })

  const withoutRisk = toggleMapLayerVisibility(allLayers, 'risk')
  assert.deepEqual(withoutRisk, { risk: false, reports: true, cameras: true, evacuation: false })
  assert.deepEqual(INITIAL_MAP_LAYERS, { risk: true, reports: false, cameras: false, evacuation: false })
})

test('map legend visibility follows enabled layers and map scale', () => {
  assert.deepEqual(
    getMapLegendVisibility(
      { risk: true, reports: false, cameras: false, evacuation: false },
      'kabkota',
    ),
    { risk: true, reports: false, cameras: false, evacuation: false, administrative: false },
  )
  assert.deepEqual(
    getMapLegendVisibility(
      { risk: true, reports: true, cameras: true, evacuation: true },
      'kecamatan',
    ),
    { risk: false, reports: true, cameras: true, evacuation: true, administrative: true },
  )
})
