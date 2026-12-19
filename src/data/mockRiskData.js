const BASE_PROFILES = {
  '1201': { name: 'Kab. Nias', flood: 42, landslide: 58, rain: 48 },
  '1202': { name: 'Kab. Mandailing Natal', flood: 55, landslide: 78, rain: 72 },
  '1203': { name: 'Kab. Tapanuli Selatan', flood: 48, landslide: 74, rain: 65 },
  '1204': { name: 'Kab. Tapanuli Tengah', flood: 68, landslide: 62, rain: 70 },
  '1205': { name: 'Kab. Tapanuli Utara', flood: 30, landslide: 66, rain: 54 },
  '1206': { name: 'Kab. Toba', flood: 24, landslide: 52, rain: 40 },
  '1207': { name: 'Kab. Labuhanbatu', flood: 64, landslide: 20, rain: 58 },
  '1208': { name: 'Kab. Asahan', flood: 60, landslide: 18, rain: 52 },
  '1209': { name: 'Kab. Simalungun', flood: 38, landslide: 56, rain: 49 },
  '1210': { name: 'Kab. Dairi', flood: 25, landslide: 64, rain: 51 },
  '1211': { name: 'Kab. Karo', flood: 22, landslide: 82, rain: 76 },
  '1212': { name: 'Kab. Deli Serdang', flood: 79, landslide: 44, rain: 84 },
  '1213': { name: 'Kab. Langkat', flood: 74, landslide: 46, rain: 78 },
  '1214': { name: 'Kab. Nias Selatan', flood: 44, landslide: 55, rain: 50 },
  '1215': { name: 'Kab. Humbang Hasundutan', flood: 20, landslide: 60, rain: 46 },
  '1216': { name: 'Kab. Pakpak Bharat', flood: 18, landslide: 69, rain: 57 },
  '1217': { name: 'Kab. Samosir', flood: 19, landslide: 48, rain: 35 },
  '1218': { name: 'Kab. Serdang Bedagai', flood: 72, landslide: 15, rain: 68 },
  '1219': { name: 'Kab. Batu Bara', flood: 66, landslide: 12, rain: 61 },
  '1220': { name: 'Kab. Padang Lawas Utara', flood: 40, landslide: 34, rain: 38 },
  '1221': { name: 'Kab. Padang Lawas', flood: 45, landslide: 36, rain: 41 },
  '1222': { name: 'Kab. Labuhanbatu Selatan', flood: 58, landslide: 18, rain: 53 },
  '1223': { name: 'Kab. Labuhanbatu Utara', flood: 62, landslide: 26, rain: 59 },
  '1224': { name: 'Kab. Nias Utara', flood: 47, landslide: 42, rain: 44 },
  '1225': { name: 'Kab. Nias Barat', flood: 43, landslide: 45, rain: 42 },
  '1271': { name: 'Kota Sibolga', flood: 63, landslide: 71, rain: 69 },
  '1272': { name: 'Kota Tanjungbalai', flood: 77, landslide: 10, rain: 74 },
  '1273': { name: 'Kota Pematangsiantar', flood: 34, landslide: 22, rain: 36 },
  '1274': { name: 'Kota Tebing Tinggi', flood: 71, landslide: 12, rain: 67 },
  '1275': { name: 'Kota Medan', flood: 69, landslide: 10, rain: 66 },
  '1276': { name: 'Kota Binjai', flood: 53, landslide: 16, rain: 55 },
  '1277': { name: 'Kota Padangsidimpuan', flood: 49, landslide: 44, rain: 47 },
  '1278': { name: 'Kota Gunungsitoli', flood: 51, landslide: 46, rain: 48 },
}

export function formatGeoName(props) {
  const code = props?.CC_2
  if (code && BASE_PROFILES[code]) return BASE_PROFILES[code].name
  const raw = props?.NAME_2 || 'Wilayah'
  return raw.replace(/([a-z])([A-Z])/g, '$1 $2')
}

export function getRegionRisk(props, dayOffset = 0) {
  const code = props?.CC_2
  const base = BASE_PROFILES[code] || {
    name: formatGeoName(props),
    flood: 35,
    landslide: 30,
    rain: 40,
  }

  const dayDelta = dayOffset === 0 ? 0 : dayOffset === 1 ? 7 : -12
  const clamp = (n) => Math.max(5, Math.min(98, Math.round(n)))

  const floodScore = clamp(base.flood + dayDelta)
  const landslideScore = clamp(base.landslide + (dayOffset === 1 ? 5 : dayOffset === 2 ? -8 : 0))
  const rainfall = Math.max(2, Math.round(base.rain + dayDelta * 0.9))
  const overallScore = Math.max(floodScore, landslideScore)

  const dominant = floodScore >= landslideScore ? 'banjir' : 'tanah longsor'

  let explanation = ''
  if (overallScore >= 76) {
    explanation = `Risiko ${dominant} sangat tinggi. Prakiraan curah hujan lebat (${rainfall} mm) berpotensi mengguyur wilayah dengan kerentanan tinggi dan riwayat kejadian berulang.`
  } else if (overallScore >= 51) {
    explanation = `Risiko ${dominant} tinggi. Hujan intensitas sedang–lebat (${rainfall} mm) diperkirakan turun dan meningkatkan kejenuhan tanah serta debit aliran air.`
  } else if (overallScore >= 26) {
    explanation = `Risiko ${dominant} sedang. Hujan ringan–sedang (${rainfall} mm) berpotensi menimbulkan genangan lokal atau pergerakan tanah ringan di titik rawan.`
  } else {
    explanation = `Risiko bencana rendah. Kondisi cuaca relatif kondusif (${rainfall} mm), namun tetap waspada terhadap perubahan cuaca lokal.`
  }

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
    code: code || props?.GID_2,
    name: base.name,
    rainfall,
    floodScore,
    landslideScore,
    overallScore,
    dominant,
    explanation,
    actions,
  }
}