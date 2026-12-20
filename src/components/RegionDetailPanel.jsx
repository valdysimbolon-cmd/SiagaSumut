import { useEffect } from 'react'
import { X, CloudRain, Waves, Mountain, AlertTriangle, CheckCircle2, ArrowRight } from 'lucide-react'
import { Link } from 'react-router-dom'
import { getRiskMeta } from '../utils/riskHelpers'

function formatForecastDate(value) {
  if (!value) return null
  return new Intl.DateTimeFormat('id-ID', {
    dateStyle: 'long',
    timeZone: 'Asia/Jakarta',
  }).format(new Date(`${value}T00:00:00+07:00`))
}

function formatGeneratedAt(value) {
  if (!value) return null
  return new Intl.DateTimeFormat('id-ID', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'Asia/Jakarta',
  }).format(new Date(value))
}

export default function RegionDetailPanel({ regionData, dayLabel, hazardType, trendData = [], onClose }) {
  useEffect(() => {
    if (!regionData) return undefined
    const handleEscape = (event) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', handleEscape)
    return () => window.removeEventListener('keydown', handleEscape)
  }, [regionData, onClose])

  if (!regionData) return null

  const activeScore =
    hazardType === 'flood'
      ? regionData.floodScore
      : hazardType === 'landslide'
        ? regionData.landslideScore
        : regionData.overallScore

  const meta = getRiskMeta(activeScore)
  const isSimulation = regionData.dataStatus === 'simulation'
  const statusLabel = isSimulation
    ? 'Simulasi'
    : regionData.dataStatus === 'fallback'
      ? 'Fallback tersimpan'
      : 'Live · formula-v1'
  const displayedRainfall = regionData.rainfallMm ?? regionData.rainfall
  const forecastDateLabel = formatForecastDate(regionData.forecastDate)
  const generatedAtLabel = formatGeneratedAt(regionData.generatedAt)

  return (
    <aside
      aria-label={`Rincian risiko ${regionData.name}`}
      className="fixed md:absolute bottom-0 md:bottom-auto md:top-4 right-0 md:right-4 z-[1100] w-full md:w-96 max-h-[75vh] md:max-h-[calc(100%-2rem)] bg-white rounded-t-2xl md:rounded-2xl shadow-2xl border border-slate-200 flex flex-col overflow-hidden"
    >
      {/* Garis pegangan untuk tampilan HP */}
      <div className="w-12 h-1.5 bg-slate-300 rounded-full mx-auto mt-2.5 md:hidden" />

      {/* Header Panel */}
      <div className="p-4 border-b border-slate-100 flex items-start justify-between gap-3">
        <div>
          <span className={`text-xs font-medium ${isSimulation ? 'text-amber-700' : 'text-blue-700'}`}>
            {statusLabel} · {dayLabel}{forecastDateLabel ? `, ${forecastDateLabel}` : ''}
          </span>
          <h2 className="text-lg font-bold text-slate-900 leading-snug">{regionData.name}</h2>
        </div>
        <button
          onClick={onClose}
          className="min-w-11 min-h-11 flex items-center justify-center rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-500"
          aria-label="Tutup panel"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Konten Scrollable */}
      <div className="p-4 overflow-y-auto space-y-4">
        {/* Status Utama */}
        <div className="flex items-center justify-between bg-slate-50 p-3.5 rounded-xl border border-slate-200">
          <div>
            <p className="text-xs text-slate-500 mb-1">Tingkat Risiko</p>
            <span className={`inline-block px-3 py-1 rounded-full text-sm font-bold border ${meta.badgeClass}`}>
              {meta.level} ({activeScore}/100)
            </span>
          </div>
          <div className="text-right">
            <p className="text-xs text-slate-500 mb-1 flex items-center justify-end gap-1">
              <CloudRain className="w-3.5 h-3.5 text-blue-500" /> Hujan
            </p>
            <p className="text-base font-bold text-slate-800">
              {displayedRainfall == null ? '—' : `${displayedRainfall} mm`}
            </p>
          </div>
        </div>

        <p className="text-xs text-amber-900 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
          {isSimulation
            ? 'Angka ini hanya data contoh untuk demonstrasi, bukan prakiraan cuaca atau peringatan resmi.'
            : 'Ini indeks formula berbasis prakiraan, bukan probabilitas terkalibrasi atau peringatan resmi.'}
        </p>

        {!isSimulation && (
          <div className="grid grid-cols-2 gap-2 text-xs">
            <div className="rounded-lg bg-blue-50 p-2.5">
              <p className="text-slate-500">Akumulasi 3 hari</p>
              <p className="font-bold text-slate-800">{regionData.rainfall3dMm ?? '—'} mm</p>
            </div>
            <div className="rounded-lg bg-blue-50 p-2.5">
              <p className="text-slate-500">Akumulasi 7 hari</p>
              <p className="font-bold text-slate-800">{regionData.rainfall7dMm ?? '—'} mm</p>
            </div>
          </div>
        )}

        {/* Rincian Banjir vs Longsor */}
        <div className="space-y-2.5">
          <div>
            <div className="flex justify-between text-xs font-medium text-slate-700 mb-1">
              <span className="flex items-center gap-1.5">
                <Waves className="w-3.5 h-3.5 text-blue-600" /> Risiko Banjir
              </span>
              <span>{regionData.floodScore}/100</span>
            </div>
            <div className="w-full h-2 bg-slate-200 rounded-full overflow-hidden">
              <div
                className="h-full rounded-full transition-all duration-300"
                style={{
                  width: `${regionData.floodScore}%`,
                  backgroundColor: getRiskMeta(regionData.floodScore).color,
                }}
              />
            </div>
          </div>

          {trendData.length > 0 && (
            <div className="rounded-xl border border-slate-200 p-3">
              <h3 className="text-xs font-bold text-slate-800 mb-2">Tren indeks 3 hari</h3>
              <div className="space-y-2">
                {trendData.map(({ id, label, date, risk }) => (
                  <div key={id} className="grid grid-cols-[76px_1fr_1fr] items-center gap-2 text-[11px]">
                    <span className="text-slate-600">{label} {formatForecastDate(date)}</span>
                    <span className="text-blue-700">Banjir {risk.floodScore}</span>
                    <span className="text-amber-700">Longsor {risk.landslideScore}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div>
            <div className="flex justify-between text-xs font-medium text-slate-700 mb-1">
              <span className="flex items-center gap-1.5">
                <Mountain className="w-3.5 h-3.5 text-amber-700" /> Risiko Longsor
              </span>
              <span>{regionData.landslideScore}/100</span>
            </div>
            <div className="w-full h-2 bg-slate-200 rounded-full overflow-hidden">
              <div
                className="h-full rounded-full transition-all duration-300"
                style={{
                  width: `${regionData.landslideScore}%`,
                  backgroundColor: getRiskMeta(regionData.landslideScore).color,
                }}
              />
            </div>
          </div>
        </div>

        <div className="text-[11px] text-slate-500 border-t border-slate-100 pt-2">
          <p>Sumber hujan: {regionData.weatherSource || 'Simulasi lokal'}</p>
          <p>Diperbarui: {generatedAtLabel ? `${generatedAtLabel} WIB` : 'waktu tidak tersedia'}</p>
          {regionData.modelVersion && <p>Model skor: {regionData.modelVersion}</p>}
        </div>

        <section aria-labelledby="main-factors-title">
          <h3 id="main-factors-title" className="text-xs font-bold text-slate-800 uppercase tracking-wide mb-2">
            Faktor Pendorong Utama
          </h3>
          {regionData.mainFactors?.length ? (
            <ol className="list-decimal list-inside space-y-1 text-sm text-slate-700">
              {regionData.mainFactors.slice(0, 3).map((factor) => <li key={factor}>{factor}</li>)}
            </ol>
          ) : (
            <p className="text-sm text-slate-600">
              Rincian faktor tidak tersedia pada data simulasi ini.
            </p>
          )}
        </section>

        {/* Penjelasan "Kenapa risikonya segini?" */}
        <div className="bg-amber-50/70 border border-amber-200/80 rounded-xl p-3.5">
          <h3 className="text-xs font-bold text-amber-900 uppercase tracking-wide flex items-center gap-1.5 mb-1.5">
            <AlertTriangle className="w-4 h-4 text-amber-600" />
            Kenapa Risikonya Segini?
          </h3>
          <p className="text-sm text-slate-700 leading-relaxed">{regionData.explanation}</p>
          {regionData.explanationSource && !isSimulation && (
            <p className="text-[11px] text-amber-800 mt-2">
              Sumber penjelasan: {regionData.explanationSource === 'template'
                ? 'template'
                : regionData.explanationSource === 'groq-llm'
                  ? 'LLM Groq tervalidasi'
                  : regionData.explanationSource === 'gemini-llm'
                    ? 'LLM Gemini tervalidasi'
                    : regionData.explanationSource}
            </p>
          )}
        </div>

        {/* Saran Tindakan */}
        <div>
          <h3 className="text-xs font-bold text-slate-800 uppercase tracking-wide mb-2">
            Saran Tindakan
          </h3>
          <ul className="space-y-2">
            {regionData.actions.map((action, idx) => (
              <li key={idx} className="flex items-start gap-2 text-sm text-slate-700">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                <span>{action}</span>
              </li>
            ))}
          </ul>
        </div>

        <p className="text-xs text-slate-600">
          Riwayat kejadian wilayah belum tersedia pada panel ini.
        </p>

        {/* Link ke Panduan */}
        <Link
          to="/panduan"
          className="flex items-center justify-center gap-2 w-full min-h-11 py-2.5 px-4 bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold rounded-xl transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-500"
        >
          <span>Lihat Panduan Mitigasi Lengkap</span>
          <ArrowRight className="w-4 h-4" />
        </Link>
        <div className="flex items-center justify-center gap-4 text-xs font-semibold">
          <a
            href="https://www.bmkg.go.id/"
            target="_blank"
            rel="noreferrer"
            className="min-h-11 flex items-center text-blue-800 underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-orange-500"
          >
            Informasi resmi BMKG
          </a>
          <a
            href="https://bpbd.sumutprov.go.id/"
            target="_blank"
            rel="noreferrer"
            className="min-h-11 flex items-center text-blue-800 underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-orange-500"
          >
            BPBD Sumut
          </a>
        </div>
      </div>
    </aside>
  )
}