import assert from 'node:assert/strict'
import test from 'node:test'

import { getRegionForecastRisk } from '../src/data/forecastRiskData.js'

const feature = { properties: { CC_2: '1275', NAME_2: 'Medan' } }
const date = '2026-12-20'

function record(hazardType, score, dataStatus = 'live') {
  return {
    regionCode: '1275',
    regionName: 'Kota Medan',
    forecastDate: date,
    hazardType,
    score,
    rainfallMm: 40,
    rainfall3dMm: 80,
    rainfall7dMm: 120,
    rainProbabilityMax: 65,
    explanation: `Penjelasan ${hazardType}`,
    explanationSource: 'template',
    mainFactors: ['Hujan target', 'Akumulasi hujan', 'Indeks wilayah'],
    actions: ['Ikuti informasi resmi.'],
    dataStatus,
    weatherSource: 'Open-Meteo Forecast API',
    generatedAt: '2026-12-19T16:00:00+00:00',
    modelVersion: 'formula-v1',
  }
}

test('maps both hazard scores and uses selected hazard details', () => {
  const risk = getRegionForecastRisk(
    [record('flood', 62), record('landslide', 27)],
    feature,
    date,
    'landslide',
  )

  assert.equal(risk.floodScore, 62)
  assert.equal(risk.landslideScore, 27)
  assert.equal(risk.explanation, 'Penjelasan landslide')
  assert.equal(risk.explanationSource, 'template')
  assert.deepEqual(risk.mainFactors, ['Hujan target', 'Akumulasi hujan', 'Indeks wilayah'])
  assert.equal(risk.dataStatus, 'live')
})

test('uses local simulation when the API has an incomplete hazard pair', () => {
  const risk = getRegionForecastRisk([record('flood', 62)], feature, date, 'flood')

  assert.equal(risk.dataStatus, 'simulation')
  assert.equal(risk.code, '1275')
  assert.equal(risk.weatherSource, 'Simulasi lokal')
})

test('labels cached API scores as fallback if either hazard uses the cache', () => {
  const risk = getRegionForecastRisk(
    [record('flood', 62, 'fallback'), record('landslide', 27)],
    feature,
    date,
  )

  assert.equal(risk.dataStatus, 'fallback')
})
