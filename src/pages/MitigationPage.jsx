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
import { EMERGENCY_NUMBERS, GUIDES } from '../data/mitigationGuidance'

export default function MitigationPage() {
  const [activeTab, setActiveTab] = useState(
    () => window.location.hash.startsWith('#landslide-') ? 'landslide' : 'flood',
  )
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
          <div id={`${activeTab}-before`} className="bg-white rounded-2xl p-5 shadow-sm border border-emerald-200">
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
          <div id={`${activeTab}-during`} className="bg-white rounded-2xl p-5 shadow-sm border border-orange-200">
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
          <div id={`${activeTab}-after`} className="bg-white rounded-2xl p-5 shadow-sm border border-blue-200">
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