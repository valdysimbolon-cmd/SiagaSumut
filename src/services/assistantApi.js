const DEFAULT_API_BASE_URL = 'http://127.0.0.1:8000'
const RESPONSE_STATUSES = new Set([
  'answered',
  'clarification',
  'too_long',
  'rate_limited',
  'unavailable',
])
const DATA_STATUSES = new Set(['live', 'fallback', 'partial', 'simulation', 'error'])
const HAZARDS = new Set(['flood', 'landslide'])

function isCalendarDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const parsed = new Date(`${value}T00:00:00Z`)
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value
}

function isSafeReference(reference) {
  if (
    !reference
    || typeof reference.label !== 'string'
    || typeof reference.href !== 'string'
  ) return false
  if (
    reference.href.startsWith('/')
    && !reference.href.startsWith('//')
    && !reference.href.includes('\\')
  ) return true
  try {
    const url = new URL(reference.href)
    return url.protocol === 'https:' && !url.username && !url.password
  } catch {
    return false
  }
}

function isValidRegion(region) {
  return region === null || (
    region
    && typeof region.code === 'string'
    && typeof region.name === 'string'
  )
}

function isValidChartSeries(series) {
  return (
    series
    && typeof series.label === 'string'
    && typeof series.unit === 'string'
    && DATA_STATUSES.has(series.dataStatus)
    && Array.isArray(series.points)
    && series.points.every((point) => (
      point
      && isCalendarDate(point.date)
      && (
        point.score === undefined
        || point.score === null
        || (typeof point.score === 'number' && Number.isFinite(point.score) && point.score >= 0)
      )
      && (
        point.rainfallMm === undefined
        || point.rainfallMm === null
        || (
          typeof point.rainfallMm === 'number'
          && Number.isFinite(point.rainfallMm)
          && point.rainfallMm >= 0
        )
      )
    ))
  )
}

function isValidRegionRankingRow(row) {
  const isOptionalScore = (value) => (
    value === null
    || (typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 100)
  )
  const isOptionalLevel = (value) => value === null || typeof value === 'string'
  return (
    row
    && typeof row.regionCode === 'string'
    && typeof row.regionName === 'string'
    && typeof row.rainfall3dMm === 'number'
    && Number.isFinite(row.rainfall3dMm)
    && row.rainfall3dMm >= 0
    && (
      row.rainfall7dMm === null
      || (typeof row.rainfall7dMm === 'number' && Number.isFinite(row.rainfall7dMm) && row.rainfall7dMm >= 0)
    )
    && isOptionalScore(row.floodScore)
    && isOptionalLevel(row.floodLevel)
    && isOptionalScore(row.landslideScore)
    && isOptionalLevel(row.landslideLevel)
  )
}

function isValidResponse(body) {
  return (
    body
    && typeof body.answer === 'string'
    && RESPONSE_STATUSES.has(body.status)
    && (body.region === null || isValidRegion(body.region))
    && Array.isArray(body.regions)
    && body.regions.every(isValidRegion)
    && Array.isArray(body.hazards)
    && body.hazards.every((hazard) => HAZARDS.has(hazard))
    && (body.dataStatus === null || DATA_STATUSES.has(body.dataStatus))
    && (body.generatedAt === null || (typeof body.generatedAt === 'string' && Number.isFinite(Date.parse(body.generatedAt))))
    && ['gemini', 'unavailable'].includes(body.answerSource)
    && Array.isArray(body.riskFacts)
    && Array.isArray(body.tableData)
    && Array.isArray(body.regionRanking)
    && body.regionRanking.every(isValidRegionRankingRow)
    && Array.isArray(body.references)
    && body.references.every(isSafeReference)
    && Array.isArray(body.chartData)
    && body.chartData.every(isValidChartSeries)
  )
}

// Backend boleh mencoba ulang ke Gemini (retry + model cadangan + pencarian
// web), jadi batas waktu frontend harus lebih longgar dari total retry itu.
export const ASSISTANT_TIMEOUT_MS = 150_000

export async function postAssistantChat(
  payload,
  { signal, timeoutMs = ASSISTANT_TIMEOUT_MS } = {},
  fetchImpl = globalThis.fetch,
) {
  const apiBaseUrl = import.meta.env?.VITE_API_BASE_URL || DEFAULT_API_BASE_URL
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  const onExternalAbort = () => controller.abort()
  if (signal) {
    if (signal.aborted) controller.abort()
    else signal.addEventListener('abort', onExternalAbort, { once: true })
  }
  let response
  try {
    response = await fetchImpl(new URL('/assistant/chat', apiBaseUrl), {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
      signal: controller.signal,
    })
  } finally {
    clearTimeout(timer)
    if (signal) signal.removeEventListener('abort', onExternalAbort)
  }

  if (!response.ok && response.status !== 429) {
    throw new Error(`SiagaSumut API returned HTTP ${response.status}.`)
  }

  let body
  try {
    body = await response.json()
  } catch {
    throw new Error('SiagaSumut API returned an invalid assistant response.')
  }
  if (!isValidResponse(body)) {
    throw new Error('SiagaSumut API returned an invalid assistant response.')
  }
  return body
}
