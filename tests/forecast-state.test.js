import assert from 'node:assert/strict'
import test from 'node:test'

import { getForecastState } from '../src/utils/forecastState.js'

const codes = ['1201', '1202']

function completeForecasts(dataStatus = 'live') {
  return codes.flatMap((regionCode) =>
    ['flood', 'landslide'].map((hazardType) => ({
      regionCode,
      hazardType,
      dataStatus,
    })),
  )
}

test('distinguishes loading, error, and empty API states', () => {
  assert.equal(getForecastState([], codes, true, null), 'loading')
  assert.equal(getForecastState([], codes, false, 'offline'), 'error')
  assert.equal(getForecastState([], codes, false, null), 'empty')
})

test('recognizes complete live, fallback, and simulation forecasts', () => {
  assert.equal(getForecastState(completeForecasts('live'), codes, false, null), 'live')
  assert.equal(getForecastState(completeForecasts('fallback'), codes, false, null), 'fallback')
  assert.equal(getForecastState(completeForecasts('simulation'), codes, false, null), 'simulation')
})

test('rejects duplicate or missing region-hazard records as partial', () => {
  const duplicated = completeForecasts()
  duplicated[duplicated.length - 1] = { ...duplicated[0] }
  assert.equal(getForecastState(duplicated, codes, false, null), 'partial')
  assert.equal(getForecastState(completeForecasts().slice(1), codes, false, null), 'partial')
})
