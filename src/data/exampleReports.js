// Contoh tampilan Laporan Warga.
//
// Ini BUKAN laporan warga nyata: isinya disusun tim RAV dari kejadian
// banjir/longsor Sumatera Utara November 2025 agar pengunjung paham bentuk
// laporan yang berguna (lokasi/patokan jelas, keterangan ringkas, foto).
// Setiap kartu dan pin contoh wajib berlabel "CONTOH" di antarmuka, tidak
// dihitung sebagai laporan aktif, dan tidak masuk data chatbot/backend.
// Foto memakai arsip BNPB yang sama dengan hero beranda (docs/SUMBER_DATA.md).
const HOUR_MS = 60 * 60 * 1000

const EXAMPLE_REPORTS = [
  {
    id: 'contoh-banjir-padangsidimpuan',
    regionCode: '1277',
    regionName: 'Kota Padangsidimpuan',
    districtName: 'Padangsidimpuan Selatan',
    villageName: null,
    locationPrecision: 'approximate',
    latitude: 1.38,
    longitude: 99.27,
    hazardType: 'flood',
    hoursAgo: 5,
    description:
      'Lokasi/patokan: kawasan permukiman dekat aliran sungai di Padangsidimpuan Selatan.\n'
      + 'Keterangan: Air sungai meluap sesudah hujan deras, jalan lingkungan terendam dan warga memindahkan barang ke tempat lebih tinggi. Hindari melintasi genangan yang arusnya deras.',
    photoUrl: '/hero/padangsidimpuan.jpg',
    photoCaption: 'Foto arsip BNPB: banjir Padangsidimpuan, 26 November 2025.',
  },
  {
    id: 'contoh-longsor-tapanuli-selatan',
    regionCode: '1203',
    regionName: 'Kab. Tapanuli Selatan',
    districtName: 'Sipirok',
    villageName: null,
    locationPrecision: 'approximate',
    latitude: 1.6,
    longitude: 99.27,
    hazardType: 'landslide',
    hoursAgo: 9,
    description:
      'Lokasi/patokan: ruas jalan perbukitan arah Sipirok.\n'
      + 'Keterangan: Material tanah dan batu menutup sebagian badan jalan sesudah hujan berkepanjangan. Kendaraan roda empat belum bisa lewat, warga diarahkan memakai jalur alternatif dan menjauhi lereng yang masih labil.',
    photoUrl: '/hero/longsor-tapsel.jpg',
    photoCaption: 'Foto arsip BNPB: longsor menutup jalan di Tapanuli Selatan, 25 November 2025.',
  },
  {
    id: 'contoh-banjir-bandang-tapanuli-utara',
    regionCode: '1205',
    regionName: 'Kab. Tapanuli Utara',
    districtName: 'Tarutung',
    villageName: null,
    locationPrecision: 'approximate',
    latitude: 2.01,
    longitude: 98.97,
    hazardType: 'flood',
    hoursAgo: 26,
    description:
      'Lokasi/patokan: jembatan penghubung antardesa di kawasan Tarutung.\n'
      + 'Keterangan: Banjir bandang merusak jembatan sehingga akses warga terputus. Warga menyeberang bergantian dengan bantuan petugas, kendaraan diminta tidak memaksakan lewat.',
    photoUrl: '/hero/jembatan-taput.jpg',
    photoCaption: 'Foto arsip BNPB: jembatan rusak akibat banjir bandang di Tapanuli Utara, 25 November 2025.',
  },
  {
    id: 'contoh-rumah-terendam-tapanuli-utara',
    regionCode: '1205',
    regionName: 'Kab. Tapanuli Utara',
    districtName: 'Siborongborong',
    villageName: null,
    locationPrecision: 'approximate',
    latitude: 2.05,
    longitude: 99.02,
    hazardType: 'flood',
    hoursAgo: 31,
    description:
      'Lokasi/patokan: permukiman warga di dataran rendah Siborongborong.\n'
      + 'Keterangan: Rumah warga terendam air bercampur lumpur, perabot dan persediaan makanan rusak. Warga membutuhkan air bersih dan tempat mengungsi sementara yang aman dari genangan susulan.',
    photoUrl: '/hero/rumah-taput.jpg',
    photoCaption: 'Foto arsip BNPB: rumah terendam banjir di Tapanuli Utara, 25 November 2025.',
  },
  {
    id: 'contoh-banjir-medan-deli',
    regionCode: '1275',
    regionName: 'Kota Medan',
    districtName: 'Medan Deli',
    villageName: null,
    locationPrecision: 'approximate',
    latitude: 3.67,
    longitude: 98.68,
    hazardType: 'flood',
    hoursAgo: 50,
    description:
      'Lokasi/patokan: permukiman bantaran Sungai Deli, Medan Deli.\n'
      + 'Keterangan: Sungai Deli meluap dan menggenangi jalan serta rumah warga setinggi lutut orang dewasa. Arus di beberapa titik cukup deras, anak-anak dan lansia dievakuasi ke tempat yang lebih tinggi.',
    photoUrl: null,
    photoCaption: null,
  },
  {
    id: 'contoh-longsor-karo',
    regionCode: '1211',
    regionName: 'Kab. Karo',
    districtName: 'Kabanjahe',
    villageName: null,
    locationPrecision: 'approximate',
    latitude: 3.1,
    longitude: 98.49,
    hazardType: 'landslide',
    hoursAgo: 74,
    description:
      'Lokasi/patokan: lereng jalan perbukitan dekat Kabanjahe.\n'
      + 'Keterangan: Longsor kecil menutup bahu jalan dan menyisakan retakan di lereng atas. Pengendara diminta melambat dan tidak berhenti di bawah tebing, terutama saat hujan turun lagi.',
    photoUrl: null,
    photoCaption: null,
  },
]

export function getExampleReports(now = Date.now()) {
  return EXAMPLE_REPORTS.map(({ hoursAgo, ...report }) => {
    const createdAt = new Date(now - hoursAgo * HOUR_MS).toISOString()
    return {
      ...report,
      isExample: true,
      photoAvailable: Boolean(report.photoUrl),
      occurredAt: createdAt,
      createdAt,
    }
  })
}
