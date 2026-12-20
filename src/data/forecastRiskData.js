import { formatGeoName, getRegionRisk } from './mockRiskData.js'

export function getRegionForecastRisk(
  records,
  feature,
  forecastDate,
  hazardType = 'all',
  dayOffset = 0,
) {
  const code = String(feature?.properties?.CC_2 || '')
  const flood = records.find(
    (row) => row.regionCode === code && row.forecastDate === forecastDate && row.hazardType === 'flood',
  )
  const landslide = records.find(
    (row) => row.regionCode === code && row.forecastDate === forecastDate && row.hazardType === 'landslide',
  )

  if (!flood || !landslide) {
    return {
      ...getRegionRisk(feature?.properties, dayOffset),
      code,
      dataStatus: 'simulation',
      forecastDate,
      weatherSource: 'Simulasi lokal',
      generatedAt: null,
    }
  }

  const selected = hazardType === 'flood'
    ? flood
    : hazardType === 'landslide'
      ? landslide
      : flood.score >= landslide.score
        ? flood
        : landslide
  const dataStatus = [flood.dataStatus, landslide.dataStatus].includes('fallback')
    ? 'fallback'
    : [flood.dataStatus, landslide.dataStatus].includes('simulation')
      ? 'simulation'
      : 'live'

  return {
    code,
    name: flood.regionName || landslide.regionName || formatGeoName(feature?.properties),
    rainfall: selected.rainfallMm,
    rainfallMm: selected.rainfallMm,
    rainfall3dMm: selected.rainfall3dMm,
    rainfall7dMm: selected.rainfall7dMm,
    rainProbabilityMax: selected.rainProbabilityMax,
    floodScore: flood.score,
    landslideScore: landslide.score,
    overallScore: Math.max(flood.score, landslide.score),
    dominant: flood.score >= landslide.score ? 'banjir' : 'tanah longsor',
    explanation: selected.explanation,
    explanationSource: selected.explanationSource,
    mainFactors: selected.mainFactors,
    actions: selected.actions,
    dataStatus,
    forecastDate,
    weatherSource: selected.weatherSource,
    generatedAt: selected.generatedAt,
    modelVersion: selected.modelVersion,
  }
}
