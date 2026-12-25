import test from 'node:test'
import assert from 'node:assert/strict'
import { createCitizenReport, getCitizenReports } from '../src/services/reportsApi.js'

test('citizen report API submits multipart form data without overriding its content type', async () => {
  let received
  const fetchImpl = async (_url, options) => {
    received = options
    return {
      ok: true,
      status: 201,
      json: async () => ({ id: 'report-1', status: 'pending' }),
    }
  }
  const photo = new Blob(['photo-bytes'], { type: 'image/jpeg' })
  const payload = new FormData()
  payload.set('regionCode', '1275')
  payload.set('hazardType', 'flood')
  payload.set('occurredAt', '2026-12-22T10:00:00.000Z')
  payload.set('description', 'Air menggenangi jalan utama.')
  payload.set('districtCode', '12.71.07')
  payload.set('districtName', 'Medan Tuntungan')
  payload.set('villageCode', '12.71.07.1004')
  payload.set('villageName', 'Kemenangan Tani')
  payload.set('locationPrecision', 'approximate')
  payload.set('latitude', '3.5952')
  payload.set('longitude', '98.6722')
  payload.set('photo', photo, 'report.jpg')
  const result = await createCitizenReport(payload, fetchImpl)
  assert.equal(received.body, payload)
  assert.equal(received.headers['Content-Type'], undefined)
  assert.equal(received.headers['X-Admin-Token'], undefined)
  assert.equal(received.body.get('regionCode'), '1275')
  assert.equal(received.body.get('photo').type, 'image/jpeg')
  assert.equal(received.body.get('districtName'), 'Medan Tuntungan')
  assert.equal(received.body.get('villageName'), 'Kemenangan Tani')
  assert.equal(received.body.get('locationPrecision'), 'approximate')
  assert.equal(result.status, 'pending')
})

test('citizen report API reads public reports', async () => {
  const fetchImpl = async () => ({
    ok: true,
    status: 200,
    json: async () => [{ id: 'report-1', status: 'approved' }],
  })
  const rows = await getCitizenReports(fetchImpl)
  assert.equal(rows[0].status, 'approved')
})

test('validation errors from the API use a clear Indonesian message', async () => {
  const fetchImpl = async () => ({
    ok: false,
    status: 422,
    json: async () => ({ detail: [{ loc: ['body', 'description'], msg: 'Field required' }] }),
  })
  await assert.rejects(
    createCitizenReport(new FormData(), fetchImpl),
    /Periksa kembali wilayah, lokasi, jenis kejadian, waktu, dan keterangan laporan/,
  )
})

test('citizen report API passes an abort signal and maps timeouts clearly', async () => {
  let receivedSignal
  const fetchImpl = async (_url, options) => {
    receivedSignal = options.signal
    const error = new Error('aborted')
    error.name = 'AbortError'
    throw error
  }
  await assert.rejects(getCitizenReports(fetchImpl), /terlalu lama merespons/)
  assert.ok(receivedSignal instanceof AbortSignal)
})
