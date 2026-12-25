# Audit Sumber dan Keputusan Paket 7

**Tanggal pemeriksaan:** 20 Desember 2026
**Cakupan:** sumber resmi Paket 7.5, 7.7, 7.8, dan 7.10; konfigurasi notifikasi 7.4; rekonsiliasi jumlah tes.
**Keputusan:** 7.5 dilanjutkan dengan atribusi BIG dan tanpa penjualan ulang data mentah. Paket 8 belum dimulai. Tidak ada rahasia environment yang dibaca atau disalin.

## 1. BIG — batas kecamatan dan desa/kelurahan

### Sumber dan edisi

| Tingkat | Sumber resmi | Temuan |
|---|---|---|
| Desa/kelurahan | [Katalog BIG di data.go.id — BATAS_DESAKEL_AR](https://data.go.id/dataset/dataset/batas_desakel_ar) · [BIG RBI MapServer](https://geoservices.big.go.id/rbi/rest/services/BATASWILAYAH/BATAS_DESAKEL_AR/MapServer) | Edisi Juni 2026, pemutakhiran edisi Desember 2025. Katalog menandai data “Terbuka”, menyebut sumber batas definitif Pemda/Kemendagri serta sumber indikatif dan hasil kesepakatan teknis yang diverifikasi BIG. |
| Kecamatan/distrik | [Katalog BIG di data.go.id — BATAS_KECAMATAN_AR_2026](https://data.go.id/dataset/dataset/batas_kecamatan_ar_2026) | Edisi Juni 2026. Metadata menyatakan geometri kecamatan merupakan agregat desa/kelurahan edisi Juni 2026 dengan `KDCPUM` yang sama. |
| Layanan REST yang diuji | [Layer desa/kelurahan BIG](https://geoservices.big.go.id/rbi/rest/services/BATASWILAYAH/BATAS_DESAKEL_AR/MapServer/0) | Mengembalikan GeoJSON, mendukung pagination, memiliki batas respons 1.000 record dan domain kode `TIPADM`. Query subset Sumut diuji langsung. |

### Ketentuan penggunaan dan keputusan

- Katalog dataset berstatus **Terbuka** dan menyediakan data yang dapat diunduh. Katalog juga menyebut data masih dalam proses pemenuhan Prinsip Satu Data Indonesia.
- Metadata machine-readable yang diperiksa mencatat `isopen=false`, `license_title=null`, serta tidak memberikan teks lisensi/ketentuan akses spesifik; halaman katalog yang sama tetap menampilkan label **Terbuka** dan resource unduhan aktif. Tidak ditemukan syarat khusus dataset yang melarang pemanfaatan, pengolahan, integrasi, atau distribusi dengan atribusi, maupun ketentuan khusus yang memperluas hak tersebut. Perbedaan status katalog dan metadata ini dicatat sebagai keterbatasan bukti, bukan dianggap sebagai larangan baru.
- Dengan membandingkan temuan itu terhadap ketentuan data terbuka BIG yang diberikan dalam permintaan—pemanfaatan, pengolahan, integrasi, dan redistribusi dengan atribusi; larangan menjual data mentah tanpa nilai tambah—**tidak ditemukan pertentangan dataset-spesifik**. Karena itu data dipakai untuk fitur peta bernilai tambah, atribusi ditampilkan, dan data mentah tidak dijual. Ini bukan klaim bahwa katalog menerbitkan lisensi terbuka universal.
- Atribusi di peta dan dokumentasi: **“Badan Informasi Geospasial (BIG), BATAS_DESAKEL_AR, Edisi Juni 2026; batas kecamatan merupakan data turunan yang diagregasi berdasarkan KDCPUM.”** Metadata dan atribusi juga disimpan bersama file turunan.

### Cakupan Sumatera Utara, kode, dan validasi

- Subset diambil hanya dengan filter provinsi PUM `KDPPUM = '12'`, bukan unduhan nasional. Output disimpan per kabupaten/kota; aplikasi meminta satu berkas wilayah ketika pengguna membuka tingkat kecamatan/desa.
- Query layer pada tanggal pemeriksaan mengembalikan **6.122** fitur keseluruhan untuk provinsi. Domain `TIPADM` menyatakan `1=Desa`, `2=Kelurahan`, dan `999=Lainnya`. Empat belas fitur `TIPADM=999` adalah area tak terdefinisi/fitur tanpa jalur administrasi lengkap, sehingga tidak diperlakukan sebagai desa atau kelurahan pada peta.
- Data berkode dan bertipe desa/kelurahan terdiri dari **5.416 desa + 692 kelurahan = 6.108 geometri**. Terdapat **455 `KDCPUM`** kecamatan valid. Geometri batas kecamatan diturunkan dengan union geometri desa/kelurahan per `KDCPUM`, sesuai cara pembentukan yang dinyatakan di katalog dataset kecamatan.
- Statistik sektoral Pemprov Sumut tahun 2025 menyebut **455 kecamatan, 5.417 desa, dan 693 kelurahan (6.110 desa/kelurahan)**. Angka statistik dan hitungan geometri BIG berbeda dua unit desa/kelurahan; selisih ini dicatat, bukan disamakan atau ditutupi. Keduanya berasal dari edisi/jenis sumber berbeda.
- Kode `KDPKAB`, `KDCPUM`, dan `KDEPUM` adalah **kode PUM BIG**, bukan kode BPS. Urutan `KDPKAB` juga tidak dapat dipakai sebagai kode BPS: contoh PUM `12.01` bernama Tapanuli Tengah, sedangkan kode BPS aplikasi adalah `1204`. Crosswalk ke 33 `CC_2` BPS dilakukan dari nama kabupaten/kota yang dinormalisasi dan diverifikasi satu-ke-satu; kode PUM tetap ikut disimpan.
- Batas sumber sendiri mencatat area tidak terdefinisi, geometri yang belum tergambar karena belum berkode atau berada di luar kabupaten/kota induk, kemungkinan klaim batas indikatif, serta ketidakselarasan Kota Gunungsitoli–Kabupaten Nias. Karena itu fitur peta administratif bukan penetapan hukum batas.

### Implementasi

- Skrip pembentukan subset: `backend/pipeline/build_big_sumut_boundaries.py`.
- Data hasil subset: `public/data/sumut-big/<kode-BPS-kabkota>.geojson`; setiap berkas berisi kecamatan hasil agregasi dan desa/kelurahan untuk satu kabupaten/kota, bukan seluruh geometri Sumut.
- Di peta, pengguna dapat membuka **Telusuri batas kecamatan dan desa/kelurahan**, mencari nama kecamatan/desa, memilih kecamatan, lalu melihat desa/kelurahan. Warna tingkat bawah sekarang memakai estimasi risiko lokal snapshot; skor kabupaten/kota tidak dipakai sebagai skor setempat.
- Snapshot lokal berisi 455 kecamatan dan 6.108 desa/kelurahan dengan tiga tanggal (20–22 Desember 2026), titik representatif di dalam poligon, statistik DEM GLO-30, dan skor `formula-local-v1`. DIBI tidak dipetakan ke tingkat lokal.
- Uji browser desktop berhasil memuat skor lokal Kota Toba, mencari `Balige I`, menampilkan score/level, hujan/akumulasi, faktor, kepercayaan, resolusi, dan atribusi. Uji viewport emulasi ponsel tidak memiliki overflow horizontal. Intersepsi HTTP 503 menampilkan alasan spesifik dan tombol coba lagi.
- Batas kabupaten/kota yang telah ada tetap memakai sumber geoBoundaries. Data BIG digunakan untuk tingkat kecamatan/desa dengan atribusi terpisah.
- Snapshot berisi 33 berkas, total 31.040.144 byte setelah generalisasi visual `0.0001°`; dua geometri sumber invalid diperbaiki menggunakan `make_valid` dan jumlahnya disimpan dalam metadata setiap subset.

## 2. Kamera publik

### Registry aktif — pembaruan 25 Desember 2026

Registry produksi memuat tiga titik Kota Medan. Pengguna mengonfirmasi tayangan Sungai Deli Suprapto bergerak di Chrome biasa pada malam 24 Desember 2026. Kegagalan player browser otomasi sebelumnya tidak membatalkan konfirmasi manual dan tidak menjadi alasan untuk mengosongkan registry. Video tetap dibuka pada halaman sumber, bukan di-embed.

| Kamera | Wilayah | Koordinat | Dasar pencocokan | Sumber/pengelola |
|---|---|---|---|---|
| [Sungai Deli Suprapto](https://atcsindonesia.com/cctv/medan/sungai-deli-suprapto-pdk2v7) | Kota Medan (`1275`) | `3.58044, 98.68064` | Perkiraan dari koordinat kandidat ATCS yang tercatat dan pencocokan nama Sungai Deli/Jalan Suprapto pada peta; bukan posisi presisi kamera. | ATCS Medan / Dinas Perhubungan Kota Medan melalui ATCS Indonesia. |
| [Jembatan Suprapto](https://atcsindonesia.com/cctv/medan/jembatan-suprapto-1phyb78) | Kota Medan (`1275`) | `3.58044, 98.68064` | Perkiraan area kandidat Suprapto/Sungai Deli yang sama; posisi presisi kamera tidak tersedia dan marker berdekatan dikelompokkan. | ATCS Medan / Dinas Perhubungan Kota Medan melalui ATCS Indonesia. |
| [Imam Bonjol - Suprapto / Simpang Air Mancur Imanuel](https://medanhub.medan.go.id/cctv/imam-bonjol-suprapto-12711314) | Kota Medan (`1275`) | `3.57787, 98.67712` | Koordinat resmi pada metadata kamera MedanHub. | Pemerintah Kota Medan / MedanHub; ITS dikelola Dinas Perhubungan Kota Medan. |

Status Live/Online sumber untuk dua titik selain Sungai Deli dicatat sebagai metadata sumber, bukan bukti bahwa gerak videonya telah dikonfirmasi manual. Rincian implementasi ada di [registri kamera](../src/data/publicCameraRegistry.js).

Tabel berikut mengarsipkan hasil pemeriksaan awal browser otomasi pada 24 Desember 2026; status "dikeluarkan" di dalamnya menjelaskan keputusan saat pemeriksaan tersebut, bukan isi registry aktif yang diringkas di atas.

| Sumber | Pemilik/operator yang dinyatakan | Pemeriksaan browser | Keputusan |
|---|---|---|---|
| [MedanHub CCTV](https://medanhub.medan.go.id/cctv) | Pemko Medan; ITS dikelola Dinas Perhubungan Kota Medan | Kandidat individual [Imam Bonjol - Suprapto](https://medanhub.medan.go.id/cctv/imam-bonjol-suprapto-12711314) menunjukkan Online dan koordinat `3.57787, 98.67712`. Halamannya memakai iframe `https://atcsdishub.medan.go.id/stream/L13IMAMBONJOLSUPRAPTO/`; permintaan gagal `net::ERR_ABORTED`. Endpoint langsung dibuka juga, tetapi hanya menampilkan elemen video kosong (`readyState=0`, ukuran `0×0`). Diperiksa 24 Desember 2026 22:56–22:57 WIB. | Metadata lokasi ada, tetapi tidak ada tayangan yang dapat diputar; dikeluarkan. Portal resmi tetap boleh ditautkan tanpa klaim feed aktif. |
| [ATCS Indonesia — Medan](https://atcsindonesia.com/cctv/medan) | Agregator menulis provider “medan atcs”; sumber/operator siaran tidak diverifikasi secara independen | [Sungai Deli Suprapto](https://atcsindonesia.com/cctv/medan/sungai-deli-suprapto-pdk2v7) (22:51:42), [Jembatan Suprapto](https://atcsindonesia.com/cctv/medan/jembatan-suprapto-1phyb78) (22:52:09), [Pemantau Sungai Babura Kpt. Maulana Lubis](https://atcsindonesia.com/cctv/medan/sungai-babura-kpt-mulana-lubis-135jx11) (22:54:24), [Jembatan Kpt. Maulana Lubis](https://atcsindonesia.com/cctv/medan/jembatan-kpt-maulana-lubis-65ga6) (22:54:38), [Genangan Air Gatot Subroto - Depan Plaza Fair](https://atcsindonesia.com/cctv/medan/ruas-gatot-subroto-depan-flza-fair-1y8ljw9) (22:54:46), dan [Ruas Guru Patimpus - Sei Deli](https://atcsindonesia.com/cctv/medan/ruas-guru-patimpus-sei-deli-vp1zrn) (22:54:58). Semua waktu WIB, 24 Desember 2026. Keenam player menampilkan Video.js `No compatible source was found for this media`; elemen video `readyState=0`, `currentTime=0`, ukuran `0×0`. | Status/label Live tidak dianggap bukti pemutaran. Semua dikeluarkan. |
| [Pantaoo — CCTV Medan](https://www.pantaoo.id/id/cctv/medan) | Halaman menyatakan sumber/operator Dinas Perhubungan Kota Medan (ITS Kota Medan) | Halaman [Pemantau Sungai Babura Kpt. Maulana Lubis](https://www.pantaoo.id/id/cctv/medan/pemantau-sungai-babura-kpt-maulana-lubis) memuat koordinat `3.59093, 98.67147`, tetapi tidak memiliki elemen video/iframe. Tombol tayangan membuka `app.pantaoo.id/c/mdn-180`, yang hanya menyajikan layar “Buka CCTV di Pantaoo” dan tautan instalasi, bukan pemutar web. Diperiksa 24 Desember 2026 22:53:37 WIB. | Tidak memenuhi syarat video browser yang dapat diputar; dikeluarkan. |
| [ATCS Indonesia — Sumatera Utara](https://atcsindonesia.com/cctv/sumatera-utara) | Halaman mengagregasi beberapa provider; sumber siaran tidak diverifikasi independen | [Jembatan Sigagak-Medan, Pematangsiantar](https://atcsindonesia.com/cctv/pematangsiantar/jembatan-sigagak-medan-8o5e27) (22:55:10), [Simpang Butong, Asahan](https://atcsindonesia.com/cctv/asahan/simpang-butong-15j1w3e) (22:55:28), dan [Simpang Enam, Karo](https://atcsindonesia.com/cctv/karokab/cctv-simpang-enam-cc57x5) (22:55:40). Semua waktu WIB, 24 Desember 2026. Ketiganya berlabel Live, tetapi player Video.js menyatakan `No compatible source was found for this media`; `readyState=0`, `currentTime=0`, ukuran `0×0`. | Ketiganya dikeluarkan; label Live dan koordinat yang disediakan agregator tidak menggantikan bukti video bergerak. |
| [ATCS Indonesia — Langkat](https://atcsindonesia.com/cctv/langkatkab) | Halaman mengidentifikasi provider “langkatkab cctv”; endpoint berada di `cctv.langkatkab.go.id` | [Jembatan Wampu](https://atcsindonesia.com/cctv/langkatkab/jembatan-wampu-1oa7fpn) (24 Desember 2026 22:56:05 WIB) memuat gambar melalui `https://cctv.langkatkab.go.id/camera/3/stream` berukuran 882×662, bukan elemen video. Gambar yang terlihat polos/kosong dan tidak menunjukkan adegan atau perubahan selama pengamatan 5 detik. | Tidak membuktikan video bergerak; dikeluarkan. |
| Radar BMKG (bukan CCTV) | BMKG | [Radar Cuaca BMKG](https://www.bmkg.go.id/cuaca/radar) adalah peta radar resmi; atribusi BMKG wajib. | Tetap menjadi tautan sumber, bukan feed kamera atau bukti kondisi tiap titik. |

Pada pemeriksaan browser otomasi awal 24 Desember, player kandidat tertentu tidak memuat video; hasil tersebut kini diperlakukan sebagai keterbatasan otomasi, bukan alasan menghapus titik yang sudah dikonfirmasi pengguna. Kamera yang tercantum tetap memerlukan nama, wilayah, sumber HTTPS, atribusi, tanggal, dan dasar koordinat yang dapat diaudit. Catatan kandidat serta waktu pemeriksaan awal tersimpan di [registri kamera](../src/data/publicCameraRegistry.js).

| Wilayah target | Kode aplikasi | Titik terverifikasi | Pemeriksaan |
|---|---:|---:|---|
| Kota Medan | `1275` | 3 | Sungai Deli Suprapto, Jembatan Suprapto, dan Imam Bonjol - Suprapto. Sungai Deli dikonfirmasi bergerak pengguna di Chrome biasa pada 24 Desember 2026 malam; dua titik lain memiliki status sumber Live/Online. |
| Kota Pematangsiantar | `1273` | 0 | Jembatan Sigagak-Medan menampilkan error Video.js. 24 Desember 2026 22:55:10 WIB. |
| Kabupaten Asahan | `1208` | 0 | Simpang Butong menampilkan error Video.js. 24 Desember 2026 22:55:28 WIB. |
| Kabupaten Karo | `1211` | 0 | Simpang Enam menampilkan error Video.js. 24 Desember 2026 22:55:40 WIB. |
| Kabupaten Langkat | `1213` | 0 | Jembatan Wampu hanya menampilkan gambar kosong tanpa gerak yang dapat dibuktikan. 24 Desember 2026 22:56:05 WIB. |

Jumlah pada tabel adalah kamera individual yang memenuhi syarat, bukan jumlah inventaris kamera milik pemerintah daerah. Kamera lalu lintas juga tidak mewakili kondisi seluruh sungai atau lereng.

## 3. Tinggi muka air sungai dan sensor IoT

| Sumber resmi yang diperiksa | Pemilik/cakupan | Format dan hasil yang dapat diverifikasi | Hambatan |
|---|---|---|---|
| [BPBD Sumatera Utara](https://bpbd.sumutprov.go.id/) dan [peringatan hidrometeorologi Juni–Agustus 2026](https://bpbd.sumutprov.go.id/peringatan-dini-kesiapsiagaan-menghadapi-ancaman-bencana-hidrometeorologis-di-provinsi-sumatera-utara/2026/) | BPBD Provinsi Sumatera Utara; cakupan provinsi | Berita/peringatan dan tautan surat instruksi PDF; tidak berupa telemetri. | Tidak ada stasiun bernama/ID, koordinat, pembacaan, satuan, ambang status, freshness, API/CSV, atau izin integrasi di halaman yang diperiksa. |
| [BBWS Sumatera II](https://sda.pu.go.id/balai/bbwssumatera2) | Kementerian PUPR, wilayah kerja Sumatera II | Akses halaman ditolak HTTP 403 saat pemeriksaan; daftar stasiun maupun format unduhan tidak bisa diperiksa. | Tidak dapat menyebut nama stasiun yang tidak terlihat atau menyimpulkan bahwa stasiun tidak ada. |
| [PDSDA Kementerian PUPR](https://pdsda.sda.pu.go.id/) | Kementerian PUPR | Akses ditolak HTTP 403; format/API dan metadata sensor tidak dapat diverifikasi. | Tidak ada data yang diambil; perlu endpoint resmi yang dapat diakses atau dokumentasi dari pengelola. |
| [SIH3 BMKG](https://sih3.bmkg.go.id/) | BMKG / Sistem Informasi Hidrologi, Hidrometeorologi, dan Hidrogeologi | URL yang dicoba mengembalikan HTTP 404 pada saat pemeriksaan. | URL aktif khusus Sumut dan daftar stasiun tidak terverifikasi; status 404 bukan bukti ketiadaan layanan/stasiun. |

**Keputusan:** belum ada stasiun yang dapat disebutkan secara auditabel maupun format integrasi yang dapat dipastikan. Tidak menampilkan angka simulasi. Untuk membuka blokir diperlukan endpoint/dataset yang dapat diakses berikut ID dan nama stasiun, sungai, koordinat, satuan, ambang, waktu pengukuran, autentikasi, lisensi, dan tanggal pembaruan.

## 4. Titik evakuasi

| Sumber/dokumen | Cakupan dan tanggal | Yang ditemukan dan hambatan verifikasi |
|---|---|---|
| [Portal BPBD Sumut](https://bpbd.sumutprov.go.id/) dan [peringatan dini hidrometeorologi](https://bpbd.sumutprov.go.id/peringatan-dini-kesiapsiagaan-menghadapi-ancaman-bencana-hidrometeorologis-di-provinsi-sumatera-utara/2026/) | Provinsi Sumatera Utara; peringatan untuk Juni–Agustus 2026 | Instruksi kesiapsiagaan dan tautan PDF, bukan daftar tempat evakuasi dengan koordinat/status aktif/kapasitas. |
| [Konsultasi publik RPB DAS Asahan–Toba](https://bpbd.sumutprov.go.id/kegiatan-konsultasi-publik-rpb-das-asahan-toba/2026/) | Wilayah DAS Asahan–Toba; kegiatan 1 Desember 2026 | Artikel menyebut konsultasi rancangan rencana penanggulangan bencana dan proses finalisasi; tidak menyajikan registri shelter/titik evakuasi terverifikasi. Cakupan ini juga bukan seluruh Sumut. |
| [InaRISK BNPB](https://inarisk.bnpb.go.id/) | Peta risiko nasional | Aplikasi risiko bukan registri titik pengungsian. Tidak ditemukan ekspor terverifikasi yang memuat lokasi, status aktif, tanggal pemeriksaan, dan kapasitas shelter. |

**Keputusan:** titik evakuasi belum ditambahkan dan tidak ada lokasi hasil crowdsourcing yang diberi label resmi. Tidak ada daftar koordinat yang diserahkan untuk diverifikasi; minta registri/dokumen resmi BPBD atau instansi berwenang dengan tanggal berlaku dan status tiap titik.

## 5. Dataset berlabel untuk classifier foto

| Dataset/sumber | Lisensi yang berhasil diverifikasi | Label/jumlah kelas | Kesesuaian dan keputusan |
|---|---|---|---|
| [FloodNet — paper penulis di arXiv](https://arxiv.org/abs/2012.02951) | Paper menyebut data tersedia untuk publik, tetapi lisensi hak citra/dataset tidak ditemukan pada sumber yang diperiksa. Tidak menyamakan lisensi paper atau platform anotasi dengan lisensi foto. | 3.200 citra UAV pasca-Hurricane Harvey (Texas, 2017); 9 kelas segmentasi semantik; klasifikasi tingkat gambar 2 kelas: `flooded` / `non-flooded`. | Banjir pascabadai saja, tidak mengandung kelas longsor dan tidak mewakili foto warga Sumut dari perangkat genggam. Tidak dipakai sebelum lisensi data dipastikan. |
| [Sen1Floods11 — repositori Cloud to Street](https://github.com/cloudtostreet/Sen1Floods11) | Repositori yang diperiksa tidak menyediakan lisensi dataset terpisah atau file lisensi yang menyatakan hak atas citra/label. | Citra satelit Sentinel-1/2; label QC `-1` no-data, `0` bukan air, `1` air; 11 peristiwa banjir. | Label piksel air, bukan kelas foto banjir/longsor/bukan-kejadian; format GeoTIFF satelit, bukan foto warga. Tidak digunakan. |
| [Landslide4Sense-2022 — IARAI](https://github.com/iarai/Landslide4Sense-2022) | Repositori kode menampilkan MIT, tetapi file data diunduh terpisah; lisensi dataset/citra tidak ditetapkan dengan jelas pada dokumentasi yang diperiksa. Lisensi repo kode tidak diasumsikan berlaku untuk data. | 3.799 train, 245 validasi, 800 test patch; 14 band Sentinel-2/ALOS; 2 kelas mask piksel: non-landslide dan landslide. | Hanya longsor satelit; bukan banjir, foto warga, atau kelas gabungan tiga arah. Tidak digunakan tanpa lisensi data yang jelas. |

**Keputusan:** belum ada kandidat yang sekaligus memiliki lisensi data terverifikasi, modality foto yang sesuai, dan label target `banjir / longsor / bukan kejadian`. Tidak ada classifier ataupun alur moderasi; laporan warga langsung tampil sebagai belum terverifikasi resmi. Foto warga tidak dikirim ke provider pihak ketiga dan tidak ada confidence otomatis.

## 6. Notifikasi browser (Web Push)

Kanal peringatan otomatis yang digunakan adalah browser push, bukan Telegram atau WhatsApp. Implementasi Tahap 1–4 telah dipush. Migration produksi yang perlu diterapkan adalah [`backend/supabase/migrations/20261225000000_add_browser_push_subscriptions.sql`](../backend/supabase/migrations/20261225000000_add_browser_push_subscriptions.sql); penerapannya pada Supabase live belum diverifikasi.

Variabel backend yang relevan:

```text
PUSH_NOTIFICATIONS_ENABLED
PUSH_SUBSCRIPTION_STORE
VAPID_PUBLIC_KEY
VAPID_PRIVATE_KEY
VAPID_SUBJECT
PUSH_TEST_SECRET
NOTIFICATION_APP_URL
NOTIFICATION_MIN_INTERVAL_SECONDS
SUPABASE_URL
SUPABASE_SERVICE_ROLE_KEY
CORS_ORIGINS
```

VAPID private key, `PUSH_TEST_SECRET`, dan service-role key hanya untuk backend, bukan frontend, chat, atau Git. Store `memory` hanya untuk origin localhost. `PUSH_TEST_SECRET` hanya untuk loopback/local, minimal 32 karakter, dan tidak boleh dipasang pada server publik.

1. Isi secret backend melalui secret manager atau `backend/.env` lokal yang diabaikan Git. Untuk publik, siapkan HTTPS frontend/backend dan origin tepat pada `NOTIFICATION_APP_URL` serta `CORS_ORIGINS`.
2. Terapkan migration dan verifikasi RLS aktif pada tiga tabel `push_subscriptions`, `push_subscription_regions`, dan `push_notification_deliveries`; `anon`/`authenticated` tidak diberi akses.
3. Aktifkan `PUSH_NOTIFICATIONS_ENABLED=true` hanya setelah konfigurasi VAPID, migration, HTTPS, dan uji end-to-end siap. Pengguna memilih wilayah sekali dari website dan memberi izin browser.
4. Di iPhone/iPad, pengguna perlu menambahkan website ke Layar Utama dan membuka dari ikon; Web Push perlu iOS/iPadOS 16.4 atau lebih baru.
5. Tes backend dengan sender mock lulus untuk kenaikan level, level tetap/turun, deduplikasi, cleanup 410, dan isolasi kegagalan. Bukti perangkat ketika tab tertutup belum didapat karena izin browser uji ditolak; uji publik menunggu Tahap 7/deploy.

## 7. Rekonsiliasi jumlah tes frontend

- Commit `ddb8633` hanya **menambahkan** `tests/mitigation-assistant.test.js`; diff tes pada commit itu tidak menghapus tes/file tes.
- Sebelum penambahan, suite frontend penuh berisi 32 tes. File asisten baru menambah 6, sehingga suite penuh menjadi 38 tes. Implementasi validasi subset BIG menambahkan satu tes integrasi data; suite penuh saat audit ini menjadi 39 tes.
- Angka 24 pada laporan sebelumnya bukan hasil suite penuh. Itu penjumlahan subset dari lima skrip tes npm; 14 tes yang berada di file lain tidak masuk perhitungan tersebut. Nama perintah agregat `npm test` kini menjalankan seluruh berkas tes agar perhitungan tidak kembali bergantung pada subset.
- Jalankan `npm test` untuk hasil terkini. Tidak ada tes yang dihapus untuk mengubah angka suite.

## Keputusan paket

| Paket | Keputusan per audit |
|---|---|
| 7.5 | Integrasi batas BIG Sumut dengan atribusi dan skor lokal snapshot selesai. Peta tingkat kecamatan/desa aktif, subset dimuat per kabupaten/kota, dan formula local-v1 menjelaskan batas sumber. Riwayat DIBI lokal tetap terbuka karena pemetaan granularitas belum didukung. |
| 7.7 | Tidak menampilkan stasiun/pembacaan. Menunggu API/CSV/telemetri resmi dan metadata minimum. |
| 7.8 | Tidak menampilkan titik evakuasi. Menunggu registri/dokumen resmi dengan lokasi dan status verifikasi. |
| 7.10 classifier | Tidak mengaktifkan classifier. Kandidat yang diperiksa belum memenuhi lisensi dataset dan/atau modality/kelas target. |
| 7.4 notifications | Browser push Tahap 1–4 telah dipush dan tes mock lulus; bukti perangkat ketika tab tertutup belum ada, migration Supabase belum diterapkan live, dan uji publik menunggu deploy HTTPS. |

**Paket 8 tetap ditutup.** Keputusan ini membedakan hal yang sudah diimplementasikan dari ketergantungan data yang masih menunggu, tanpa mengarang feed, stasiun, titik, lisensi, atau label.
