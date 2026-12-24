import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'

const reportsPage = await readFile(
  new URL('../src/pages/ReportsPage.jsx', import.meta.url),
  'utf8',
)
const app = await readFile(new URL('../src/App.jsx', import.meta.url), 'utf8')
const citizenReports = await readFile(
  new URL('../src/components/CitizenReports.jsx', import.meta.url),
  'utf8',
)
const reportsApi = await readFile(
  new URL('../src/services/reportsApi.js', import.meta.url),
  'utf8',
)

test('reports navigation opens a universal public page without admin login', () => {
  assert.match(app, /label: 'Laporan Warga',\s+path: '\/laporan'/)
  assert.match(reportsPage, /<CitizenReports showAllReports \/>/)
  assert.doesNotMatch(reportsPage, /admin|moderator/i)
  assert.doesNotMatch(citizenReports, /admin|moderator/i)
  assert.doesNotMatch(reportsApi, /admin|moderator|X-Admin-Token/i)
  assert.match(reportsPage, /belum\s+terverifikasi resmi/)
  assert.match(reportsPage, /bukan peringatan BMKG/)
  assert.match(reportsPage, /selama tujuh hari/)
  assert.doesNotMatch(citizenReports, /menunggu persetujuan moderator|verifikasi admin/)
})
