import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { REGIONS } from '../src/data/regions.js'

const profile = JSON.parse(
  await readFile(
    new URL('../backend/data/processed/region-profiles-2015-2025-glo30.json', import.meta.url),
    'utf8',
  ),
)
const boundaryData = JSON.parse(
  await readFile(new URL('../public/data/sumut-kabkota.geojson', import.meta.url), 'utf8'),
)
const expectedDemFields = [
  'elevationMeanM',
  'elevationMedianM',
  'elevationMinimumM',
  'elevationMaximumM',
  'lowElevationAreaPercent',
  'slopeMeanDeg',
  'slopeMedianDeg',
  'slopeOver15AreaPercent',
  'slopeOver25AreaPercent',
  'validDemCoveragePercent',
  'validSlopeCoveragePercent',
]

test('joined profile has exactly the 33 BPS and GeoBoundaries regions', () => {
  const profileCodes = profile.regions.map((region) => region.code)
  const expectedCodes = REGIONS.map((region) => region.code).sort()
  const boundaryCodes = boundaryData.features.map((feature) => feature.properties.CC_2).sort()

  assert.equal(profile.regions.length, 33)
  assert.equal(new Set(profileCodes).size, 33)
  assert.deepEqual([...profileCodes].sort(), expectedCodes)
  assert.deepEqual([...profileCodes].sort(), boundaryCodes)
  assert.equal(profile.sources.geoBoundaries.boundaryID, 'IDN-ADM2-22746128')
})

test('each joined region has coordinates, DIBI history, complete DEM stats and bounded indices', () => {
  const sourceRegions = new Map(REGIONS.map((region) => [region.code, region]))

  for (const region of profile.regions) {
    const source = sourceRegions.get(region.code)
    assert.ok(source, `No source profile for ${region.code}`)
    assert.equal(region.name, source.name)
    assert.equal(region.type, source.type)
    assert.equal(region.coordinates.latitude, source.latitude)
    assert.equal(region.coordinates.longitude, source.longitude)
    assert.ok(Number.isFinite(region.coordinates.latitude))
    assert.ok(Number.isFinite(region.coordinates.longitude))
    assert.ok(Number.isFinite(region.coordinates.pointElevationM))

    for (const hazard of ['flood', 'landslide']) {
      assert.ok(Number.isFinite(region.dibiHistory[hazard].recordCount))
      assert.ok(Number.isFinite(region.dibiHistory[hazard].reportedEventCount))
    }
    for (const field of expectedDemFields) {
      assert.ok(Number.isFinite(region.dem[field]), `${region.code} missing DEM ${field}`)
    }
    assert.ok(region.dem.validDemCoveragePercent > 0)
    assert.ok(region.dem.validSlopeCoveragePercent > 0)
    assert.ok(region.floodSusceptibility >= 0 && region.floodSusceptibility <= 100)
    assert.ok(region.landslideSusceptibility >= 0 && region.landslideSusceptibility <= 100)
  }
})
