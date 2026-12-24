# Laporan Akhir Eksekusi Paket 7

**Tanggal:** 20 Desember 2026
**Status:** eksekusi pengembangan terakhir selesai sampai hambatan eksternal yang terdokumentasi.
**Batas:** Paket 8 belum dimulai, tidak ada push, dan tidak ada deploy.

> Catatan historis per 20 Desember 2026. Arahan dan status notifikasi Telegram/WhatsApp di bawah telah diganti oleh spesifikasi browser push; Tahap 1–4 Web Push sekarang dipush ke `main`, bukti notifikasi nyata saat tab tertutup belum ada, dan deployment publik tetap menunggu Tahap 7. Lihat [panduan notifikasi browser](PAKET_7_NOTIFIKASI_LIVE.md) serta [status terbaru](../STATUS_CAPAIAN_SIAGASUMUT.md).

## Ringkasan eksekusi

Eksekusi mengikuti `docs/EKSEKUSI_TERAKHIR_PAKET_7.md` secara berurutan:

1. Paket 7.5 lokal selesai untuk batas dan skor kecamatan/desa.
2. Paket 7.4 disiapkan, tetapi Telegram live diblokir migration Supabase yang belum diterapkan.
3. Paket 5/7 LLM disiapkan untuk uji terbatas, tetapi provider live diblokir API key.
4. Sensor/IoT dan titik evakuasi disiapkan dengan validator/import/UI, tetapi data resmi belum tersedia.
5. Jadwal Paket 8 diperbarui untuk 27–28 Desember dan laporan akhir dibuat.

## Commit lokal

| Commit | Cakupan |
|---|---|
| `0c21cc1` | Batas BIG kecamatan/desa, drilldown, atribusi, dan audit sumber sebelumnya. |
| `e959f82` | Skor lokal `formula-local-v1`, snapshot DEM/cuaca 455 kecamatan dan 6.108 desa/kelurahan, pencarian, panel detail, dan tes. |
| `8cb363a` | Persiapan migration/query/variabel/webhook notifikasi Telegram dan status WhatsApp. |
| `50a40b6` | Prosedur uji LLM tiga panggilan, kriteria manusia, dan status provider live. |
| `d9c67df` | Validator sensor/titik evakuasi, registri kosong, UI status, dan draf permintaan resmi. |
| `89d239d` | Jadwal Paket 8, laporan akhir eksekusi, dan instruksi eksekusi yang dipersiapkan. |

Tidak ada push atau deploy.

## Status subpaket 7.1–7.10

| Subpaket | Status |
|---|---|
| 7.1 Peta risiko kabupaten/kota | Selesai lokal; skor formula-v1 tetap live, cache/fallback dan panel detail tersedia. |
| 7.2 API/data/profil | Selesai lokal; Supabase live terverifikasi untuk data risiko yang ada. |
| 7.3 Kamera/radar | Radar BMKG ditautkan. Portal MedanHub ditautkan; kamera individual, koordinat, status, waktu pembaruan, dan izin embed belum terverifikasi. |
| 7.4 Notifikasi | Backend/UI/mock selesai. Supabase live mengembalikan tabel notifikasi sebagai `NULL`; migration belum dijalankan. Telegram live menunggu bot/token/webhook, WhatsApp menunggu akun/provider/template. |
| 7.5 Batas dan skor lokal | Selesai untuk batas/skor snapshot lokal. 455 kecamatan dan 6.108 desa/kelurahan memakai BIG, DEM GLO-30, titik representatif, dan Open-Meteo. DIBI tidak dipetakan ke tingkat lokal. |
| 7.6 Laporan warga | Alur lama yang dimoderasi telah dipensiunkan. Halaman saat ini tanpa admin, langsung menampilkan laporan tujuh hari sebagai belum terverifikasi resmi; migration database baru menunggu penerapan live. |
| 7.7 Sensor sungai/IoT | Registri/import/validasi/UI siap, tetapi feed resmi/stasiun/ambang/format belum tersedia. |
| 7.8 Titik evakuasi | Registri/import/validasi/UI siap, tetapi data resmi terverifikasi belum tersedia. |
| 7.9 ML harian | Eksperimen non-operasional selesai; formula-v1 tetap skor live. |
| 7.10 Chatbot/klasifikasi foto | Chatbot deterministik selesai. Classifier foto belum tersedia karena dataset berlisensi/modality/kelas target belum memenuhi syarat. |

## Perilaku dan file utama

### Paket 7.5

- `backend/pipeline/build_local_risk_data.py` membangun statistik DEM, titik representatif, cuaca, dan skor lokal.
- `public/data/sumut-big-risk/*.json` berisi 33 berkas, 6.563 wilayah lokal, tiga tanggal, dan 19.472.998 byte.
- `src/pages/HomePage.jsx` memuat berkas lokal per kabupaten/kota, menyediakan pencarian, warna risiko, drilldown, loading/error/retry.
- `src/components/AdministrativeDetailPanel.jsx` menampilkan score/level, hujan, akumulasi, faktor, kepercayaan, resolusi, waktu, dan atribusi.
- `tests/local-risk-data.test.js` memvalidasi 455 kecamatan, 6.108 desa/kelurahan, tiga tanggal, dan rentang skor.

### Paket 7.4

- `backend/supabase/migrations/20261221000000_add_notification_subscriptions.sql` sudah tersedia.
- `docs/PAKET_7_NOTIFIKASI_LIVE.md` berisi query verifikasi, environment Telegram/WhatsApp, webhook, dan status live.
- Supabase live pada 20 Desember 2026 mengembalikan kedua tabel notifikasi sebagai `NULL`; migration belum diterapkan.

