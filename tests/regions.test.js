import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { REGIONS, REGIONS_BY_CODE } from '../src/data/regions.js'

const boundaryData = JSON.parse(
  await readFile(new URL('../public/data/sumut-kabkota.geojson', import.meta.url), 'utf8')
)
const weatherSample = JSON.parse(
  await readFile(new URL('./fixtures/open-meteo-forecast-sample.json', import.meta.url), 'utf8')
)

function pointInRing(longitude, latitude, ring) {
  let inside = false

  for (let i = 0, j = ring.length - 1; i < ring.length; j = i, i += 1) {
    const [currentLongitude, currentLatitude] = ring[i]
    const [previousLongitude, previousLatitude] = ring[j]
    const crossesLatitude = (currentLatitude > latitude) !== (previousLatitude > latitude)
    const crossingLongitude =
      ((previousLongitude - currentLongitude) * (latitude - currentLatitude)) /
        (previousLatitude - currentLatitude) +
      currentLongitude

    if (crossesLatitude && longitude < crossingLongitude) inside = !inside
  }

  return inside
}

function pointInGeometry(longitude, latitude, geometry) {
  const polygons =
    geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.coordinates

  return polygons.some(
    (polygon) =>
      pointInRing(longitude, latitude, polygon[0]) &&
      !polygon.slice(1).some((hole) => pointInRing(longitude, latitude, hole))
  )
}

test('region profiles and GeoJSON have the same 33 unique BPS codes', () => {
  const profileCodes = REGIONS.map((region) => region.code)
  const boundaryCodes = boundaryData.features.map((feature) => feature.properties.CC_2)
  const shapeIds = boundaryData.features.map((feature) => feature.properties.shapeID)

  assert.equal(boundaryData.sourceMetadata.source, 'geoBoundaries')
  assert.equal(boundaryData.sourceMetadata.boundaryID, 'IDN-ADM2-22746128')
  assert.equal(boundaryData.sourceMetadata.boundaryYear, '2020')
  assert.match(boundaryData.sourceMetadata.license, /CC BY 3\.0 IGO/)
  assert.equal(REGIONS.length, 33)
  assert.equal(boundaryData.features.length, 33)
  assert.equal(new Set(profileCodes).size, 33)
  assert.equal(new Set(boundaryCodes).size, 33)
  assert.equal(new Set(shapeIds).size, 33)
  assert.deepEqual([...boundaryCodes].sort(), [...profileCodes].sort())
  assert.equal(REGIONS_BY_CODE.size, 33)
  assert.ok(boundaryData.features.every((feature) => feature.properties.CC_2))
  assert.ok(boundaryData.features.every((feature) => feature.properties.NAME_2))
  assert.ok(boundaryData.features.every((feature) => feature.properties.TYPE_2))
  assert.ok(boundaryData.features.every((feature) => feature.properties.shapeID))
  assert.ok(boundaryData.features.every((feature) => !feature.properties.GID_2))
  assert.ok(
    boundaryData.features.every(
      (feature) => !/danau|waterbody|water body/iu.test(feature.properties.NAME_2)
    )
  )
})

test('each representative point is inside its matching boundary', () => {
  const featuresByCode = new Map(
    boundaryData.features.map((feature) => [feature.properties.CC_2, feature])
  )

  for (const region of REGIONS) {
    const feature = featuresByCode.get(region.code)
    assert.ok(feature, `Missing boundary for ${region.code}`)
    assert.equal(feature.properties.NAME_2, region.name)
    assert.equal(feature.properties.TYPE_2, region.type)
    assert.ok(
      pointInGeometry(region.longitude, region.latitude, feature.geometry),
      `${region.code} representative point is outside its boundary`
    )
  }
})

test('unverified hazard susceptibility and history remain unset', () => {
  for (const region of REGIONS) {
    assert.equal(region.floodSusceptibility, null)
    assert.equal(region.landslideSusceptibility, null)
    assert.equal(region.floodHistoryScore, null)
    assert.equal(region.landslideHistoryScore, null)
  }
})

test('saved Open-Meteo sample contains aligned daily values for all regions', () => {
  const expectedCodes = REGIONS.map((region) => region.code)
  const sampleCodes = weatherSample.locations.map((location) => location.code)

  assert.deepEqual(sampleCodes, expectedCodes)
  for (const location of weatherSample.locations) {
    const { daily, dailyUnits, timezone } = location
    const region = REGIONS_BY_CODE.get(location.code)

    assert.equal(timezone, 'Asia/Jakarta')
    assert.equal(location.latitude, region.latitude)
    assert.equal(location.longitude, region.longitude)
    assert.equal(dailyUnits.precipitation_sum, 'mm')
    assert.equal(dailyUnits.precipitation_probability_max, '%')
    assert.ok(daily.time.length >= 3)
    assert.equal(daily.precipitation_sum.length, daily.time.length)
    assert.equal(daily.precipitation_probability_max.length, daily.time.length)
  }
})
