import { useState, useMemo, useEffect } from 'react'
import { Cpu, Database, Sliders, Info, Sparkles, CircleCheck, CircleDashed } from 'lucide-react'
import { getRiskMeta } from '../utils/riskHelpers'

const panelClassName = 'ss-card border border-emerald-100 bg-white p-5 shadow-sm sm:p-6'

export default function MethodPage() {
  // State untuk Simulator Skenario (What-If Simulator)
  const [simType, setSimType] = useState('flood') // 'flood' | 'landslide'
  const [simRain, setSimRain] = useState(65) // mm/hari
  const [simRain3d, setSimRain3d] = useState(130)
  const [simRain7d, setSimRain7d] = useState(180)
  const [simTerrain, setSimTerrain] = useState(60) // kerentanan lereng / dataran rendah (0-100)
  const [simHistoryScore, setSimHistoryScore] = useState(50)
  const [mlReport, setMlReport] = useState(null)
  const [mlReportError, setMlReportError] = useState(false)
  const [dailyMlReport, setDailyMlReport] = useState(null)
  const [dailyMlReportError, setDailyMlReportError] = useState(false)

  useEffect(() => {
    const controller = new AbortController()
    fetch('/data/ml-annual-reported-events-evaluation.json', { signal: controller.signal })
      .then((response) => {
        if (!response.ok) throw new Error('Eksperimen ML belum tersedia.')
        return response.json()
      })
      .then(setMlReport)
      .catch((error) => {
        if (error.name !== 'AbortError') setMlReportError(true)
      })
    return () => controller.abort()
  }, [])

  useEffect(() => {
    const controller = new AbortController()
    fetch('/data/ml-daily-reported-events-evaluation.json', { signal: controller.signal })
      .then((response) => {
        if (!response.ok) throw new Error('Eksperimen ML harian belum tersedia.')
        return response.json()
      })
      .then(setDailyMlReport)
      .catch((error) => {
        if (error.name !== 'AbortError') setDailyMlReportError(true)
      })
    return () => controller.abort()
  }, [])

  const simResult = useMemo(() => {
    const rainTodayScore = Math.min(100, (simRain / 150) * 100)
    const rain3dScore = Math.min(100, (simRain3d / 250) * 100)
    const rain7dScore = Math.min(100, (simRain7d / 300) * 100)

    const rawScore =
      simType === 'flood'
        ? rainTodayScore * 0.4 + rain3dScore * 0.25 + rain7dScore * 0.1
          + simTerrain * 0.15 + simHistoryScore * 0.1
        : rainTodayScore * 0.3 + rain3dScore * 0.3 + rain7dScore * 0.15
          + simTerrain * 0.2 + simHistoryScore * 0.05

    const score = Math.max(0, Math.min(100, Math.round(rawScore * 100) / 100))
    const meta = getRiskMeta(score)
    const labelBencana = simType === 'flood' ? 'banjir' : 'tanah longsor'

    const explanation =
      score >= 76
        ? `Skenario simulasi menunjukkan indeks ${labelBencana} sangat tinggi. Hujan harian ${simRain} mm, akumulasi 3 hari ${simRain3d} mm, dan kerentanan ${simTerrain}%.`
        : score >= 51
          ? `Skenario simulasi menunjukkan indeks ${labelBencana} tinggi. Hujan harian ${simRain} mm dan akumulasi 3 hari ${simRain3d} mm.`
          : score >= 26
            ? `Skenario simulasi menunjukkan indeks ${labelBencana} sedang berdasarkan hujan dan indeks wilayah contoh.`
            : `Skenario simulasi menunjukkan indeks ${labelBencana} rendah berdasarkan nilai masukan contoh.`

    return { score, meta, explanation }
  }, [simType, simRain, simRain3d, simRain7d, simTerrain, simHistoryScore])

  return (
    <div className="flex-1 overflow-y-auto bg-white px-4 py-6 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-[1240px] space-y-6 pb-10">
        {/* Judul */}
        <section className="ss-card-alt border border-emerald-100 bg-emerald-50 p-5 sm:p-8">
          <span className="inline-flex items-center gap-2 ss-tag border border-emerald-100 bg-white px-3 py-1 text-xs font-semibold text-emerald-950">
            <span aria-hidden="true" className="h-1.5 w-1.5 rotate-45 bg-emerald-800" />
            Transparansi Metode
          </span>
          <h1 className="mt-3 text-3xl font-bold tracking-tight text-emerald-950 sm:text-4xl">
            Metode &amp; Transparansi Skor
          </h1>
          <p className="mt-2 max-w-4xl text-sm leading-relaxed text-slate-600 sm:text-base">
            Peta menggunakan skor formula jika prakiraan dari backend tersedia; bila tidak, peta tetap
            menampilkan simulasi secara eksplisit. Skor formula adalah indeks indikatif, bukan probabilitas
            terkalibrasi atau peringatan resmi.
          </p>
        </section>

        <section className={panelClassName}>
          <h2 className="font-bold text-emerald-950">Alur data dan penjelasan</h2>
          <ol className="mt-3 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-sm">
            {[
              ['Sumber', 'Open-Meteo, profil 33 wilayah, DEM, dan agregat DIBI'],
              ['Pipeline', 'Validasi data dan hitung indeks formula-v1'],
              ['Penyimpanan/API', 'Cache forecast dan Supabase; API menyajikan record terbaru'],
              ['Tampilan', 'Peta dan panel; penjelasan LLM tervalidasi atau template'],
            ].map(([title, detail], index) => (
              <li key={title} className="relative ss-panel border border-emerald-100 bg-emerald-50 p-4">
                <span className="text-[11px] font-bold uppercase tracking-wide text-emerald-800">
                  Langkah {index + 1}
                </span>
                <h3 className="mt-1 font-semibold text-emerald-950">{title}</h3>
                <p className="mt-1 text-xs leading-relaxed text-slate-700">{detail}</p>
              </li>
            ))}
          </ol>
        </section>

        <section className={panelClassName}>
          <h2 className="font-bold text-emerald-950">Arti status data peta</h2>
          <p className="mt-1 text-sm leading-relaxed text-slate-600">
            Status dihitung untuk tanggal yang dipilih. Skor tetap indeks indikatif, bukan probabilitas
            atau peringatan resmi.
          </p>
          <dl className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
            {[
                ['Live', 'Semua 33 wilayah memiliki record banjir dan longsor berstatus live. Timestamp yang hilang, di masa depan, atau lebih dari 12 jam membuat label berubah menjadi Data tersimpan (lama).'],
                ['Fallback', 'Pasangan data lengkap, tetapi setidaknya satu record memakai cache pipeline/API, bukan hasil live terbaru. Di antarmuka ditampilkan sebagai "Data tersimpan".'],
                ['Parsial', 'Pasangan wilayah/bahaya tidak lengkap atau status record tidak lengkap; nilai yang tidak tersedia memakai simulasi.'],
                ['Simulasi', 'API tidak memiliki record untuk tanggal tersebut, atau hanya record simulasi yang tersedia. Nilai ini bukan prakiraan aktual.'],
                ['Error', 'Permintaan API gagal tanpa cache browser yang dapat digunakan; peta menampilkan simulasi lokal dan menyediakan coba lagi.'],
                ['Cache lokal/Offline', 'API tidak dipakai dan snapshot browser terakhir ditampilkan sebagai data tersimpan di perangkat; waktu sumber dan waktu penyimpanan dibedakan.'],
                ['Memuat', 'Permintaan API masih berlangsung dan belum ada cache browser yang dapat ditampilkan.'],
              ].map(([label, detail]) => (
              <div key={label} className="ss-panel-alt border border-emerald-100 bg-emerald-50 p-4">
                <dt className="font-semibold text-emerald-950">{label}</dt>
                <dd className="mt-1 text-xs leading-relaxed text-slate-700">{detail}</dd>
              </div>
            ))}
          </dl>
        </section>

        {/* Komponen skor dan penjelasan */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className={panelClassName}>
            <div className="flex items-center gap-2.5 mb-3">
              <div className="flex h-10 w-10 items-center justify-center ss-icon bg-emerald-950 text-lime-300">
                <Cpu className="w-5 h-5" />
              </div>
              <h2 className="font-bold text-emerald-950">Lapisan 1: Machine Learning</h2>
            </div>
            <p className="text-sm text-slate-600 leading-relaxed">
              <strong>Eksperimen tersedia, bukan skor risiko harian.</strong> Model tahunan mempelajari
              catatan DIBI per wilayah, bukan skor utama.
              Panel menampilkan persentase pembanding Logistic Regression dan Random Forest untuk
              catatan DIBI tahun 2026; nilai ini bukan probabilitas kejadian bencana. Skor operasional
              tetap memakai <code>formula-v1</code> dan tidak digabung dengan pembanding. Eksperimen
              harian juga tersedia, tetapi label DIBI tercatat/tidak tercatat belum tervalidasi sebagai
              kejadian aktual.
            </p>
          </div>

          <div className={panelClassName}>
            <div className="flex items-center gap-2.5 mb-3">
              <div className="flex h-10 w-10 items-center justify-center ss-icon bg-emerald-950 text-lime-300">
                <Sparkles className="w-5 h-5" />
              </div>
              <h2 className="font-bold text-emerald-950">Lapisan 2: Penjelasan Otomatis (LLM)</h2>
            </div>
            <p className="text-sm text-slate-600 leading-relaxed">
              <strong>Template aktif; provider LLM opsional pada pipeline refresh.</strong> Request
              halaman hanya membaca penjelasan tersimpan, tidak memanggil LLM. Backend dapat memakai
              Groq atau Gemini dengan key rahasia; output yang menambah angka, level, atau saran di luar
              fakta ditolak. Jika provider gagal, template dipakai dan tercatat pada
              <code className="ml-1">explanationSource</code>.
            </p>
          </div>
        </div>

        <section id="daily-ml" className={`${panelClassName} space-y-4`}>
          <div>
            <h2 className="font-bold text-emerald-950">Evaluasi eksperimen ML harian</h2>
            <p className="mt-1 text-sm text-slate-600">
              Target adalah catatan DIBI per wilayah-hari. Cuaca ERA5 dan riwayat yang dipakai sebagai
              fitur hanya berasal dari hari sebelum target; pemisahan waktu dan kalibrasi juga dilakukan
              sebelum pengujian.
            </p>
          </div>
          {dailyMlReportError && (
            <p className="text-sm text-red-700" role="status">Laporan evaluasi ML harian tidak tersedia.</p>
          )}
          {!dailyMlReport && !dailyMlReportError && (
            <p className="text-sm text-slate-500" role="status">Memuat laporan evaluasi harian...</p>
          )}
          {dailyMlReport && Object.entries(dailyMlReport.hazards).map(([hazard, result]) => {
            const label = hazard === 'flood' ? 'Banjir' : 'Longsor'
            const comparisonRows = [
              { name: result.baseline.name, metrics: result.baseline.metrics },
              { name: result.formulaBaseline.name, metrics: result.formulaBaseline.metrics },
              ...Object.entries(result.models).map(([model, data]) => ({
                name: model === 'random_forest' ? 'Random Forest' : 'Logistic Regression',
                metrics: data.metrics,
                calibration: true,
              })),
            ]
            return (
              <div key={hazard} className="ss-panel border border-emerald-100 p-4 space-y-3">
                <div>
                  <h3 className="font-semibold text-emerald-950">{label}</h3>
                  <p className="text-xs text-slate-600">
                    {dailyMlReport.datasetQuality[hazard].rows} baris wilayah-hari;
                    {' '}{dailyMlReport.datasetQuality[hazard].positiveReportedEventDays} hari positif
                    ({dailyMlReport.datasetQuality[hazard].reportedEventRecords} record DIBI).
                    {' '}Fit {result.fitRows} baris, kalibrasi {result.calibrationRows}, uji
                    {' '}{result.testRows} baris dengan {result.testPositiveRows} hari positif
                    ({result.testPeriod.startYear}–{result.testPeriod.endYear}).
                  </p>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[700px] text-left text-xs">
                    <caption className="sr-only">Perbandingan eksperimen harian {label}</caption>
                    <thead className="border-b text-slate-500">
                      <tr>
                        <th className="py-2 pr-3 font-medium">Pembanding</th>
                        <th className="px-2 py-2 font-medium">Precision</th>
                        <th className="px-2 py-2 font-medium">Recall</th>
                        <th className="px-2 py-2 font-medium">F1</th>
                        <th className="px-2 py-2 font-medium">PR-AUC</th>
                        <th className="px-2 py-2 font-medium">Brier</th>
                      </tr>
                    </thead>
                    <tbody>
                      {comparisonRows.map(({ name, metrics, calibration }) => (
                        <tr key={name} className="border-b last:border-0 text-slate-700">
                          <th className="py-2 pr-3 font-medium">{name}</th>
                          <td className="px-2 py-2">{metrics.precision}</td>
                          <td className="px-2 py-2">{metrics.recall}</td>
                          <td className="px-2 py-2">{metrics.f1}</td>
                          <td className="px-2 py-2">{metrics.prAuc}</td>
                          <td className="px-2 py-2">{calibration ? metrics.brierScore : '—'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <details className="text-xs text-slate-600">
                  <summary className="cursor-pointer font-medium">Confusion matrix dan kalibrasi</summary>
                  <div className="mt-2 grid gap-2 sm:grid-cols-2">
                    {comparisonRows.map(({ name, metrics, calibration }) => (
                      <div key={name} className="ss-input bg-emerald-50 p-3">
                        <p className="font-semibold text-slate-800">{name}</p>
                        <p>
                          TN {metrics.confusionMatrix.trueNegative} · FP {metrics.confusionMatrix.falsePositive}
                        </p>
                        <p>
                          FN {metrics.confusionMatrix.falseNegative} · TP {metrics.confusionMatrix.truePositive}
                        </p>
                        {calibration && (
                          <p className="mt-1">
                            Prediksi/teramati per bin:{' '}
                            {metrics.calibrationBins.map((bin) => (
                              `${bin.meanPredictedReportedRate}/${bin.observedReportedRate} (n=${bin.rows})`
                            )).join('; ')}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                </details>
              </div>
            )
          })}
          {dailyMlReport && (
            <p className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
              Model harian tetap non-operasional: label “tidak tercatat” bukan bukti tidak ada bencana,
              dan skor model hanya mengukur catatan DIBI. ERA5 adalah reanalisis 0,25°, bukan pembacaan
              penakar hujan lokal. `mlScore` tetap null dan formula-v1 tetap dipakai di peta.
              {' '}Sumber: <a className="underline" href="https://dibi.bnpb.go.id/" target="_blank" rel="noreferrer">BNPB/DIBI</a>
              {' '}dan <a className="underline" href="https://open-meteo.com/" target="_blank" rel="noreferrer">Open-Meteo (CC BY 4.0)</a>.
            </p>
          )}
        </section>

        <section className={`${panelClassName} space-y-4`}>
          <div>
            <h2 className="font-bold text-emerald-950">Evaluasi eksperimen ML tahunan</h2>
            <p className="text-sm text-slate-600 mt-1">
              Eksperimen memakai pemisahan waktu: latih 2015–2022, uji 2023–2025. Label adalah
              keberadaan catatan DIBI, bukan bukti bahwa wilayah tanpa catatan bebas bencana.
            </p>
          </div>
          {mlReportError && (
            <p className="text-sm text-red-700" role="status">Laporan evaluasi ML tidak tersedia.</p>
          )}
          {!mlReport && !mlReportError && (
            <p className="text-sm text-slate-500" role="status">Memuat laporan evaluasi...</p>
          )}
          {mlReport && Object.entries(mlReport.hazards).map(([hazard, result]) => {
            const label = hazard === 'flood' ? 'Banjir' : 'Longsor'
            const rows = [
              { name: 'Persistensi catatan 3 tahun', metrics: result.baseline.metrics },
              ...Object.entries(result.models).map(([model, data]) => ({
                name: model === 'random_forest' ? 'Random Forest' : 'Logistic Regression',
                metrics: data.metrics,
              })),
            ]
            return (
              <div key={hazard} className="ss-panel-alt border border-emerald-100 p-4 space-y-3">
                <div>
                  <h3 className="font-semibold text-emerald-950">Klasifikasi catatan {label}</h3>
                  <p className="text-xs text-slate-500">
                    Dataset {mlReport.datasetQuality[hazard].rows} baris;{' '}
                    {mlReport.datasetQuality[hazard].rowsWithReportedEvents} positif sepanjang periode.
                    {' '}Latih {result.trainPeriod.startYear}–{result.trainPeriod.endYear}: {result.trainingRows}{' '}
                    baris ({result.trainingPositiveRows} positif); uji{' '}
                    {result.testPeriod.startYear}–{result.testPeriod.endYear}, {result.testRows} baris
                    ({result.testPositiveRows} positif).
                    {' '}{mlReport.datasetQuality[hazard].yearsWithoutSourceRecords} tahun-wilayah
                    tanpa record sumber pada periode dataset.
                  </p>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[560px] text-left text-xs">
                    <caption className="sr-only">
                      Perbandingan metrik evaluasi klasifikasi catatan {label}
                    </caption>
                    <thead className="text-slate-500 border-b">
                      <tr>
                        <th className="py-2 pr-3 font-medium">Model</th>
                        <th className="py-2 px-2 font-medium">Precision</th>
                        <th className="py-2 px-2 font-medium">Recall</th>
                        <th className="py-2 px-2 font-medium">F1</th>
                        <th className="py-2 px-2 font-medium">PR-AUC</th>
                      </tr>
                    </thead>
                    <tbody>
                      {rows.map(({ name, metrics }) => (
                        <tr key={name} className="border-b last:border-0 text-slate-700">
                          <th className="py-2 pr-3 font-medium">{name}</th>
                          <td className="py-2 px-2">{metrics.precision}</td>
                          <td className="py-2 px-2">{metrics.recall}</td>
                          <td className="py-2 px-2">{metrics.f1}</td>
                          <td className="py-2 px-2">{metrics.prAuc}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <details className="text-xs text-slate-600">
                  <summary className="cursor-pointer font-medium">Lihat confusion matrix</summary>
                  <div className="mt-2 grid gap-2 sm:grid-cols-3">
                    {rows.map(({ name, metrics }) => (
                      <div key={name} className="ss-input bg-emerald-50 p-3">
                        <p className="font-semibold text-slate-800">{name}</p>
                        <p>TN {metrics.confusionMatrix.trueNegative} · FP {metrics.confusionMatrix.falsePositive}</p>
                        <p>FN {metrics.confusionMatrix.falseNegative} · TP {metrics.confusionMatrix.truePositive}</p>
                      </div>
                    ))}
                  </div>
                </details>
                <div className="space-y-1 text-xs text-slate-600">
                  {Object.entries(result.models).map(([model, data]) => (
                    <p key={model}>
                      <strong>{model === 'random_forest' ? 'Random Forest' : 'Logistic Regression'}</strong>
                      {' '}feature importance ({data.featureImportanceMethod}):{' '}
                      {data.featureImportance
                        .map(({ feature, importance }) => `${feature} (${importance})`)
                        .join(', ')}.
                    </p>
                  ))}
                </div>
              </div>
            )
          })}
          {mlReport && (
            <p className="text-xs text-amber-900 bg-amber-50 border border-amber-200 rounded-lg p-3">
              Persentase pembanding pada panel wilayah adalah estimasi catatan DIBI tahunan, bukan skor
              risiko harian. Label nol hanya berarti record tidak ada di ekspor, bukan bukti kejadian
              tidak terjadi. Skor peta tetap formula-v1 dan tidak dipengaruhi ML.
              {' '}Backtest khusus November 2026 belum dapat dihitung: arsip input formula harian serta
              label DIBI untuk periode itu tidak tersedia di sumber yang disimpan.
            </p>
          )}
        </section>

        {/* SIMULATOR SKENARIO (WHAT-IF) */}
        <section className={`${panelClassName} space-y-5`}>
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="flex h-10 w-10 items-center justify-center ss-icon bg-emerald-950 text-lime-300">
                <Sliders className="w-5 h-5" />
              </div>
              <div>
                <h2 className="font-bold text-emerald-950">Simulator Uji Skenario Risiko</h2>
                <p className="text-xs text-slate-500">
                  Geser parameter di bawah untuk menguji bagaimana perubahan cuaca memengaruhi skor risiko.
                </p>
              </div>
            </div>

            <div className="inline-flex ss-btn border border-emerald-100 bg-emerald-50 p-1 self-start">
              <button
                onClick={() => setSimType('flood')}
                aria-pressed={simType === 'flood'}
                className={`px-3 min-h-11 rounded-lg text-xs font-semibold transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-800 ${
                  simType === 'flood' ? 'bg-emerald-950 text-lime-300' : 'text-emerald-900'
                }`}
              >
                Simulasi Banjir
              </button>
              <button
                onClick={() => setSimType('landslide')}
                aria-pressed={simType === 'landslide'}
                className={`px-3 min-h-11 rounded-lg text-xs font-semibold transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-800 ${
                  simType === 'landslide' ? 'bg-emerald-950 text-lime-300' : 'text-emerald-900'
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
                  <span className="font-bold text-emerald-800">{simRain} mm/hari</span>
                </div>
                <input
                  type="range"
                  min="0"
                  max="150"
                  value={simRain}
                  aria-label="Curah hujan harian simulasi"
                  onChange={(e) => setSimRain(Number(e.target.value))}
                  className="w-full min-h-11 accent-emerald-900 cursor-pointer"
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
                  <span className="font-bold text-emerald-800">{simTerrain}%</span>
                </div>
                <input
                  type="range"
                  min="0"
                  max="100"
                  value={simTerrain}
                  aria-label="Indeks kerentanan simulasi"
                  onChange={(e) => setSimTerrain(Number(e.target.value))}
                  className="w-full min-h-11 accent-emerald-900 cursor-pointer"
                />
              </div>

              <div>
                <div className="flex justify-between text-sm font-medium text-slate-700 mb-1">
                  <span>Indeks Riwayat DIBI (simulasi)</span>
                  <span className="font-bold text-emerald-800">{simHistoryScore}/100</span>
                </div>
                <input
                  type="range"
                  min="0"
                  max="100"
                  value={simHistoryScore}
                  aria-label="Indeks riwayat DIBI simulasi"
                  onChange={(e) => setSimHistoryScore(Number(e.target.value))}
                  className="w-full min-h-11 accent-emerald-900 cursor-pointer"
                />
              </div>

              <div>
                <div className="flex justify-between text-sm font-medium text-slate-700 mb-1">
                  <span>Akumulasi hujan 3 hari</span>
                  <span className="font-bold text-emerald-800">{simRain3d} mm</span>
                </div>
                <input
                  type="range"
                  min="0"
                  max="360"
                  value={simRain3d}
                  aria-label="Akumulasi hujan tiga hari simulasi"
                  onChange={(e) => setSimRain3d(Number(e.target.value))}
                  className="w-full min-h-11 accent-emerald-900 cursor-pointer"
                />
              </div>

              <div>
                <div className="flex justify-between text-sm font-medium text-slate-700 mb-1">
                  <span>Akumulasi hujan 7 hari</span>
                  <span className="font-bold text-emerald-800">{simRain7d} mm</span>
                </div>
                <input
                  type="range"
                  min="0"
                  max="600"
                  value={simRain7d}
                  aria-label="Akumulasi hujan tujuh hari simulasi"
                  onChange={(e) => setSimRain7d(Number(e.target.value))}
                  className="w-full min-h-11 accent-emerald-900 cursor-pointer"
                />
              </div>
            </div>

            {/* Output Simulator */}
            <div className="ss-panel border border-emerald-100 bg-emerald-50 p-5 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Hasil Estimasi Simulasi
                </span>
                <span className={`px-3 py-1 ss-btn text-sm font-bold border ${simResult.meta.badgeClass}`}>
                  {simResult.meta.level} ({simResult.score}/100)
                </span>
              </div>
              <div className="w-full h-3 overflow-hidden ss-input bg-emerald-100">
                <div
                  className="h-full transition-all duration-200 ss-btn"
                  style={{
                    width: `${simResult.score}%`,
                    backgroundColor: simResult.meta.color,
                  }}
                />
              </div>
              <p className="text-sm text-slate-700 leading-relaxed">{simResult.explanation}</p>
              <p className="text-xs text-slate-500">
                Rumus sama dengan pipeline Paket 3; masukan slider tetap skenario, bukan prakiraan.
              </p>
            </div>
          </div>
        </section>

        <section id="formula-v1" className={`${panelClassName} space-y-3`}>
          <h2 className="font-bold text-emerald-950">Rumus indeks risiko formula v1</h2>
          <p className="text-sm text-slate-600">
            Hujan dinormalisasi dengan ambang 150 mm (harian), 250 mm (3 hari), dan 300 mm (7 hari),
            dibatasi pada 0–100. Riwayat DIBI memakai indeks logaritmik relatif terhadap jumlah tertinggi
            antardaerah untuk bahaya yang sama: 100 × ln(1 + jumlah wilayah) / ln(1 + maksimum).
          </p>
          <pre className="overflow-x-auto ss-input bg-emerald-50 p-4 text-xs text-slate-700">
{`Banjir   = 0.40 Hujan1h + 0.25 Hujan3h + 0.10 Hujan7h + 0.15 DEM + 0.10 DIBI
Longsor  = 0.30 Hujan1h + 0.30 Hujan3h + 0.15 Hujan7h + 0.20 DEM + 0.05 DIBI`}
          </pre>
          <p className="text-xs text-amber-800">
            DIBI tanpa catatan bukan bukti bahwa kejadian tidak pernah terjadi. Indeks DEM-only dan riwayat
            belum dikalibrasi menjadi probabilitas; nilai ini tidak menggantikan peringatan BMKG/BPBD.
          </p>
        </section>

        <section className={`${panelClassName} space-y-4`}>
          <div>
            <h2 className="font-bold text-emerald-950">Status implementasi metode</h2>
            <p className="text-sm text-slate-600 mt-1">
              Bagian yang belum aktif ditampilkan sebagai rencana agar tidak tertukar dengan hasil sistem.
            </p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="flex items-start gap-2 ss-input bg-emerald-50 border border-emerald-200 p-4">
              <CircleCheck className="w-5 h-5 text-emerald-700 shrink-0" />
              <div>
                <p className="text-sm font-bold text-emerald-950">Aktif: rumus formula dan simulasi skenario</p>
                <p className="text-sm text-emerald-900 mt-1">
                  Backend menghitung skor dari prakiraan Open-Meteo dan profil wilayah saat data tersedia.
                  Slider di atas tetap simulasi what-if.
                </p>
              </div>
            </div>
            <div className="flex items-start gap-2 ss-panel-alt border border-emerald-100 bg-emerald-50 p-4">
              <CircleDashed className="w-5 h-5 text-slate-500 shrink-0" />
              <div>
                <p className="text-sm font-bold text-emerald-950">ML harian belum aktif; LLM di pipeline</p>
                <p className="text-sm text-slate-600 mt-1">
                  Eksperimen ML hanya mengklasifikasikan catatan tahunan DIBI; belum ada inference
                  risiko harian. LLM opsional hanya berjalan saat pipeline refresh, bukan saat halaman dibuka.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Sumber Data & Keterbatasan (Disclaimer) */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className={panelClassName}>
            <div className="flex items-center gap-2 mb-3">
              <span className="inline-flex h-10 w-10 items-center justify-center ss-icon bg-emerald-950 text-lime-300">
                <Database className="w-5 h-5" />
              </span>
              <h2 className="font-bold text-emerald-950">Sumber Data Terbuka</h2>
            </div>
            <ul className="text-sm text-slate-600 space-y-1.5 list-disc list-inside">
              <li>
                Prakiraan hujan:{' '}
                <strong>
                  <a href="https://open-meteo.com/en/docs" target="_blank" rel="noreferrer">
                    Open-Meteo Forecast API
                  </a>{' '}
                  — prakiraan per titik dipakai pipeline skor formula
                </strong>
              </li>
              <li>
                Riwayat bencana:{' '}
                <strong>
                  <a href="https://dibi.bnpb.go.id/" target="_blank" rel="noreferrer">
                    DIBI BNPB
                  </a>{' '}
                  — ekspor 2015–2025; panel wilayah mempertahankan teks tanggal/waktu sumber tanpa menebak zona waktu. Kelengkapan/pelaporan tetap terbatas
                </strong>
              </li>
              <li>
                Elevasi:{' '}
                <strong>
                  <a href="https://copernicus-dem-30m.s3.amazonaws.com/" target="_blank" rel="noreferrer">
                    Copernicus DEM GLO-30
                  </a>{' '}
                  — statistik elevasi dan slope agregat; indeks DEM-only belum terkalibrasi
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

          <div className="ss-card border border-amber-200 bg-amber-50 p-5 sm:p-6">
            <div className="flex items-center gap-2 mb-3">
              <span className="inline-flex h-10 w-10 items-center justify-center ss-icon bg-amber-100 text-amber-800">
                <Info className="w-5 h-5" />
              </span>
              <h2 className="font-bold text-amber-950">Keterbatasan &amp; Disclaimer</h2>
            </div>
            <p className="text-sm text-amber-900/90 leading-relaxed">
              Estimasi saat ini disajikan pada tingkat <strong>Kabupaten/Kota (33 wilayah)</strong> sehingga
              kondisi lokal per kecamatan bisa bervariasi. SiagaSumut adalah sistem pendukung informasi
              kesiapsiagaan warga, <strong>bukan pengganti</strong> peringatan dini resmi dari{' '}
              <strong>BMKG</strong> maupun <strong>BPBD</strong>.
            </p>
            <div className="mt-3 flex flex-wrap gap-4 text-sm font-semibold">
              <a
                href="https://www.bmkg.go.id/"
                target="_blank"
                rel="noreferrer"
                className="min-h-11 flex items-center text-emerald-800 underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-800"
              >
                Buka BMKG
              </a>
              <a
                href="https://bpbd.sumutprov.go.id/"
                target="_blank"
                rel="noreferrer"
                className="min-h-11 flex items-center text-emerald-800 underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-800"
              >
                Buka BPBD Sumut
              </a>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}