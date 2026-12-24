import { useState } from 'react'
import { formatReportTime } from '../utils/reportTime'

export function ReportDetails({ report, onBack }) {
  const isExactLocation = report.locationPrecision === 'exact'
  const locality = [report.districtName, report.villageName].filter(Boolean).join(' · ')

  return (
    <div className="max-h-[18rem] min-w-[13rem] max-w-[17rem] space-y-2 overflow-y-auto text-xs text-slate-800">
      {onBack && (
        <button
          type="button"
          onClick={onBack}
          className="min-h-9 font-semibold text-blue-800 underline"
        >
          Kembali ke daftar pin
        </button>
      )}
      <h3 className="text-sm font-bold text-slate-900">
        {report.hazardType === 'flood' ? 'Banjir' : 'Longsor'} · {report.regionName || report.regionCode}
      </h3>
      {locality && <p>{locality}</p>}
      <p className="font-semibold text-amber-800">
        {isExactLocation
          ? 'Pin publik dibulatkan dua desimal (perkiraan sekitar 1 km).'
          : 'Titik wilayah perkiraan; koordinat publik dibulatkan dua desimal.'}
      </p>
      <p>
        Kejadian {formatReportTime(report.occurredAt)} · dilaporkan {formatReportTime(report.createdAt)}
      </p>
      <p className="whitespace-pre-wrap break-words">{report.description}</p>
      {report.photoUrl && (
        <a
          href={report.photoUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex min-h-9 items-center font-semibold text-blue-800 underline"
        >
          Buka foto laporan
        </a>
      )}
      {!report.photoUrl && report.photoAvailable && (
        <p className="text-slate-600">Foto tersedia; tautan foto sedang dimuat.</p>
      )}
      <p className="rounded bg-amber-50 p-2 font-semibold text-amber-900">
        Laporan warga, belum terverifikasi resmi.
      </p>
    </div>
  )
}

export function ReportClusterPopup({ group }) {
  const [selectedReportId, setSelectedReportId] = useState(null)
  const selectedReport = group.points.find((report) => report.id === selectedReportId)

  if (selectedReport) {
    return (
      <ReportDetails
        report={selectedReport}
        onBack={() => setSelectedReportId(null)}
      />
    )
  }

  if (group.points.length === 1) {
    return <ReportDetails report={group.points[0]} />
  }

  return (
    <div className="max-h-[18rem] min-w-[13rem] max-w-[17rem] space-y-2 overflow-y-auto text-xs">
      <h3 className="font-bold text-slate-900">{group.points.length} laporan warga berdekatan</h3>
      <p className="text-amber-800">Semua laporan belum terverifikasi resmi.</p>
      <ul className="space-y-1">
        {group.points.map((report) => (
          <li key={report.id}>
            <button
              type="button"
              onClick={() => setSelectedReportId(report.id)}
              className="min-h-11 w-full rounded border border-slate-200 px-2 py-1 text-left font-semibold text-slate-800 hover:bg-slate-50"
            >
              {report.hazardType === 'flood' ? 'Banjir' : 'Longsor'} · {report.regionName || report.regionCode}
              <span className="block font-normal text-slate-600">
                {formatReportTime(report.createdAt)}
              </span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  )
}
