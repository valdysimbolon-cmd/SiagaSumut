function isPointOnSegment([x, y], [x1, y1], [x2, y2]) {
  const cross = (x - x1) * (y2 - y1) - (y - y1) * (x2 - x1)
  if (Math.abs(cross) > 1e-10) return false

  return x >= Math.min(x1, x2) - 1e-10
    && x <= Math.max(x1, x2) + 1e-10
    && y >= Math.min(y1, y2) - 1e-10
    && y <= Math.max(y1, y2) + 1e-10
}

function isPointInRing(point, ring) {
  let inside = false
  for (let index = 0, previous = ring.length - 1; index < ring.length; previous = index, index += 1) {
    const currentPoint = ring[index]
    const previousPoint = ring[previous]
    if (isPointOnSegment(point, previousPoint, currentPoint)) return true

    const crossesLatitude = (currentPoint[1] > point[1]) !== (previousPoint[1] > point[1])
    if (
      crossesLatitude
      && point[0] < (
        ((previousPoint[0] - currentPoint[0]) * (point[1] - currentPoint[1]))
        / (previousPoint[1] - currentPoint[1])
      ) + currentPoint[0]
    ) {
      inside = !inside
    }
  }
  return inside
}

function isPointInPolygon(point, rings) {
  if (!rings.length || !isPointInRing(point, rings[0])) return false
  return !rings.slice(1).some((ring) => isPointInRing(point, ring))
}

function geometryContainsPoint(point, geometry) {
  if (geometry?.type === 'Polygon') return isPointInPolygon(point, geometry.coordinates)
  if (geometry?.type === 'MultiPolygon') {
    return geometry.coordinates.some((polygon) => isPointInPolygon(point, polygon))
  }
  return false
}

function isValidCoordinate(latitude, longitude) {
  return Number.isFinite(latitude)
    && Number.isFinite(longitude)
    && latitude >= -90
    && latitude <= 90
    && longitude >= -180
    && longitude <= 180
}

export function findRegionAtCoordinates(features, latitude, longitude) {
  if (!isValidCoordinate(latitude, longitude)) return null

  const point = [longitude, latitude]
  return features.find((feature) => geometryContainsPoint(point, feature.geometry)) || null
}

export function findDetailedAreaAtCoordinates(features, latitude, longitude) {
  if (!isValidCoordinate(latitude, longitude)) return null

  const point = [longitude, latitude]
  for (const level of ['desa', 'kecamatan']) {
    const match = features.find((feature) =>
      feature.properties?.level === level
      && geometryContainsPoint(point, feature.geometry))
    if (match) return match
  }
  return null
}
