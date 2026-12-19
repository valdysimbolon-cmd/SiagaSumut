import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { REGIONS } from '../src/data/regions.js'

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const processedDirectory = resolve(projectRoot, 'backend/data/processed')
const outputPath = resolve(processedDirectory, 'region-profiles-2015-2025-glo30.json')
const requiredDemFields = [
  'elevationMeanM',
  'elevationMedianM',
  'elevationMinimumM',
  'elevationMaximumM',
  'lowElevationAreaPercent',
  'slopeMeanDeg',
  'slopeMedianDeg',
  'slopeOver15AreaPercent',
  'slopeOver25AreaPercent',
  'floodSusceptibility',
  'landslideSusceptibility',
  'validDemCoveragePercent',
  'validSlopeCoveragePercent',
]

async function readJson(fileName) {
  const filePath = resolve(processedDirectory, fileName)
  return JSON.parse(await readFile(filePath, 'utf8'))
}

function indexUnique(items, key, label) {
  const indexed = new Map()
  for (const item of items) {
    const value = item[key]
    if (!value || indexed.has(value)) {
      throw new Error(`${label} contains a missing or duplicate ${key}: ${value ?? '(empty)'}`)
    }
    indexed.set(value, item)
  }
  return indexed
}

function assertMatchesProfileCodes(index, label, expectedCodes) {
  const codes = [...index.keys()].sort()
  if (codes.length !== expectedCodes.length || codes.some((code, index) => code !== expectedCodes[index])) {
    throw new Error(`${label} must contain exactly the 33 BPS profile codes.`)
  }
}

function finiteNumber(value, label) {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new Error(`${label} must be a finite number.`)
  }
  return value
}

const [dibiData, demData, boundaryData] = await Promise.all([
  readJson('dibi-region-history-2015-2025.json'),
  readJson('dem-susceptibility-glo30.json'),
  readFile(resolve(projectRoot, 'public/data/sumut-kabkota.geojson'), 'utf8').then(JSON.parse),
])

if (REGIONS.length !== 33 || new Set(REGIONS.map((region) => region.code)).size !== 33) {
  throw new Error('Region profiles must contain exactly 33 unique BPS codes.')
}

const expectedCodes = REGIONS.map((region) => region.code).sort()
const dibiByCode = indexUnique(dibiData.regions, 'code', 'DIBI history')
const demByCode = indexUnique(demData.regions, 'code', 'DEM statistics')
const boundaryByCode = indexUnique(
  boundaryData.features.map((feature) => feature.properties),
  'CC_2',
  'GeoBoundaries subset',
)

assertMatchesProfileCodes(dibiByCode, 'DIBI history', expectedCodes)
assertMatchesProfileCodes(demByCode, 'DEM statistics', expectedCodes)
assertMatchesProfileCodes(boundaryByCode, 'GeoBoundaries subset', expectedCodes)

const regions = REGIONS.map((region) => {
  const dibi = dibiByCode.get(region.code)
  const dem = demByCode.get(region.code)
  const boundary = boundaryByCode.get(region.code)
  const latitude = finiteNumber(region.latitude, `${region.code} latitude`)
  const longitude = finiteNumber(region.longitude, `${region.code} longitude`)
  const elevationM = finiteNumber(region.elevationM, `${region.code} point elevation`)

  if (boundary.NAME_2 !== region.name || boundary.TYPE_2 !== region.type) {
    throw new Error(`${region.code} name/type does not match the GeoBoundaries subset.`)
  }
  if (dibi.name !== region.name || dem.name !== region.name) {
    throw new Error(`${region.code} name does not match its processed source data.`)
  }
  if (
    dibiData.license?.name !== 'Open Data Commons Attribution License (ODC-By) v1.0' ||
    dibiData.filters?.province !== 'Sumatera Utara' ||
    dibiData.downloadDate !== '2026-12-19'
  ) {
    throw new Error('DIBI license, filters, or export date metadata is missing or unexpected.')
  }

  const demMetrics = Object.fromEntries(
    requiredDemFields.map((field) => [
      field,
      finiteNumber(dem[field], `${region.code} DEM ${field}`),
    ]),
  )

  for (const field of ['floodSusceptibility', 'landslideSusceptibility']) {
    if (demMetrics[field] < 0 || demMetrics[field] > 100) {
      throw new Error(`${region.code} ${field} must be between 0 and 100.`)
    }
  }
  if (demMetrics.validDemCoveragePercent <= 0 || demMetrics.validSlopeCoveragePercent <= 0) {
    throw new Error(`${region.code} DEM statistics have no valid raster coverage.`)
  }

  return {
    code: region.code,
    name: region.name,
    type: region.type,
    coordinates: {
      latitude,
      longitude,
      label: region.locationLabel,
      method: region.coordinateMethod,
      pointElevationM: elevationM,
    },
    dibiHistory: {
      flood: dibi.flood,
      landslide: dibi.landslide,
    },
    dem: demMetrics,
    floodSusceptibility: demMetrics.floodSusceptibility,
    landslideSusceptibility: demMetrics.landslideSusceptibility,
  }
})

const profile = {
  schemaVersion: 1,
  generatedAt: new Date().toISOString(),
  sources: {
    bpsProfiles: 'src/data/regions.js (BPS codes, display names/types, representative points)',
    geoBoundaries: boundaryData.sourceMetadata,
    dibiHistory: {
      source: dibiData.source,
      sourceUrl: dibiData.sourceUrl,
      period: dibiData.period,
      sourceFiles: dibiData.sourceFiles,
      quality: dibiData.quality,
      license: dibiData.license,
      filters: dibiData.filters,
      downloadDate: dibiData.downloadDate,
    },
    dem: {
      source: demData.source,
      sourceUrl: demData.sourceUrl,
      accessedAtUtc: demData.accessedAtUtc,
      license: demData.license,
      processingCrs: demData.processingCrs,
      nominalResolution: 'Copernicus DEM GLO-30 (~30 m)',
      susceptibilityMethod: demData.susceptibilityMethod,
    },
  },
  regions,
}

await mkdir(dirname(outputPath), { recursive: true })
await writeFile(outputPath, `${JSON.stringify(profile, null, 2)}\n`, 'utf8')
console.log(`Built joined profile for ${regions.length} BPS regions at ${outputPath}`)
