const HAZARDS = ['flood', 'landslide']

export function getForecastState(records, expectedRegionCodes, loading, error) {
  if (loading) return 'loading'
  if (error) return 'error'
  if (records.length === 0) return 'empty'

  const expectedKeys = new Set(
    expectedRegionCodes.flatMap((code) => HAZARDS.map((hazard) => `${code}:${hazard}`)),
  )
  const actualKeys = new Set(
    records.map((record) => `${record.regionCode}:${record.hazardType}`),
  )
  const isComplete = records.length === expectedKeys.size
    && actualKeys.size === expectedKeys.size
    && [...expectedKeys].every((key) => actualKeys.has(key))
  if (!isComplete) return 'partial'

  if (records.every((record) => record.dataStatus === 'live')) return 'live'
  if (records.some((record) => record.dataStatus === 'fallback')) return 'fallback'
  if (records.every((record) => record.dataStatus === 'simulation')) return 'simulation'
  return 'partial'
}
