import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Marker, Popup, useMap, useMapEvents } from 'react-leaflet'
import L from 'leaflet'
import { getCitizenReports } from '../services/reportsApi'
import { clusterMapPoints } from '../utils/mapPointClustering'
import { ReportClusterPopup } from './CitizenReportMapPopup'
import { getExampleReports } from '../data/exampleReports'

const PUBLIC_RETENTION_MS = 7 * 24 * 60 * 60 * 1000

function validateReport(report) {
  if (
    !report
    || typeof report.id !== 'string'
    || !report.id
    || !Number.isFinite(report.latitude)
    || !Number.isFinite(report.longitude)
    || !Number.isFinite(Date.parse(report.createdAt))
    || !['flood', 'landslide'].includes(report.hazardType)
  ) {
    throw new Error('Respons laporan publik tidak memiliki data pin yang valid.')
  }
}

function isWithinPublicRetention(report, now = Date.now()) {
  validateReport(report)
  return now - Date.parse(report.createdAt) <= PUBLIC_RETENTION_MS
}

function mergeRecentReports(...reportLists) {
  const now = Date.now()
  const reportsById = new Map()
  for (const reports of reportLists) {
    for (const report of reports) {
      if (isWithinPublicRetention(report, now)) reportsById.set(report.id, report)
    }
  }
  return Array.from(reportsById.values())
    .sort((left, right) => Date.parse(right.createdAt) - Date.parse(left.createdAt))
}

const HAZARD_STYLE = {
  flood: { color: '#0369a1', label: 'Banjir' },
  landslide: { color: '#c2410c', label: 'Longsor' },
}

function hazardGlyph(hazardType) {
  return hazardType === 'flood'
    ? '<svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true"><path d="M2 9c2.5-2.2 5-2.2 7.5 0s5 2.2 7.5 0 3.8-1.9 5-.8M2 15c2.5-2.2 5-2.2 7.5 0s5 2.2 7.5 0 3.8-1.9 5-.8" fill="none" stroke="white" stroke-width="2.4" stroke-linecap="round"/></svg>'
    : '<svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true"><path d="M3 19 10 7l3.5 5L16 9l5 10Z" fill="white"/></svg>'
}

function safePhotoUrl(value) {
  if (typeof value !== 'string') return ''
  if (value.startsWith('/hero/')) return value
  try {
    const url = new URL(value)
    return ['http:', 'https:'].includes(url.protocol) ? url.href : ''
  } catch {
    return ''
  }
}

function escapeAttribute(value) {
  return value.replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;')
}

function createReportIcon(group) {
  const reports = group.points
  const report = reports.find((item) => safePhotoUrl(item.photoUrl)) || reports[0]
  const style = HAZARD_STYLE[report.hazardType]
  const photoUrl = safePhotoUrl(report.photoUrl)
  const bubbleContent = photoUrl
    ? `<img class="ss-report-bubble-photo" src="${escapeAttribute(photoUrl)}" alt="" loading="lazy" onerror="this.remove()" />`
      + `<span class="ss-report-bubble-fallback" style="background:${style.color}">${hazardGlyph(report.hazardType)}<small>${style.label}</small></span>`
    : `<span class="ss-report-bubble-fallback ss-report-bubble-fallback-visible" style="background:${style.color}">${hazardGlyph(report.hazardType)}<small>${style.label}</small></span>`
  const clusterBadge = reports.length > 1
    ? `<span class="ss-report-bubble-count">+${reports.length - 1}</span>`
    : ''
  const pinContent = reports.length > 1
    ? `<span class="ss-report-pin-count">${reports.length}</span>`
    : hazardGlyph(report.hazardType)

  return L.divIcon({
    className: 'citizen-report-map-marker',
    html: `
      <span class="ss-report-marker">
        <span class="ss-report-bubble" style="border-color:${style.color}">
          ${bubbleContent}
          ${clusterBadge}
          <span class="ss-report-bubble-tail" style="border-top-color:${style.color}"></span>
        </span>
        <span class="ss-report-pin" style="background:${style.color}">
          <span class="ss-report-pin-head">${pinContent}</span>
        </span>
      </span>`,
    iconSize: [64, 88],
    iconAnchor: [32, 88],
    popupAnchor: [0, -84],
  })
}

export default function CitizenReportMapLayer({
  visible,
  refreshToken = 0,
  submittedReports = [],
  onLoadError = () => {},
}) {
  const map = useMap()
  const [zoom, setZoom] = useState(map.getZoom())
  const [reports, setReports] = useState([])
  const requestId = useRef(0)

  useMapEvents({
    zoomend() {
      setZoom(map.getZoom())
    },
  })

  const refreshReports = useCallback(async () => {
    const currentRequestId = ++requestId.current
    try {
      const rows = await getCitizenReports()
      if (!Array.isArray(rows)) {
        throw new Error('Respons daftar laporan publik tidak valid.')
      }
      for (const report of rows) validateReport(report)
      if (currentRequestId !== requestId.current) return
      setReports(rows)
      onLoadError('')
    } catch (error) {
      if (currentRequestId !== requestId.current) return
      const message = error instanceof Error ? error.message : 'Kesalahan yang tidak diketahui.'
      onLoadError(`Laporan peta warga gagal dimuat: ${message}`)
    }
  }, [onLoadError])

  useEffect(() => {
    if (!visible) return undefined

    const initialTimeoutId = window.setTimeout(refreshReports, 0)
    const intervalId = window.setInterval(refreshReports, 60_000)
    return () => {
      window.clearTimeout(initialTimeoutId)
      window.clearInterval(intervalId)
      requestId.current += 1
    }
  }, [refreshReports, refreshToken, visible])

  const visibleReports = useMemo(
    () => mergeRecentReports(submittedReports, reports, getExampleReports()),
    [reports, submittedReports],
  )
  const groups = useMemo(
    () => clusterMapPoints(visibleReports, zoom),
    [visibleReports, zoom],
  )

  if (!visible) return null

  return groups.map((group) => (
    <Marker
      key={group.id}
      position={[group.latitude, group.longitude]}
      icon={createReportIcon(group)}
      alt={group.points.every((report) => report.isExample)
        ? `${group.points.length} contoh laporan. Aktifkan untuk melihat detail.`
        : `${group.points.length} laporan warga, belum terverifikasi resmi. Aktifkan untuk melihat detail.`}
      keyboard
      title={group.points.every((report) => report.isExample)
        ? `${group.points.length} contoh laporan ${group.points[0].hazardType === 'flood' ? 'banjir' : 'longsor'}. Klik untuk detail.`
        : `${group.points.length} laporan warga ${group.points[0].hazardType === 'flood' ? 'banjir' : 'longsor'}, belum terverifikasi resmi. Klik untuk detail.`}
    >
      <Popup>
        <ReportClusterPopup group={group} />
      </Popup>
    </Marker>
  ))
}
