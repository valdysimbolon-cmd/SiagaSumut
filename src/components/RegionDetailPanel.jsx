
import { useCallback, useEffect, useState } from 'react'
import { X, CloudRain, Waves, Mountain, AlertTriangle, CheckCircle2, ArrowRight, Radio } from 'lucide-react'
import { Link } from 'react-router-dom'
import { getRiskMeta } from '../utils/riskHelpers'
import RegionHistory from './RegionHistory'
import RegionUserTools from './RegionUserTools'
import PushNotificationSettings from './PushNotificationSettings'
import { buildRiskShare } from '../utils/riskSharing'
import CitizenReports from './CitizenReports'
import OfficialDataStatus from './OfficialDataStatus'
import { getAnnualMlComparison } from '../services/riskApi'

const showDibiHistory = import.meta.env?.VITE_ENABLE_DIBI_HISTORY !== 'false'
const showLiveConditions = import.meta.env?.VITE_ENABLE_LIVE_CONDITIONS !== 'false'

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

export default function RegionDetailPanel({
  regionData,
  dayLabel,
  hazardType,
  trendData = [],
  isFavorite = false,
  onToggleFavorite = () => {},
  isUsingCachedData = false,
  cacheSavedAtLabel,
  isRefreshingRisk = false,
  onRetryRisk = () => {},
  onViewAdministrativeDetail,
  onReportSubmitted = () => {},
  cameras = [],
  cameraPortal = null,
  onFocusCamera = () => {},
  onClose,
}) {
  const [showLiveFallback, setShowLiveFallback] = useState(false)
  const [mlComparisonState, setMlComparisonState] = useState(null)
  const [reportFormOpen, setReportFormOpen] = useState(false)
  const closeReportForm = useCallback(() => setReportFormOpen(false), [])
  const handleReportSubmitted = useCallback((report) => {
    setReportFormOpen(false)
    onReportSubmitted(report)
  }, [onReportSubmitted])
  const comparisonRegionCode = regionData?.code || regionData?.regionCode
  const mlComparisonKey = `${comparisonRegionCode}:${hazardType}`

  useEffect(() => {
    if (!regionData) return undefined
    const handleEscape = (event) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', handleEscape)
    return () => window.removeEventListener('keydown', handleEscape)
  }, [regionData, onClose])

  useEffect(() => {
    if (!comparisonRegionCode) return undefined
    const controller = new AbortController()
    getAnnualMlComparison(comparisonRegionCode, {
      hazard: hazardType === 'all' ? undefined : hazardType,
      signal: controller.signal,
    })
      .then((records) => setMlComparisonState({
        key: mlComparisonKey,
        records,
        error: false,
      }))
      .catch((error) => {
        if (error.name !== 'AbortError') {
          setMlComparisonState({ key: mlComparisonKey, records: null, error: true })
        }
      })
    return () => controller.abort()
  }, [comparisonRegionCode, hazardType, mlComparisonKey])

  if (!regionData) return null

  const activeMlComparison = mlComparisonState?.key === mlComparisonKey
    ? mlComparisonState.records
    : null
  const mlComparisonError = mlComparisonState?.key === mlComparisonKey
    && mlComparisonState.error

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

  const resolvedHazard = hazardType === 'all'
    ? (regionData.dominant === 'banjir' ? 'flood' : 'landslide')
    : hazardType

  const regionCode = regionData.code || regionData.regionCode

  const riskShare = buildRiskShare({
    origin: window.location.origin,
    regionCode,
    regionName: regionData.name,
    date: regionData.forecastDate,
    hazardType: resolvedHazard,
    urlHazardType: hazardType,
    level: meta.level,
    score: activeScore,
  })

  return (
    <aside
      aria-label={`Rincian risiko ${regionData.name}`}
      className="fixed inset-x-0 bottom-0 md:absolute md:inset-y-0 md:right-0 md:left-auto z-[1100] w-full md:w-[min(27rem,40vw)] max-h-[calc(100dvh-20rem)] md:max-h-none bg-white rounded-t-2xl md:rounded-none shadow-2xl border border-slate-200 md:border-l md:border-y-0 md:border-r-0 flex flex-col overflow-hidden"
    >
      {/* Garis pegangan untuk tampilan HP */}
      <div className="w-12 h-1.5 bg-slate-300 rounded-full mx-auto mt-2.5 md:hidden shrink-0" />

      {/* Header Panel */}
      <div className="shrink-0 bg-[#192f48] p-5 text-white border-b border-slate-200 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <span className={`text-xs font-medium ${isSimulation ? 'text-amber-700' : 'text-blue-700'}`}>
            {statusLabel} · {dayLabel}{forecastDateLabel ? `, ${forecastDateLabel}` : ''}
          </span>
          <h2 className="mt-1 text-xl font-bold text-white leading-snug">
            {regionData.name}
          </h2>
        </div>

        <button
          onClick={onClose}
          className="min-w-11 min-h-11 shrink-0 flex items-center justify-center rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-500"
          aria-label="Tutup panel"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Konten Scrollable */}
      <div className="min-h-0 flex-1 p-4 sm:p-5 overflow-y-auto overscroll-contain space-y-5 bg-slate-50/70">
        {onViewAdministrativeDetail && (
          <button
            type="button"
            onClick={onViewAdministrativeDetail}
            className="min-h-11 w-full rounded-lg border border-blue-200 bg-blue-50 px-3 text-left text-sm font-semibold text-blue-900 hover:bg-blue-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-500"
          >
            Telusuri batas kecamatan dan desa/kelurahan
          </button>
        )}

        {isUsingCachedData && (
          <div className="flex items-center justify-between gap-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2">
            <div className="text-xs text-amber-900">
              <p>Data ini tersimpan di perangkat, bukan live.</p>
              <p>{cacheSavedAtLabel ? `Disimpan ${cacheSavedAtLabel} WIB` : 'Waktu penyimpanan tidak tersedia.'}</p>
            </div>
            <button
              type="button"
              onClick={onRetryRisk}
              disabled={isRefreshingRisk}
              className="min-h-11 shrink-0 rounded-md bg-slate-900 px-2 text-[10px] font-semibold text-white disabled:opacity-60 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-500"
            >
              {isRefreshingRisk ? 'Memeriksa…' : 'Coba lagi'}
            </button>
          </div>
        )}

        {/* Status Utama */}
        <div className="flex items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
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
              <h3 className="text-xs font-bold text-slate-800 mb-2">
                Tren indeks 3 hari
              </h3>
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

        <section aria-labelledby="annual-ml-title" className="rounded-xl border border-violet-200 bg-violet-50/60 p-3">
          <h3 id="annual-ml-title" className="text-xs font-bold text-violet-950">
            Skor pembanding ML (eksperimen tahunan)
          </h3>
          {mlComparisonError && (
            <p className="mt-1 text-xs text-violet-900" role="status">
              Skor pembanding ML tidak tersedia dari API.
            </p>
          )}
          {!activeMlComparison && !mlComparisonError && (
            <p className="mt-1 text-xs text-violet-900" role="status">Memuat skor pembanding tahunan…</p>
          )}
          {activeMlComparison?.map((row) => (
            <div key={row.hazardType} className="mt-2 text-xs text-violet-950">
              {row.available ? (
                <>
                  <p>
                    Prediksi catatan DIBI tahun {row.targetCalendarYear}:
                    {' '}Logistic Regression {row.scores.logistic_regression}%,
                    {' '}Random Forest {row.scores.random_forest}%.
                  </p>
                  <p className="mt-1">
                    Pembanding tahunan, bukan risiko harian dan tidak memengaruhi skor utama formula-v1.
                  </p>
                </>
              ) : (
                <p>Skor tahunan tidak tersedia: {row.unavailableReason}</p>
              )}
            </div>
          ))}
        </section>

        <section aria-labelledby="main-factors-title">
          <h3 id="main-factors-title" className="text-xs font-bold text-slate-800 uppercase tracking-wide mb-2">
            Faktor Pendorong Utama
          </h3>

          {regionData.mainFactors?.length ? (
            <ol className="list-decimal list-inside space-y-1 text-sm text-slate-700">
              {regionData.mainFactors.slice(0, 3).map((factor) => (
                <li key={factor}>{factor}</li>
              ))}
            </ol>
          ) : (
            <p className="text-sm text-slate-600">
              Rincian faktor tidak tersedia pada data simulasi ini.
            </p>
          )}
        </section>

        {/* Penjelasan Risiko */}
        <div className="bg-amber-50/70 border border-amber-200/80 rounded-xl p-3.5">
          <h3 className="text-xs font-bold text-amber-900 uppercase tracking-wide flex items-center gap-1.5 mb-1.5">
            <AlertTriangle className="w-4 h-4 text-amber-600" />
            Kenapa Risikonya Segini?
          </h3>

          <p className="text-sm text-slate-700 leading-relaxed">
            {regionData.explanation}
          </p>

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

        <RegionUserTools
          key={`${regionData.code || regionData.regionCode}:${resolvedHazard}`}
          regionCode={regionData.code || regionData.regionCode}
          hazard={resolvedHazard}
          level={meta.level}
          shareUrl={riskShare.url}
          whatsappUrl={riskShare.whatsappUrl}
          isFavorite={isFavorite}
          onToggleFavorite={onToggleFavorite}
          isSimulation={isSimulation}
        />

        <PushNotificationSettings
          key={`notifications-${regionCode}`}
          regionCode={regionCode}
          regionName={regionData.name}
        />

        <section aria-labelledby="public-cameras-title" className="rounded-xl border border-sky-200 bg-sky-50 p-3">
          <h3 id="public-cameras-title" className="flex items-center gap-2 text-sm font-bold text-sky-950">
            <Radio className="h-4 w-4" aria-hidden="true" />
            Kamera publik
          </h3>
          {cameras.length > 0 ? (
            <ul className="mt-2 space-y-2">
              {cameras.map((camera) => (
                <li key={camera.id} className="rounded-lg bg-white p-2">
                  <button
                    type="button"
                    onClick={() => onFocusCamera(camera)}
                    className="min-h-11 w-full text-left text-sm font-semibold text-sky-900 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600"
                  >
                    {camera.name}
                  </button>
                  <p className="text-xs text-slate-600">
                    {camera.owner} · diverifikasi {camera.lastVerifiedAt}
                  </p>
                  <p className="mt-1 text-xs text-slate-600">{camera.attribution}</p>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-2 text-sm leading-relaxed text-slate-700">
              Belum ada kamera individual di {regionData.name} yang terverifikasi menampilkan siaran langsung.
            </p>
          )}
          {cameraPortal && (
            <a
              href={cameraPortal.officialUrl}
              target="_blank"
              rel="noreferrer"
              className="mt-2 inline-flex min-h-11 items-center font-semibold text-sky-800 underline underline-offset-2"
            >
              Buka portal resmi {cameraPortal.name}
            </a>
          )}
        </section>

        <button
          type="button"
          onClick={() => setReportFormOpen(true)}
          className="min-h-11 w-full rounded-lg bg-orange-700 px-3 text-sm font-bold text-white hover:bg-orange-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-500"
        >
          Laporkan kejadian di wilayah ini
        </button>

        <CitizenReports
          key={`reports-${regionCode}`}
          regionCode={regionCode}
          regionName={regionData.name}
          defaultLatitude={regionData.latitude}
          defaultLongitude={regionData.longitude}
          formOpen={reportFormOpen}
          onClose={closeReportForm}
          onSubmitted={handleReportSubmitted}
        />

        {showDibiHistory && (
          <RegionHistory regionCode={regionData.code || regionData.regionCode} />
        )}

        {showLiveConditions && (
          <section aria-labelledby="live-conditions-title" className="rounded-xl border border-slate-200 p-3">
            <button
              type="button"
              onClick={() => setShowLiveFallback((isOpen) => !isOpen)}
              aria-expanded={showLiveFallback}
              aria-controls="live-conditions-content"
              className="flex min-h-11 w-full items-center justify-between gap-2 text-left text-sm font-semibold text-slate-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-500"
            >
              <span id="live-conditions-title" className="flex items-center gap-2">
                <Radio className="h-4 w-4 text-blue-700" />
                Radar cuaca BMKG (tautan resmi)
              </span>
              <span aria-hidden="true">{showLiveFallback ? '−' : '+'}</span>
            </button>

            <div
              id="live-conditions-content"
              hidden={!showLiveFallback}
              className="mt-2 space-y-2 text-xs text-slate-700"
            >
              <p>
                Ini tautan ke peta radar cuaca resmi BMKG untuk Indonesia, bukan feed yang disematkan
                SiagaSumut. Pilih/periksa cakupan Sumatera Utara dan waktu pembaruan langsung di situs BMKG;
                aplikasi tidak mengklaim validasi radar per kabupaten/kota.
              </p>
              <p>
                Tidak ada kamera publik individual yang terverifikasi untuk ditampilkan. Jika peta BMKG
                tidak termuat, gunakan tautan sumber resmi di bawah atau coba kembali dari situs BMKG.
              </p>

              <a
                href="https://www.bmkg.go.id/cuaca/radar"
                target="_blank"
                rel="noreferrer"
                className="inline-flex min-h-11 items-center font-semibold text-blue-800 underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-orange-500"
              >
                Buka Peta Radar Cuaca BMKG (sumber resmi)
              </a>
            </div>
          </section>
        )}

        <OfficialDataStatus regionCode={regionCode} />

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
