import assert from 'node:assert/strict'
import test from 'node:test'
import { formatReportTime } from '../src/utils/reportTime.js'

test('report time uses simple relative Indonesian labels', () => {
  const now = Date.parse('2026-12-29T12:00:00Z')
  assert.equal(formatReportTime('2026-12-29T10:00:00Z', now), '2 jam lalu')
  assert.equal(formatReportTime('2026-12-29T11:58:00Z', now), '2 menit lalu')
})

test('old report time is explicit WIB and invalid timestamps are handled', () => {
  const now = Date.parse('2026-12-29T12:00:00Z')
  assert.match(formatReportTime('2026-12-01T10:00:00Z', now), /WIB$/)
  assert.equal(formatReportTime('not-a-date', now), 'Waktu tidak diketahui')
})
