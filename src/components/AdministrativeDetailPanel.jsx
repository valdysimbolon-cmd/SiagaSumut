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
      className="fixed md:absolute bottom-0 md:bottom-auto md:top-20 right-0 md:right-4 z-[1100] w-full md:w-96 max-h-[75vh] md:max-h-[calc(100%-6rem)] rounded-t-2xl md:rounded-2xl border border-slate-200 bg-white shadow-2xl flex flex-col overflow-hidden"
    >
      <div className="p-4 border-b border-slate-100 flex items-start justify-between gap-3">
        <div>
          <span className="text-xs font-medium text-blue-700">
            Snapshot lokal · {feature.level === 'kecamatan' ? 'Kecamatan' : feature.unitType}
          </span>
          <h2 className="text-lg font-bold text-slate-900 leading-snug">{feature.name}</h2>
          <p className="text-xs text-slate-600">
            {feature.parentKecamatanName ? `${feature.parentKecamatanName} · ` : ''}
            {feature.regionCode}
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="min-w-11 min-h-11 flex items-center justify-center rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-500"
          aria-label="Tutup rincian lokal"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <div className="p-4 overflow-y-auto space-y-4 text-sm">
        <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
          <p className="text-xs text-slate-500">Estimasi risiko lokal</p>
          <p className="text-lg font-bold text-slate-900">{level} · {score}/100</p>
          <p className="text-xs text-slate-600">{formatDate(forecast.forecastDate)}</p>
        </div>

        <div className="grid grid-cols-2 gap-2 text-xs">
          <div className="rounded-lg bg-blue-50 p-2.5">
            <p className="text-slate-500">Hujan target</p>
            <p className="font-bold text-slate-800">{forecast.rainfallMm} mm</p>
          </div>
          <div className="rounded-lg bg-blue-50 p-2.5">
            <p className="text-slate-500">Akumulasi 3 hari</p>
            <p className="font-bold text-slate-800">{forecast.rainfall3dMm} mm</p>
          </div>
          <div className="rounded-lg bg-blue-50 p-2.5">
            <p className="text-slate-500">Akumulasi 7 hari</p>
            <p className="font-bold text-slate-800">{forecast.rainfall7dMm} mm</p>
          </div>
          <div className="rounded-lg bg-blue-50 p-2.5">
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

        <section className="rounded-xl border border-slate-200 p-3 space-y-1 text-xs text-slate-700">
          <p className="font-bold text-slate-900">Kualitas dan resolusi data</p>
          <p>Kepercayaan: <strong>{forecast.confidence.level}</strong>. {forecast.confidence.reason}</p>
          <p>Resolusi DEM: raster GLO-30, diproses pada grid 30 m dan diagregasi per poligon.</p>
          <p>Titik cuaca: titik representatif di dalam poligon; koordinat {feature.latitude.toFixed(5)}, {feature.longitude.toFixed(5)}.</p>
          <p>Waktu snapshot: {formatGeneratedAt(forecast.generatedAt)} WIB.</p>
          <p>Formula: {forecast.formulaVersion}; tidak memakai riwayat DIBI lokal.</p>
        </section>

        <section className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-950">
          <p className="font-bold">Batas penggunaan</p>
          <p>
            Ini indeks estimasi risiko, bukan probabilitas terkalibrasi atau peringatan resmi.
            Skor tidak boleh dipakai sebagai bukti evakuasi atau ketiadaan bahaya.
          </p>
        </section>

        <section className="text-xs text-slate-600 space-y-1">
          <p className="flex items-center gap-1.5 font-semibold text-slate-800">
            <MapPin className="h-4 w-4" /> Sumber dan atribusi
          </p>
          <p>Batas: Badan Informasi Geospasial (BIG), BATAS_DESAKEL_AR, Edisi Juni 2026.</p>
          <p>DEM: Copernicus DEM GLO-30 Public, 2021 release.</p>
          <p>Cuaca: Open-Meteo Forecast API, CC BY 4.0.</p>
          <p>Score: {forecast.formulaVersion}, snapshot tidak-live.</p>
        </section>

        <div className="flex items-center gap-2 text-xs text-slate-600">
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
