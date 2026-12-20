import { Radio, ShieldCheck } from 'lucide-react'
import { getOfficialDataStatus } from '../data/officialDataRegistry'

export default function OfficialDataStatus({ regionCode }) {
  const status = getOfficialDataStatus(regionCode)

  return (
    <section
      aria-labelledby="official-data-status-title"
      className="rounded-xl border border-slate-200 p-3"
    >
      <h3
        id="official-data-status-title"
        className="text-xs font-bold text-slate-800 uppercase tracking-wide mb-2"
      >
        Sensor dan titik evakuasi resmi
      </h3>
      <div className="space-y-2 text-xs text-slate-700">
        <div className="flex items-start gap-2">
          <Radio className="h-4 w-4 shrink-0 text-slate-500" />
          <p>
            <strong>Sensor sungai/IoT:</strong>{' '}
            {status.sensorStatus === 'available'
              ? `${status.sensors.length} sumber terverifikasi tersedia.`
              : 'belum terhubung. Tidak ada pembacaan contoh yang ditampilkan.'}
          </p>
        </div>
        <div className="flex items-start gap-2">
          <ShieldCheck className="h-4 w-4 shrink-0 text-slate-500" />
          <p>
            <strong>Titik evakuasi:</strong>{' '}
            {status.evacuationStatus === 'available'
              ? `${status.evacuations.length} titik terverifikasi tersedia.`
              : 'belum tersedia. Lokasi crowdsourcing atau tebakan tidak diberi label resmi.'}
          </p>
        </div>
        <p>
          Integrasi akan aktif hanya setelah sumber resmi, koordinat, tanggal verifikasi,
          status, satuan/ambang, lisensi, dan atribusi lolos validasi.
        </p>
      </div>
    </section>
  )
}
