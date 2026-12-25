
import { useCallback, useEffect, useState } from 'react'
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  CloudRain,
  Mountain,
  Radio,
  ShieldCheck,
  Waves,
  X,
} from 'lucide-react'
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
      className="fixed inset-x-2 bottom-2 z-[1400] flex w-auto max-h-[calc(100dvh-7rem)] flex-col overflow-hidden rounded-[28px] border border-[#DCE5DE] bg-white shadow-2xl md:absolute md:inset-y-2 md:right-2 md:left-auto md:max-h-none md:w-[min(27rem,42vw)]"
    >
      {/* Garis pegangan untuk tampilan HP */}
      <div className="mx-auto mt-2.5 h-1.5 w-12 shrink-0 rounded-full bg-[#B7F34A] md:hidden" />

      {/* Header Panel */}
      <div className="flex shrink-0 items-start justify-between gap-3 border-b border-white/15 bg-[#063B2A] p-5 text-white">
        <div className="min-w-0">
          <span className={`text-xs font-semibold ${isSimulation ? 'text-[#FDE68A]' : 'text-[#B7F34A]'}`}>
            {statusLabel} · {dayLabel}{forecastDateLabel ? `, ${forecastDateLabel}` : ''}
          </span>
          <h2 className="mt-1 text-xl font-bold text-white leading-snug">
            {regionData.name}
          </h2>
        </div>

        <button
          onClick={onClose}
          className="flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-full text-white hover:bg-white/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B7F34A]"
          aria-label="Tutup panel"
        >
          <X className="h-5 w-5" aria-hidden="true" />
        </button>
      </div>

      {/* Konten Scrollable */}
      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain bg-[#EFFAF2] p-4 sm:p-5">
        {onViewAdministrativeDetail && (
          <button
            type="button"
            onClick={onViewAdministrativeDetail}
            className="min-h-11 w-full rounded-full border border-[#DCE5DE] bg-white px-4 text-left text-sm font-semibold text-[#0A4D33] hover:bg-[#F7FFF9] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0A4D33]"
          >
            Telusuri batas kecamatan dan desa/kelurahan
          </button>
        )}

        {isUsingCachedData && (
          <div className="flex items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-3 py-2">
            <div className="text-xs text-amber-900">
              <p>Data ini tersimpan di perangkat, bukan live.</p>
              <p>{cacheSavedAtLabel ? `Disimpan ${cacheSavedAtLabel} WIB` : 'Waktu penyimpanan tidak tersedia.'}</p>
            </div>
            <button
              type="button"
              onClick={onRetryRisk}
              disabled={isRefreshingRisk}
              className="min-h-11 shrink-0 rounded-full bg-[#063B2A] px-3 text-[10px] font-semibold text-white disabled:opacity-60 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0A4D33]"
            >
              {isRefreshingRisk ? 'Memeriksa…' : 'Coba lagi'}
            </button>
          </div>
        )}

        {/* Status Utama */}
        <div className="grid grid-cols-2 gap-3">
          <div className="rounded-3xl border border-[#DCE5DE] bg-white p-4 shadow-sm">
            <span className="flex h-10 w-10 items-center justify-center rounded-full bg-[#063B2A] text-[#B7F34A]">
              <ShieldCheck className="h-5 w-5" aria-hidden="true" />
            </span>
            <p className="mt-3 text-xs font-medium text-[#4A5D54]">Tingkat risiko</p>
            <span className={`mt-1 inline-block rounded-full border px-3 py-1 text-sm font-bold ${meta.badgeClass}`}>
              {meta.level}
            </span>
            <p className="mt-2 text-lg font-bold text-[#063B2A]">{activeScore}/100</p>
          </div>

          <div className="rounded-3xl border border-[#DCE5DE] bg-white p-4 shadow-sm">
            <span className="flex h-10 w-10 items-center justify-center rounded-full bg-[#063B2A] text-[#B7F34A]">
              <CloudRain className="h-5 w-5" aria-hidden="true" />
            </span>
            <p className="mt-3 text-xs font-medium text-[#4A5D54]">Hujan pada tanggal dipilih</p>
            <p className="mt-2 text-lg font-bold text-[#063B2A]">
              {displayedRainfall == null ? '—' : `${displayedRainfall} mm`}
            </p>
          </div>
        </div>

        <p className="rounded-2xl border border-amber-200 bg-amber-50 px-3 py-3 text-xs leading-relaxed text-amber-900">
          {isSimulation
            ? 'Angka ini hanya data contoh untuk demonstrasi, bukan prakiraan cuaca atau peringatan resmi.'
            : 'Ini indeks formula berbasis prakiraan, bukan probabilitas terkalibrasi atau peringatan resmi.'}
        </p>

        {!isSimulation && (
          <div className="grid grid-cols-2 gap-3 text-xs">
            <div className="rounded-3xl border border-[#DCE5DE] bg-[#EFFAF2] p-3">
              <p className="font-medium text-[#4A5D54]">Prakiraan hujan 3 hari</p>
              <p className="mt-1 text-lg font-bold text-[#063B2A]">{regionData.rainfall3dMm ?? '—'} mm</p>
            </div>
            <div className="rounded-3xl border border-[#DCE5DE] bg-[#EFFAF2] p-3">
              <p className="font-medium text-[#4A5D54]">Hujan 7 hari terakhir</p>
              <p className="mt-1 text-lg font-bold text-[#063B2A]">{regionData.rainfall7dMm ?? '—'} mm</p>
            </div>
          </div>
        )}

        {/* Rincian Banjir vs Longsor */}
        <div className="space-y-2.5">
          <div>
            <div className="mb-1 flex justify-between text-xs font-medium text-[#1F4F3D]">
              <span className="flex items-center gap-2">
                <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#063B2A] text-[#B7F34A]">
                  <Waves className="h-4 w-4" aria-hidden="true" />
                </span>
                Risiko Banjir
              </span>
              <span className="self-center font-bold text-[#063B2A]">{regionData.floodScore}/100</span>
            </div>

            <div className="h-2 w-full overflow-hidden rounded-full bg-[#DCE5DE]">
              <div
                className="h-full rounded-full transition-all duration-300"
                style={{
                  width: `${regionData.floodScore}%`,
                  backgroundColor: '#B7F34A',
                }}
              />
            </div>
          </div>

          {trendData.length > 0 && (
            <div className="rounded-3xl border border-[#DCE5DE] bg-white p-3">
              <h3 className="mb-2 text-xs font-bold text-[#063B2A]">
                Tren indeks 3 hari
              </h3>
              <div className="space-y-2">
                {trendData.map(({ id, label, date, risk }) => (
                  <div key={id} className="grid grid-cols-1 items-center gap-1 rounded-2xl bg-[#EFFAF2] p-2 text-[11px] sm:grid-cols-[100px_1fr_1fr] sm:gap-2">
                    <span className="text-[#4A5D54]">{label} {formatForecastDate(date)}</span>
                    <span className="font-medium text-[#1F4F3D]">Banjir {risk.floodScore}/100</span>
                    <span className="font-medium text-[#1F4F3D]">Longsor {risk.landslideScore}/100</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div>
            <div className="mb-1 flex justify-between text-xs font-medium text-[#1F4F3D]">
              <span className="flex items-center gap-2">
                <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#063B2A] text-[#B7F34A]">
                  <Mountain className="h-4 w-4" aria-hidden="true" />
                </span>
                Risiko Longsor
              </span>
              <span className="self-center font-bold text-[#063B2A]">{regionData.landslideScore}/100</span>
            </div>

            <div className="h-2 w-full overflow-hidden rounded-full bg-[#DCE5DE]">
              <div
                className="h-full rounded-full transition-all duration-300"
                style={{
                  width: `${regionData.landslideScore}%`,
                  backgroundColor: '#063B2A',
                }}
              />
            </div>
          </div>
        </div>

        <div className="border-t border-[#DCE5DE] pt-2 text-[11px] text-[#4A5D54]">
          <p>Sumber hujan: {regionData.weatherSource || 'Simulasi lokal'}</p>
          <p>Diperbarui: {generatedAtLabel ? `${generatedAtLabel} WIB` : 'waktu tidak tersedia'}</p>
          {regionData.modelVersion && <p>Model skor: {regionData.modelVersion}</p>}
        </div>

        <section aria-labelledby="annual-ml-title" className="rounded-3xl border border-[#DCE5DE] bg-white p-3">
          <h3 id="annual-ml-title" className="text-xs font-bold text-[#063B2A]">
            Skor pembanding ML (eksperimen tahunan)
          </h3>
          {mlComparisonError && (
            <p className="mt-1 text-xs text-[#4A5D54]" role="status">
              Skor pembanding ML tidak tersedia dari API.
            </p>
          )}
          {!activeMlComparison && !mlComparisonError && (
            <p className="mt-1 text-xs text-[#4A5D54]" role="status">Memuat skor pembanding tahunan…</p>
          )}
          {activeMlComparison?.map((row) => (
            <div key={row.hazardType} className="mt-2 text-xs text-[#1F4F3D]">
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
          <h3 id="main-factors-title" className="mb-2 text-xs font-bold uppercase tracking-wide text-[#063B2A]">
            Faktor Pendorong Utama
          </h3>

          {regionData.mainFactors?.length ? (
            <ol className="space-y-2 text-sm text-[#1F4F3D]">
              {regionData.mainFactors.slice(0, 3).map((factor) => (
                <li key={factor} className="flex items-start gap-2 rounded-2xl border border-[#DCE5DE] bg-white p-3">
                  <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#B7F34A] text-[#063B2A]">
                    <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </span>
                  <span>{factor}</span>
                </li>
              ))}
            </ol>
          ) : (
            <p className="text-sm text-[#4A5D54]">
              Rincian faktor tidak tersedia pada data simulasi ini.
            </p>
          )}
        </section>

        {/* Penjelasan Risiko */}
        <div className="rounded-3xl border border-amber-200/80 bg-amber-50/70 p-3.5">
          <h3 className="text-xs font-bold text-amber-900 uppercase tracking-wide flex items-center gap-1.5 mb-1.5">
            <AlertTriangle className="w-4 h-4 text-amber-600" />
            Kenapa Risikonya Segini?
          </h3>

          <p className="text-sm leading-relaxed text-[#1F4F3D]">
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
          <h3 className="mb-2 text-xs font-bold uppercase tracking-wide text-[#063B2A]">
            Saran Tindakan
          </h3>

          <ul className="space-y-2">
            {regionData.actions.map((action, idx) => (
              <li key={idx} className="flex items-start gap-2 text-sm text-[#1F4F3D]">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#0A4D33]" />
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

        <section aria-labelledby="public-cameras-title" className="rounded-3xl border border-[#DCE5DE] bg-white p-3">
          <h3 id="public-cameras-title" className="flex items-center gap-2 text-sm font-bold text-[#063B2A]">
            <Radio className="h-4 w-4" aria-hidden="true" />
            Kamera publik{cameras.length > 0 ? ` (${cameras.length} titik)` : ''}
          </h3>
          {cameras.length > 0 ? (
            <>
            <ul className="mt-2 space-y-2">
              {cameras.slice(0, 12).map((camera) => (
                <li key={camera.id} className="rounded-2xl border border-[#DCE5DE] bg-[#EFFAF2] p-2">
                  <button
                    type="button"
                    onClick={() => onFocusCamera(camera)}
                    className="min-h-11 w-full text-left text-sm font-semibold text-[#0A4D33] hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0A4D33]"
                  >
                    {camera.name}
                  </button>
                  <p className="text-xs text-[#4A5D54]">
                    {camera.owner} · diverifikasi {camera.lastVerifiedAt}
                  </p>
                  <p className="mt-1 text-xs text-[#4A5D54]">{camera.attribution}</p>
                </li>
              ))}
            </ul>
            {cameras.length > 12 && (
              <p className="mt-2 text-xs leading-relaxed text-[#4A5D54]">
                Menampilkan 12 dari {cameras.length} titik. Nyalakan filter Kamera dan perbesar peta untuk melihat semua titik di wilayah ini.
              </p>
            )}
            </>
          ) : (
            <p className="mt-2 text-sm leading-relaxed text-[#4A5D54]">
              Belum ada kamera publik jalan/sungai yang terdaftar di {regionData.name} pada sumber yang dipakai SiagaSumut.
            </p>
          )}
          {cameraPortal && (
            <a
              href={cameraPortal.officialUrl}
              target="_blank"
              rel="noreferrer"
              className="mt-2 inline-flex min-h-11 items-center font-semibold text-[#0A4D33] underline underline-offset-2"
            >
              Buka portal resmi {cameraPortal.name}
            </a>
          )}
        </section>

        <button
          type="button"
          onClick={() => setReportFormOpen(true)}
          className="min-h-12 w-full rounded-full bg-[#B7F34A] px-4 text-sm font-bold text-[#063B2A] hover:bg-[#a8e83a] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0A4D33]"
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
          <section aria-labelledby="live-conditions-title" className="rounded-3xl border border-[#DCE5DE] bg-white p-3">
            <button
              type="button"
              onClick={() => setShowLiveFallback((isOpen) => !isOpen)}
              aria-expanded={showLiveFallback}
              aria-controls="live-conditions-content"
              className="flex min-h-11 w-full items-center justify-between gap-2 text-left text-sm font-semibold text-[#063B2A] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0A4D33]"
            >
              <span id="live-conditions-title" className="flex items-center gap-2">
                <Radio className="h-4 w-4 text-[#0A4D33]" />
                Radar cuaca BMKG (tautan resmi)
              </span>
              <span aria-hidden="true">{showLiveFallback ? '−' : '+'}</span>
            </button>

            <div
              id="live-conditions-content"
              hidden={!showLiveFallback}
              className="mt-2 space-y-2 text-xs text-[#4A5D54]"
            >
              <p>
                Ini tautan ke peta radar cuaca resmi BMKG untuk Indonesia, bukan feed yang disematkan
                SiagaSumut. Pilih/periksa cakupan Sumatera Utara dan waktu pembaruan langsung di situs BMKG;
                aplikasi tidak mengklaim validasi radar per kabupaten/kota.
              </p>
              <p>
                Kamera publik yang tercantum di peta hanya mewakili titik kameranya, bukan kondisi seluruh
                wilayah. Jika peta BMKG tidak termuat, gunakan tautan sumber resmi di bawah atau coba kembali
                dari situs BMKG.
              </p>

              <a
                href="https://www.bmkg.go.id/cuaca/radar"
                target="_blank"
                rel="noreferrer"
                className="inline-flex min-h-11 items-center font-semibold text-[#0A4D33] underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#0A4D33]"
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
          className="flex min-h-12 w-full items-center justify-center gap-2 rounded-full bg-[#063B2A] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#0A4D33] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0A4D33]"
        >
          <span>Lihat Panduan Mitigasi Lengkap</span>
          <ArrowRight className="w-4 h-4" />
        </Link>

        <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-xs font-semibold">
          <a
            href="https://www.bmkg.go.id/"
            target="_blank"
            rel="noreferrer"
            className="flex min-h-11 items-center text-[#0A4D33] underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#0A4D33]"
          >
            Informasi resmi BMKG
          </a>

          <a
            href="https://bpbd.sumutprov.go.id/"
            target="_blank"
            rel="noreferrer"
            className="flex min-h-11 items-center text-[#0A4D33] underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#0A4D33]"
          >
            BPBD Sumut
          </a>
        </div>
      </div>
    </aside>
  )
}
