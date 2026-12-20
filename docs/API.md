# API SiagaSumut

Backend FastAPI menyediakan kontrak data wilayah dan risiko untuk frontend. Skor formula Paket Kerja 3 sudah terhubung; jika memakai cache lokal, API/UI menandainya **fallback**. Data simulasi hanya digunakan bila prakiraan lengkap belum tersedia dan bukan peringatan resmi.

## Menjalankan

Ikuti [backend/README.md](../backend/README.md). Alamat lokal default `http://127.0.0.1:8000`; OpenAPI UI tersedia di `/docs`. Frontend dapat diarahkan dengan `VITE_API_BASE_URL` pada `.env` root, misalnya `http://127.0.0.1:8000`.

## Endpoint

### `GET /health`

Memeriksa sumber data dan kesiapan 33 wilayah. Mengembalikan HTTP 503 jika Supabase terkonfigurasi tetapi belum dapat diakses atau jumlah wilayah bukan 33.

```json
{
  "status": "ok",
  "dataSource": "local-profile",
  "regionCount": 33,
  "supabaseConfigured": false
}
```

### `GET /regions` dan `GET /regions/{code}`

Daftar/rekaman wilayah dengan kode BPS, koordinat representatif, riwayat DIBI, statistik DEM, dan indeks topografi. Properti angka dalam `dem` adalah nilai terolah GLO-30; susceptibility tetap indeks DEM-only, bukan probabilitas terkalibrasi.

```json
{
  "code": "1275",
  "name": "Kota Medan",
  "type": "Kota",
  "latitude": 3.5952,
  "longitude": 98.6722,
  "floodSusceptibility": 35.269,
  "landslideSusceptibility": 0.0062,
  "dem": {},
  "dibiHistory": {}
}
```

Kode selain empat digit menghasilkan 422; kode yang tidak ditemukan menghasilkan 404.

### `GET /regions/{code}/history`

Mengembalikan catatan DIBI banjir dan tanah longsor untuk satu kode wilayah BPS, bersumber dari ekspor yang sudah diimpor dan dipetakan menurut nama wilayah. `events[].date` adalah tanggal untuk filter; `events[].sourceDateTime` mempertahankan teks tanggal/waktu CSV apa adanya dan zona waktunya tidak dinyatakan. `recordCount` menghitung baris ekspor, sedangkan `reportedEventCount` mengikuti kolom `Jumlah Kejadian` dan dapat berupa pecahan. Respons menyertakan atribusi BNPB, ODC-By 1.0, rentang data, dan keterbatasan. Tidak adanya record bukan bukti tidak terjadi bencana.

Frontend menyediakan filter jenis kejadian dan tahun. Bila sumber/event file tidak tersedia atau rusak, endpoint mengembalikan 503; kegagalan tambahan ini tidak mengubah endpoint skor atau panel utama. Event dibangun ulang dari ekspor CSV lokal yang tidak disimpan di Git dengan `npm run data:dibi`.

Fitur tambahan dapat dimatikan terpisah lewat environment frontend:

```env
VITE_ENABLE_DIBI_HISTORY=false
VITE_ENABLE_LIVE_CONDITIONS=false
```

