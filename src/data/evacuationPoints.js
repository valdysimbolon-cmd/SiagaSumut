// Titik pengungsian/evakuasi yang tercatat dipakai pada bencana banjir-longsor
// Sumatera Utara akhir November 2025, menurut publikasi resmi pemerintah.
// Ini BUKAN daftar tempat evakuasi permanen seluruh Sumut: tidak ada registri
// resmi terbuka BPBD Sumut/BNPB/InaRISK berisi nama+koordinat titik evakuasi
// (pencarian 25 Desember 2026, lihat docs/SUMBER_DATA.md). Titik hanya masuk
// bila nama tempat disebut sumber resmi pemerintah DAN koordinat fasilitasnya
// jelas dari metadata tempat/data sekolah. Status kesiapan saat ini tidak
// diklaim; arahan BPBD/perangkat desa setempat tetap yang berlaku.
export const EVACUATION_POINTS = Object.freeze([
  Object.freeze({
    id: 'gor-pandan-tapteng',
    name: 'GOR Pandan (Posko Pengungsian)',
    address: 'Jl. Dr. FL Tobing, Kelurahan Pandan Wangi, Kecamatan Pandan',
    regionCode: '1204',
    regionName: 'Kab. Tapanuli Tengah',
    district: 'Pandan',
    latitude: 1.680882,
    longitude: 98.823152,
    coordinateSource: 'Metadata tempat GOR Pandan',
    sourceName: 'Diskominfo Provinsi Sumatera Utara',
    sourceUrl: 'https://diskominfo.sumutprov.go.id/page/berita/gubernur-bobby-pimpin-langsung-percepatan-evakuasi-dan-pembukaan-jalur-darurat-di-tapteng',
    recordedAt: '2025-11-29',
    verifiedAt: '2026-12-25',
    note: 'Ribuan warga dievakuasi ke Posko Pengungsian di GOR Pandan pada banjir bandang dan longsor akhir November 2025.',
  }),
  Object.freeze({
    id: 'man-1-langkat',
    name: 'MAN 1 Langkat (Posko Pengungsian)',
    address: 'Jl. Pembangunan No. 5, Desa Pekubuan, Kecamatan Tanjung Pura',
    regionCode: '1213',
    regionName: 'Kab. Langkat',
    district: 'Tanjung Pura',
    latitude: 3.909466,
    longitude: 98.428024,
    coordinateSource: 'Metadata tempat MAN 1 Langkat; lintang/bujur data sekolah 3.9093, 98.428',
    sourceName: 'Pemerintah Provinsi Sumatera Utara',
    sourceUrl: 'https://sumutprov.go.id/artikel/artikel/tinjau-lokasi-pengungsian-langkat-prabowo-pastikan-terus-pantau-pemulihan-bencana-di-sumut',
    recordedAt: '2025-12-13',
    verifiedAt: '2026-12-25',
    note: 'Lokasi pengungsian warga terdampak banjir yang ditinjau Presiden dan Gubernur Sumut pada 13 Desember 2025.',
  }),
  Object.freeze({
    id: 'gedung-nasional-sibolga',
    name: 'Gedung Nasional Sibolga (Posko Bencana)',
    address: 'Jl. Dr. FL Tobing, Kelurahan Kota Beringin, Kecamatan Sibolga Kota',
    regionCode: '1271',
    regionName: 'Kota Sibolga',
    district: 'Sibolga Kota',
    latitude: 1.744355,
    longitude: 98.778362,
    coordinateSource: 'Metadata tempat Gedung Nasional Sibolga',
    sourceName: 'Pemerintah Kota Sibolga',
    sourceUrl: 'https://sibolgakota.go.id/kegiatan-tim-penanggulangan-darurat-bencana-banjir-dan-tanah-longsor-di-kota-sibolga-16/',
    recordedAt: '2025-12-17',
    verifiedAt: '2026-12-25',
    note: 'Posko bencana dan dapur umum Dinas Sosial Kota Sibolga pada penanganan banjir dan tanah longsor Desember 2025.',
  }),
  Object.freeze({
    id: 'smpn-5-sibolga',
    name: 'SMP Negeri 5 Sibolga (Posko Pengungsian)',
    address: 'Jl. Sudirman No. 75, Kelurahan Aek Parombunan, Kecamatan Sibolga Selatan',
    regionCode: '1271',
    regionName: 'Kota Sibolga',
    district: 'Sibolga Selatan',
    latitude: 1.7289,
    longitude: 98.8056,
    coordinateSource: 'Lintang/bujur data sekolah SMP Negeri 5 Sibolga (NPSN 10212126)',
    sourceName: 'Pemerintah Kota Sibolga',
    sourceUrl: 'https://sibolgakota.go.id/kegiatan-tim-penanggulangan-darurat-bencana-banjir-dan-tanah-longsor-di-kota-sibolga-16/',
    recordedAt: '2025-12-17',
    verifiedAt: '2026-12-25',
    note: 'Salah satu posko pengungsian penerima layanan kesehatan Dinas Kesehatan Kota Sibolga pada Desember 2025.',
  }),
])

export function getEvacuationPointsForRegion(regionCode) {
  return EVACUATION_POINTS.filter((point) => point.regionCode === regionCode)
}
