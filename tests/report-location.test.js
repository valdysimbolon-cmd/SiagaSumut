import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import {
  getReportDistricts,
  getReportLocationError,
  getReportVillages,
} from '../src/utils/reportLocation.js'
import {
  findDetailedAreaAtCoordinates,
  findRegionAtCoordinates,
} from '../src/utils/regionLocation.js'

const boundaryData = JSON.parse(
  await readFile(new URL('../public/data/sumut-kabkota.geojson', import.meta.url), 'utf8'),
)
const langkatDetailData = JSON.parse(
  await readFile(new URL('../public/data/sumut-big/1213.geojson', import.meta.url), 'utf8'),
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

test('device coordinates resolve the most detailed available administrative boundary', () => {
  const features = [
    {
      type: 'Feature',
      properties: { level: 'kecamatan', NAME_3: 'Kecamatan Contoh' },
      geometry: { type: 'Polygon', coordinates: [[[98, 3], [99, 3], [99, 4], [98, 4], [98, 3]]] },
    },
    {
      type: 'Feature',
      properties: { level: 'desa', NAME_3: 'Kecamatan Contoh', NAME_4: 'Desa Contoh' },
      geometry: { type: 'Polygon', coordinates: [[[98.4, 3.4], [98.6, 3.4], [98.6, 3.6], [98.4, 3.6], [98.4, 3.4]]] },
    },
  ]

  assert.equal(
    findDetailedAreaAtCoordinates(features, 3.5, 98.5)?.properties.NAME_4,
    'Desa Contoh',
  )
  assert.equal(
    findDetailedAreaAtCoordinates(features, 3.2, 98.2)?.properties.NAME_3,
    'Kecamatan Contoh',
  )
  assert.equal(findDetailedAreaAtCoordinates(features, Number.NaN, 98.5), null)
})

test('manual location options are filtered from the selected district in repo boundary data', () => {
  const districts = getReportDistricts(langkatDetailData.features)
  const bahorok = districts.find((district) => district.name === 'Bahorok')
  const villages = getReportVillages(langkatDetailData.features, bahorok.code)

  assert.equal(districts.length, 23)
  assert.ok(villages.length > 0)
  assert.ok(villages.every((village) =>
    langkatDetailData.features.some((feature) =>
      feature.properties.level === 'desa'
      && feature.properties.PUM_DESA_CODE === village.code
      && feature.properties.PUM_KEC_CODE === bahorok.code)))
  assert.deepEqual(getReportVillages(langkatDetailData.features, 'unknown'), [])
})
