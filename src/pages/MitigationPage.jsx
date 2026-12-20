import { useState } from 'react'
import {
  Waves,
  Mountain,
  ShieldCheck,
  AlertTriangle,
  HeartHandshake,
  Phone,
  CheckCircle2,
} from 'lucide-react'

const GUIDES = {
  flood: {
    title: 'Panduan Menghadapi Banjir',
    subtitle: 'Langkah keselamatan untuk warga di dataran rendah dan sekitar aliran sungai.',
    before: [
      'Kenali rute evakuasi dan lokasi pengungsian atau dataran tinggi terdekat dari rumah.',
      'Siapkan Tas Siaga Bencana (dokumen penting dalam plastik kedap air, obat, senter, powerbank, air minum).',
      'Bersihkan selokan dan saluran air di sekitar rumah dari sampah agar aliran tidak tersumbat.',
      'Simpan barang elektronik dan dokumen berharga di tempat yang lebih tinggi.',
    ],
    during: [
      'Matikan aliran listrik (MCB/sekering utama) dan cabut peralatan elektronik serta regulator gas.',
      'Jangan berjalan atau menerobos arus air banjir, baik berjalan kaki maupun mengendarai motor/mobil.',
      'Segera mengungsi ke tempat tinggi atau posko resmi jika air terus naik dan ada arahan evakuasi.',
      'Pantau terus informasi resmi dari BPBD, BMKG, atau perangkat desa setempat.',
    ],
    after: [
      'Jangan langsung masuk rumah jika air masih menggenang tinggi atau struktur bangunan tampak retak.',
      'Waspadai kabel listrik yang putus atau tergenang air sebelum menyalakan listrik kembali.',
      'Gunakan alas kaki tertutup dan sarung tangan saat membersihkan lumpur untuk mencegah penyakit.',
      'Pastikan sumber air bersih dan makanan layak konsumsi sebelum digunakan.',
    ],
  },
  landslide: {
    title: 'Panduan Menghadapi Tanah Longsor',
    subtitle: 'Langkah kewaspadaan untuk warga di perbukitan, lereng curam, dan tebing.',
    before: [
      'Perhatikan tanda awal di sekitar lereng: retakan tanah baru, pintu/jendela tiba-tiba sulit ditutup, atau pohon miring.',
      'Pastikan saluran drainase lereng tidak tersumbat sehingga air hujan tidak meresap berlebihan ke dalam tanah.',
      'Hindari mendirikan bangunan atau beraktivitas lama tepat di bawah tebing curam saat hujan deras.',
      'Siapkan Tas Siaga Bencana di tempat yang mudah diraih dalam hitungan detik.',
    ],
    during: [
      'Jika terdengar suara gemuruh dari arah tebing atau muncul air keruh tiba-tiba dari lereng, segera menjauh ke area datar yang terbuka.',
      'Jangan kembali ke dalam rumah untuk menyelamatkan barang saat tanda-tanda longsor sudah terlihat.',
      'Jika terjebak dan tidak sempat berlari, lindungi kepala Anda dengan benda kokoh atau posisi meringkuk melindungi kepala.',
      'Segera laporkan ke perangkat desa/BPBD jika ada jalan tertutup material atau warga yang terjebak.',
    ],
    after: [
      'Tetap menjauh dari area longsoran karena longsor susulan sering terjadi beberapa jam setelahnya.',
      'Periksa kondisi tiang listrik, pipa air, atau bangunan sekitar sebelum melintas.',
      'Ikuti arahan petugas evakuasi dan jangan mendekati lokasi kejadian hanya untuk menonton.',
      'Bantu tetangga lansia, anak-anak, dan penyandang disabilitas di pos pengungsian.',
    ],
  },
}

const EMERGENCY_NUMBERS = [
  { name: 'Basarnas (SAR)', number: '115', desc: 'Pertolongan & evakuasi darurat' },
  { name: 'Darurat Nasional', number: '112', desc: 'Layanan panggilan darurat terpadu' },
  { name: 'BNPB (Kebencanaan)', number: '117', desc: 'Pusat informasi & koordinasi bencana' },
  { name: 'PLN (Listrik)', number: '123', desc: 'Laporan kabel putus / gardu terendam' },
]

