const TILE_SIZE = 256
const CLUSTER_RADIUS = 48
const MAX_MERCATOR_LATITUDE = 85.05112878

function bucketKey(x, y) {
  return `${Math.floor(x / CLUSTER_RADIUS)}:${Math.floor(y / CLUSTER_RADIUS)}`
}

function getBucket(buckets, key) {
  if (!buckets.has(key)) buckets.set(key, [])
  return buckets.get(key)
}

function projectPoint(latitude, longitude, scale) {
  const clampedLatitude = Math.max(
    -MAX_MERCATOR_LATITUDE,
    Math.min(MAX_MERCATOR_LATITUDE, latitude),
  )
  const latitudeRadians = clampedLatitude * Math.PI / 180
  const x = ((longitude + 180) / 360) * scale
  const y = (
    0.5
    - Math.log((1 + Math.sin(latitudeRadians)) / (1 - Math.sin(latitudeRadians)))
      / (4 * Math.PI)
  ) * scale
  return { x, y }
}

export function clusterMapPoints(points, zoom) {
  if (!Array.isArray(points)) throw new TypeError('Titik peta harus berupa daftar.')
  if (!Number.isFinite(zoom) || zoom < 0) {
    throw new TypeError('Tingkat zoom peta tidak valid.')
  }

  const scale = TILE_SIZE * (2 ** zoom)
  const buckets = new Map()
  const groups = []

  points.forEach((point, index) => {
    const { latitude, longitude } = point || {}
    if (
      !Number.isFinite(latitude)
      || !Number.isFinite(longitude)
      || latitude < -90
      || latitude > 90
      || longitude < -180
      || longitude > 180
    ) {
      throw new TypeError(`Koordinat titik peta ke-${index + 1} tidak valid.`)
    }

    const projected = projectPoint(latitude, longitude, scale)
    const pointBucket = bucketKey(projected.x, projected.y)
    const [bucketX, bucketY] = pointBucket.split(':').map(Number)
    let closestGroup = null
    let closestDistance = CLUSTER_RADIUS ** 2

    for (let xOffset = -1; xOffset <= 1; xOffset += 1) {
      for (let yOffset = -1; yOffset <= 1; yOffset += 1) {
        const nearbyGroups = buckets.get(`${bucketX + xOffset}:${bucketY + yOffset}`) || []
        for (const group of nearbyGroups) {
          const distance = ((group.x - projected.x) ** 2) + ((group.y - projected.y) ** 2)
          if (distance <= closestDistance) {
            closestDistance = distance
            closestGroup = group
          }
        }
      }
    }

    if (!closestGroup) {
      const group = {
        id: `map-point-group-${groups.length}`,
        x: projected.x,
        y: projected.y,
        latitudeTotal: latitude,
        longitudeTotal: longitude,
        points: [point],
      }
      groups.push(group)
      getBucket(buckets, pointBucket).push(group)
      return
    }

    const oldBucket = buckets.get(bucketKey(closestGroup.x, closestGroup.y))
    oldBucket.splice(oldBucket.indexOf(closestGroup), 1)
    closestGroup.points.push(point)
    closestGroup.latitudeTotal += latitude
    closestGroup.longitudeTotal += longitude
    closestGroup.x = (closestGroup.x * (closestGroup.points.length - 1) + projected.x)
      / closestGroup.points.length
    closestGroup.y = (closestGroup.y * (closestGroup.points.length - 1) + projected.y)
      / closestGroup.points.length
    getBucket(buckets, bucketKey(closestGroup.x, closestGroup.y)).push(closestGroup)
  })

  return groups.map((group) => ({
    id: group.id,
    latitude: group.latitudeTotal / group.points.length,
    longitude: group.longitudeTotal / group.points.length,
    points: group.points,
  }))
}
