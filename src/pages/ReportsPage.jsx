import { useState } from 'react'
import { Plus } from 'lucide-react'
import CitizenReports from '../components/CitizenReports'

export default function ReportsPage() {
  const [formOpen, setFormOpen] = useState(false)
  const [successMessage, setSuccessMessage] = useState('')

  return (
    <div className="min-h-0 flex-1 overflow-y-auto bg-white px-4 py-8 sm:px-6 lg:px-8">
      <main className="mx-auto max-w-[1240px] space-y-8">
        <header className="flex flex-col gap-5 border-b border-emerald-100 pb-7 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <span className="inline-flex items-center gap-2 rounded-full border border-emerald-100 bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-950">
              <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-emerald-800" />
              Pantauan lapangan komunitas
            </span>
            <h1 className="mt-3 text-3xl font-bold tracking-tight text-emerald-950 sm:text-4xl">
              Laporan Warga Terkini
            </h1>
            <p className="mt-2 max-w-2xl text-sm leading-relaxed text-slate-600 sm:text-base">
              Informasi kondisi lapangan yang dikirim langsung oleh warga Sumatera Utara dan
              belum terverifikasi resmi, bukan peringatan BMKG, BNPB, atau BPBD. Laporan tampil
              selama 7 hari dan bersifat indikatif.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setSuccessMessage('')
              setFormOpen(true)
            }}
            className="inline-flex min-h-12 shrink-0 items-center justify-center gap-3 self-start rounded-full bg-lime-300 px-6 text-sm font-bold text-emerald-950 transition hover:bg-lime-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-800 sm:self-center"
          >
            Kirim Laporan
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-emerald-950 text-lime-300">
              <Plus className="h-4 w-4" aria-hidden="true" />
            </span>
          </button>
        </header>
        {successMessage && (
          <p className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-950" role="status">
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
