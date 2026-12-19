import { writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { REGIONS } from '../src/data/regions.js'

const metadataUrl = 'https://www.geoboundaries.org/api/current/gbOpen/IDN/ADM2/'
const expectedBoundaryId = 'IDN-ADM2-22746128'
const expectedSnapshotUrl =
  'https://www.geoboundaries.org/data/snapshots/1c423398df24ddf6e730b116567d2181c9782778d0459c3f3b76ca2f9f12b6bc/gbOpen/IDN/ADM2/geoBoundaries-IDN-ADM2_simplified.geojson'
const destination = fileURLToPath(
  new URL('../public/data/sumut-kabkota.geojson', import.meta.url)
)

const metadataResponse = await fetch(metadataUrl)
if (!metadataResponse.ok) {
  throw new Error(`geoBoundaries metadata request failed: ${metadataResponse.status}`)
}

const metadata = await metadataResponse.json()
const boundaryUrl = metadata.simplifiedGeometryGeoJSON
if (
  metadata.boundaryID !== expectedBoundaryId ||
  boundaryUrl !== expectedSnapshotUrl ||
  metadata.boundaryType !== 'ADM2' ||
  metadata.boundaryYear !== '2020' ||
  metadata.boundaryLicense !==
    'Creative Commons Attribution 3.0 Intergovernmental Organisations (CC BY 3.0 IGO)'
) {
  throw new Error('Unexpected geoBoundaries metadata or license; review before updating boundaries.')
}

const boundaryResponse = await fetch(boundaryUrl)
if (!boundaryResponse.ok) {
  throw new Error(`geoBoundaries GeoJSON request failed: ${boundaryResponse.status}`)
}

const source = await boundaryResponse.json()
const sourceByName = new Map()
for (const feature of source.features) {
  const name = feature.properties?.shapeName
  if (!name || sourceByName.has(name)) {
    throw new Error(`Missing or duplicate geoBoundaries source name: ${name}`)
  }
  sourceByName.set(name, feature)
}

if (new Set(REGIONS.map((region) => region.code)).size !== REGIONS.length) {
  throw new Error('Region profiles contain duplicate BPS codes.')
}
if (new Set(REGIONS.map((region) => region.boundaryName)).size !== REGIONS.length) {
  throw new Error('Region profiles contain duplicate GeoBoundaries crosswalk names.')
}

const features = REGIONS.map((region) => {
  const sourceFeature = sourceByName.get(region.boundaryName)
  if (
    !sourceFeature?.geometry ||
    !['Polygon', 'MultiPolygon'].includes(sourceFeature.geometry.type) ||
    !sourceFeature.properties.shapeID ||
    !sourceFeature.properties.shapeType
  ) {
    throw new Error(`Missing geoBoundaries feature for ${region.code}: ${region.boundaryName}`)
  }

  return {
    type: 'Feature',
    geometry: sourceFeature.geometry,
    properties: {
      CC_2: region.code,
      shapeID: sourceFeature.properties.shapeID,
      NAME_2: region.name,
      TYPE_2: region.type,
      boundaryName: region.boundaryName,
    },
  }
})

if (features.length !== 33 || new Set(features.map((feature) => feature.properties.CC_2)).size !== 33) {
  throw new Error('Expected exactly 33 unique Sumatera Utara BPS area codes.')
}
if (new Set(features.map((feature) => feature.properties.shapeID)).size !== 33) {
  throw new Error('Expected exactly 33 unique source boundary IDs.')
}

const output = {
  type: 'FeatureCollection',
  sourceMetadata: {
    source: 'geoBoundaries',
    metadataUrl,
    sourceUrl: metadata.simplifiedGeometryGeoJSON,
    boundaryID: metadata.boundaryID,
    boundaryType: metadata.boundaryType,
    sourceName: metadata.boundarySource,
    boundarySourceURL: metadata.boundarySourceURL,
    boundaryYear: metadata.boundaryYear,
    boundaryYearRepresented: metadata.boundaryYearRepresented,
    sourceDataUpdateDate: metadata.sourceDataUpdateDate,
    buildDate: metadata.buildDate,
    accessedAt: new Date().toISOString(),
    license: metadata.boundaryLicense,
  },
  features,
}

await writeFile(destination, `${JSON.stringify(output)}\n`, 'utf8')
console.log(`Wrote ${features.length} boundary features to ${destination}`)
