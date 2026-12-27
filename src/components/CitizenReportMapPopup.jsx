import { useState } from 'react'
import { formatReportTime } from '../utils/reportTime'

export function ReportDetails({ report, onBack }) {
  const [photoFailed, setPhotoFailed] = useState(false)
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
      {report.photoUrl && !photoFailed && (
        <img
          src={report.photoUrl}
          alt={report.isExample ? 'Foto arsip BNPB pada contoh laporan' : `Foto laporan ${report.hazardType === 'flood' ? 'banjir' : 'longsor'} dari warga`}
          className="h-36 w-full ss-panel object-cover"
          loading="lazy"
          onError={() => setPhotoFailed(true)}
        />
      )}
      <h3 className="text-sm font-bold text-slate-900">
        {report.isExample && 'CONTOH · '}
        {report.hazardType === 'flood' ? 'Banjir' : 'Longsor'} · {report.regionName || report.regionCode}
      </h3>
      {locality && <p>{locality}</p>}
      <p className="font-semibold text-amber-800">
        {isExactLocation
          ? 'Pin publik dibulatkan dua desimal (perkiraan sekitar 1 km).'
          : 'Titik wilayah perkiraan; koordinat publik dibulatkan dua desimal.'}
      </p>
      {!report.isExample && (
        <p>
          Kejadian {formatReportTime(report.occurredAt)} · dilaporkan {formatReportTime(report.createdAt)}
        </p>
      )}
      <p className="whitespace-pre-wrap break-words">{report.description}</p>
      {report.photoUrl && (
        <a
          href={report.photoUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex min-h-9 items-center font-semibold text-blue-800 underline"
        >
          Buka foto {report.isExample ? 'arsip' : 'laporan'}
        </a>
      )}
      {!report.photoUrl && report.photoAvailable && (
        <p className="text-slate-600">Foto tersedia; tautan foto sedang dimuat.</p>
      )}
      {report.isExample ? (
        <p className="ss-tag bg-sky-50 p-2 font-semibold text-sky-900">
          Contoh tampilan dari kejadian bencana Sumatera Utara, bukan laporan warga nyata.
          {report.photoCaption ? ` ${report.photoCaption}` : ''}
        </p>
      ) : (
        <p className="ss-tag bg-amber-50 p-2 font-semibold text-amber-900">
          Laporan warga, belum terverifikasi resmi.
        </p>
      )}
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
      <h3 className="font-bold text-slate-900">{group.points.length} laporan berdekatan</h3>
      <p className="text-amber-800">Laporan warga belum terverifikasi resmi; yang berlabel CONTOH bukan laporan nyata.</p>
      <ul className="space-y-1">
        {group.points.map((report) => (
          <li key={report.id}>
            <button
              type="button"
              onClick={() => setSelectedReportId(report.id)}
              className="flex min-h-11 w-full items-center gap-2 ss-btn border border-slate-200 px-2 py-1 text-left font-semibold text-slate-800 hover:bg-slate-50"
            >
              {report.photoUrl ? (
                <img
                  src={report.photoUrl}
                  alt=""
                  className="h-10 w-12 shrink-0 ss-panel object-cover"
                  loading="lazy"
                  onError={(event) => { event.currentTarget.style.display = 'none' }}
                />
              ) : (
                <span
                  aria-hidden="true"
                  className="flex h-10 w-12 shrink-0 items-center justify-center ss-panel text-[10px] font-bold uppercase text-white"
                  style={{ background: report.hazardType === 'flood' ? '#0369a1' : '#c2410c' }}
                >
                  {report.hazardType === 'flood' ? 'Banjir' : 'Longsor'}
                </span>
              )}
              <span>
                {report.isExample && 'CONTOH · '}
                {report.hazardType === 'flood' ? 'Banjir' : 'Longsor'} · {report.regionName || report.regionCode}
                <span className="block font-normal text-slate-600">
                  {report.isExample ? 'Contoh tampilan' : formatReportTime(report.createdAt)}
                </span>
              </span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  )
}
