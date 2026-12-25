import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'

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
const regionDetailPanel = await readFile(
  new URL('../src/components/RegionDetailPanel.jsx', import.meta.url),
  'utf8',
)
const homePage = await readFile(
  new URL('../src/pages/HomePage.jsx', import.meta.url),
  'utf8',
)
const reportMapPopup = await readFile(
  new URL('../src/components/CitizenReportMapPopup.jsx', import.meta.url),
  'utf8',
)
const reportMapLayer = await readFile(
  new URL('../src/components/CitizenReportMapLayer.jsx', import.meta.url),
  'utf8',
)
const indexCss = await readFile(new URL('../src/index.css', import.meta.url), 'utf8')

test('reports navigation opens a universal public page without admin login', () => {
  assert.match(app, /label: 'Laporan Warga',\s+path: '\/laporan'/)
  assert.match(reportsPage, /const \[formOpen, setFormOpen\] = useState\(false\)/)
  assert.match(reportsPage, /<CitizenReports[\s\S]*formOpen=\{formOpen\}/)
  assert.match(reportsPage, /setSuccessMessage\('Laporan berhasil dikirim dan langsung tampil di daftar\.'\)/)
  assert.match(reportsPage, /Kirim laporan/i)
  assert.match(citizenReports, /formOpen && \(/)
  assert.match(citizenReports, /role="dialog"[\s\S]*aria-modal="true"/)
  assert.match(citizenReports, /aria-label="Tutup formulir laporan"/)
  assert.match(citizenReports, /onSubmitted\(visibleCreatedReport\)/)
  assert.match(citizenReports, /Gunakan lokasi saya/)
  assert.match(citizenReports, /Pilih sendiri/)
  assert.match(citizenReports, /navigator\.geolocation\.getCurrentPosition/)
  assert.match(citizenReports, /Izin lokasi ditolak\.[\s\S]*Pilih sendiri lokasi kejadian/)
  assert.match(citizenReports, /districtOptions\.map/)
  assert.match(citizenReports, /villageOptions\.map/)
  assert.match(citizenReports, /setSelectedVillageCode\(''\)/)
  assert.match(citizenReports, /report\.districtName/)
  assert.match(citizenReports, /report\.locationPrecision === 'approximate'/)
  assert.doesNotMatch(reportsPage, /admin|moderator/i)
  assert.doesNotMatch(citizenReports, /admin|moderator/i)
  assert.doesNotMatch(reportsApi, /admin|moderator|X-Admin-Token/i)
  assert.match(reportsPage, /belum\s+terverifikasi resmi/)
  assert.match(reportsPage, /bukan peringatan BMKG/)
  assert.match(reportsPage, /selama\s+(?:tujuh|7)\s+hari/)
  assert.doesNotMatch(citizenReports, /menunggu persetujuan moderator|verifikasi admin/)
  assert.doesNotMatch(citizenReports, /disetujui|persetujuan/i)
  assert.match(citizenReports, /noValidate/)
  assert.match(citizenReports, /Keterangan kejadian wajib diisi/)
  assert.match(citizenReports, /Pilih tanggal dan waktu kejadian/)
})

test('report descriptions use escaped text content rather than raw HTML', () => {
  const userText = '<script>alert(1)</script><img src=x onerror=alert(1)>'
  const markup = renderToStaticMarkup(createElement('p', null, userText))
  assert.equal(
    markup,
    '<p>&lt;script&gt;alert(1)&lt;/script&gt;&lt;img src=x onerror=alert(1)&gt;</p>',
  )
  assert.match(citizenReports, /<p className="mt-3(?: flex-1)? whitespace-pre-wrap break-words text-sm leading-relaxed text-slate-600">\s*\{report\.description\}\s*<\/p>/)
  assert.doesNotMatch(citizenReports, /dangerouslySetInnerHTML/)
})

test('map report popup shows public location, timing, and unverified status as safe text', () => {
  const description = '<script>alert(1)</script>'
  const markup = renderToStaticMarkup(createElement('p', null, description))

  assert.match(reportMapPopup, /\{report\.hazardType === 'flood' \? 'Banjir' : 'Longsor'\}/)
  assert.match(reportMapPopup, /\{report\.regionName \|\| report\.regionCode\}/)
  assert.match(reportMapPopup, /\{locality\}/)
  assert.match(reportMapPopup, /Pin publik dibulatkan dua desimal/)
  assert.match(reportMapPopup, /dilaporkan \{formatReportTime\(report\.createdAt\)\}/)
  assert.match(reportMapPopup, /Laporan warga, belum terverifikasi resmi/)
  assert.match(reportMapPopup, /<p className="whitespace-pre-wrap break-words">\{report\.description\}<\/p>/)
  assert.doesNotMatch(reportMapPopup, /dangerouslySetInnerHTML/)
  assert.match(markup, /&lt;script&gt;alert\(1\)&lt;\/script&gt;/)
  assert.doesNotMatch(markup, /<script>/)
})

test('submitting from a region panel immediately enables the report map layer', () => {
  assert.match(regionDetailPanel, /Laporkan kejadian di wilayah ini/)
  assert.match(regionDetailPanel, /formOpen=\{reportFormOpen\}[\s\S]*onSubmitted=\{handleReportSubmitted\}/)
  assert.match(homePage, /onReportSubmitted=\{handleCitizenReportSubmitted\}/)
  assert.match(homePage, /setMapLayers\(\(current\) => \(\{ \.\.\.current, reports: true \}\)\)/)
  assert.match(homePage, /submittedReports=\{submittedReports\}/)
})


test('map report marker is a teardrop pin with a photo bubble above it', () => {
  assert.match(reportMapLayer, /ss-report-bubble/)
  assert.match(reportMapLayer, /ss-report-bubble-photo/)
  assert.match(reportMapLayer, /ss-report-bubble-tail/)
  assert.match(reportMapLayer, /ss-report-pin/)
  assert.match(reportMapLayer, /flood: \{ color: '#0369a1', label: 'Banjir' \}/)
  assert.match(reportMapLayer, /landslide: \{ color: '#c2410c', label: 'Longsor' \}/)
  assert.match(reportMapLayer, /iconAnchor: \[32, 88\]/)
  assert.match(reportMapLayer, /keyboard/)
  assert.match(reportMapLayer, /Klik untuk detail/)
  assert.match(indexCss, /\.ss-report-pin \{[\s\S]*rotate\(-45deg\)/)
  assert.match(indexCss, /border-radius: 50% 50% 50% 4px/)
  assert.match(homePage, /bubble berisi foto pelapor/)
  assert.match(homePage, /klik pin\/bubble untuk detail/)
})

test('map report detail window shows the reporter photo large', () => {
  assert.match(reportMapPopup, /Foto laporan/)
  assert.match(reportMapPopup, /className="h-36 w-full ss-panel object-cover"/)
  assert.match(reportMapPopup, /onError=\{\(\) => setPhotoFailed\(true\)\}/)
})
