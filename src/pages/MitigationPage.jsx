import { useState } from 'react'
import {
  Waves,
  Mountain,
  ShieldCheck,
  AlertTriangle,
  HeartHandshake,
  Phone,
  CheckCircle2,
  ArrowUpRight,
} from 'lucide-react'
import { Link } from 'react-router-dom'
import { EMERGENCY_NUMBERS, GUIDES } from '../data/mitigationGuidance'

export default function MitigationPage() {
  const [activeTab, setActiveTab] = useState(
    () => window.location.hash.startsWith('#landslide-') ? 'landslide' : 'flood',
  )
  const guide = GUIDES[activeTab]

  return (
    <div className="flex-1 overflow-y-auto bg-white px-4 py-6 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-[1240px] space-y-8 pb-10">
        <section className="rounded-[2rem] border border-emerald-100 bg-emerald-50 p-5 sm:p-8 lg:p-10">
          <div className="grid gap-8 lg:grid-cols-[1.05fr_0.95fr] lg:items-center">
            <div>
              <span className="inline-flex items-center gap-2 rounded-full border border-emerald-100 bg-white px-3 py-1 text-xs font-semibold text-emerald-950">
                <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-emerald-800" />
                Panduan Keselamatan &amp; Kesiapsiagaan
              </span>
              <h1 className="mt-4 text-3xl font-bold leading-tight tracking-tight text-emerald-950 sm:text-4xl">
                Langkah Nyata Menghadapi Risiko Banjir &amp; Longsor
              </h1>
              <p className="mt-4 max-w-2xl text-sm leading-relaxed text-slate-600 sm:text-base">
                Kesiapsiagaan keluarga dimulai sebelum hujan deras turun. Gunakan panduan ini
                dan utamakan arahan resmi dari BMKG, BNPB, BPBD, serta petugas setempat.
              </p>
              <Link
                to="/"
                className="mt-5 inline-flex min-h-12 items-center gap-3 rounded-full bg-emerald-950 pl-5 pr-2 text-sm font-semibold text-white transition hover:bg-emerald-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-800"
              >
                Pantau Peta Sekarang
                <span className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-lime-300 text-emerald-950">
                  <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
                </span>
              </Link>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <article className="flex items-start gap-4 rounded-3xl border border-emerald-100 bg-white p-5 shadow-sm">
                <span className="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-emerald-950 text-lime-300">
                  <ShieldCheck className="h-5 w-5" aria-hidden="true" />
                </span>
                <div>
                  <h2 className="font-bold text-emerald-950">Tas Siaga Bencana</h2>
                  <p className="mt-1 text-sm leading-relaxed text-slate-600">
                    Simpan dokumen penting, obat, senter, baterai cadangan, dan air minum di tempat yang mudah diraih.
                  </p>
                </div>
              </article>
              <article className="flex items-start gap-4 rounded-3xl border border-emerald-100 bg-white p-5 shadow-sm">
                <span className="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-emerald-950 text-lime-300">
                  <Phone className="h-5 w-5" aria-hidden="true" />
                </span>
                <div>
                  <h2 className="font-bold text-emerald-950">Rujukan Resmi</h2>
                  <p className="mt-1 text-sm leading-relaxed text-slate-600">
                    Ikuti peringatan dini cuaca ekstrem BMKG dan arahan evakuasi resmi BNPB, BPBD, serta petugas setempat.
                  </p>
                </div>
              </article>
            </div>
          </div>
        </section>

        <section aria-labelledby="mitigation-phases-heading" className="space-y-5">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
            <div>
              <h2 id="mitigation-phases-heading" className="text-2xl font-bold tracking-tight text-emerald-950 sm:text-3xl">
                Tindakan Sebelum, Saat, &amp; Sesudah Bencana
              </h2>
              <h3 className="mt-2 font-semibold text-emerald-900">{guide.title}</h3>
              <p className="mt-1 text-sm leading-relaxed text-slate-600">{guide.subtitle}</p>
            </div>

            <div className="inline-flex self-start rounded-full border border-emerald-100 bg-emerald-50 p-1">
              <button
                type="button"
                aria-pressed={activeTab === 'flood'}
                onClick={() => setActiveTab('flood')}
                className={`flex min-h-11 items-center gap-2 rounded-full px-4 text-sm font-semibold transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-800 ${
                  activeTab === 'flood'
                    ? 'bg-emerald-950 text-lime-300 shadow-sm'
                    : 'text-emerald-900 hover:bg-white'
                }`}
              >
                <Waves className="h-4 w-4" aria-hidden="true" />
                Banjir
              </button>
              <button
                type="button"
                aria-pressed={activeTab === 'landslide'}
                onClick={() => setActiveTab('landslide')}
                className={`flex min-h-11 items-center gap-2 rounded-full px-4 text-sm font-semibold transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-800 ${
                  activeTab === 'landslide'
                    ? 'bg-emerald-950 text-lime-300 shadow-sm'
                    : 'text-emerald-900 hover:bg-white'
                }`}
              >
                <Mountain className="h-4 w-4" aria-hidden="true" />
                Tanah Longsor
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <article id={`${activeTab}-before`} className="rounded-3xl border border-emerald-100 bg-white p-5 shadow-sm sm:p-6">
              <div className="mb-4 flex items-center gap-3">
                <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-emerald-950 text-lime-300">
                  <ShieldCheck className="h-5 w-5" aria-hidden="true" />
                </span>
                <div>
                  <span className="text-xs font-bold uppercase tracking-wide text-emerald-800">Fase 1</span>
                  <h3 className="font-bold text-emerald-950">Sebelum Bencana</h3>
                </div>
              </div>
              <ul className="space-y-3">
                {guide.before.map((item, idx) => (
                  <li key={idx} className="flex items-start gap-2.5 text-sm leading-relaxed text-slate-600">
                    <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 rounded-full bg-lime-300 p-0.5 text-emerald-950" aria-hidden="true" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </article>

            <article id={`${activeTab}-during`} className="rounded-3xl border border-emerald-100 bg-white p-5 shadow-sm sm:p-6">
              <div className="mb-4 flex items-center gap-3">
                <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-emerald-950 text-lime-300">
                  <AlertTriangle className="h-5 w-5" aria-hidden="true" />
                </span>
                <div>
                  <span className="text-xs font-bold uppercase tracking-wide text-emerald-800">Fase 2</span>
                  <h3 className="font-bold text-emerald-950">Saat Bencana</h3>
                </div>
              </div>
              <ul className="space-y-3">
                {guide.during.map((item, idx) => (
                  <li key={idx} className="flex items-start gap-2.5 text-sm leading-relaxed text-slate-600">
                    <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 rounded-full bg-lime-300 p-0.5 text-emerald-950" aria-hidden="true" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </article>

            <article id={`${activeTab}-after`} className="rounded-3xl border border-emerald-100 bg-white p-5 shadow-sm sm:p-6">
              <div className="mb-4 flex items-center gap-3">
                <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-emerald-950 text-lime-300">
                  <HeartHandshake className="h-5 w-5" aria-hidden="true" />
                </span>
                <div>
                  <span className="text-xs font-bold uppercase tracking-wide text-emerald-800">Fase 3</span>
                  <h3 className="font-bold text-emerald-950">Sesudah Bencana</h3>
                </div>
              </div>
              <ul className="space-y-3">
                {guide.after.map((item, idx) => (
                  <li key={idx} className="flex items-start gap-2.5 text-sm leading-relaxed text-slate-600">
                    <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 rounded-full bg-lime-300 p-0.5 text-emerald-950" aria-hidden="true" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </article>
          </div>
        </section>

        <section className="rounded-3xl bg-emerald-950 p-5 text-white shadow-sm sm:p-7">
          <div className="mb-4 flex items-center gap-3">
            <span className="inline-flex h-11 w-11 items-center justify-center rounded-full bg-white/10 text-lime-300">
              <Phone className="h-5 w-5" aria-hidden="true" />
            </span>
            <h2 className="text-lg font-bold text-lime-300">Nomor Panggilan Darurat Penting</h2>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {EMERGENCY_NUMBERS.map((item) => (
              <a
                key={item.number}
                href={`tel:${item.number}`}
                className="block rounded-2xl border border-white/15 bg-white/5 p-4 transition hover:bg-white/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lime-300"
              >
                <p className="text-xs text-emerald-100">{item.name}</p>
                <p className="my-1 text-2xl font-extrabold text-lime-300">{item.number}</p>
                <p className="text-xs text-emerald-100">{item.desc}</p>
              </a>
            ))}
          </div>
        </section>
      </div>
    </div>
  )
}