`Lihat Kondisi Langsung` menautkan radar resmi BMKG sebagai fallback. Portal CCTV HTTPS Pemko Medan terverifikasi di [MedanHub](https://medanhub.medan.go.id/cctv), tetapi daftar kamera per titik, koordinat, status feed, waktu pembaruan, dan izin embed tidak dapat diverifikasi. Panel hanya menautkan portal untuk Kota Medan; registri kamera individual tetap kosong dan tidak ada stream yang disematkan atau diputar.

### `GET /risks?date=YYYY-MM-DD&hazard=flood`

Filter tanggal dan/atau jenis bahaya (`flood`, `landslide`). Jika hasil Supabase kosong atau remote gagal, API memakai cache pipeline terbaru bila tersedia dan menandainya `dataStatus: "fallback"`. Tanpa cache, kegagalan remote menghasilkan 503. Dalam mode lokal tanpa cache tersedia satu fixture Kota Medan untuk menguji kontrak; nilainya berstatus `"simulation"` dan tidak digunakan sebagai hasil risiko.

Contoh objek:

```json
{
  "regionCode": "1275",
  "regionName": "Kota Medan",
  "forecastDate": "2026-12-20",
  "hazardType": "flood",
  "score": 68,
  "level": "Tinggi",
  "formulaScore": 68,
  "mlScore": null,
  "rainfallMm": 64.5,
  "rainfall3dMm": 128.0,
  "rainfall7dMm": 176.0,
  "rainProbabilityMax": 80,
  "weatherSource": "Open-Meteo Forecast API",
  "mainFactors": ["SIMULASI: input hujan harian 64.5 mm"],
  "explanation": "Contoh simulasi untuk memverifikasi kontrak API; ini bukan prakiraan banjir aktual.",
  "actions": ["Periksa pembaruan resmi BNPB dan pemerintah daerah."],
  "dataStatus": "simulation",
  "explanationSource": "template",
  "modelVersion": "demo-simulation-v1",
  "generatedAt": "2026-12-19T16:00:00Z"
}
```

### `GET /risks/{code}?days=3&hazard=flood`

Membatasi hasil risiko pada satu kode BPS; `days` dibatasi 1–7. Jumlah tersebut adalah batas jumlah rekaman yang dikembalikan, bukan pembuatan prakiraan baru.

### `GET /models/metadata`

Mengembalikan metadata model yang terdaftar di Supabase atau `status: "not-trained"` dengan `items: []` jika belum ada metadata terdaftar. Eksperimen ML tahunan yang non-operasional dilaporkan di halaman Metode, tidak terdaftar sebagai model inferensi API dan tidak mengisi `mlScore`.

### Laporan warga dan moderasi

`POST /reports` menerima wilayah BPS, jenis kejadian, waktu kejadian, deskripsi 10–1000 karakter, koordinat lintang/bujur, dan URL foto HTTPS opsional. Laporan baru selalu berstatus `pending`; laporan serupa pada wilayah, jenis bahaya, waktu, dan koordinat yang sama ditolak sebagai duplikat. Region yang tidak dikenal menghasilkan 404. Backend belum menyediakan unggah file langsung; URL foto hanya dapat menunjuk ke penyimpanan HTTPS yang dikelola tim dan metadata foto/EXIF belum diproses oleh layanan ini.

`GET /reports` hanya mengembalikan laporan berstatus `approved`. Laporan yang belum disetujui tidak dapat dibaca melalui endpoint publik. Panel wilayah menampilkan form laporan dan hanya memuat daftar laporan terverifikasi untuk wilayah aktif.

Panel admin menggunakan `X-Admin-Token` dan `ADMIN_REFRESH_TOKEN` yang sama dengan endpoint admin lainnya:

- `GET /admin/reports` memuat laporan `pending` dan `needs_revision`.
- `PATCH /admin/reports/{id}` menerima `status` (`approved`, `rejected`, atau `needs_revision`) dan alasan moderasi.

Moderasi menjamin keputusan publikasi tetap di tangan admin, tetapi migrasi Supabase dan akun penyimpanan foto aman tetap harus disiapkan. Terapkan `backend/supabase/migrations/20261222000000_add_citizen_reports.sql` dan konfigurasi `SUPABASE_SERVICE_ROLE_KEY` sebelum mengaktifkan penyimpanan laporan. Migrasi menyediakan RLS baca publik hanya untuk laporan `approved`; browser tidak diberi hak menulis atau memoderasi laporan.

### Notifikasi Telegram dan WhatsApp

Panel favorit menyediakan `POST /notifications/subscriptions` untuk memulai langganan dengan wilayah, bahaya, ambang `Tinggi`/`Sangat Tinggi`, kanal, dan persetujuan eksplisit. Waktu dan versi teks persetujuan (`v1`) disimpan bersama preferensi. Fitur backend nonaktif secara default; `NOTIFICATIONS_ENABLED=true` wajib diatur bersama kredensial resmi. Langganan masih `pending` sampai pengguna sendiri membuka tautan resmi dan mengirim `/start <kode>` ke bot Telegram atau `AKTIFKAN <kode>` ke akun WhatsApp Business. Kode aktivasi berlaku 20 menit; tujuan pesan hanya diambil dari webhook setelah pengguna memulai percakapan. `GET`, `PATCH`, dan `DELETE /notifications/subscriptions/{id}` memerlukan token pengelolaan acak yang diberikan saat pembuatan. `STOP` di Telegram atau WhatsApp juga menghentikan langganan.

Webhook Telegram memeriksa `X-Telegram-Bot-Api-Secret-Token`. Webhook WhatsApp memeriksa HMAC `X-Hub-Signature-256` dan mendukung verifikasi callback melalui `GET /webhooks/whatsapp`. Gunakan hanya bot dan WhatsApp Business Platform/provider resmi; jangan menaruh token di frontend. Penyimpanan langganan dan delivery hanya dapat diakses melalui `service_role`, tanpa kebijakan baca `anon`/`authenticated`.

Pipeline `python -m pipeline.run_forecasts --publish` membandingkan level baru dengan level sebelumnya untuk tanggal, bahaya, wilayah, dan versi model yang sama. Notifikasi dikirim hanya saat level naik dan mencapai ambang; level tetap/turun, data pertama tanpa baseline, dan refresh berulang tidak mengirim pesan. Kunci deduplikasi mencakup wilayah, tanggal prakiraan, bahaya, versi model, level baru, dan ID langganan. Pesan memuat wilayah, bahaya, skor formula-v1, level, tanggal, faktor, saran, waktu pembaruan, dan URL aplikasi. Panggilan provider diserialkan, diberi jeda default satu detik (`NOTIFICATION_MIN_INTERVAL_SECONDS`), dan dicoba maksimal tiga kali dengan jeda 1/2 detik. Ringkasan pipeline mencatat langganan eligible, pesan sent/failed, deduplikasi, dan jumlah percobaan provider. Kegagalan dicatat sebagai `failed` dan tidak mengubah hasil skor; tidak ada klaim terkirim palsu. Tidak ada pengiriman ulang otomatis pada refresh berikutnya untuk event yang sama.

Konfigurasi Telegram: `TELEGRAM_BOT_TOKEN`, `TELEGRAM_BOT_USERNAME`, `TELEGRAM_WEBHOOK_SECRET`. Konfigurasi WhatsApp Business: `WHATSAPP_ACCESS_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_BUSINESS_PHONE`, `WHATSAPP_APP_SECRET`, `WHATSAPP_VERIFY_TOKEN`, `WHATSAPP_TEMPLATE_NAME`, `WHATSAPP_TEMPLATE_LANGUAGE`, dan `WHATSAPP_API_VERSION`. Template WhatsApp yang telah disetujui provider harus memiliki sembilan parameter body teks dengan urutan: wilayah, bahaya, skor, level, tanggal, alasan, tindakan, waktu pembaruan, URL. `NOTIFICATION_APP_URL` menentukan tautan yang disertakan; wajib HTTPS selain localhost. Terapkan `backend/supabase/migrations/20261221000000_add_notification_subscriptions.sql` sebelum mengaktifkan layanan.

Jika fitur dimatikan, kredensial resmi atau migration belum tersedia, endpoint pendaftaran memberi 503 dan pipeline tidak mengirim notifikasi. Kredensial Telegram/WhatsApp belum dikonfigurasi di environment lokal saat integrasi ini dibuat; uji live provider dan webhook produksi masih tertunda. Pengujian lokal memakai provider mock.

### `POST /admin/refresh`

Endpoint disiapkan dengan header `X-Admin-Token`. Token yang hilang menghasilkan 503 dan token salah 403. Walaupun token valid, endpoint merespons 501 secara eksplisit karena pipeline refresh belum dikerjakan; endpoint ini belum mengubah data.

## Supabase, keamanan, dan batasan

Migration membuat tabel `regions`, `weather_forecasts`, `risk_forecasts`, `historical_events`, dan `model_metadata`; semua mengaktifkan RLS. Kebijakan anon/authenticated hanya memberi SELECT, sedangkan penulisan tidak dibuka ke browser. Migration Paket 7.4 menambahkan tabel privat `notification_subscriptions` dan `notification_deliveries` yang hanya dapat diakses `service_role`. Migration menggunakan `region_type` serta JSONB `dem_stats`/`dibi_history` untuk mempertahankan profil sumber. Migration tambahan Paket Kerja 3 menambahkan `weather_source` ke `risk_forecasts` dan sudah diterapkan pada proyek aktif. Publish terverifikasi menyimpan 99 baris cuaca dan 198 baris risiko.

Seed idempoten untuk tepat 33 wilayah dibuat dari profil gabungan dengan:

```powershell
cd backend
python pipeline/generate_supabase_seed.py
python pipeline/generate_supabase_seed.py --check
```

Migration dan seed Paket 2 telah diterapkan ke proyek Supabase pemilik workspace, lalu diverifikasi melalui backend: 33 wilayah unik tersedia dan permintaan anon untuk menulis ditolak. Migration Paket 3 belum diterapkan; skor hasil pipeline belum dipublikasikan. Kredensial tetap lokal di `backend/.env` dan tidak masuk Git. Konfigurasi CORS menolak wildcard dan default hanya mengizinkan localhost port Vite. Ganti `CORS_ORIGINS` dengan origin frontend production sebelum konfigurasi hosting. Kegagalan koneksi Supabase dikembalikan sebagai 503; bila cache skor tersedia, hasil diberi status `fallback`.

Pipeline skor dapat dijalankan dari folder `backend` dengan `python -m pipeline.run_forecasts`; dry-run membuat cache, sedangkan `--publish` memerlukan `SUPABASE_SERVICE_ROLE_KEY` backend-only setelah migration Paket 3. Frontend memakai API dan menampilkan status data, hujan, sumber, lima wilayah teratas, serta tren tiga hari. Cache berstatus `fallback`; jangan menganggapnya sudah tersimpan di Supabase.
