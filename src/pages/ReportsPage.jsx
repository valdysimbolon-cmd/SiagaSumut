import { useState } from 'react'
import { Send } from 'lucide-react'
import CitizenReports from '../components/CitizenReports'

export default function ReportsPage() {
  const [formOpen, setFormOpen] = useState(false)
  const [successMessage, setSuccessMessage] = useState('')

  return (
    <div className="min-h-0 flex-1 overflow-y-auto bg-slate-50 px-4 py-6">
      <main className="mx-auto max-w-4xl space-y-5">
        <header className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <h1 className="text-2xl font-bold text-slate-900">Laporan Warga</h1>
            <p className="mt-2 max-w-2xl text-sm leading-relaxed text-slate-700">
              Laporan berasal dari warga dan belum terverifikasi resmi, bukan peringatan BMKG,
              BNPB, atau BPBD. Laporan ditampilkan selama tujuh hari sejak dibuat.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setSuccessMessage('')
              setFormOpen(true)
            }}
            className="inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-lg bg-orange-600 px-4 text-sm font-bold text-white hover:bg-orange-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-600"
          >
            <Send className="h-4 w-4" />
            Kirim laporan
          </button>
        </header>
        {successMessage && (
          <p className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-900" role="status">
            {successMessage}
          </p>
        )}
        <CitizenReports
          showAllReports
          formOpen={formOpen}
          onClose={() => setFormOpen(false)}
          onSubmitted={() => {
            setFormOpen(false)
            setSuccessMessage('Laporan berhasil dikirim dan langsung tampil di daftar.')
          }}
        />
      </main>
    </div>
  )
}
