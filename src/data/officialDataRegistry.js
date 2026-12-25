import { EVACUATION_POINTS } from './evacuationPoints.js'

export const OFFICIAL_DATA_REGISTRY = Object.freeze({
  sensors: Object.freeze([]),
  evacuations: EVACUATION_POINTS,
  requiredSensorFields: Object.freeze([
    'id',
    'name',
    'river',
    'latitude',
    'longitude',
    'regionCode',
    'owner',
    'unit',
    'thresholds',
    'sourceUrl',
    'license',
    'attribution',
    'updatedAt',
    'status',
  ]),
  requiredEvacuationFields: Object.freeze([
    'id',
    'name',
    'address',
    'latitude',
    'longitude',
    'regionCode',
    'subdistrictCode',
    'villageCode',
    'capacity',
    'facilities',
    'status',
    'sourceUrl',
    'verifiedAt',
    'attribution',
  ]),
})

export function getOfficialDataStatus(regionCode) {
  const sensors = OFFICIAL_DATA_REGISTRY.sensors.filter(
    (sensor) => sensor.regionCode === regionCode,
  )
  const evacuations = OFFICIAL_DATA_REGISTRY.evacuations.filter(
    (evacuation) => evacuation.regionCode === regionCode,
  )
  return {
    sensorStatus: sensors.length > 0 ? 'available' : 'unavailable',
    evacuationStatus: evacuations.length > 0 ? 'available' : 'unavailable',
    sensors,
    evacuations,
  }
}
