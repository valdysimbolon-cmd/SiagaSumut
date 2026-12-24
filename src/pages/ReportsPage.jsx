import { useState } from 'react'
import { Send } from 'lucide-react'
import CitizenReports from '../components/CitizenReports'

export default function ReportsPage() {
  const [formOpen, setFormOpen] = useState(false)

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
            onClick={() => setFormOpen(true)}
            className="inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-lg bg-orange-600 px-4 text-sm font-bold text-white hover:bg-orange-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-600"
          >
            <Send className="h-4 w-4" />
            Kirim laporan
          </button>
        </header>
        <CitizenReports showAllReports formOpen={formOpen} />
      </main>
    </div>
  )
}
