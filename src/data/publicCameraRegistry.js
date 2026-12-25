import publicCameras from './publicCameras.json' with { type: 'json' }

// Daftar titik kamera jalan/sungai publik Sumatera Utara diambil 25 Desember 2026
// dari halaman provinsi ATCS Indonesia (305 kamera: Medan 200, Pematangsiantar 50,
// Asahan 23, Karo 22, Sibolga 8, Langkat 2). Tiga kamera kompleks/gedung DPRD Karo
// dikecualikan karena kamera kantor, bukan pantauan jalan/sungai, sehingga 302 titik
// ATCS dipetakan. Koordinat tiap titik berasal dari metadata GeoCoordinates pada
// halaman kamera individual sumber, bukan tebakan. Status live/offline mengikuti
// status terakhir yang dicantumkan halaman sumber saat pengambilan.
// Kamera Imam Bonjol - Suprapto dari MedanHub dipertahankan sebagai titik tambahan,
// sehingga total registry 303 titik.
const REGION_NAMES = Object.freeze({
  1208: 'Kab. Asahan',
  1211: 'Kab. Karo',
  1213: 'Kab. Langkat',
  1271: 'Kota Sibolga',
  1273: 'Kota Pematangsiantar',
  1275: 'Kota Medan',
})

const PROVIDER_OWNERS = Object.freeze({
  'medan atcs': 'ATCS Medan / Dinas Perhubungan Kota Medan melalui ATCS Indonesia',
  'pematangsiantar cctv': 'Dishub/ATCS Kota Pematangsiantar melalui ATCS Indonesia',
  'asahan cctv': 'Dishub/Diskominfo Kabupaten Asahan melalui ATCS Indonesia',
  'karokab cctv': 'Dishub/ATCS Kabupaten Karo melalui ATCS Indonesia',
  'langkatkab cctv': 'Dishub/ATCS Kabupaten Langkat melalui ATCS Indonesia',
  sibolga: 'Dishub/ATCS Kota Sibolga melalui ATCS Indonesia',
})

// Tiga kamera awal dipertahankan persis, termasuk catatan verifikasi manualnya.
const PRESERVED_CAMERAS = Object.freeze([
  Object.freeze({
    id: 'sungai-deli-suprapto',
    name: 'Sungai Deli Suprapto',
    locationDescription: 'Sungai Deli di sekitar Jalan Suprapto, pusat Kota Medan',
    latitude: 3.58044,
    longitude: 98.68064,
    coordinateNote: 'Koordinat lokasi perkiraan dari titik kandidat ATCS dan pencocokan nama Sungai Deli/Jalan Suprapto pada peta; bukan posisi presisi perangkat kamera.',
    regionCode: '1275',
    owner: 'ATCS Medan / Dinas Perhubungan Kota Medan melalui ATCS Indonesia',
    accessType: 'tautan HTTPS ke halaman kamera individual; video tidak ditanamkan',
    officialUrl: 'https://atcsindonesia.com/cctv/medan/sungai-deli-suprapto-pdk2v7',
    status: 'online',
    attribution: 'Sumber halaman: ATCS Indonesia; operator yang dicantumkan: ATCS Medan / Dinas Perhubungan Kota Medan.',
    lastVerifiedAt: '2026-12-24',
    verificationNote: 'Pengguna mengonfirmasi tayangan bergerak di Chrome biasa pada malam 24 Desember 2026. Player browser otomasi sebelumnya gagal memuat video; kegagalan tersebut tidak membatalkan konfirmasi manual.',
  }),
  Object.freeze({
    id: 'jembatan-suprapto',
    name: 'Jembatan Suprapto',
    locationDescription: 'Jembatan Suprapto yang melintasi Sungai Deli, Kota Medan',
    latitude: 3.58044,
    longitude: 98.68064,
    coordinateNote: 'Koordinat lokasi perkiraan dari titik kandidat ATCS dan pencocokan nama Jembatan Suprapto/Sungai Deli pada peta; bukan posisi presisi perangkat kamera.',
    regionCode: '1275',
    owner: 'ATCS Medan / Dinas Perhubungan Kota Medan melalui ATCS Indonesia',
    accessType: 'tautan HTTPS ke halaman kamera individual; video tidak ditanamkan',
    officialUrl: 'https://atcsindonesia.com/cctv/medan/jembatan-suprapto-1phyb78',
    status: 'online',
    attribution: 'Sumber halaman: ATCS Indonesia; operator yang dicantumkan: ATCS Medan / Dinas Perhubungan Kota Medan.',
    lastVerifiedAt: '2026-12-24',
    verificationNote: 'Halaman sumber berlabel Live. Tayangan kamera ini belum dikonfirmasi bergerak oleh pengguna; kegagalan pemutar pada browser otomasi tidak dipakai untuk menghapus titik.',
  }),
  Object.freeze({
    id: 'imam-bonjol-suprapto',
    name: 'Imam Bonjol - Suprapto / Simpang Air Mancur Imanuel',
    locationDescription: 'Simpang Air Mancur Imanuel, pertemuan Jalan Imam Bonjol dan Jalan Suprapto',
    latitude: 3.57787,
    longitude: 98.67712,
    coordinateNote: 'Koordinat resmi yang tercantum pada metadata kamera MedanHub.',
    regionCode: '1275',
    owner: 'Pemerintah Kota Medan / MedanHub; ITS dikelola Dinas Perhubungan Kota Medan',
    accessType: 'tautan HTTPS ke halaman kamera individual; video tidak ditanamkan',
    officialUrl: 'https://medanhub.medan.go.id/cctv/imam-bonjol-suprapto-12711314',
    status: 'online',
    attribution: 'Pemerintah Kota Medan / MedanHub; ITS / Dinas Perhubungan Kota Medan.',
    lastVerifiedAt: '2026-12-24',
    verificationNote: 'Metadata resmi MedanHub mencantumkan status Online dan koordinat. Tayangan kamera ini belum dikonfirmasi bergerak oleh pengguna; kendala iframe pada browser otomasi tidak dipakai untuk menghapus titik.',
  }),
])

