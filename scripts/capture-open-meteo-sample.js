import { mkdir, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { REGIONS } from '../src/data/regions.js'

const destination = fileURLToPath(
  new URL('../tests/fixtures/open-meteo-forecast-sample.json', import.meta.url)
)
const params = new URLSearchParams({
  latitude: REGIONS.map((region) => region.latitude).join(','),
  longitude: REGIONS.map((region) => region.longitude).join(','),
  daily: 'precipitation_sum,precipitation_probability_max',
  past_days: '7',
  forecast_days: '3',
  timezone: 'Asia/Jakarta',
})

const response = await fetch(`https://api.open-meteo.com/v1/forecast?${params}`)
if (!response.ok) {
  throw new Error(`Open-Meteo request failed: ${response.status}`)
}

const result = await response.json()
const locations = Array.isArray(result) ? result : [result]
if (locations.length !== REGIONS.length) {
  throw new Error(`Expected ${REGIONS.length} locations, received ${locations.length}`)
}

const sample = {
  source: 'Open-Meteo Forecast API',
  fetchedAt: new Date().toISOString(),
  request: {
    daily: ['precipitation_sum', 'precipitation_probability_max'],
    pastDays: 7,
    forecastDays: 3,
    timezone: 'Asia/Jakarta',
  },
  locations: REGIONS.map((region, index) => {
    const location = locations[index]
    if (!Array.isArray(location.daily?.time) || !Array.isArray(location.daily?.precipitation_sum)) {
      throw new Error(`Missing daily forecast values for ${region.code}`)
    }

    return {
      code: region.code,
      name: region.name,
      latitude: region.latitude,
      longitude: region.longitude,
      timezone: location.timezone,
      elevation: location.elevation,
      daily: location.daily,
      dailyUnits: location.daily_units,
    }
  }),
}

await mkdir(new URL('../tests/fixtures/', import.meta.url), { recursive: true })
await writeFile(destination, `${JSON.stringify(sample, null, 2)}\n`, 'utf8')
console.log(`Saved ${sample.locations.length} locations to ${destination}`)
