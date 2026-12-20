import test from 'node:test'
import assert from 'node:assert/strict'
import { createCitizenReport, getVerifiedCitizenReports } from '../src/services/reportsApi.js'

test('citizen report API submits structured report', async () => {
  let received
  const fetchImpl = async (_url, options) => {
    received = JSON.parse(options.body)
    return {
      ok: true,
      status: 201,
      json: async () => ({ id: 'report-1', status: 'pending' }),
    }
  }
  const result = await createCitizenReport({
    regionCode: '1275',
    hazardType: 'flood',
    occurredAt: '2026-12-22T10:00:00.000Z',
    description: 'Air menggenangi jalan utama.',
    latitude: 3.5952,
    longitude: 98.6722,
    photoUrl: null,
  }, fetchImpl)
  assert.equal(received.regionCode, '1275')
  assert.equal(result.status, 'pending')
})

test('verified citizen report API reads public reports', async () => {
  const fetchImpl = async () => ({
    ok: true,
    status: 200,
    json: async () => [{ id: 'report-1', status: 'approved' }],
  })
  const rows = await getVerifiedCitizenReports(fetchImpl)
  assert.equal(rows[0].status, 'approved')
})
