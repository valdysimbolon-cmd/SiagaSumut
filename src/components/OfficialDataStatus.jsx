import { Radio, ShieldCheck } from 'lucide-react'
import { getOfficialDataStatus } from '../data/officialDataRegistry'

export default function OfficialDataStatus({ regionCode }) {
  const status = getOfficialDataStatus(regionCode)

  return (
    <section
      aria-labelledby="official-data-status-title"
      className="ss-card border border-[#DCE5DE] bg-white p-4"
    >
      <h3
        id="official-data-status-title"
        className="mb-2 text-xs font-bold uppercase tracking-wide text-[#063B2A]"
      >
        Sensor dan titik evakuasi resmi
      </h3>
      <div className="space-y-2 text-xs text-[#4A5D54]">
        <div className="flex items-start gap-2">
          <Radio className="h-4 w-4 shrink-0 text-[#0A4D33]" />
          <p>
            <strong>Sensor sungai/IoT:</strong>{' '}
            {status.sensorStatus === 'available'
              ? `${status.sensors.length} sumber terverifikasi tersedia.`
              : 'belum terhubung untuk wilayah ini. Tidak ada pembacaan sensor live atau contoh yang ditampilkan.'}
          </p>
        </div>
        <div className="flex items-start gap-2">
          <ShieldCheck className="h-4 w-4 shrink-0 text-[#0A4D33]" />
          <p>
            <strong>Titik evakuasi:</strong>{' '}
            {status.evacuationStatus === 'available'
              ? `${status.evacuations.length} titik pengungsian tercatat resmi pada bencana Nov–Des 2025:`
              : 'titik evakuasi resmi belum tersedia untuk wilayah ini. Ikuti arahan BPBD dan perangkat desa setempat; jarak/tempat terdekat tidak dapat dihitung.'}
          </p>
        </div>
        {status.evacuationStatus === 'available' && (
          <ul className="space-y-1 pl-6">
            {status.evacuations.map((point) => (
              <li key={point.id}>
                <a className="font-semibold text-[#0A4D33] underline" href={point.sourceUrl} target="_blank" rel="noreferrer">
                  {point.name}
                </a>{' '}
                — {point.address}. Sumber {point.sourceName}, tercatat {point.recordedAt},
                diverifikasi {point.verifiedAt}. Status kesiapan saat ini tidak diklaim.
              </li>
            ))}
          </ul>
        )}
        <p>
          Belum ada registri resmi terbuka titik evakuasi seluruh Sumatera Utara; yang
          ditampilkan hanya titik pengungsian yang tercatat pada publikasi resmi pemerintah
          dengan koordinat fasilitas yang jelas. Wilayah tanpa titik berlabel belum tersedia,
          bukan diisi tempat umum yang diasumsikan aman.
        </p>
      </div>
    </section>
  )
}
