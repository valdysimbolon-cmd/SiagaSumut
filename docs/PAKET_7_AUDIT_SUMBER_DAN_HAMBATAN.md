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

| Portal/sumber | Pemilik | URL dan metadata yang terlihat | Keputusan |
|---|---|---|---|
| MedanHub CCTV | Pemko Medan; CC Room/ITS dikelola Dinas Perhubungan Kota Medan | [Portal CCTV](https://medanhub.medan.go.id/cctv) adalah HTTPS resmi dan menyebut pemantauan lalu lintas/fasilitas publik secara real-time. [Berita resmi Pemko](https://portal.medan.go.id/berita/hadirnya-cc-room-its-wujudkan-medan-sebagai-smart-city__read4068.html) menyebut 352 kamera pada 2023 (172 PTZ, 180 kamera tetap); angka itu inventaris saat berita diterbitkan, bukan status live. | Portal ditautkan saja. Halaman yang dapat diverifikasi tidak memberikan direktori titik kamera dengan koordinat, ID stabil, status online, waktu pembaruan, format feed, maupun izin embed. |
| Halaman ATCS Dishub Medan | Dinas Perhubungan Kota Medan | `https://atcsdishub.medan.go.id/`; akses HTTPS/stream tidak dapat diverifikasi pada pemeriksaan terdokumentasi sebelumnya. | Tidak mengambil endpoint stream dengan cara alternatif dan tidak menanamkan stream yang tidak dapat diverifikasi secara aman. |
| Radar BMKG (bukan CCTV) | BMKG | [Radar Cuaca BMKG](https://www.bmkg.go.id/cuaca/radar) adalah peta radar resmi; atribusi BMKG wajib. | Tetap menjadi tautan sumber, bukan feed kamera atau bukti kondisi tiap titik. |

Tidak ada kamera individual yang memenuhi metadata minimum untuk registri (lokasi, pemilik, status dan waktu pembaruan, serta izin penggunaan). Kamera lalu lintas juga tidak mewakili kondisi sungai atau lereng.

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

## 6. Notifikasi Telegram/WhatsApp

Migration yang tersedia: [`backend/supabase/migrations/20261221000000_add_notification_subscriptions.sql`](../backend/supabase/migrations/20261221000000_add_notification_subscriptions.sql). Terapkan dan verifikasi migration ini pada proyek Supabase sebelum mengaktifkan pendaftaran langganan.

Environment backend yang relevan:

```text
NOTIFICATIONS_ENABLED
NOTIFICATION_APP_URL
NOTIFICATION_MIN_INTERVAL_SECONDS
TELEGRAM_BOT_TOKEN
TELEGRAM_BOT_USERNAME
TELEGRAM_WEBHOOK_SECRET
WHATSAPP_ACCESS_TOKEN
WHATSAPP_PHONE_NUMBER_ID
WHATSAPP_BUSINESS_PHONE
WHATSAPP_APP_SECRET
WHATSAPP_VERIFY_TOKEN
WHATSAPP_TEMPLATE_NAME
WHATSAPP_TEMPLATE_LANGUAGE
WHATSAPP_API_VERSION
```

`VITE_ENABLE_NOTIFICATIONS` hanya mengendalikan tampilan UI; bukan tempat menyimpan secret. Nilai token/secret tidak boleh ditempel di chat, commit, atau frontend.

1. Simpan nilai rahasia di secret manager atau `backend/.env` lokal yang diabaikan Git. Pastikan API/backend dan frontend memakai HTTPS serta `NOTIFICATION_APP_URL` menunjuk origin yang benar.
2. Telegram: daftarkan callback `https://<host-backend>/webhooks/telegram` pada Bot API resmi; gunakan `TELEGRAM_WEBHOOK_SECRET` sebagai secret token webhook. Pastikan username bot sesuai.
3. WhatsApp: daftarkan callback `https://<host-backend>/webhooks/whatsapp` pada Meta/provider WhatsApp Business; gunakan `WHATSAPP_VERIFY_TOKEN` untuk verifikasi callback dan `WHATSAPP_APP_SECRET` untuk validasi signature. Langganan event pesan dan pakai template yang telah disetujui serta phone number ID/business phone yang sesuai.
4. Jalankan uji callback dan persetujuan/berhenti berlangganan pada akun uji tanpa menampilkan credential. Aktifkan `NOTIFICATIONS_ENABLED=true` hanya setelah migration, akun, callback, template, HTTPS, dan uji end-to-end sukses.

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
| 7.4 notifications | Migration dan nama environment/webhook didokumentasikan; aktivasi live tetap menunggu konfigurasi aman dan verifikasi provider. |

**Paket 8 tetap ditutup.** Keputusan ini membedakan hal yang sudah diimplementasikan dari ketergantungan data yang masih menunggu, tanpa mengarang feed, stasiun, titik, lisensi, atau label.
