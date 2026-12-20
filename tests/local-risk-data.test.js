import assert from 'node:assert/strict'
import { readFile, readdir } from 'node:fs/promises'
import { resolve } from 'node:path'
import test from 'node:test'
import { REGIONS } from '../src/data/regions.js'

test('local BIG risk snapshots contain 455 districts, 6108 villages and three dates', async () => {
  const directory = resolve('public/data/sumut-big-risk')
  const files = (await readdir(directory)).filter((name) => name.endsWith('.json')).sort()
  assert.deepEqual(files, REGIONS.map((region) => `${region.code}.json`).sort())

  let districtCount = 0
  let villageCount = 0
  const forecastDates = new Set()

  for (const region of REGIONS) {
    const data = JSON.parse(await readFile(resolve(directory, `${region.code}.json`), 'utf8'))
    assert.equal(data.schemaVersion, 1)
    assert.equal(data.dataStatus, 'snapshot')
    assert.equal(data.bpsRegionCode, region.code)
    assert.equal(data.formulaVersion, 'formula-local-v1')
    assert.equal(data.sources.boundaries.edition, 'Juni 2026')
    assert.equal(data.sources.weather.name, 'Open-Meteo Forecast API')
    assert.equal(data.formulaMethod.history.includes('intentionally excluded'), true)

    for (const feature of data.features) {
      assert.ok(['kecamatan', 'desa'].includes(feature.level))
      assert.equal(feature.regionCode, region.code)
      assert.ok(feature.latitude >= -1.2 && feature.latitude <= 5)
      assert.ok(feature.longitude >= 96.5 && feature.longitude <= 101)
      assert.equal(feature.pointInsideGeometry, true)
      assert.ok(feature.dem.validDemCoveragePercent >= 0)
      assert.ok(feature.dem.validSlopeCoveragePercent >= 0)
      assert.ok(feature.dem.floodSusceptibility >= 0 && feature.dem.floodSusceptibility <= 100)
      assert.ok(feature.dem.landslideSusceptibility >= 0 && feature.dem.landslideSusceptibility <= 100)
      assert.equal(feature.forecasts.length, 3)

      if (feature.level === 'kecamatan') districtCount += 1
      else villageCount += 1

      for (const forecast of feature.forecasts) {
        forecastDates.add(forecast.forecastDate)
        assert.equal(forecast.formulaVersion, 'formula-local-v1')
        assert.ok(forecast.floodScore >= 0 && forecast.floodScore <= 100)
        assert.ok(forecast.landslideScore >= 0 && forecast.landslideScore <= 100)
        assert.ok(forecast.rainfallMm >= 0)
        assert.ok(forecast.rainfall3dMm >= forecast.rainfallMm)
        assert.ok(forecast.rainfall7dMm >= forecast.rainfall3dMm)
        assert.ok(['tinggi', 'sedang', 'rendah'].includes(forecast.confidence.level))
        assert.ok(forecast.mainFactors.flood.length >= 4)
        assert.ok(forecast.mainFactors.landslide.length >= 4)
      }
    }
  }

  assert.equal(districtCount, 455)
  assert.equal(villageCount, 6108)
  assert.deepEqual([...forecastDates].sort(), ['2026-12-20', '2026-12-21', '2026-12-22'])
})