### Paket 7 / LLM

- `docs/PAKET_7_LLM_LIVE.md` berisi uji tiga panggilan, kriteria manusia, cache/fallback, dan larangan secret.
- Provider live belum diuji karena API key tidak tersedia.

### Paket 7.7–7.8

- `backend/pipeline/validate_official_data.py` memvalidasi JSON/CSV sensor dan titik evakuasi.
- `backend/tests/test_official_data_validation.py` menguji field wajib, koordinat, threshold, status, timestamp, dan ID duplikat.
- `src/data/officialDataRegistry.js` tetap kosong sampai data resmi diverifikasi.
- `src/components/OfficialDataStatus.jsx` menyatakan data belum terhubung tanpa angka contoh.
- `docs/PAKET_7_SENSOR_EVAKUASI_REQUEST.md` berisi draf permintaan dan metadata minimum; belum dikirim.

## Sumber, lisensi, dan atribusi

- BIG: `BATAS_DESAKEL_AR`, Edisi Juni 2026. Katalog menandai Terbuka, tetapi metadata machine-readable mencatat `isopen=false` dan `license_title=null`; tidak ditemukan larangan dataset-spesifik atas pemanfaatan/produk turunan dengan atribusi. Data mentah tidak dijual ulang.
- DEM: Copernicus DEM GLO-30 Public, 2021 release. Skor DEM-only bukan probabilitas atau survei lapangan.
- Cuaca: Open-Meteo Forecast API, CC BY 4.0. Satu titik representatif per wilayah lokal.
- Kamera: MedanHub/Pemko Medan ditautkan; tidak ada kamera individual terverifikasi.
- Sensor/evakuasi: tidak ada sumber resmi terverifikasi yang memenuhi metadata minimum.
- Classifier foto: FloodNet, Sen1Floods11, dan Landslide4Sense diperiksa; lisensi/modality/kelas target belum memenuhi kebutuhan gabungan banjir/longsor/bukan kejadian.

## Hasil pengujian

| Pemeriksaan | Hasil |
|---|---|
| Frontend `npm test` | 42/42 lulus |
| Backend `unittest discover` | 89/89 lulus |
| `npm run lint` | Lulus |
| `npm run build` | Lulus |
| Browser desktop | Drilldown BIG, pencarian `Balige I`, panel score/level, hujan/akumulasi, faktor, kepercayaan, resolusi, atribusi, dan fallback HTTP 503 teruji. |
| Browser HP/emulasi | Tidak ada overflow horizontal pada viewport emulasi yang tersedia; panel dan pencarian tetap terlihat. |
| Supabase live | Query migration notifikasi mengembalikan tabel `NULL`; migration belum diterapkan. |
| Provider LLM live | Belum diuji; API key tidak tersedia. |
| Telegram live | Belum diuji; bot/token/webhook/migration belum tersedia. |
| WhatsApp live | Belum diuji; akun/provider/template belum tersedia. |

## Hambatan eksternal dan keputusan

1. **Telegram:** migration belum diterapkan dan bot/token/webhook resmi belum tersedia. Keputusan: tidak mengklaim live.
2. **WhatsApp:** akun/provider/nomor/template belum tersedia. Keputusan: tetap menunggu.
3. **LLM:** API key Groq/Gemini belum tersedia. Keputusan: template tetap aktif dan uji tiga panggilan menunggu key aman.
4. **Sensor:** portal resmi yang diperiksa belum menyediakan feed/stasiun/ambang/satuan/format yang dapat diaudit. Keputusan: registri kosong.
5. **Evakuasi:** registri resmi dengan koordinat/status/tanggal verifikasi belum tersedia. Keputusan: tidak menampilkan lokasi tebakan.
6. **Classifier foto:** dataset yang diperiksa belum memenuhi lisensi/modality/kelas target. Keputusan: tidak ada classifier dan tidak ada alur moderasi laporan.

## Risiko demo dan tanya jawab

- Jangan menyebut skor lokal sebagai probabilitas, peringatan resmi, atau bukti evakuasi.
- Jangan menyebut sensor/titik evakuasi sebagai live bila registri kosong.
- Jangan menyebut Telegram/WhatsApp/LLM sebagai live bila belum diuji.
- Jelaskan bahwa formula-v1 tetap skor live; ML harian non-operasional.
- Jelaskan bahwa 7.5 memakai snapshot lokal 20–22 Desember 2026, bukan live.
- Jelaskan bahwa DIBI lokal belum dipetakan dan tidak boleh diarang.
- Jelaskan bahwa 7.6 live sudah diuji pada project Supabase terkonfigurasi dan fixture dibersihkan.

## Pekerjaan Paket 8 untuk 27–28 Desember

### 27 Desember

- Bekukan fitur.
- Uji LLM nyata secara terbatas bila key tersedia, lalu refresh penuh bila aman.
- Deploy frontend/backend hanya setelah Reski memerintahkan.
- Uji live demo, API gagal, backend tidur, refresh rute, notifikasi, laporan warga publik, dan fallback.
- Finalisasi proposal, README, video, dan naskah presentasi.

### 28 Desember

- Rekam bukti submit dan screenshot.
- Simpan log tes, hasil browser, dan status live.
- Kumpulkan proposal/video/presentasi.
- Pastikan tidak ada secret atau `.env` dalam commit.

Paket 8 belum dimulai selama eksekusi ini. Tidak ada push atau deploy.
