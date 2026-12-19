import { REGIONS_BY_CODE } from './regions.js'

const BASE_PROFILES = {
  '1201': { flood: 42, landslide: 58, rain: 48 },
  '1202': { flood: 55, landslide: 78, rain: 72 },
  '1203': { flood: 48, landslide: 74, rain: 65 },
  '1204': { flood: 68, landslide: 62, rain: 70 },
  '1205': { flood: 30, landslide: 66, rain: 54 },
  '1206': { flood: 24, landslide: 52, rain: 40 },
  '1207': { flood: 64, landslide: 20, rain: 58 },
  '1208': { flood: 60, landslide: 18, rain: 52 },
  '1209': { flood: 38, landslide: 56, rain: 49 },
  '1210': { flood: 25, landslide: 64, rain: 51 },
  '1211': { flood: 22, landslide: 82, rain: 76 },
  '1212': { flood: 79, landslide: 44, rain: 84 },
  '1213': { flood: 74, landslide: 46, rain: 78 },
  '1214': { flood: 44, landslide: 55, rain: 50 },
  '1215': { flood: 20, landslide: 60, rain: 46 },
  '1216': { flood: 18, landslide: 69, rain: 57 },
  '1217': { flood: 19, landslide: 48, rain: 35 },
  '1218': { flood: 72, landslide: 15, rain: 68 },
  '1219': { flood: 66, landslide: 12, rain: 61 },
  '1220': { flood: 40, landslide: 34, rain: 38 },
  '1221': { flood: 45, landslide: 36, rain: 41 },
  '1222': { flood: 58, landslide: 18, rain: 53 },
  '1223': { flood: 62, landslide: 26, rain: 59 },
  '1224': { flood: 47, landslide: 42, rain: 44 },
  '1225': { flood: 43, landslide: 45, rain: 42 },
  '1271': { flood: 63, landslide: 71, rain: 69 },
  '1272': { flood: 77, landslide: 10, rain: 74 },
  '1273': { flood: 34, landslide: 22, rain: 36 },
  '1274': { flood: 71, landslide: 12, rain: 67 },
  '1275': { flood: 69, landslide: 10, rain: 66 },
  '1276': { flood: 53, landslide: 16, rain: 55 },
  '1277': { flood: 49, landslide: 44, rain: 47 },
  '1278': { flood: 51, landslide: 46, rain: 48 },
}

export function formatGeoName(props) {
  const region = REGIONS_BY_CODE.get(String(props?.CC_2 || ''))
  if (region) return region.name
  const raw = props?.NAME_2 || 'Wilayah'
  return raw.replace(/([a-z])([A-Z])/g, '$1 $2')
}

export function getRegionRisk(props, dayOffset = 0) {
  const code = String(props?.CC_2 || '')
  const base = BASE_PROFILES[code] || {
    flood: 35,
    landslide: 30,
    rain: 40,
  }
  const name = REGIONS_BY_CODE.get(code)?.name || formatGeoName(props)

  const dayDelta = dayOffset === 0 ? 0 : dayOffset === 1 ? 7 : -12
  const clamp = (n) => Math.max(5, Math.min(98, Math.round(n)))

  const floodScore = clamp(base.flood + dayDelta)
  const landslideScore = clamp(base.landslide + (dayOffset === 1 ? 5 : dayOffset === 2 ? -8 : 0))
  const rainfall = Math.max(2, Math.round(base.rain + dayDelta * 0.9))
  const overallScore = Math.max(floodScore, landslideScore)

  const dominant = floodScore >= landslideScore ? 'banjir' : 'tanah longsor'

  const explanation =
    overallScore >= 76
      ? `Simulasi menunjukkan risiko ${dominant} sangat tinggi dengan nilai hujan contoh ${rainfall} mm.`
      : overallScore >= 51
        ? `Simulasi menunjukkan risiko ${dominant} tinggi dengan nilai hujan contoh ${rainfall} mm.`
        : overallScore >= 26
          ? `Simulasi menunjukkan risiko ${dominant} sedang dengan nilai hujan contoh ${rainfall} mm.`
          : `Simulasi menunjukkan risiko bencana rendah dengan nilai hujan contoh ${rainfall} mm.`

  const actions =
    overallScore >= 51
      ? [
          'Siapkan tas siaga bencana (dokumen penting, obat, senter, daya cadangan).',
          dominant === 'banjir'
            ? 'Pantau tinggi muka air sungai/drainase terdekat dan amankan barang ke tempat tinggi.'
            : 'Waspadai retakan tanah, pohon miring, atau suara gemuruh di sekitar lereng/tebing.',
          'Ikuti arahan resmi dari BMKG dan BPBD setempat.',
        ]
      : [
          'Bersihkan saluran air dan selokan di sekitar rumah agar tidak tersumbat.',
          'Simpan nomor kontak darurat (Basarnas 115 / BPBD daerah).',
        ]

  return {
    code,
    name,
    rainfall,
    floodScore,
    landslideScore,
    overallScore,
    dominant,
    explanation,
    actions,
  }
}