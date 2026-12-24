const DEFAULT_API_BASE_URL = 'http://127.0.0.1:8000'

export async function getRisks({ date, hazard, signal } = {}, fetchImpl = globalThis.fetch) {
  const apiBaseUrl = import.meta.env?.VITE_API_BASE_URL || DEFAULT_API_BASE_URL
  const url = new URL('/risks', apiBaseUrl)

  if (date) url.searchParams.set('date', date)
  if (hazard) url.searchParams.set('hazard', hazard)

  const response = await fetchImpl(url, {
    headers: { Accept: 'application/json' },
    signal,
  })

  if (!response.ok) {
    throw new Error(`SiagaSumut API returned HTTP ${response.status}.`)
  }

  const risks = await response.json()
  if (!Array.isArray(risks)) {
    throw new Error('SiagaSumut API returned an invalid risk response.')
  }

  return risks
}

export async function getAnnualMlComparison(
  regionCode,
  { hazard, signal } = {},
  fetchImpl = globalThis.fetch,
) {
  const apiBaseUrl = import.meta.env?.VITE_API_BASE_URL || DEFAULT_API_BASE_URL
  const url = new URL('/models/annual-comparison', apiBaseUrl)
  url.searchParams.set('region_code', regionCode)
  if (hazard) url.searchParams.set('hazard', hazard)

  const response = await fetchImpl(url, {
    headers: { Accept: 'application/json' },
    signal,
  })
  if (!response.ok) {
    throw new Error(`SiagaSumut API returned HTTP ${response.status}.`)
  }

  const records = await response.json()
  if (
    !Array.isArray(records)
    || !records.every((record) => (
      record
      && typeof record.regionCode === 'string'
      && typeof record.hazardType === 'string'
      && typeof record.available === 'boolean'
      && (
        !record.available
        || (
          typeof record.scores?.logistic_regression === 'number'
          && typeof record.scores?.random_forest === 'number'
        )
      )
    ))
  ) {
    throw new Error('SiagaSumut API returned an invalid annual ML comparison response.')
  }
  return records
}

export async function getRegionHistory(regionCode, { signal } = {}, fetchImpl = globalThis.fetch) {
  const apiBaseUrl = import.meta.env?.VITE_API_BASE_URL || DEFAULT_API_BASE_URL
  const url = new URL(`/regions/${encodeURIComponent(regionCode)}/history`, apiBaseUrl)
  const response = await fetchImpl(url, {
    headers: { Accept: 'application/json' },
    signal,
  })

  if (!response.ok) {
    throw new Error(`SiagaSumut API returned HTTP ${response.status}.`)
  }

  const history = await response.json()
  const isValidEvent = (event) => (
    event
    && typeof event.id === 'string'
    && typeof event.date === 'string'
    && typeof event.sourceDateTime === 'string'
    && typeof event.year === 'number'
    && ['flood', 'landslide'].includes(event.hazardType)
    && typeof event.reportedEventCount === 'number'
  )
  if (
    !history
    || !Array.isArray(history.events)
    || !history.events.every(isValidEvent)
    || typeof history.source !== 'string'
    || typeof history.sourceUrl !== 'string'
    || typeof history.attribution !== 'string'
    || typeof history.licenseName !== 'string'
    || typeof history.licenseUrl !== 'string'
    || !Array.isArray(history.limitations)
  ) {
    throw new Error('SiagaSumut API returned an invalid DIBI history response.')
  }

  return history
}
