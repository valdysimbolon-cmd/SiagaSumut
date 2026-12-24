import CitizenReports from '../components/CitizenReports'

export default function ReportsPage() {
  return (
    <div className="min-h-0 flex-1 overflow-y-auto bg-slate-50 px-4 py-6">
      <main className="mx-auto max-w-4xl space-y-5">
        <header>
          <h1 className="text-2xl font-bold text-slate-900">Laporan Warga</h1>
          <p className="mt-2 text-sm leading-relaxed text-slate-700">
            Siapa pun dapat mengirim laporan kejadian. Laporan berasal dari warga dan belum
            terverifikasi resmi, bukan peringatan BMKG, BNPB, atau BPBD. Laporan ditampilkan
            selama tujuh hari sejak dibuat.
          </p>
        </header>
        <CitizenReports showAllReports />
      </main>
    </div>
  )
}
