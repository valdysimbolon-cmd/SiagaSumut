import { GUIDES } from '../data/mitigationGuidance.js'

const OFFICIAL_REFERENCES = [
  { label: 'BPBD Sumatera Utara', href: 'https://bpbd.sumutprov.go.id/' },
  { label: 'BMKG', href: 'https://www.bmkg.go.id/' },
]

function isNonNegativeNumber(value) {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0
}

function isCalendarDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const parsed = new Date(`${value}T00:00:00Z`)
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value
}

function referencesForGuide(hazard, phases) {
  return [
    ...phases.map((phase) => ({
      label: `Panduan ${hazard === 'flood' ? 'banjir' : 'longsor'} — ${phase.label}`,
      href: `/panduan#${hazard}-${phase.id}`,
    })),
    ...OFFICIAL_REFERENCES,
  ]
}

export function getAssistantIntent(question, selectedHazard = 'flood') {
  const text = typeof question === 'string' ? question.trim().toLowerCase() : ''
  const hazard = /\blongsor\b/.test(text) ? 'landslide'
    : /\bbanjir\b/.test(text) ? 'flood'
      : selectedHazard

  if (/\b(darurat|terjebak|korban|air naik cepat|longsor sekarang|longsor sedang terjadi|evakuasi (sekarang|segera)|dalam bahaya)\b/.test(text)) {
    return { type: 'emergency', hazard }
  }
  if (/\b(titik|lokasi) evakuasi\b|\bposko\b|\bpengungsian\b.*\b(terdekat|lokasi|resmi)\b|\bshelter\b/.test(text)) {
    return { type: 'evacuation', hazard }
  }
  if (/\b(risiko|skor|level|prakiraan|cuaca hari ini|data hari ini|hujan hari ini)\b/.test(text)) {
    return { type: 'risk', hazard }
  }
  if (/\b(kamera|cctv|tinggi muka air|sensor|iot|debit sungai)\b/.test(text)) {
    return { type: 'unavailable-data', hazard }
  }
  if (/\b(klasifikasi foto|cek foto|foto laporan|moderasi foto)\b/.test(text)) {
    return { type: 'photo-review', hazard }
  }

  const phases = []
  if (/\b(sebelum|persiapan|siapkan|persiapkan)\b/.test(text)) {
    phases.push({ id: 'before', label: 'Sebelum Bencana', key: 'before' })
  }
  if (/\b(saat|ketika|terjadi|menghadapi)\b/.test(text)) {
    phases.push({ id: 'during', label: 'Saat Bencana', key: 'during' })
  }
  if (/\b(setelah|sesudah|pasca)\b/.test(text)) {
    phases.push({ id: 'after', label: 'Setelah Bencana', key: 'after' })
  }
  if (phases.length > 0 || /\b(banjir|longsor|tanah longsor)\b/.test(text)) {
    return {
      type: 'guide',
      hazard,
      phases: phases.length > 0
        ? phases
        : [
          { id: 'before', label: 'Sebelum Bencana', key: 'before' },
          { id: 'during', label: 'Saat Bencana', key: 'during' },
          { id: 'after', label: 'Setelah Bencana', key: 'after' },
        ],
    }
  }
  return { type: 'out-of-scope', hazard }
}

function guideAnswer(intent) {
  const guide = GUIDES[intent.hazard]
  const text = intent.phases.map((phase) => (
    `${phase.label}:\n${guide[phase.key].map((item) => `• ${item}`).join('\n')}`
  )).join('\n\n')
  return {
    text: `${text}\n\nPanduan ini bersifat umum. Ikuti arahan petugas dan informasi resmi setempat.`,
    references: referencesForGuide(intent.hazard, intent.phases),
  }
}

