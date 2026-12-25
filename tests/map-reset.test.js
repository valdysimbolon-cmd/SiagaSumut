import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'

import { INITIAL_MAP_LAYERS } from '../src/utils/mapLayers.js'
import { getInitialMapViewState } from '../src/utils/mapReset.js'

test('keadaan awal reset membersihkan pilihan, filter, lapisan, dan target kamera', () => {
  const state = getInitialMapViewState('2026-12-25')
  assert.equal(state.selectedRegionCode, null)
  assert.equal(state.mapAdminLevel, 'kabkota')
  assert.equal(state.selectedKecamatanCode, null)
  assert.equal(state.selectedDesaCode, null)
  assert.equal(state.hazardType, 'all')
  assert.equal(state.selectedForecastDate, '2026-12-25')
  assert.deepEqual(state.mapLayers, { ...INITIAL_MAP_LAYERS })
  assert.equal(state.cameraMapTarget, null)
  assert.equal(state.adminSearchTerm, '')
})

test('lapisan awal reset adalah salinan, bukan objek bersama', () => {
  const state = getInitialMapViewState('2026-12-25')
  state.mapLayers.cameras = true
  assert.equal(INITIAL_MAP_LAYERS.cameras, false)
})

test('tombol reset memakai resetMapView dan memaksa viewport kembali', async () => {
  const source = await readFile(new URL('../src/pages/HomePage.jsx', import.meta.url), 'utf8')
  assert.match(source, /onClick=\{resetMapView\}/)
  assert.match(source, /setMapResetToken\(\(current\) => current \+ 1\)/)
  assert.match(source, /resetToken=\{mapResetToken\}/)
  // Regresi lama: reset hanya menghapus pilihan wilayah.
  assert.doesNotMatch(source, /onClick=\{\(\) => selectRegion\(null\)\}\s*\n\s*className="w-full min-h-11 flex items-center gap-3 rounded-lg px-3 text-sm text-slate-700/)
})
