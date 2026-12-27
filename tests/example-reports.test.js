import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { getExampleReports } from '../src/data/exampleReports.js'
import { REGIONS_BY_CODE } from '../src/data/regions.js'

const citizenReports = await readFile(
  new URL('../src/components/CitizenReports.jsx', import.meta.url),
  'utf8',
)
const reportMapPopup = await readFile(
  new URL('../src/components/CitizenReportMapPopup.jsx', import.meta.url),
  'utf8',
)

test('example reports are labelled examples of Sumut disasters, not real reports', () => {
  const reports = getExampleReports(Date.parse('2026-12-27T06:00:00Z'))
  assert.equal(reports.length, 6)
  for (const report of reports) {
    assert.equal(report.isExample, true)
    assert.ok(REGIONS_BY_CODE.has(report.regionCode), report.regionCode)
    assert.equal(report.regionName, REGIONS_BY_CODE.get(report.regionCode).name)
    assert.match(report.description, /Lokasi\/patokan: .+\nKeterangan: .{40,}/s)
    assert.doesNotMatch(report.description, /a{8,}/)
    if (report.photoUrl) {
      assert.match(report.photoUrl, /^\/hero\/.+\.jpg$/)
      assert.match(report.photoCaption, /arsip BNPB/)
    }
  }
  const places = reports.map((report) => report.regionName)
  for (const expected of [
    'Kota Medan',
    'Kota Padangsidimpuan',
    'Kab. Tapanuli Selatan',
    'Kab. Tapanuli Utara',
    'Kab. Karo',
  ]) {
    assert.ok(places.includes(expected), expected)
  }
})

test('report cards and map popup label examples instead of unverified claims', () => {
  assert.match(citizenReports, /withExampleReports/)
  assert.match(citizenReports, /Contoh tampilan, bukan laporan warga nyata/)
  assert.match(citizenReports, /laporan warga aktif/)
  assert.match(reportMapPopup, /CONTOH ·/)
  assert.match(reportMapPopup, /bukan laporan warga nyata/)
})