function riskAnswer(context) {
  const record = context.riskRecord
  if (context.riskError) {
    return {
      text: `Data risiko terkini tidak dapat dimuat (${context.riskError}). Saya tidak akan menggantinya dengan data simulasi. Periksa pembaruan resmi BPBD/BMKG.`,
      references: OFFICIAL_REFERENCES,
    }
  }
  if (!record || record.dataStatus === 'simulation') {
    return {
      text: 'Data risiko aktual wilayah ini belum tersedia dari API. Skor simulasi tidak saya tampilkan sebagai kondisi terkini. Periksa pembaruan resmi BPBD/BMKG.',
      references: OFFICIAL_REFERENCES,
    }
  }
  const score = record.score
  if (
    !['live', 'fallback'].includes(record.dataStatus)
    || !isNonNegativeNumber(score)
    || score > 100
    || typeof record.level !== 'string'
    || !record.level.trim()
    || !isCalendarDate(record.forecastDate)
  ) {
    return {
      text: 'Respons risiko tidak lengkap sehingga saya tidak dapat menyampaikan level atau skor. Silakan periksa halaman peta dan sumber resmi.',
      references: [
        { label: 'Peta risiko SiagaSumut', href: '/' },
        ...OFFICIAL_REFERENCES,
      ],
    }
  }
  const freshness = record.dataStatus === 'fallback'
    ? 'Data ini adalah cache/fallback, bukan pembaruan live.'
    : 'Data ini berasal dari API SiagaSumut.'
  const rainfall = [
    isNonNegativeNumber(record.rainfallMm) ? `hujan 1 hari ${record.rainfallMm} mm` : null,
    isNonNegativeNumber(record.rainfall3dMm) ? `3 hari ${record.rainfall3dMm} mm` : null,
    isNonNegativeNumber(record.rainfall7dMm) ? `7 hari ${record.rainfall7dMm} mm` : null,
  ].filter(Boolean).join(', ')
  const area = context.regionName || record.regionName || record.regionCode || 'wilayah terpilih'
  return {
    text: `${area}: indeks ${record.level}, skor ${score}/100 untuk ${record.forecastDate}. ${freshness}${rainfall ? ` Curah hujan sumber: ${rainfall}.` : ''} Ini indeks formula-v1, bukan probabilitas kejadian atau peringatan resmi. ${record.generatedAt ? `Waktu pemrosesan: ${record.generatedAt}.` : ''}`,
    references: [
      { label: 'Metode dan batasan skor SiagaSumut', href: '/metode#formula-v1' },
      { label: 'Open-Meteo Forecast API', href: 'https://open-meteo.com/en/docs' },
      ...OFFICIAL_REFERENCES,
    ],
  }
}

export function answerMitigationQuestion(question, context = {}) {
  const intent = getAssistantIntent(question, context.selectedHazard)
  if (intent.type === 'guide') return guideAnswer(intent)
  if (intent.type === 'risk') return riskAnswer(context)
  if (intent.type === 'emergency') {
    return {
      text: 'Jika ada ancaman langsung, segera menjauh dari bahaya dan hubungi petugas BPBD/perangkat desa atau layanan darurat yang berlaku di daerah Anda. Nomor 112 hanya digunakan bila layanan itu tersedia di wilayah Anda. Jangan menunggu jawaban aplikasi; ikuti instruksi petugas.',
      references: [
        { label: 'BPBD Sumatera Utara', href: 'https://bpbd.sumutprov.go.id/' },
        { label: 'Panduan mitigasi SiagaSumut', href: '/panduan' },
      ],
    }
  }
  if (intent.type === 'evacuation') {
    return {
      text: 'Daftar titik evakuasi resmi terverifikasi belum tersedia di aplikasi. Saya tidak dapat merekomendasikan lokasi atau rute tertentu; hubungi BPBD/perangkat desa dan ikuti arahan petugas.',
      references: OFFICIAL_REFERENCES,
    }
  }
  if (intent.type === 'unavailable-data') {
    return {
      text: 'Data kamera individual dan pembacaan tinggi muka air/sensor resmi belum terhubung. Jangan menganggap data yang tidak tersedia sebagai kondisi aman; periksa sumber BPBD/BMKG setempat.',
      references: OFFICIAL_REFERENCES,
    }
  }
  if (intent.type === 'photo-review') {
    return {
      text: 'Klasifikasi foto otomatis belum tersedia dan tidak menentukan kebenaran laporan. Laporan warga tetap menunggu peninjauan admin sebelum dapat tampil sebagai terverifikasi.',
      references: [
        { label: 'Laporan warga dan verifikasi', href: '/panduan' },
        { label: 'BPBD Sumatera Utara', href: 'https://bpbd.sumutprov.go.id/' },
      ],
    }
  }
  return {
    text: 'Saya hanya dapat membantu dengan panduan banjir/longsor dan indeks risiko yang tersedia. Untuk keadaan darurat, hubungi BPBD atau layanan darurat setempat; untuk peringatan resmi, periksa BPBD/BMKG.',
    references: OFFICIAL_REFERENCES,
  }
}