export default function MitigationPage() {
  const [activeTab, setActiveTab] = useState('flood')
  const guide = GUIDES[activeTab]

  return (
    <div className="flex-1 overflow-y-auto bg-slate-50 p-4 sm:p-6 lg:p-8">
      <div className="max-w-5xl mx-auto space-y-6 pb-10">
        {/* Header & Switch Tab */}
        <div className="bg-white rounded-2xl p-5 sm:p-6 shadow-sm border border-slate-200 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h2 className="text-2xl font-bold text-slate-900">Panduan Mitigasi Bencana</h2>
            <p className="text-sm text-slate-600 mt-1">
              Tindakan praktis yang mudah diikuti warga sebelum, saat, dan setelah bencana terjadi.
            </p>
          </div>

          <div className="inline-flex bg-slate-100 p-1 rounded-xl self-start md:self-auto">
            <button
              onClick={() => setActiveTab('flood')}
              className={`flex items-center gap-2 px-4 min-h-11 rounded-lg text-sm font-semibold transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-500 ${
                activeTab === 'flood'
                  ? 'bg-blue-600 text-white shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Waves className="w-4 h-4" />
              Banjir
            </button>
            <button
              onClick={() => setActiveTab('landslide')}
              className={`flex items-center gap-2 px-4 min-h-11 rounded-lg text-sm font-semibold transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-500 ${
                activeTab === 'landslide'
                  ? 'bg-amber-600 text-white shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Mountain className="w-4 h-4" />
              Tanah Longsor
            </button>
          </div>
        </div>

        {/* Judul Bencana Aktif */}
        <div>
          <h3 className="text-lg font-bold text-slate-900">{guide.title}</h3>
          <p className="text-sm text-slate-500">{guide.subtitle}</p>
        </div>

        {/* 3 Fase Mitigasi */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {/* Sebelum */}
          <div className="bg-white rounded-2xl p-5 shadow-sm border border-emerald-200">
            <div className="flex items-center gap-2.5 mb-4">
              <div className="p-2 rounded-lg bg-emerald-100 text-emerald-700">
                <ShieldCheck className="w-5 h-5" />
              </div>
              <div>
                <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-700">Fase 1</span>
                <h4 className="font-bold text-slate-900">Sebelum Bencana</h4>
              </div>
            </div>
            <ul className="space-y-2.5">
              {guide.before.map((item, idx) => (
                <li key={idx} className="flex items-start gap-2 text-sm text-slate-700">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>

          {/* Saat */}
          <div className="bg-white rounded-2xl p-5 shadow-sm border border-orange-200">
            <div className="flex items-center gap-2.5 mb-4">
              <div className="p-2 rounded-lg bg-orange-100 text-orange-700">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div>
                <span className="text-[11px] font-bold uppercase tracking-wider text-orange-700">Fase 2</span>
                <h4 className="font-bold text-slate-900">Saat Bencana</h4>
              </div>
            </div>
            <ul className="space-y-2.5">
              {guide.during.map((item, idx) => (
                <li key={idx} className="flex items-start gap-2 text-sm text-slate-700">
                  <CheckCircle2 className="w-4 h-4 text-orange-600 shrink-0 mt-0.5" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>

          {/* Setelah */}
          <div className="bg-white rounded-2xl p-5 shadow-sm border border-blue-200">
            <div className="flex items-center gap-2.5 mb-4">
              <div className="p-2 rounded-lg bg-blue-100 text-blue-700">
                <HeartHandshake className="w-5 h-5" />
              </div>
              <div>
                <span className="text-[11px] font-bold uppercase tracking-wider text-blue-700">Fase 3</span>
                <h4 className="font-bold text-slate-900">Setelah Bencana</h4>
              </div>
            </div>
            <ul className="space-y-2.5">
              {guide.after.map((item, idx) => (
                <li key={idx} className="flex items-start gap-2 text-sm text-slate-700">
                  <CheckCircle2 className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>

        {/* Nomor Darurat */}
        <div className="bg-slate-900 text-white rounded-2xl p-5 sm:p-6 shadow-md">
          <div className="flex items-center gap-2 mb-4">
            <Phone className="w-5 h-5 text-orange-400" />
            <h3 className="text-lg font-bold">Nomor Panggilan Darurat Penting</h3>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {EMERGENCY_NUMBERS.map((item) => (
              <a
                key={item.number}
                href={`tel:${item.number}`}
                className="bg-slate-800 hover:bg-slate-700 border border-slate-700 rounded-xl p-3.5 transition block"
              >
                <p className="text-xs text-slate-400">{item.name}</p>
                <p className="text-2xl font-extrabold text-orange-400 my-0.5">{item.number}</p>
                <p className="text-xs text-slate-300">{item.desc}</p>
              </a>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}