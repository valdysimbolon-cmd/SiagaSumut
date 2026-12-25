import { REGIONS_BY_CODE } from '../data/regions.js'

function hasVerifiedCameraMetadata(camera, requiredFields) {
  if (!camera || !requiredFields.every((field) => {
    const value = camera[field]
    return value !== null
      && value !== undefined
      && (typeof value !== 'string' || value.trim() !== '')
  })) return false
  if (!Number.isFinite(camera.latitude) || camera.latitude < -90 || camera.latitude > 90) return false
  if (!Number.isFinite(camera.longitude) || camera.longitude < -180 || camera.longitude > 180) return false
  if (!REGIONS_BY_CODE.has(camera.regionCode)) return false
  if (!['online', 'live', 'offline'].includes(String(camera.status).toLowerCase())) return false
  if (!/^\d{4}-\d{2}-\d{2}$/.test(camera.lastVerifiedAt)) return false
  const verificationDate = new Date(`${camera.lastVerifiedAt}T00:00:00Z`)
  if (
    !Number.isFinite(verificationDate.getTime())
    || verificationDate.toISOString().slice(0, 10) !== camera.lastVerifiedAt
  ) return false

  try {
    if (new URL(camera.officialUrl).protocol !== 'https:') return false
  } catch {
    return false
  }

  return true
}

export function validatePublicCameraRegistry(registry) {
  if (!registry || !Array.isArray(registry.requiredFields) || !Array.isArray(registry.cameras)) {
    return {
      cameras: [],
      error: 'Registri kamera publik tidak valid; titik kamera tidak ditampilkan.',
    }
  }

  const invalidIndex = registry.cameras.findIndex(
    (camera) => !hasVerifiedCameraMetadata(camera, registry.requiredFields),
  )
  if (invalidIndex !== -1) {
    return {
      cameras: [],
      error: `Data kamera ke-${invalidIndex + 1} tidak lolos verifikasi; titik kamera tidak ditampilkan.`,
    }
  }

  return { cameras: registry.cameras, error: '' }
}

export function getCameraCoverage(regionCode, cameras, portals = []) {
  return {
    cameras: cameras.filter((camera) => camera.regionCode === regionCode),
    portal: portals.find((item) => item.regionCode === regionCode) || null,
  }
}
