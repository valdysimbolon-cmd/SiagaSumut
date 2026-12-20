import { useCallback, useState } from 'react'
import { AlertTriangle, CheckCircle2, LoaderCircle, LockKeyhole, RefreshCw, Trash2 } from 'lucide-react'
import {
  deleteCitizenReport,
  getAdminCitizenReports,
  getAdminReportPhoto,
  moderateCitizenReport,
} from '../services/reportsApi'
import useSumutBoundaries from '../hooks/useSumutBoundaries'
import { getReportLocationError } from '../utils/reportLocation'

function formatDate(value) {
  const date = new Date(value)
  return Number.isNaN(date.getTime())
    ? 'Waktu tidak valid'
    : new Intl.DateTimeFormat('id-ID', {
      dateStyle: 'medium',
      timeStyle: 'short',
      timeZone: 'Asia/Jakarta',
    }).format(date)
}

export default function AdminReportsPage() {
  const [tokenInput, setTokenInput] = useState('')
  const [adminToken, setAdminToken] = useState('')
  const [reports, setReports] = useState([])
  const [photoUrls, setPhotoUrls] = useState({})
  const [reasons, setReasons] = useState({})
  const [loading, setLoading] = useState(false)
  const [activeReportId, setActiveReportId] = useState('')
  const [actionErrors, setActionErrors] = useState({})
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const { data: boundaryData, loading: boundariesLoading, error: boundariesError } = useSumutBoundaries()

  const loadReports = useCallback(async (token) => {
    setLoading(true)
    setError('')
    try {
      const rows = await getAdminCitizenReports(token)
      setReports(rows)
      const photos = await Promise.all(rows.map(async (report) => {
        if (!report.photoAvailable) return [report.id, null]
        try {
          const result = await getAdminReportPhoto(report.id, token)
          return [report.id, result.photoUrl]
        } catch {
          return [report.id, 'unavailable']
        }
      }))
      setPhotoUrls(Object.fromEntries(photos))
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'Laporan admin gagal dimuat.')
      setReports([])
      setPhotoUrls({})
      return false
    } finally {
      setLoading(false)
    }
    return true
  }, [])

  async function authenticate(event) {
    event.preventDefault()
    setMessage('')
    const authenticated = await loadReports(tokenInput)
    if (!authenticated) return
    setAdminToken(tokenInput)
    setTokenInput('')
    setMessage('Autentikasi admin berhasil untuk sesi ini.')
  }

  async function moderate(report, status) {
    const reason = reasons[report.id]?.trim()
    if (!reason || reason.length < 3) {
      setActionErrors((current) => ({ ...current, [report.id]: 'Catatan moderasi minimal 3 karakter wajib diisi.' }))
      return
    }
    setActiveReportId(report.id)
    setActionErrors((current) => ({ ...current, [report.id]: '' }))
    setError('')
    setMessage('')
    try {
      await moderateCitizenReport(report.id, adminToken, { status, reason })
      setMessage(`Laporan ${report.id} diperbarui: ${status}.`)
      await loadReports(adminToken)
    } catch (moderationError) {
      setActionErrors((current) => ({
        ...current,
        [report.id]: moderationError instanceof Error ? moderationError.message : 'Moderasi gagal.',
      }))
    } finally {
      setActiveReportId('')
    }
  }

  async function removeReport(report) {
    if (!window.confirm('Hapus laporan dan foto privat secara permanen?')) return
    setActiveReportId(report.id)
    setError('')
    setMessage('')
    try {
      await deleteCitizenReport(report.id, adminToken)
      setMessage('Laporan dan foto privat telah dihapus.')
      await loadReports(adminToken)
    } catch (deleteError) {
      setError(deleteError instanceof Error ? deleteError.message : 'Penghapusan laporan gagal.')
    } finally {
      setActiveReportId('')
    }
  }

  function getApprovalReason(report) {
    if (boundariesLoading) return 'Memuat batas wilayah untuk memvalidasi pin laporan.'
    if (boundariesError || !boundaryData) {
      return boundariesError || 'Batas wilayah gagal dimuat; lokasi laporan belum dapat divalidasi.'
    }
    return getReportLocationError(
      boundaryData.features,
      report.regionCode,
      report.latitude,
      report.longitude,
    )
  }

  return (
    <div className="min-h-0 flex-1 overflow-y-auto bg-slate-50 px-4 py-6">
      <main className="mx-auto max-w-4xl space-y-5">
        <header>
          <p className="flex items-center gap-2 text-sm font-semibold text-orange-800">
            <LockKeyhole className="h-4 w-4" /> Area moderator
          </p>
          <h1 className="mt-1 text-2xl font-bold text-slate-900">Moderasi laporan warga</h1>
          <p className="mt-2 text-sm text-slate-600">
            Laporan dan foto hanya dapat dilihat admin sampai disetujui. Token tidak disimpan setelah sesi halaman ditutup.
          </p>
        </header>

        {!adminToken && (
          <form onSubmit={authenticate} className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:flex-row">
            <label className="flex-1 text-sm font-semibold text-slate-800">
              Token admin
              <input
                type="password"
                autoComplete="current-password"
                value={tokenInput}
                onChange={(event) => setTokenInput(event.target.value)}
                className="mt-1 min-h-11 w-full rounded-lg border border-slate-300 px-3"
                required
              />
            </label>
            <button type="submit" disabled={loading} className="min-h-11 self-end rounded-lg bg-slate-900 px-4 font-bold text-white disabled:opacity-60">
              {loading ? 'Memeriksa...' : 'Masuk'}
            </button>
          </form>
        )}

        {adminToken && (
          <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-white p-3">
            <p className="text-sm text-slate-700">{reports.length} laporan menunggu tindak lanjut</p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => void loadReports(adminToken)}
                disabled={loading}
                className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-slate-300 px-3 text-sm font-semibold text-slate-800 disabled:opacity-60"
              >
                {loading ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
                Muat ulang
              </button>
              <button
                type="button"
                onClick={() => {
                  setAdminToken('')
                  setReports([])
                  setPhotoUrls({})
                  setMessage('')
                }}
                className="min-h-11 rounded-lg border border-slate-300 px-3 text-sm font-semibold text-slate-700"
              >
                Keluar
              </button>
            </div>
          </div>
        )}

        {message && (
          <p role="status" className="flex items-start gap-2 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-900">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" /> {message}
          </p>
        )}
        {error && (
          <p role="alert" className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" /> {error}
          </p>
        )}

        {adminToken && !loading && reports.length === 0 && !error && (
          <p className="rounded-xl border border-slate-200 bg-white p-5 text-sm text-slate-600">
            Tidak ada laporan yang menunggu moderasi.
          </p>
        )}

        <div className="space-y-4">
          {reports.map((report) => (
            <article key={report.id} className="space-y-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
              <header className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h2 className="font-bold text-slate-900">
                    {report.hazardType === 'flood' ? 'Banjir' : 'Longsor'} · {report.regionName || report.regionCode}
                  </h2>
                  <p className="text-xs text-slate-500">
                    Kejadian {formatDate(report.occurredAt)} · masuk {formatDate(report.createdAt)}
                  </p>
                </div>
                <span className="rounded-full bg-amber-100 px-3 py-1 text-xs font-bold text-amber-900">
                  {report.status === 'needs_revision' ? 'Perlu perbaikan' : 'Menunggu verifikasi'}
                </span>
              </header>
              <p className="whitespace-pre-wrap text-sm text-slate-700">{report.description}</p>
              <p className="text-xs text-slate-600">Koordinat: {report.latitude}, {report.longitude}</p>
              {photoUrls[report.id] && photoUrls[report.id] !== 'unavailable' && (
                <img
                  src={photoUrls[report.id]}
                  alt="Foto privat untuk moderasi laporan"
                  className="max-h-96 w-full rounded-lg bg-slate-100 object-contain"
                  referrerPolicy="no-referrer"
                />
              )}
              {photoUrls[report.id] === 'unavailable' && (
                <p className="text-xs text-amber-800" role="status">
                  Foto privat gagal dimuat. Anda masih dapat meninjau data lokasi dan memoderasi laporan tanpa foto.
                </p>
              )}
              {report.moderationReason && (
                <p className="text-xs text-slate-600">Catatan sebelumnya: {report.moderationReason}</p>
              )}
              <label className="block text-sm font-semibold text-slate-800">
                Catatan/alasan moderasi (wajib)
                <textarea
                  value={reasons[report.id] || ''}
                  onChange={(event) => setReasons((current) => ({ ...current, [report.id]: event.target.value }))}
                  minLength={3}
                  maxLength={500}
                  rows={2}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-normal"
                />
              </label>
              <div className="flex flex-wrap gap-2">
                {(() => {
                  const approvalReason = getApprovalReason(report)
                  const rowActionError = actionErrors[report.id]
                  const busy = activeReportId === report.id
                  const hasApprovalFeedback = approvalReason || busy || rowActionError
                  return (
                    <>
                      <button
                        type="button"
                        disabled={busy || Boolean(approvalReason)}
                        aria-describedby={hasApprovalFeedback ? `approval-reason-${report.id}` : undefined}
                        onClick={() => moderate(report, 'approved')}
                        className="min-h-11 rounded-lg bg-emerald-700 px-3 text-sm font-bold text-white disabled:opacity-50"
                      >
                        Setujui
                      </button>
                      {(approvalReason || busy || rowActionError) && (
                        <p
                          id={`approval-reason-${report.id}`}
                          role={rowActionError ? 'alert' : 'status'}
                          className={`basis-full text-xs ${rowActionError ? 'text-red-700' : 'text-amber-800'}`}
                        >
                          {[approvalReason, rowActionError, busy && 'Tindakan moderasi sedang diproses.']
                            .filter(Boolean)
                            .join(' ')}
                        </p>
                      )}
                    </>
                  )
                })()}
                <button
                  type="button"
                  disabled={activeReportId === report.id}
                  onClick={() => moderate(report, 'rejected')}
                  className="min-h-11 rounded-lg bg-red-700 px-3 text-sm font-bold text-white disabled:opacity-50"
                >
                  Tolak
                </button>
                <button
                  type="button"
                  disabled={activeReportId === report.id}
                  onClick={() => moderate(report, 'needs_revision')}
                  className="min-h-11 rounded-lg border border-amber-500 px-3 text-sm font-bold text-amber-900 disabled:opacity-50"
                >
                  Minta perbaikan
                </button>
                <button
                  type="button"
                  disabled={activeReportId === report.id}
                  onClick={() => removeReport(report)}
                  className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-slate-300 px-3 text-sm font-semibold text-slate-700 disabled:opacity-50"
                >
                  <Trash2 className="h-4 w-4" /> Hapus
                </button>
              </div>
            </article>
          ))}
        </div>
      </main>
    </div>
  )
}
