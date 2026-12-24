import { Radio, ShieldCheck } from 'lucide-react'
import { getOfficialDataStatus } from '../data/officialDataRegistry'

export default function OfficialDataStatus({ regionCode }) {
  const status = getOfficialDataStatus(regionCode)

  return (
    <section
      aria-labelledby="official-data-status-title"
      className="rounded-3xl border border-[#DCE5DE] bg-white p-4"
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
              ? `${status.evacuations.length} titik terverifikasi tersedia.`
              : `belum ada titik terverifikasi untuk kode wilayah ${regionCode}. Jarak/tempat terdekat tidak dapat dihitung.`}
          </p>
        </div>
        <p>
          Tidak ada feed sensor real-time atau daftar titik evakuasi resmi yang tersedia di aplikasi.
          Integrasi hanya aktif setelah sumber resmi, koordinat, tanggal verifikasi, status,
          satuan/ambang, lisensi, dan atribusi lolos validasi.
        </p>
      </div>
    </section>
  )
}
