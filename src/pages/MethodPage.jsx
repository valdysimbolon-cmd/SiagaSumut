import { useState, useMemo } from 'react'
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Cell,
} from 'recharts'
import { Cpu, Database, Sliders, BarChart3, Info, Sparkles } from 'lucide-react'
import { getRiskMeta } from '../utils/riskHelpers'

// Data placeholder metrik & bobot fitur (nanti diambil dari tabel model_metadata di Supabase)
const FEATURE_IMPORTANCE = [
  { name: 'Akumulasi Hujan 3 Hari', weight: 42, color: '#2563eb' },
  { name: 'Curah Hujan Harian', weight: 26, color: '#3b82f6' },
  { name: 'Topografi (Lereng / Dataran)', weight: 20, color: '#f97316' },
  { name: 'Riwayat Kejadian (DIBI)', weight: 12, color: '#8b5cf6' },
]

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

    let explanation = ''
    if (score >= 76) {
      explanation = `Skenario menunjukkan risiko ${labelBencana} SANGAT TINGGI. Hujan lebat (${simRain} mm) berpadu dengan kondisi wilayah rentan (${simTerrain}%) dan riwayat ${simHistory} kali kejadian.`
    } else if (score >= 51) {
      explanation = `Skenario menunjukkan risiko ${labelBencana} TINGGI. Curah hujan ${simRain} mm cukup signifikan memicu genangan atau pergerakan tanah di area dengan kerentanan ${simTerrain}%.`
    } else if (score >= 26) {
      explanation = `Skenario menunjukkan risiko ${labelBencana} SEDANG. Waspada potensi gangguan lokal apabila hujan (${simRain} mm) berlangsung terus-menerus.`
    } else {
      explanation = `Skenario menunjukkan risiko ${labelBencana} RENDAH. Curah hujan (${simRain} mm) dan faktor wilayah masih dalam batas aman.`
    }

    return { score, meta, explanation }
  }, [simType, simRain, simTerrain, simHistory])

  return (
    <div className="flex-1 overflow-y-auto bg-slate-50 p-4 sm:p-6 lg:p-8">
      <div className="max-w-5xl mx-auto space-y-6 pb-10">
        {/* Judul */}
        <div className="bg-white rounded-2xl p-5 sm:p-6 shadow-sm border border-slate-200">
          <h2 className="text-2xl font-bold text-slate-900">Tentang Metode &amp; Transparansi AI</h2>
          <p className="text-sm text-slate-600 mt-1 leading-relaxed">
            SiagaSumut menggabungkan data prakiraan cuaca, kondisi topografi, dan riwayat bencana terbuka
            untuk menghasilkan skor risiko 0–100 yang mudah dipahami masyarakat awam.
          </p>
        </div>

        {/* Arsitektur AI 2 Lapis */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="bg-white rounded-2xl p-5 shadow-sm border border-slate-200">
            <div className="flex items-center gap-2.5 mb-3">
              <div className="p-2 rounded-lg bg-blue-100 text-blue-700">
                <Cpu className="w-5 h-5" />
              </div>
              <h3 className="font-bold text-slate-900">Lapisan 1: Machine Learning &amp; Rumus</h3>
            </div>
            <p className="text-sm text-slate-600 leading-relaxed">
              Model <strong>Random Forest</strong> dilatih dari kombinasi data curah hujan historis dan
              catatan kejadian bencana Sumatera Utara untuk mengestimasi probabilitas risiko banjir dan
              longsor secara terpisah, disertai model cadangan berbasis skor berbobot.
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
              Angka probabilitas dan faktor pemicunya diterjemahkan menjadi bahasa sehari-hari yang
              menjawab <em>&ldquo;Kenapa risikonya tinggi?&rdquo;</em> serta saran tindakan praktis, dengan
              template cadangan otomatis agar sistem selalu andal.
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
                  <span>Prakiraan Curah Hujan</span>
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
                      ? 'Kerentanan Dataran Rendah / Dekat Sungai'
                      : 'Kemiringan Lereng / Tebing'}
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
                  <span>Riwayat Kejadian di Wilayah (2 Tahun)</span>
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

        {/* Grafik Feature Importance & Metrik Evaluasi ML */}
        <div className="bg-white rounded-2xl p-5 sm:p-6 shadow-sm border border-slate-200 space-y-4">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-lg bg-purple-100 text-purple-700">
              <BarChart3 className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-slate-900">Pengaruh Faktor Risiko (Feature Importance)</h3>
              <p className="text-xs text-slate-500">
                Kontribusi relatif setiap variabel dalam estimasi model risiko *(akan disinkronkan dari pelatihan ML)*
              </p>
            </div>
          </div>

          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={FEATURE_IMPORTANCE}
                layout="vertical"
                margin={{ top: 5, right: 30, left: 20, bottom: 5 }}
              >
                <CartesianGrid strokeDasharray="3 3" horizontal={false} />
                <XAxis type="number" domain={[0, 50]} unit="%" tick={{ fontSize: 12 }} />
                <YAxis type="category" dataKey="name" width={170} tick={{ fontSize: 12 }} />
                <Tooltip formatter={(val) => [`${val}%`, 'Bobot Pengaruh']} />
                <Bar dataKey="weight" radius={[0, 6, 6, 0]} barSize={26}>
                  {FEATURE_IMPORTANCE.map((entry, index) => (
                    <Cell key={index} fill={entry.color} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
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
              <li>Prakiraan &amp; histori curah hujan: <strong>Open-Meteo API</strong></li>
              <li>Riwayat kejadian bencana: <strong>DIBI BNPB</strong></li>
              <li>Data elevasi &amp; lereng: <strong>SRTM Topografi</strong></li>
              <li>Peta dasar &amp; batas wilayah: <strong>OpenStreetMap &amp; GADM</strong></li>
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