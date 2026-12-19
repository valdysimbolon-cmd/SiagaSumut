import { useState, useMemo } from 'react'
import { Cpu, Database, Sliders, Info, Sparkles, CircleCheck, CircleDashed } from 'lucide-react'
import { getRiskMeta } from '../utils/riskHelpers'

export default function MethodPage() {
  // State untuk Simulator Skenario (What-If Simulator)
  const [simType, setSimType] = useState('flood') // 'flood' | 'landslide'
  const [simRain, setSimRain] = useState(65) // mm/hari
  const [simTerrain, setSimTerrain] = useState(60) // kerentanan lereng / dataran rendah (0-100)
  const [simHistory, setSimHistory] = useState(6) // jumlah kejadian 2 tahun terakhir (0-15)

  const simResult = useMemo(() => {
    // Rumus berbobot transparan untuk simulasi (0-100)
    const rainScore = Math.min(100, (simRain / 120) * 100)
    const historyScore = Math.min(100, (simHistory / 12) * 100)

    const rawScore =
      simType === 'flood'
        ? rainScore * 0.55 + simTerrain * 0.25 + historyScore * 0.2
        : rainScore * 0.45 + simTerrain * 0.4 + historyScore * 0.15

    const score = Math.max(5, Math.min(99, Math.round(rawScore)))
    const meta = getRiskMeta(score)
    const labelBencana = simType === 'flood' ? 'banjir' : 'tanah longsor'

    const explanation =
      score >= 76
        ? `Skenario simulasi menunjukkan risiko ${labelBencana} sangat tinggi. Nilai hujan contoh ${simRain} mm, kerentanan ${simTerrain}%, dan riwayat contoh ${simHistory} kali.`
        : score >= 51
          ? `Skenario simulasi menunjukkan risiko ${labelBencana} tinggi. Nilai hujan contoh ${simRain} mm dan kerentanan ${simTerrain}%.`
          : score >= 26
            ? `Skenario simulasi menunjukkan risiko ${labelBencana} sedang. Nilai hujan contoh ${simRain} mm.`
            : `Skenario simulasi menunjukkan risiko ${labelBencana} rendah berdasarkan nilai masukan contoh.`

    return { score, meta, explanation }
  }, [simType, simRain, simTerrain, simHistory])

  return (
    <div className="flex-1 overflow-y-auto bg-slate-50 p-4 sm:p-6 lg:p-8">
      <div className="max-w-5xl mx-auto space-y-6 pb-10">
        {/* Judul */}
        <div className="bg-white rounded-2xl p-5 sm:p-6 shadow-sm border border-slate-200">
          <h2 className="text-2xl font-bold text-slate-900">Tentang Metode &amp; Transparansi AI</h2>
          <p className="text-sm text-slate-600 mt-1 leading-relaxed">
            Versi saat ini adalah prototipe simulasi. Skor pada peta dan simulator belum memakai prakiraan
            cuaca langsung, data topografi terolah, atau riwayat bencana yang terintegrasi.
          </p>
        </div>

        {/* Arsitektur AI 2 Lapis */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="bg-white rounded-2xl p-5 shadow-sm border border-slate-200">
            <div className="flex items-center gap-2.5 mb-3">
              <div className="p-2 rounded-lg bg-blue-100 text-blue-700">
                <Cpu className="w-5 h-5" />
              </div>
              <h3 className="font-bold text-slate-900">Lapisan 1: Machine Learning</h3>
            </div>
            <p className="text-sm text-slate-600 leading-relaxed">
              <strong>Belum aktif.</strong> Random Forest dan model pembanding masih berupa rencana.
              Proyek belum memiliki dataset pelatihan, evaluasi, atau inference. Perhitungan yang
              tersedia di bawah ini hanya simulator frontend, bukan skor produksi.
            </p>
          </div>

          <div className="bg-white rounded-2xl p-5 shadow-sm border border-slate-200">
            <div className="flex items-center gap-2.5 mb-3">
              <div className="p-2 rounded-lg bg-orange-100 text-orange-700">
                <Sparkles className="w-5 h-5" />
              </div>
              <h3 className="font-bold text-slate-900">Lapisan 2: Penjelasan Otomatis (LLM)</h3>
            </div>
            <p className="text-sm text-slate-600 leading-relaxed">
              <strong>Belum aktif.</strong> Penjelasan peta saat ini menggunakan template lokal atas
              skor simulasi. Integrasi LLM baru dapat dilakukan setelah tersedia data terverifikasi;
              template akan menjadi fallback, bukan bukti bahwa LLM sudah berjalan.
            </p>
          </div>
        </div>

        {/* SIMULATOR SKENARIO (WHAT-IF) */}
        <div className="bg-white rounded-2xl p-5 sm:p-6 shadow-sm border border-slate-200 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="p-2 rounded-lg bg-slate-900 text-white">
                <Sliders className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-bold text-slate-900">Simulator Uji Skenario Risiko</h3>
                <p className="text-xs text-slate-500">
                  Geser parameter di bawah untuk menguji bagaimana perubahan cuaca memengaruhi skor risiko.
                </p>
              </div>
            </div>

            <div className="inline-flex bg-slate-100 p-1 rounded-xl self-start">
              <button
                onClick={() => setSimType('flood')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                  simType === 'flood' ? 'bg-slate-900 text-white' : 'text-slate-600'
                }`}
              >
                Simulasi Banjir
              </button>
              <button
                onClick={() => setSimType('landslide')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                  simType === 'landslide' ? 'bg-slate-900 text-white' : 'text-slate-600'
                }`}
              >
                Simulasi Longsor
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-center">
            {/* Kontrol Slider */}
            <div className="space-y-4">
              <div>
                <div className="flex justify-between text-sm font-medium text-slate-700 mb-1">
                  <span>Curah Hujan Skenario</span>
                  <span className="font-bold text-blue-600">{simRain} mm/hari</span>
                </div>
                <input
                  type="range"
                  min="0"
                  max="150"
                  value={simRain}
                  onChange={(e) => setSimRain(Number(e.target.value))}
                  className="w-full accent-slate-900 cursor-pointer"
                />
                <div className="flex justify-between text-[11px] text-slate-400">
                  <span>0 mm (Cerah)</span>
                  <span>50 mm (Lebat)</span>
                  <span>150 mm (Ekstrem)</span>
                </div>
              </div>

              <div>
                <div className="flex justify-between text-sm font-medium text-slate-700 mb-1">
                  <span>
                    {simType === 'flood'
                      ? 'Kerentanan Dataran Rendah / Dekat Sungai (contoh)'
                      : 'Kemiringan Lereng / Tebing (contoh)'}
                  </span>
                  <span className="font-bold text-orange-600">{simTerrain}%</span>
                </div>
                <input
                  type="range"
                  min="0"
                  max="100"
                  value={simTerrain}
                  onChange={(e) => setSimTerrain(Number(e.target.value))}
                  className="w-full accent-slate-900 cursor-pointer"
                />
              </div>

              <div>
                <div className="flex justify-between text-sm font-medium text-slate-700 mb-1">
                  <span>Riwayat Kejadian (contoh, 2 Tahun)</span>
                  <span className="font-bold text-purple-600">{simHistory} kali</span>
                </div>
                <input
                  type="range"
                  min="0"
                  max="15"
                  value={simHistory}
                  onChange={(e) => setSimHistory(Number(e.target.value))}
                  className="w-full accent-slate-900 cursor-pointer"
                />
              </div>
            </div>

            {/* Output Simulator */}
            <div className="bg-slate-50 border border-slate-200 rounded-2xl p-5 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Hasil Estimasi Simulasi
                </span>
                <span className={`px-3 py-1 rounded-full text-sm font-bold border ${simResult.meta.badgeClass}`}>
                  {simResult.meta.level} ({simResult.score}/100)
                </span>
              </div>
              <div className="w-full h-3 bg-slate-200 rounded-full overflow-hidden">
                <div
                  className="h-full transition-all duration-200 rounded-full"
                  style={{
                    width: `${simResult.score}%`,
                    backgroundColor: simResult.meta.color,
                  }}
                />
              </div>
              <p className="text-sm text-slate-700 leading-relaxed">{simResult.explanation}</p>
            </div>
          </div>
        </div>

        <div className="bg-white rounded-2xl p-5 sm:p-6 shadow-sm border border-slate-200 space-y-4">
          <div>
            <h3 className="font-bold text-slate-900">Status implementasi metode</h3>
            <p className="text-sm text-slate-600 mt-1">
              Bagian yang belum aktif ditampilkan sebagai rencana agar tidak tertukar dengan hasil sistem.
            </p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="flex items-start gap-2 rounded-xl bg-emerald-50 border border-emerald-200 p-4">
              <CircleCheck className="w-5 h-5 text-emerald-700 shrink-0" />
              <div>
                <p className="text-sm font-bold text-emerald-950">Aktif: simulasi frontend</p>
                <p className="text-sm text-emerald-900 mt-1">
                  Slider menghitung contoh skenario dengan rumus lokal. Hasilnya bukan prakiraan wilayah.
                </p>
              </div>
            </div>
            <div className="flex items-start gap-2 rounded-xl bg-slate-50 border border-slate-200 p-4">
              <CircleDashed className="w-5 h-5 text-slate-500 shrink-0" />
              <div>
                <p className="text-sm font-bold text-slate-900">Rencana: ML dan LLM</p>
                <p className="text-sm text-slate-600 mt-1">
                  Belum ada hasil pelatihan, metrik evaluasi, feature importance model, ataupun panggilan LLM.
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Sumber Data & Keterbatasan (Disclaimer) */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="bg-white rounded-2xl p-5 shadow-sm border border-slate-200">
            <div className="flex items-center gap-2 mb-3">
              <Database className="w-5 h-5 text-slate-700" />
              <h3 className="font-bold text-slate-900">Sumber Data Terbuka</h3>
            </div>
            <ul className="text-sm text-slate-600 space-y-1.5 list-disc list-inside">
              <li>
                Prakiraan hujan:{' '}
                <strong>
                  <a href="https://open-meteo.com/en/docs" target="_blank" rel="noreferrer">
                    Open-Meteo Forecast API
                  </a>{' '}
                  — akses 33 titik teruji, belum dipakai skor peta
                </strong>
              </li>
              <li>
                Riwayat bencana:{' '}
                <strong>
                  <a href="https://dibi.bnpb.go.id/" target="_blank" rel="noreferrer">
                    DIBI BNPB
                  </a>{' '}
                  — dashboard terakses, dataset belum diverifikasi atau diimpor
                </strong>
              </li>
              <li>
                Elevasi:{' '}
                <strong>
                  <a href="https://open-meteo.com/en/docs/elevation-api" target="_blank" rel="noreferrer">
                    Copernicus DEM GLO-90 melalui Open-Meteo
                  </a>{' '}
                  — sampel titik, bukan data kemiringan lereng
                </strong>
              </li>
              <li>
                Batas wilayah:{' '}
                <strong>
                  <a href="https://www.geoboundaries.org/" target="_blank" rel="noreferrer">
                    GeoBoundaries ADM2
                  </a>{' '}
                  (IDN-ADM2-22746128, 2020; sumber BPS, WFP, OCHA ROAP; CC BY 3.0 IGO)
                </strong>
              </li>
              <li>
                Peta dasar: <strong>OpenStreetMap</strong>; lokasi referensi:{' '}
                <strong>
                  <a href="https://open-meteo.com/en/docs/geocoding-api" target="_blank" rel="noreferrer">
                    Open-Meteo Geocoding / GeoNames
                  </a>
                </strong>
              </li>
            </ul>
          </div>

          <div className="bg-amber-50 rounded-2xl p-5 border border-amber-200">
            <div className="flex items-center gap-2 mb-3">
              <Info className="w-5 h-5 text-amber-700" />
              <h3 className="font-bold text-amber-950">Keterbatasan &amp; Disclaimer</h3>
            </div>
            <p className="text-sm text-amber-900/90 leading-relaxed">
              Estimasi saat ini disajikan pada tingkat <strong>Kabupaten/Kota (33 wilayah)</strong> sehingga
              kondisi lokal per kecamatan bisa bervariasi. SiagaSumut adalah sistem pendukung informasi
              kesiapsiagaan warga, <strong>bukan pengganti</strong> peringatan dini resmi dari{' '}
              <strong>BMKG</strong> maupun <strong>BPBD</strong>.
            </p>
          </div>
        </div>
      </div>
    </div>
  )
}