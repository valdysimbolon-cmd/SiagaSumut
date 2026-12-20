import assert from 'node:assert/strict'
import { readFile, readdir } from 'node:fs/promises'
import { resolve } from 'node:path'
import test from 'node:test'
import { REGIONS } from '../src/data/regions.js'

test('BIG Sumut subsets contain attributed, crosswalked kecamatan and village boundaries', async () => {
  const dataDirectory = resolve('public/data/sumut-big')
  const actualFiles = (await readdir(dataDirectory))
    .filter((name) => name.endsWith('.geojson'))
    .sort()
  const expectedFiles = REGIONS.map((region) => `${region.code}.geojson`).sort()
  assert.deepEqual(actualFiles, expectedFiles)

  const regionCodes = new Set(REGIONS.map((region) => region.code))
  const kecamatanCodes = new Set()
  const desaCodes = new Set()
  let kecamatanCount = 0
  let desaCount = 0

  for (const region of REGIONS) {
    const data = JSON.parse(await readFile(
      resolve(dataDirectory, `${region.code}.geojson`),
      'utf8',
    ))
    assert.equal(data.type, 'FeatureCollection')
    assert.equal(data.metadata.bpsRegionCode, region.code)
    assert.equal(data.metadata.dataset, 'BATAS_DESAKEL_AR')
    assert.equal(data.metadata.edition, 'Juni 2026')
    assert.equal(data.metadata.sourceUrl, 'https://data.go.id/dataset/dataset/batas_desakel_ar')
    assert.match(data.metadata.attribution, /Badan Informasi Geospasial/)
    assert.equal(data.metadata.administrativeCodeSystem.includes('Kode PUM BIG'), true)
    assert.equal(data.metadata.geometrySimplificationToleranceDegrees, 0.0001)

    for (const feature of data.features) {
      const properties = feature.properties
      assert.ok(regionCodes.has(properties.CC_2))
      assert.ok(['Polygon', 'MultiPolygon'].includes(feature.geometry.type))
      assert.ok(Array.isArray(feature.geometry.coordinates) && feature.geometry.coordinates.length > 0)

      if (properties.level === 'kecamatan') {
        kecamatanCount += 1
        kecamatanCodes.add(properties.PUM_KEC_CODE)
        assert.ok(properties.PUM_KAB_CODE.startsWith('12.'))
        assert.ok(properties.NAME_3)
      } else {
        assert.equal(properties.level, 'desa')
        desaCount += 1
        desaCodes.add(properties.PUM_DESA_CODE)
        assert.ok(properties.PUM_KEC_CODE.startsWith('12.'))
        assert.ok(['Desa', 'Kelurahan'].includes(properties.unitType))
        assert.ok([1, 2].includes(properties.TIPADM))
        assert.ok(properties.NAME_4)
      }
    }
  }

  assert.equal(kecamatanCount, 455)
  assert.equal(kecamatanCodes.size, 455)
  assert.equal(desaCount, 6108)
  assert.equal(desaCodes.size, 6108)
})