const preservedUrls = new Set(PRESERVED_CAMERAS.map((camera) => camera.officialUrl))

function expandCamera(camera) {
  const regionName = REGION_NAMES[camera.regionCode] || camera.regionCode
  const owner = PROVIDER_OWNERS[camera.provider] || `${camera.provider} melalui ATCS Indonesia`
  return Object.freeze({
    id: camera.id,
    name: camera.name,
    locationDescription: `${camera.name}, ${regionName}`,
    latitude: camera.latitude,
    longitude: camera.longitude,
    coordinateNote: 'Koordinat dari metadata GeoCoordinates halaman kamera individual ATCS Indonesia.',
    regionCode: camera.regionCode,
    owner,
    accessType: 'tautan HTTPS ke halaman kamera individual; video tidak ditanamkan',
    officialUrl: camera.officialUrl,
    status: camera.status,
    attribution: `Sumber halaman: ATCS Indonesia; penyedia feed yang dicantumkan: ${camera.provider}.`,
    lastVerifiedAt: '2026-12-25',
    verificationNote: camera.status === 'live'
      ? 'Status terakhir pada halaman sumber saat daftar diambil 25 Desember 2026: live. Tayangan belum dikonfirmasi bergerak satu per satu secara manual.'
      : 'Status terakhir pada halaman sumber saat daftar diambil 25 Desember 2026: offline. Titik tetap dicantumkan agar lokasi dan tautannya dapat dirujuk; tayangan dapat kembali aktif mengikuti pengelola.',
  })
}

