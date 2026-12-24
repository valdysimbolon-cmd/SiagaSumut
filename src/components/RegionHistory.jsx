import { useEffect, useMemo, useState } from 'react'
import { getRegionHistory } from '../services/riskApi'

const hazardLabels = {
  flood: 'Banjir',
  landslide: 'Tanah longsor',
}

function formatCount(value) {
  return new Intl.NumberFormat('id-ID', { maximumFractionDigits: 2 }).format(value)
}

function formatSourceDate(value) {
  return new Intl.DateTimeFormat('id-ID', {
    dateStyle: 'medium',
    timeZone: 'UTC',
  }).format(new Date(`${value}T00:00:00Z`))
}

export default function RegionHistory({ regionCode }) {
  if (!regionCode) return null
  return <RegionHistoryForRegion key={regionCode} regionCode={regionCode} />
}

function RegionHistoryForRegion({ regionCode }) {
  const [history, setHistory] = useState(null)
  const [error, setError] = useState(null)
  const [isLoading, setIsLoading] = useState(true)
  const [hazardFilter, setHazardFilter] = useState('all')
  const [yearFilter, setYearFilter] = useState('all')

  useEffect(() => {
    const controller = new AbortController()
    getRegionHistory(regionCode, { signal: controller.signal })
      .then((result) => {
        setHistory(result)
        setIsLoading(false)
      })
      .catch((requestError) => {
        if (requestError.name !== 'AbortError') {
          setError(requestError)
          setIsLoading(false)
        }
      })

    return () => controller.abort()
  }, [regionCode])

  const years = useMemo(
    () => [...new Set((history?.events || []).map((event) => event.year))].sort((a, b) => b - a),
    [history],
  )
  const filteredEvents = useMemo(
    () => (history?.events || []).filter((event) => (
      (hazardFilter === 'all' || event.hazardType === hazardFilter)
      && (yearFilter === 'all' || String(event.year) === yearFilter)
    )),
    [history, hazardFilter, yearFilter],
  )
  const hazardSummary = useMemo(() => (history?.events || []).reduce((summary, event) => {
    summary[event.hazardType].recordCount += 1
    summary[event.hazardType].reportedCount += event.reportedEventCount
    return summary
  }, {
    flood: { recordCount: 0, reportedCount: 0 },
    landslide: { recordCount: 0, reportedCount: 0 },
  }), [history])
  const filteredReportedCount = filteredEvents.reduce(
    (total, event) => total + event.reportedEventCount,
    0,
  )

  return (
    <section aria-labelledby="dibi-history-title" className="space-y-3 rounded-3xl border border-[#DCE5DE] bg-white p-4">
      <div>
        <h3 id="dibi-history-title" className="text-sm font-bold text-[#063B2A]">
          Riwayat DIBI wilayah
        </h3>
        <p className="mt-1 text-xs text-[#4A5D54]">
          Tanggal dan waktu mengikuti teks sumber DIBI; zona waktunya tidak dinyatakan.
        </p>
      </div>

      {isLoading && <p role="status" className="text-sm text-[#4A5D54]">Memuat riwayat DIBI…</p>}
      {error && (
        <p role="alert" className="text-sm text-red-800">
          Riwayat DIBI tidak dapat dimuat. Skor dan rincian risiko tetap tersedia.
        </p>
      )}

      {history && (
        <>
          <div className="grid grid-cols-2 gap-2">
            {['flood', 'landslide'].map((hazard) => (
              <div key={hazard} className="rounded-2xl bg-[#EFFAF2] p-3 text-xs">
                <p className="font-semibold text-[#1F4F3D]">{hazardLabels[hazard]}</p>
                <p className="text-[#4A5D54]">
                  {hazardSummary[hazard].recordCount} record ·{' '}
                  {formatCount(hazardSummary[hazard].reportedCount)} kejadian dilaporkan
                </p>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-2 gap-2 text-xs">
            <label className="space-y-1">
              <span className="block font-medium text-[#1F4F3D]">Jenis kejadian</span>
              <select
                value={hazardFilter}
                onChange={(event) => setHazardFilter(event.target.value)}
                className="min-h-11 w-full rounded-full border border-[#DCE5DE] bg-white px-3 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#0A4D33]"
              >
                <option value="all">Semua jenis</option>
                <option value="flood">Banjir</option>
                <option value="landslide">Tanah longsor</option>
              </select>
            </label>
            <label className="space-y-1">
              <span className="block font-medium text-[#1F4F3D]">Tahun</span>
              <select
                value={yearFilter}
                onChange={(event) => setYearFilter(event.target.value)}
                className="min-h-11 w-full rounded-full border border-[#DCE5DE] bg-white px-3 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#0A4D33]"
              >
                <option value="all">Semua tahun</option>
                {years.map((year) => <option key={year} value={year}>{year}</option>)}
              </select>
            </label>
          </div>

          <p aria-live="polite" className="text-xs text-[#1F4F3D]">
            {filteredEvents.length} record DIBI · jumlah kejadian dilaporkan{' '}
            {formatCount(filteredReportedCount)}
          </p>

          {filteredEvents.length ? (
            <ul className="max-h-52 space-y-2 overflow-y-auto pr-1">
              {filteredEvents.map((event) => (
                <li key={event.id} className="flex items-start justify-between gap-3 border-t border-[#DCE5DE] pt-2 text-xs">
                  <span className="text-[#1F4F3D]">
                    {formatSourceDate(event.date)} · {event.sourceDateTime.slice(11)} · {hazardLabels[event.hazardType]}
                  </span>
                  <span className="shrink-0 font-medium text-[#1F4F3D]">
                    {formatCount(event.reportedEventCount)} kejadian
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-xs text-slate-600">
              Tidak ada record yang cocok pada ekspor DIBI untuk filter ini; ini bukan bukti kejadian tidak terjadi.
            </p>
          )}

          <div className="space-y-1 border-t border-[#DCE5DE] pt-2 text-[11px] text-[#4A5D54]">
            <p>
              Sumber:{' '}
              <a href={history.sourceUrl} target="_blank" rel="noreferrer" className="font-medium text-[#0A4D33] underline">
                {history.source}
              </a>
            </p>
            <p>
              {history.attribution} ·{' '}
              <a href={history.licenseUrl} target="_blank" rel="noreferrer" className="text-[#0A4D33] underline">
                {history.licenseName}
              </a>
            </p>
            <ul className="list-disc space-y-1 pl-4">
              {history.limitations.map((limitation) => <li key={limitation}>{limitation}</li>)}
            </ul>
          </div>
        </>
      )}
    </section>
  )
}
