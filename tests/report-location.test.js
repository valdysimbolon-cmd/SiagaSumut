import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { getReportLocationError } from '../src/utils/reportLocation.js'
import { findRegionAtCoordinates } from '../src/utils/regionLocation.js'

const boundaryData = JSON.parse(
  await readFile(new URL('../public/data/sumut-kabkota.geojson', import.meta.url), 'utf8'),
)

test('Langkat pin is matched to its region and can be approved', () => {
  const latitude = 3.763311
  const longitude = 98.177587

  assert.equal(
    findRegionAtCoordinates(boundaryData.features, latitude, longitude)?.properties.CC_2,
    '1213',
  )
  assert.equal(
    getReportLocationError(boundaryData.features, '1213', latitude, longitude),
    '',
  )
})

test('report pin validation explains outside-Sumut and selected-region mismatches', () => {
  assert.match(
    getReportLocationError(boundaryData.features, '1213', 0, 0),
    /di luar wilayah Sumatera Utara/,
  )
  assert.match(
    getReportLocationError(boundaryData.features, '1275', 3.763311, 98.177587),
    /Kab\. Langkat, bukan di Kota Medan/,
  )
  assert.match(
    getReportLocationError(boundaryData.features, '1213', Number.NaN, 98.177587),
    /belum dipilih atau koordinatnya tidak valid/,
  )
})
