import { CheckCircle2, MapPin, Mountain, Waves, X } from 'lucide-react'

function formatDate(value) {
  if (!value) return 'Waktu tidak tersedia'
  return new Intl.DateTimeFormat('id-ID', {
    dateStyle: 'long',
    timeZone: 'Asia/Jakarta',
  }).format(new Date(`${value}T00:00:00+07:00`))
}

function formatGeneratedAt(value) {
  if (!value) return 'Waktu tidak tersedia'
  return new Intl.DateTimeFormat('id-ID', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'Asia/Jakarta',
  }).format(new Date(value))
}

function getLevel(score) {
  if (score >= 76) return 'Sangat Tinggi'
  if (score >= 51) return 'Tinggi'
  if (score >= 26) return 'Sedang'
  return 'Rendah'
}

export default function AdministrativeDetailPanel({
  feature,
  forecast,
  hazardType,
  onClose,
}) {
  if (!feature || !forecast) return null

  const flood = hazardType === 'flood'
  const landslide = hazardType === 'landslide'
  const selectedHazard = flood ? 'flood' : landslide ? 'landslide' : 'all'

  const floodScore = forecast.floodScore
  const landslideScore = forecast.landslideScore

  const score = selectedHazard === 'flood'
    ? floodScore
    : selectedHazard === 'landslide'
      ? landslideScore
      : Math.max(floodScore, landslideScore)

  const level = getLevel(score)

  const factors = selectedHazard === 'flood'
    ? forecast.mainFactors.flood
    : selectedHazard === 'landslide'
      ? forecast.mainFactors.landslide
      : [
        ...forecast.mainFactors.flood,
        ...forecast.mainFactors.landslide,
      ]

  return (
    <aside
      aria-label={`Rincian risiko ${feature.name}`}
      className="fixed inset-x-0 bottom-0 md:absolute md:inset-y-0 md:right-0 md:left-auto z-[1100] w-full md:w-[min(27rem,40vw)] max-h-[84dvh] md:max-h-none rounded-t-2xl md:rounded-none border border-slate-200 md:border-l md:border-y-0 md:border-r-0 bg-white shadow-2xl flex flex-col overflow-hidden"
    >
      {/* Header Panel */}
      <div className="shrink-0 bg-[#192f48] p-5 text-white border-b border-slate-200 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <span className="text-xs font-semibold text-blue-200">
            Snapshot lokal · {feature.level === 'kecamatan' ? 'Kecamatan' : feature.unitType}
          </span>

          <h2 className="mt-1 text-xl font-bold text-white leading-snug">
            {feature.name}
          </h2>

          <p className="text-xs text-slate-300">
            {feature.parentKecamatanName ? `${feature.parentKecamatanName} · ` : ''}
            {feature.regionCode}
          </p>
        </div>

        <button
          type="button"
          onClick={onClose}
          className="min-w-11 min-h-11 shrink-0 flex items-center justify-center rounded-xl text-slate-200 hover:text-white hover:bg-white/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-500"
          aria-label="Tutup rincian lokal"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      {/* Konten Scrollable */}
      <div className="min-h-0 flex-1 p-4 sm:p-5 overflow-y-auto overscroll-contain space-y-5 text-sm bg-slate-50/70">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <p className="text-xs text-slate-500">Estimasi risiko lokal</p>
          <p className="text-2xl font-extrabold text-slate-900 tracking-tight">
            {level} · {score}/100
          </p>
          <p className="text-xs text-slate-300">
            {formatDate(forecast.forecastDate)}
          </p>
        </div>

        <div className="grid grid-cols-2 gap-2 text-xs">
          <div className="rounded-xl border border-blue-100 bg-white p-3 shadow-sm">
            <p className="text-slate-500">Hujan target</p>
            <p className="font-bold text-slate-800">{forecast.rainfallMm} mm</p>
          </div>

          <div className="rounded-xl border border-blue-100 bg-white p-3 shadow-sm">
            <p className="text-slate-500">Akumulasi 3 hari</p>
            <p className="font-bold text-slate-800">{forecast.rainfall3dMm} mm</p>
          </div>

          <div className="rounded-xl border border-blue-100 bg-white p-3 shadow-sm">
            <p className="text-slate-500">Akumulasi 7 hari</p>
            <p className="font-bold text-slate-800">{forecast.rainfall7dMm} mm</p>
          </div>

          <div className="rounded-xl border border-blue-100 bg-white p-3 shadow-sm">
            <p className="text-slate-500">Probabilitas hujan</p>
            <p className="font-bold text-slate-800">
              {forecast.rainProbabilityMax == null ? '—' : `${forecast.rainProbabilityMax}%`}
            </p>
          </div>
        </div>

        <section>
          <h3 className="text-xs font-bold uppercase tracking-wide text-slate-800 mb-2">
            Faktor utama
          </h3>

          <ul className="space-y-2">
            {factors.slice(0, 4).map((factor) => (
              <li key={factor} className="flex items-start gap-2 text-slate-700">
                <CheckCircle2 className="h-4 w-4 mt-0.5 shrink-0 text-emerald-600" />
                <span>{factor}</span>
              </li>
            ))}
          </ul>
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-4 space-y-2 text-xs text-slate-700 shadow-sm">
          <p className="font-bold text-slate-900">Kualitas dan resolusi data</p>
          <p>Kepercayaan: <strong>{forecast.confidence.level}</strong>. {forecast.confidence.reason}</p>
          <p>Resolusi DEM: raster GLO-30, diproses pada grid 30 m dan diagregasi per poligon.</p>
          <p>
            Titik cuaca: titik representatif di dalam poligon; koordinat{' '}
            {feature.latitude.toFixed(5)}, {feature.longitude.toFixed(5)}.
          </p>
          <p>Waktu snapshot: {formatGeneratedAt(forecast.generatedAt)} WIB.</p>
          <p>Formula: {forecast.formulaVersion}; tidak memakai riwayat DIBI lokal.</p>
        </section>

        <section className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-950">
          <p className="font-bold">Batas penggunaan</p>
          <p>
            Ini indeks estimasi risiko, bukan probabilitas terkalibrasi atau peringatan resmi.
            Skor tidak boleh dipakai sebagai bukti evakuasi atau ketiadaan bahaya.
          </p>
        </section>

        <section className="text-xs text-slate-300 space-y-1">
          <p className="flex items-center gap-1.5 font-semibold text-slate-800">
            <MapPin className="h-4 w-4" /> Sumber dan atribusi
          </p>
          <p>Batas: Badan Informasi Geospasial (BIG), BATAS_DESAKEL_AR, Edisi Juni 2026.</p>
          <p>DEM: Copernicus DEM GLO-30 Public, 2021 release.</p>
          <p>Cuaca: Open-Meteo Forecast API, CC BY 4.0.</p>
          <p>Score: {forecast.formulaVersion}, snapshot tidak-live.</p>
        </section>

        <div className="flex items-center gap-2 text-xs text-slate-300">
          {selectedHazard === 'landslide'
            ? <Mountain className="h-4 w-4 text-amber-700" />
            : <Waves className="h-4 w-4 text-blue-700" />}

          <span>
            {selectedHazard === 'all'
              ? `Banjir ${floodScore}/100 · Longsor ${landslideScore}/100`
              : selectedHazard === 'flood'
                ? `Banjir ${floodScore}/100`
                : `Longsor ${landslideScore}/100`}
          </span>
        </div>
      </div>
    </aside>
  )
}
