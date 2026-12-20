import { useEffect, useRef, useState } from 'react'
import { AlertTriangle, CheckCircle2, LoaderCircle, Send } from 'lucide-react'
import { createCitizenReport, getVerifiedCitizenReports } from '../services/reportsApi'

export default function CitizenReports({ regionCode, regionName, defaultLatitude, defaultLongitude }) {
  const MAX_PHOTO_BYTES = 5 * 1024 * 1024
  const [hazardType, setHazardType] = useState('flood')
  const [occurredAt, setOccurredAt] = useState(() => new Date().toISOString().slice(0, 16))
  const [description, setDescription] = useState('')
  const [latitude, setLatitude] = useState(String(defaultLatitude))
  const [longitude, setLongitude] = useState(String(defaultLongitude))
  const [photo, setPhoto] = useState(null)
  const [status, setStatus] = useState('')
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [verifiedReports, setVerifiedReports] = useState([])
  const [listError, setListError] = useState('')
  const photoInputRef = useRef(null)

  useEffect(() => {
    let cancelled = false
    getVerifiedCitizenReports()
      .then((rows) => {
        if (!cancelled) setVerifiedReports(rows.filter((row) => row.regionCode === regionCode))
      })
      .catch(() => {
        if (!cancelled) setListError('Laporan terverifikasi tidak dapat dimuat saat ini.')
      })
    return () => {
      cancelled = true
    }
  }, [regionCode])

  async function submitReport(event) {
    event.preventDefault()
    setError('')
    setStatus('')
    if (photo && photo.size > MAX_PHOTO_BYTES) {
      setError('Ukuran foto maksimal 5 MiB.')
      return
    }
    if (photo && !['image/jpeg', 'image/png'].includes(photo.type)) {
      setError('Format foto harus JPEG atau PNG.')
      return
    }
    setSubmitting(true)
    try {
      const report = new FormData()
      report.set('regionCode', regionCode)
      report.set('hazardType', hazardType)
      report.set('occurredAt', new Date(occurredAt).toISOString())
      report.set('description', description.trim())
      report.set('latitude', latitude)
      report.set('longitude', longitude)
      if (photo) report.set('photo', photo)
      await createCitizenReport(report)
      setStatus('Laporan dikirim dan menunggu persetujuan moderator.')
      setDescription('')
      setPhoto(null)
      if (photoInputRef.current) photoInputRef.current.value = ''
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : 'Laporan gagal dikirim.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <section className="rounded-xl border border-slate-200 p-3 space-y-3" aria-labelledby="citizen-report-heading">
      <div>
        <h3 id="citizen-report-heading" className="text-sm font-bold text-slate-900">Laporkan kejadian</h3>
        <p className="mt-1 text-[11px] leading-relaxed text-slate-600">
          Laporan {regionName} berstatus menunggu verifikasi dan tidak tampil publik sebelum disetujui admin.
        </p>
      </div>

      <form className="space-y-2" onSubmit={submitReport}>
        <label className="block text-xs font-semibold text-slate-700">
          Jenis kejadian
          <select
            value={hazardType}
            onChange={(event) => setHazardType(event.target.value)}
            className="mt-1 w-full min-h-11 rounded-lg border border-slate-300 px-3 text-sm"
          >
            <option value="flood">Banjir</option>
            <option value="landslide">Longsor</option>
          </select>
        </label>
        <label className="block text-xs font-semibold text-slate-700">
          Waktu kejadian
          <input
            type="datetime-local"
            value={occurredAt}
            onChange={(event) => setOccurredAt(event.target.value)}
            className="mt-1 w-full min-h-11 rounded-lg border border-slate-300 px-3 text-sm"
            required
          />
        </label>
        <label className="block text-xs font-semibold text-slate-700">
          Lokasi (lintang, bujur)
          <div className="mt-1 grid grid-cols-2 gap-2">
            <input
              type="number"
              min="-90"
              max="90"
              step="0.000001"
              value={latitude}
              onChange={(event) => setLatitude(event.target.value)}
              aria-label="Lintang"
              className="min-h-11 rounded-lg border border-slate-300 px-3 text-sm"
              required
            />
            <input
              type="number"
              min="-180"
              max="180"
              step="0.000001"
              value={longitude}
              onChange={(event) => setLongitude(event.target.value)}
              aria-label="Bujur"
              className="min-h-11 rounded-lg border border-slate-300 px-3 text-sm"
              required
            />
          </div>
        </label>
        <label className="block text-xs font-semibold text-slate-700">
          Keterangan
          <textarea
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            minLength={10}
            maxLength={1000}
            rows={3}
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            required
          />
        </label>
        <label className="block text-xs font-semibold text-slate-700">
          Foto bukti JPEG/PNG, maksimal 5 MiB (opsional)
          <input
            ref={photoInputRef}
            type="file"
            accept="image/jpeg,image/png"
            onChange={(event) => setPhoto(event.target.files?.[0] || null)}
            className="mt-1 w-full min-h-11 rounded-lg border border-slate-300 px-3 text-sm"
          />
          <span className="mt-1 block font-normal text-slate-500">
            Foto dibersihkan dari metadata EXIF/lokasi lalu disimpan privat sampai laporan disetujui.
          </span>
        </label>
        <button
          type="submit"
          disabled={submitting}
          className="min-h-11 w-full rounded-lg bg-slate-900 px-3 text-sm font-bold text-white disabled:opacity-60"
        >
          <span className="inline-flex items-center justify-center gap-2">
            {submitting ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
            {submitting ? 'Mengirim...' : 'Kirim laporan'}
          </span>
        </button>
      </form>

      {status && (
        <p className="flex items-start gap-2 text-xs text-emerald-800" role="status">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" /> {status}
        </p>
      )}
      {error && (
        <p className="flex items-start gap-2 text-xs text-red-700" role="alert">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" /> {error}
        </p>
      )}
      {listError && <p className="text-xs text-amber-800" role="status">{listError}</p>}

      {verifiedReports.length > 0 && (
        <div className="space-y-2">
          <h4 className="text-xs font-bold text-slate-800">Laporan terverifikasi</h4>
          {verifiedReports.map((report) => (
            <article key={report.id} className="rounded-lg border border-slate-200 bg-slate-50 p-2.5">
              <p className="text-xs font-bold text-slate-800">
                {report.hazardType === 'flood' ? 'Banjir' : 'Longsor'} · laporan warga terverifikasi
              </p>
              <p className="mt-1 text-xs text-slate-600">{report.description}</p>
              {report.photoUrl && (
                <img
                  src={report.photoUrl}
                  alt="Foto laporan warga yang telah diverifikasi"
                  className="mt-2 max-h-48 w-full rounded-lg object-contain"
                  referrerPolicy="no-referrer"
                />
              )}
            </article>
          ))}
        </div>
      )}
    </section>
  )
}
