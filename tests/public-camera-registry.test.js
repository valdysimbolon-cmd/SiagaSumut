import assert from 'node:assert/strict'
import test from 'node:test'
import { REGIONS } from '../src/data/regions.js'
import { PUBLIC_CAMERA_REGISTRY } from '../src/data/publicCameraRegistry.js'
import { getCameraCoverage, validatePublicCameraRegistry } from '../src/utils/publicCameras.js'

const targetRegionCodes = ['1275', '1273', '1208', '1211', '1213', '1271']

test('registered cameras include complete, dated, official source metadata', () => {
  for (const camera of PUBLIC_CAMERA_REGISTRY.cameras) {
    for (const field of PUBLIC_CAMERA_REGISTRY.requiredFields) {
      assert.ok(camera[field], `${camera.name} is missing ${field}`)
    }
    assert.ok(Number.isFinite(camera.latitude) && camera.latitude >= -90 && camera.latitude <= 90)
    assert.ok(Number.isFinite(camera.longitude) && camera.longitude >= -180 && camera.longitude <= 180)
    assert.ok(REGIONS.some((region) => region.code === camera.regionCode))
    assert.ok(['online', 'live', 'offline'].includes(camera.status), `${camera.name} status ${camera.status}`)
    assert.match(camera.officialUrl, /^https:\/\//)
    assert.match(camera.lastVerifiedAt, /^\d{4}-\d{2}-\d{2}$/)
  }
})

test('registry covers all mapped public road cameras in North Sumatra', () => {
  assert.equal(PUBLIC_CAMERA_REGISTRY.cameras.length, 303)
  const ids = new Set(PUBLIC_CAMERA_REGISTRY.cameras.map((camera) => camera.id))
  assert.equal(ids.size, 303)
  const urls = new Set(PUBLIC_CAMERA_REGISTRY.cameras.map((camera) => camera.officialUrl))
  assert.equal(urls.size, 303)
  assert.equal(
    PUBLIC_CAMERA_REGISTRY.cameras.filter((camera) => camera.status === 'offline').length,
    10,
  )
  assert.ok(PUBLIC_CAMERA_REGISTRY.cameras.every(
    (camera) => !/dprd|pengadilan agama|ruang tunggu sidang|kantin\/mushola/i.test(camera.name),
  ))
})

test('manual Chrome confirmation keeps Sungai Deli and the requested Medan cameras registered', () => {
  assert.deepEqual(
    targetRegionCodes.map((regionCode) => [
      regionCode,
      PUBLIC_CAMERA_REGISTRY.cameras.filter((camera) => camera.regionCode === regionCode).length,
    ]),
    [
      ['1275', 201],
      ['1273', 50],
      ['1208', 23],
      ['1211', 19],
      ['1213', 2],
      ['1271', 8],
    ],
  )

  const [sungaiDeli, jembatanSuprapto, imamBonjol] = PUBLIC_CAMERA_REGISTRY.cameras
  assert.equal(sungaiDeli.id, 'sungai-deli-suprapto')
  assert.match(sungaiDeli.verificationNote, /Pengguna mengonfirmasi tayangan bergerak di Chrome biasa/)
  assert.match(sungaiDeli.coordinateNote, /perkiraan/)
  assert.match(jembatanSuprapto.coordinateNote, /perkiraan/)
  assert.deepEqual(
    [sungaiDeli.latitude, sungaiDeli.longitude],
    [jembatanSuprapto.latitude, jembatanSuprapto.longitude],
  )
  assert.deepEqual([imamBonjol.latitude, imamBonjol.longitude], [3.57787, 98.67712])
  assert.match(imamBonjol.coordinateNote, /resmi/)
  assert.ok(PUBLIC_CAMERA_REGISTRY.cameras.every((camera) => camera.locationDescription))
  assert.ok(PUBLIC_CAMERA_REGISTRY.cameras.every((camera) => camera.verificationNote))

  const medanPortal = PUBLIC_CAMERA_REGISTRY.portals.find((portal) => portal.name.includes('Medan'))
  assert.equal(medanPortal.regionCode, '1275')
  assert.equal(PUBLIC_CAMERA_REGISTRY.verificationNotes.length, 12)
  assert.ok(
    PUBLIC_CAMERA_REGISTRY.verificationNotes.every(
      (note) => /^2026-12-24T\d{2}:\d{2}:\d{2}\+07:00$/.test(note.verifiedAt),
    ),
  )
  assert.ok(PUBLIC_CAMERA_REGISTRY.verificationNotes.every((note) => note.source && note.result))
})

test('camera validation accepts valid zero coordinates and rejects invalid verification metadata', () => {
  const camera = {
    id: 'test-camera',
    name: 'Kamera uji',
    locationDescription: 'Simpang uji',
    latitude: 0,
    longitude: 0,
    coordinateNote: 'Koordinat resmi',
    regionCode: '1275',
    owner: 'Instansi resmi',
    accessType: 'Tautan resmi',
    officialUrl: 'https://example.gov.id/camera',
    status: 'online',
    attribution: 'Instansi resmi',
    lastVerifiedAt: '2026-09-01',
    verificationNote: 'Status sumber diverifikasi.',
  }

  assert.deepEqual(
    validatePublicCameraRegistry({
      requiredFields: PUBLIC_CAMERA_REGISTRY.requiredFields,
      cameras: [camera],
    }),
    { cameras: [camera], error: '' },
  )

  for (const invalidDate of ['2026-02-30', '2026-13-01', '2026-09-1']) {
    const result = validatePublicCameraRegistry({
      requiredFields: PUBLIC_CAMERA_REGISTRY.requiredFields,
      cameras: [{ ...camera, lastVerifiedAt: invalidDate }],
    })
    assert.deepEqual(result.cameras, [], `accepted invalid verification date ${invalidDate}`)
    assert.match(result.error, /tidak lolos verifikasi/)
  }
})

test('region coverage exposes only same-region cameras and its official portal', () => {
  const medanCamera = { id: 'medan-1', regionCode: '1275' }
  const otherCamera = { id: 'siantar-1', regionCode: '1273' }
  const medanPortal = { regionCode: '1275', officialUrl: 'https://example.gov.id/cctv' }

  assert.deepEqual(
    getCameraCoverage('1275', [medanCamera, otherCamera], [medanPortal]),
    { cameras: [medanCamera], portal: medanPortal },
  )
  assert.deepEqual(
    getCameraCoverage('1273', [], [medanPortal]),
    { cameras: [], portal: null },
  )
})
