import assert from 'node:assert/strict'
import test from 'node:test'
import { formatReportRetention, formatReportTime } from '../src/utils/reportTime.js'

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

test('formats remaining public report retention only for timestamps inside the seven-day window', () => {
  const now = Date.parse('2026-12-29T12:00:00Z')
  assert.equal(formatReportRetention('2026-12-29T10:00:00Z', now), 'Sisa 6 hari')
  assert.equal(formatReportRetention('2026-12-22T18:00:00Z', now), 'Sisa kurang dari 1 hari')
  assert.equal(formatReportRetention('2026-12-22T12:00:00Z', now), 'Segera berakhir')
  assert.equal(formatReportRetention('2026-12-22T11:59:59Z', now), null)
  assert.equal(formatReportRetention('not-a-date', now), null)
})
