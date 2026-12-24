import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Marker, Popup, useMap, useMapEvents } from 'react-leaflet'
import L from 'leaflet'
import { getCitizenReports } from '../services/reportsApi'
import { clusterMapPoints } from '../utils/mapPointClustering'
import { ReportClusterPopup } from './CitizenReportMapPopup'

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

function createReportIcon(count) {
  const content = count > 1
    ? `<span style="display:flex;width:34px;height:34px;align-items:center;justify-content:center;border:3px solid white;border-radius:50%;background:#c2410c;color:white;font:bold 12px sans-serif;box-shadow:0 1px 5px #0f172a">${count}</span>`
    : '<span style="display:block;width:26px;height:26px;margin:4px;border:3px solid white;border-radius:50%;background:#c2410c;box-shadow:0 1px 5px #0f172a"></span>'

  return L.divIcon({
    className: 'citizen-report-map-marker',
    html: content,
    iconSize: [34, 34],
    iconAnchor: [17, 17],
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
    () => mergeRecentReports(submittedReports, reports),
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
      icon={createReportIcon(group.points.length)}
      title={`${group.points.length} pin laporan warga, belum terverifikasi resmi`}
    >
      <Popup>
        <ReportClusterPopup group={group} />
      </Popup>
    </Marker>
  ))
}