export const PUBLIC_CAMERA_REGISTRY = Object.freeze({
  requiredFields: Object.freeze([
    'id',
    'name',
    'locationDescription',
    'latitude',
    'longitude',
    'coordinateNote',
    'regionCode',
    'owner',
    'accessType',
    'officialUrl',
    'status',
    'attribution',
    'lastVerifiedAt',
    'verificationNote',
  ]),
  cameras: Object.freeze([
    ...PRESERVED_CAMERAS,
    ...publicCameras
      .filter((camera) => !preservedUrls.has(camera.officialUrl))
      .map(expandCamera),
  ]),
  portals: Object.freeze([
    Object.freeze({
      name: 'CCTV Kota Medan — MedanHub',
      regionCode: '1275',
      owner: 'Pemerintah Kota Medan; ITS dikelola Dinas Perhubungan Kota Medan',
      accessType: 'tautan HTTPS resmi saja; stream individual tidak ditanamkan',
      officialUrl: 'https://medanhub.medan.go.id/cctv',
      candidateUrl: 'https://medanhub.medan.go.id/cctv/imam-bonjol-suprapto-12711314',
      status: 'Portal resmi untuk kamera publik Kota Medan; halaman individual ditautkan terpisah dari titik pada peta.',
      attribution: 'Pemerintah Kota Medan / MedanHub; ITS / Dinas Perhubungan Kota Medan.',
      lastVerifiedAt: '2026-12-24',
    }),
    Object.freeze({
      name: 'CCTV Sumatera Utara — ATCS Indonesia',
      regionCode: '1275',
      owner: 'ATCS Indonesia menghimpun feed publik ATCS/Dishub Sumatera Utara',
      accessType: 'tautan HTTPS ke daftar kamera provinsi; video tidak ditanamkan',
      officialUrl: 'https://atcsindonesia.com/cctv/sumatera-utara',
      candidateUrl: 'https://atcsindonesia.com/cctv/sumatera-utara',
      status: 'Daftar sumber 305 kamera Sumatera Utara saat diambil 25 Desember 2026; tiga kamera kantor DPRD Karo dikecualikan dari peta.',
      attribution: 'ATCS Indonesia; feed berasal dari kanal publik pengelola infrastruktur.',
      lastVerifiedAt: '2026-12-25',
    }),
  ]),
  verificationNotes: Object.freeze(
  [
    {
      "candidate": "Sungai Deli Suprapto",
      "regionCode": "1275",
      "coordinates": [
        3.58044,
        98.68064
      ],
      "source": "Provider yang dicantumkan: medan atcs; halaman perantara ATCS Indonesia",
      "officialUrl": "https://atcsindonesia.com/cctv/medan/sungai-deli-suprapto-pdk2v7",
      "verifiedAt": "2026-12-24T22:51:42+07:00",
      "result": "Halaman individual menyebut Live, tetapi setelah dimuat player Video.js menampilkan “No compatible source was found for this media”; video readyState=0, currentTime=0, dan dimensi video 0×0. Tidak lolos uji putar."
    },
    {
      "candidate": "Jembatan Suprapto",
      "regionCode": "1275",
      "coordinates": [
        3.58044,
        98.68064
      ],
      "source": "Provider yang dicantumkan: medan atcs; halaman perantara ATCS Indonesia",
      "officialUrl": "https://atcsindonesia.com/cctv/medan/jembatan-suprapto-1phyb78",
      "verifiedAt": "2026-12-24T22:52:09+07:00",
      "result": "Halaman individual menyebut Live, tetapi player Video.js menampilkan “No compatible source was found for this media”; video tetap paused, readyState=0, currentTime=0, dimensi 0×0."
    },
    {
      "candidate": "Imam Bonjol - Suprapto / Simpang Air Mancur Imanuel",
      "regionCode": "1275",
      "coordinates": [
        3.57787,
        98.67712
      ],
      "source": "Pemerintah Kota Medan / MedanHub; ITS / Dinas Perhubungan Kota Medan",
      "officialUrl": "https://medanhub.medan.go.id/cctv/imam-bonjol-suprapto-12711314",
      "verifiedAt": "2026-12-24T22:57:07+07:00",
      "result": "Metadata individual menampilkan Online dan koordinat resmi, tetapi iframe https://atcsdishub.medan.go.id/stream/L13IMAMBONJOLSUPRAPTO/ gagal dengan net::ERR_ABORTED. Endpoint langsung hanya memuat video kosong (readyState=0, dimensi 0×0); tidak ada video bergerak yang dapat dibuktikan."
    },
    {
      "candidate": "Pemantau Sungai Babura Kpt. Maulana Lubis",
      "regionCode": "1275",
      "coordinates": [
        3.59093,
        98.67147
      ],
      "source": "Provider yang dicantumkan: medan atcs; halaman perantara ATCS Indonesia",
      "officialUrl": "https://atcsindonesia.com/cctv/medan/sungai-babura-kpt-mulana-lubis-135jx11",
      "verifiedAt": "2026-12-24T22:54:24+07:00",
      "result": "Halaman individual berlabel Live, tetapi player Video.js menampilkan “No compatible source was found for this media”; video readyState=0, currentTime=0, dan dimensi 0×0."
    },
    {
      "candidate": "Jembatan Kpt. Maulana Lubis",
      "regionCode": "1275",
      "coordinates": [
        3.59111,
        98.67147
      ],
      "source": "Provider yang dicantumkan: medan atcs; halaman perantara ATCS Indonesia",
      "officialUrl": "https://atcsindonesia.com/cctv/medan/jembatan-kpt-maulana-lubis-65ga6",
      "verifiedAt": "2026-12-24T22:54:38+07:00",
      "result": "Halaman individual berlabel Live, tetapi player Video.js menampilkan “No compatible source was found for this media”; video readyState=0, currentTime=0, dan dimensi 0×0."
    },
    {
      "candidate": "Genangan Air Gatot Subroto - Depan Plaza Fair",
      "regionCode": "1275",
      "coordinates": [
        3.59133,
        98.66345
      ],
      "source": "Dishub Kota Medan / ITS Kota Medan menurut Pantaoo; player diperiksa melalui halaman ATCS Indonesia",
      "officialUrl": "https://atcsindonesia.com/cctv/medan/ruas-gatot-subroto-depan-flza-fair-1y8ljw9",
      "verifiedAt": "2026-12-24T22:54:46+07:00",
      "result": "Halaman menampilkan Live, tetapi player Video.js menampilkan “No compatible source was found for this media”; video readyState=0, currentTime=0, dan dimensi 0×0. Halaman operator-agregator juga berbeda ejaan (“Flza Fair”) dari nama Pantaoo."
    },
    {
      "candidate": "Ruas Guru Patimpus - Sei Deli",
      "regionCode": "1275",
      "coordinates": [
        3.59444,
        98.67221
      ],
      "source": "Provider yang dicantumkan: medan atcs; halaman perantara ATCS Indonesia",
      "officialUrl": "https://atcsindonesia.com/cctv/medan/ruas-guru-patimpus-sei-deli-vp1zrn",
      "verifiedAt": "2026-12-24T22:54:58+07:00",
      "result": "Halaman individual berlabel Live, tetapi player Video.js menampilkan “No compatible source was found for this media”; video readyState=0, currentTime=0, dan dimensi 0×0."
    },
    {
      "candidate": "Jembatan Sigagak-Medan",
      "regionCode": "1273",
      "coordinates": [
        3.01483,
        99.08526
      ],
      "source": "Provider yang dicantumkan: pematangsiantar cctv; halaman perantara ATCS Indonesia",
      "officialUrl": "https://atcsindonesia.com/cctv/pematangsiantar/jembatan-sigagak-medan-8o5e27",
      "verifiedAt": "2026-12-24T22:55:10+07:00",
      "result": "Halaman individual berlabel Live, tetapi Video.js menampilkan “No compatible source was found for this media”; video paused, readyState=0, currentTime=0, dimensi 0×0."
    },
    {
      "candidate": "Simpang Butong",
      "regionCode": "1208",
      "coordinates": [
        2.99699,
        99.69661
      ],
      "source": "Provider yang dicantumkan: asahan cctv; halaman perantara ATCS Indonesia",
      "officialUrl": "https://atcsindonesia.com/cctv/asahan/simpang-butong-15j1w3e",
      "verifiedAt": "2026-12-24T22:55:28+07:00",
      "result": "Halaman individual berlabel Live, tetapi Video.js menampilkan “No compatible source was found for this media”; video paused, readyState=0, currentTime=0, dimensi 0×0."
    },
    {
      "candidate": "Simpang Enam",
      "regionCode": "1211",
      "coordinates": [
        3.09901,
        98.49354
      ],
      "source": "Provider yang dicantumkan: karokab cctv; halaman perantara ATCS Indonesia",
      "officialUrl": "https://atcsindonesia.com/cctv/karokab/cctv-simpang-enam-cc57x5",
      "verifiedAt": "2026-12-24T22:55:40+07:00",
      "result": "Halaman individual berlabel Live, tetapi Video.js menampilkan “No compatible source was found for this media”; video paused, readyState=0, currentTime=0, dimensi 0×0."
    },
    {
      "candidate": "Jembatan Wampu",
      "regionCode": "1213",
      "coordinates": [
        3.76409,
        98.44995
      ],
      "source": "Provider yang dicantumkan: langkatkab cctv; halaman perantara ATCS Indonesia",
      "officialUrl": "https://atcsindonesia.com/cctv/langkatkab/jembatan-wampu-1oa7fpn",
      "verifiedAt": "2026-12-24T22:56:05+07:00",
      "result": "Halaman individual hanya menampilkan elemen gambar dari https://cctv.langkatkab.go.id/camera/3/stream (882×662), bukan video. Cuplikan browser tampak kosong/berwarna polos dan tidak menunjukkan adegan atau perubahan selama pengamatan 5 detik; tidak terbukti bergerak."
    },
    {
      "candidate": "Pemantau Sungai Babura Kpt. Maulana Lubis (halaman Pantaoo dan pemutar web)",
      "regionCode": "1275",
      "coordinates": [
        3.59093,
        98.67147
      ],
      "source": "Pantaoo; operator yang dinyatakan: Dinas Perhubungan Kota Medan (ITS Kota Medan)",
      "officialUrl": "https://www.pantaoo.id/id/cctv/medan/pemantau-sungai-babura-kpt-maulana-lubis",
      "verifiedAt": "2026-12-24T22:53:37+07:00",
      "result": "Halaman kamera tidak menyematkan video atau iframe; tombol Tonton mengarah ke app.pantaoo.id/c/mdn-180. Halaman tersebut hanya menawarkan membuka/memasang aplikasi dan tidak menyediakan pemutar web, sehingga feed tidak dapat diuji putar di browser."
    }
  ]
  ),
})
