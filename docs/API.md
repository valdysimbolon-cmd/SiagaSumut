# API SiagaSumut

Backend FastAPI menyediakan kontrak data wilayah dan risiko untuk frontend. Skor `formula-v1` terhubung ke data live; jika memakai cache pipeline, API menandainya `dataStatus: "fallback"` dan antarmuka menampilkannya sebagai **Data tersimpan**. Data simulasi hanya digunakan bila prakiraan lengkap belum tersedia dan bukan peringatan resmi.

## Menjalankan

Ikuti [backend/README.md](../backend/README.md). Alamat lokal default `http://127.0.0.1:8000`; OpenAPI UI tersedia di `/docs`. Frontend memakai `VITE_API_BASE_URL` dari `.env` root (contoh lokal ada di [.env.example](../.env.example)); pada Vercel Production nilainya harus origin HTTPS backend publik, bukan localhost.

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

### `POST /assistant/chat`

Chat bebas Asisten SiagaSumut bersifat **Gemini-first**: Gemini menelaah pertanyaan dan riwayat, memutuskan alat data apa yang dibutuhkan (cari wilayah termasuk kecamatan/desa, skor/hujan wilayah, peringkat antarwilayah, riwayat BNPB DIBI, laporan warga, kamera publik, panduan mitigasi, metode indeks, status data, dan `search_web`), backend mengeksekusi alat itu, hasilnya dikembalikan ke Gemini, dan Gemini menyusun jawaban akhir. Gemini juga memakai pengetahuan umumnya untuk mekanisme/penyebab banjir-longsor dan konteks wilayah, dan wajib mencari web (Google News RSS, cadangan DuckDuckGo HTML lalu Bing RSS; sumber resmi pemerintah diprioritaskan) untuk penyebab/durasi kejadian historis, berita terbaru, dan hal di luar data SiagaSumut sebelum menyatakan tidak tahu — jawaban tidak boleh berhenti di "data tidak memuat X". Klaim dari web diatribusikan ke sumbernya (tautan sumber ikut di `references`) dan dibedakan dari data SiagaSumut; angka skor/hujan/status SiagaSumut tetap hanya dari data internal. Backend tidak memilih jawaban dan tidak memiliki jawaban template; validator memeriksa angka/level/status terhadap data alat (angka hujan web hanya bila ada di hasil pencarian) dan meminta Gemini menulis ulang bila tidak cocok (maksimal tiga kali), termasuk memaksa pencarian web bila jawaban hanya menyatakan keterbatasan data. Tabel/grafik dibuat frontend dari data terstruktur alat, bukan dari teks Gemini. Ketahanan panggilan Gemini: retry backoff+jitter untuk 429/5xx/timeout (3x model utama), lalu model cadangan `LLM_FALLBACK_MODEL` (2x; kosong = otomatis pasangan `gemini-3.5-flash-lite`/`gemini-3.8-flash`), perbaikan JSON rusak satu panggilan, timeout per panggilan minimal 20 detik (`LLM_TIMEOUT_SECONDS`, bawaan 25). `answerSource` adalah `gemini` untuk jawaban Gemini, atau `unavailable` dengan pesan jujur hanya sesudah semua percobaan habis — tidak ada jawaban template pura-pura. Model berasal dari `LLM_MODEL` (deploy: `gemini-3.5-flash-lite`), API key hanya di `backend/.env`.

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

`Lihat Kondisi Langsung` menautkan radar resmi BMKG sebagai fallback. Filter peta **Kamera** memuat 303 titik kamera publik Sumatera Utara: Kota Medan 201 (200 ATCS Indonesia + 1 MedanHub), Kota Pematangsiantar 50, Kab. Asahan 23, Kab. Karo 19, Kota Sibolga 8, dan Kab. Langkat 2, dengan nama, lokasi, wilayah, sumber, status terakhir, dan koordinat dari metadata sumber. Daftar diambil 25 Desember 2026 dari halaman Sumatera Utara ATCS Indonesia yang memuat 305 kamera (Medan 200, Pematangsiantar 50, Asahan 23, Karo 22, Sibolga 8, Langkat 2); tiga kamera gedung/kompleks DPRD Karo dikecualikan karena kamera kantor, bukan pantauan jalan/sungai. Koordinat tiap titik berasal dari metadata GeoCoordinates halaman kamera individual sumber. Status mengikuti halaman sumber saat pengambilan: 292 live dan 10 offline dari titik ATCS yang dipetakan, ditambah tiga kamera awal berstatus online. Kamera dalam gedung pengadilan tidak dimasukkan. Wilayah lain di Sumatera Utara belum mempunyai kamera jalan/sungai publik pada sumber ini. Pengguna mengonfirmasi tayangan Sungai Deli Suprapto bergerak di Chrome biasa pada 24 Desember 2026. Video tidak disematkan: tombol **Lihat Siaran Langsung** membuka halaman individual sumber di tab baru dengan `rel="noopener noreferrer"`. Data aktif ada pada [registri kamera](../src/data/publicCameraRegistry.js) dan [data titik kamera](../src/data/publicCameras.json). Kamera lalu lintas hanya menunjukkan lokasi kamera, bukan kondisi keseluruhan wilayah atau sungai.

### `GET /risks?date=YYYY-MM-DD&hazard=flood`

Filter tanggal dan/atau jenis bahaya (`flood`, `landslide`). Jika hasil Supabase kosong atau remote gagal, API memakai cache pipeline terbaru bila tersedia dan menandainya `dataStatus: "fallback"`. Tanpa cache, kegagalan remote menghasilkan 503. Dalam mode lokal tanpa cache tersedia satu fixture Kota Medan untuk menguji kontrak; nilainya berstatus `"simulation"` dan tidak digunakan sebagai hasil risiko.

### Makna status data di antarmuka

Untuk tanggal terpilih, frontend mengharapkan satu record banjir dan satu record longsor pada masing-masing 33 wilayah (66 pasangan wilayah/bahaya):

- **Live:** semua pasangan tersedia dan setiap record berstatus `live`. Jika timestamp `generatedAt` tidak tersedia, berada di masa depan, atau lebih dari 12 jam, antarmuka menampilkan **Data tersimpan (lama)**, bukan badge Live.
- **Fallback:** pasangan lengkap dan setidaknya satu record berstatus `fallback`; API sedang menyajikan cache pipeline, bukan seluruhnya data live terbaru. Di antarmuka ditampilkan sebagai **Data tersimpan**.
- **Parsial:** pasangan tidak lengkap/duplikat atau status record tidak lengkap. Nilai yang hilang di peta diganti simulasi lokal dan ditandai.
- **Simulasi:** tidak ada record API untuk tanggal itu, atau semua record berstatus `simulation`; nilainya bukan prakiraan aktual.
- **Error:** API gagal tanpa snapshot browser yang valid; peta menampilkan simulasi lokal dan pesan galat. Jika snapshot browser tersedia, label menjadi **Data tersimpan di perangkat** (online) atau **Offline · data tersimpan** (offline), dan waktunya ditampilkan terpisah dari waktu sumber.
- **Memuat:** permintaan API masih berlangsung tanpa snapshot browser yang dapat ditampilkan.

Status `live` hanya menjelaskan sumber dan kelengkapan data; status ini bukan kepastian kejadian maupun peringatan resmi. Cache browser tidak dianggap data live.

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

Mengembalikan metadata model yang terdaftar di Supabase atau `status: "not-trained"` dengan `items: []` jika belum ada metadata terdaftar.

### `GET /models/annual-comparison?region_code=1275&hazard=flood`

Menyajikan pembanding tahunan 2026 untuk 33 wilayah dan dua bahaya; tanpa filter, respons berisi 66 baris. Skor Logistic Regression dan Random Forest adalah persentase model untuk keberadaan catatan DIBI pada tahun kalender, bukan risiko harian atau probabilitas kejadian bencana. Tiap baris memuat `available` dan `unavailableReason`; skor utama risiko tetap `formula-v1` dan tidak digabung. Evaluasi temporal tahunan (latih 2015–2022, uji 2023–2025), precision, recall, confusion matrix, dan batas label DIBI ditampilkan di halaman Metode.

Backtest skor formula dan ML khusus November 2026 belum dapat dihitung karena arsip input formula harian serta label DIBI periode tersebut tidak tersedia dalam sumber yang disimpan.

### Laporan warga publik

Halaman `/laporan` memulai dari daftar publik dan tombol **Kirim laporan**; form baru tampil dalam modal setelah tombol dipilih. Form dapat ditutup, tidak meminta login/token, dan tidak meminta izin lokasi secara otomatis. Pilihan **Gunakan lokasi saya** meminta izin hanya setelah ditekan; hasilnya dicocokkan ke kabupaten/kota, kecamatan, dan desa/kelurahan dari data batas repo bila tersedia. Jika detail tidak dapat dicocokkan, UI menyebut koordinat dan wilayah perkiraan. Pilihan **Pilih sendiri** menyediakan pilihan bertingkat kabupaten/kota → kecamatan → desa/kelurahan. Desa/kelurahan opsional bila datanya belum tersedia; mengganti tingkat atas mengosongkan pilihan di bawahnya. Alamat/patokan tambahan juga opsional.

`POST /reports` menerima multipart/form-data berisi `regionCode`, `hazardType`, `occurredAt`, `description` 10–1000 karakter, koordinat hasil pin/lokasi/perkiraan wilayah, dan foto opsional JPEG/PNG maksimal 5 MiB. Detail lokasi opsional: `districtCode`, `districtName`, `villageCode`, `villageName`, serta `locationPrecision` (`exact` atau `approximate`). Server memvalidasi koordinat terhadap batas Sumatera Utara dan kabupaten/kota pilihan; kode dan nama kecamatan/desa yang dikirim harus cocok dengan data batas repo serta hubungan induknya. Foto divalidasi sampai signature dan 20 megapiksel, lalu di-decode/encode ulang agar EXIF/GPS hilang; nama file asli tidak disimpan. Duplikat ditolak dan batas lima kiriman per alamat IP per jam per proses mengurangi spam.

Laporan yang berhasil disimpan langsung masuk daftar publik. `GET /reports` memfilter `created_at >= waktu UTC sekarang - 7 hari`, mengurutkan dari yang terbaru dan mengambil seluruh halaman hasil. Tepat pada batas tujuh hari masih tampil; yang lebih tua tidak dikembalikan, tetapi barisnya tidak dihapus dari database. Respons publik menampilkan ID, wilayah, `districtName`/`villageName` bila tersedia, `locationPrecision`, jenis kejadian, waktu kejadian, keterangan, status ketersediaan foto, tautan foto sementara, dan waktu pembuatan; status internal, koordinat presisi, serta object path tidak dibuka.

Di peta, laporan baru juga langsung ditambahkan sebagai pin tanpa menunggu admin. Respons publik hanya menyertakan koordinat yang dibulatkan dua angka desimal (perkiraan sekitar 1 km), bukan koordinat presisi; pin dan popup menyatakan bahwa laporan belum terverifikasi resmi. Laporan warga tidak mengubah skor indeks bahaya.

Foto disimpan di bucket Supabase Storage privat `citizen-report-photos`. Daftar laporan memberikan `photoUrl` signed URL 60 detik, dan `GET /reports/{id}/photo` hanya memberikan URL baru jika laporan masih dalam tujuh hari. Laporan/foto yang lebih tua dari batas waktu menghasilkan 404. Laporan berlabel berasal dari warga, belum terverifikasi resmi, dan bukan peringatan BMKG/BNPB/BPBD.

Migration laporan dijalankan berurutan melalui Supabase SQL Editor:

```text
backend/supabase/migrations/20261222000000_add_citizen_reports.sql
backend/supabase/migrations/20261223000000_disable_direct_public_report_access.sql
backend/supabase/migrations/20261224000000_add_citizen_report_area_details.sql
```

Pertahankan semua baris laporan lama. Migration kedua mencabut SELECT langsung tabel laporan untuk `anon`/`authenticated`; migration ketiga menambahkan kolom detail wilayah dan akurasi tanpa menghapus laporan lama. Hanya FastAPI dengan kredensial service role yang membaca data dan membatasi respons publik. Pastikan bucket foto tetap privat dan tidak ada kebijakan `storage.objects` yang memberi akses baca langsung ke `anon`/`authenticated`.

```sql
-- Tabel ada dan RLS aktif
select n.nspname as schema_name, c.relname as table_name,
       c.relrowsecurity as rls_enabled, c.relforcerowsecurity as rls_forced
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public' and c.relname = 'citizen_reports';

-- Tidak boleh ada policy baca langsung publik pada tabel laporan
select schemaname, tablename, policyname, roles, cmd, qual, with_check
from pg_policies
where schemaname = 'public' and tablename = 'citizen_reports'
order by policyname;

-- Hak SELECT publik dan hak backend service_role
select
  has_table_privilege('anon', 'public.citizen_reports', 'SELECT') as anon_can_select,
  has_table_privilege('authenticated', 'public.citizen_reports', 'SELECT') as authenticated_can_select,
  has_table_privilege('service_role', 'public.citizen_reports', 'INSERT,UPDATE,DELETE') as service_role_can_write;

-- Bucket harus privat, dengan batas 5 MiB dan MIME JPEG/PNG
select id, name, public, file_size_limit, allowed_mime_types
from storage.buckets
where id = 'citizen-report-photos';

-- Periksa RLS dan kebijakan object Storage yang dapat menyebut bucket ini
select c.relrowsecurity as storage_objects_rls_enabled
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'storage' and c.relname = 'objects';

select schemaname, tablename, policyname, roles, cmd, qual, with_check
from pg_policies
where schemaname = 'storage' and tablename = 'objects'
order by policyname;
```

Tes lokal backend dan frontend memverifikasi kirim tanpa token, daftar langsung, pilihan dan penyimpanan detail lokasi, batas tujuh hari, batas IP, validasi foto, serta tidak adanya endpoint moderasi. Ketiga migration sudah diterapkan dan unggahan laporan berfoto terbukti pada proyek Supabase. Sebelum deploy backend ke lingkungan baru, jalankan ketiga migration dan pastikan `anon`/`authenticated` tidak dapat membaca tabel/bucket secara langsung, `service_role` dapat menulis, RLS aktif, serta rate limiting proxy/WAF sesuai topologi multi-worker. Rate limiter aplikasi saat ini per proses.

### Notifikasi browser (Web Push)

Notifikasi otomatis memakai browser push; Telegram dan WhatsApp bukan kanal yang digunakan. Pengguna mengaktifkan peringatan sekali dari website dan memilih satu atau lebih wilayah. Service worker menangani push ketika tab situs tidak terbuka. Perlu izin notifikasi, VAPID, HTTPS pada website dan backend (kecuali `localhost` untuk uji), serta service worker terdaftar. Pada iPhone/iPad, pengguna perlu menambahkan website ke Layar Utama dan membuka aplikasi dari ikon; web push memerlukan iOS/iPadOS 16.4 atau lebih baru.

- `GET /notifications/vapid-public-key` mengembalikan kunci publik saat push aktif.
- `POST /notifications/push-subscriptions` menerima `subscription` browser dan `regionCodes`; endpoint push serta kunci P-256 divalidasi. Endpoint yang sama memperbarui pilihan wilayah, tanpa duplikasi.
- `DELETE /notifications/push-subscriptions` menerima data subscription browser untuk menghentikan dan menghapus langganan.
- `POST /notifications/push-test` hanya menerima koneksi loopback, payload `{"regionCode":"1205"}` untuk mengirim notifikasi uji ke subscription tersimpan yang memantau wilayah itu (payload subscription lengkap lama juga didukung), dan `Authorization: Bearer ...` yang cocok dengan `PUSH_TEST_SECRET`. Endpoint ini tidak tersedia bila secret uji kosong dan hanya untuk uji lokal satu kali; jangan mengatur secret tersebut di server publik.

Penyimpanan produksi memakai tabel privat `push_subscriptions`, `push_subscription_regions`, dan `push_notification_deliveries`, yang hanya dapat ditulis backend dengan `SUPABASE_SERVICE_ROLE_KEY`; RLS aktif dan `anon`/`authenticated` tidak diberi akses. `PUSH_SUBSCRIPTION_STORE=memory` hanya diizinkan untuk origin HTTP localhost dan datanya hilang saat proses backend berhenti. Terapkan `backend/supabase/migrations/20261225000000_add_browser_push_subscriptions.sql` sebelum menggunakan penyimpanan Supabase.

Sesudah `python -m pipeline.run_forecasts --publish` menyimpan forecast, pipeline mengelompokkan forecast per wilayah/bahaya dan mengirim hanya kenaikan di atas level terakhir yang tercatat. Level awal subscription menjadi baseline; level tetap/turun tidak mengirim ulang. Pesan berisi wilayah, bahaya, level dan skor, ringkasan hujan terkait, tanggal prakiraan, arahan memantau BMKG/BPBD, serta tautan website dengan wilayah terpilih. Penolakan push HTTP 404/410 menghapus subscription kedaluwarsa; kegagalan satu penerima tidak membatalkan publish atau penerima lain. Pipeline merangkum pengiriman, kegagalan, deduplikasi, dan cleanup.

Konfigurasi backend: `PUSH_NOTIFICATIONS_ENABLED`, `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`, `PUSH_SUBSCRIPTION_STORE`, `PUSH_TEST_SECRET`, `NOTIFICATION_APP_URL`, `NOTIFICATION_MIN_INTERVAL_SECONDS`, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, dan `CORS_ORIGINS`. Pasangan VAPID dan subject harus diisi bersama; private key hanya di backend dan tidak boleh dimasukkan ke `VITE_*`. Aktifkan `PUSH_NOTIFICATIONS_ENABLED=true` hanya setelah migrasi dan pengiriman uji siap. `PUSH_TEST_SECRET` lokal minimal 32 karakter.

Tes backend mencakup kenaikan, level tetap/turun, deduplikasi, cleanup 410, kegagalan terisolasi, upsert pilihan wilayah, dan endpoint uji yang dibatasi loopback. Notifikasi nyata sudah terbukti di lokal pada 25 Desember 2026: notifikasi Windows muncul saat tab tertutup dan kliknya membuka situs pada wilayah yang benar. Bukti ulang dari origin publik dan HP menyusul sesudah deploy HTTPS.

## Supabase, keamanan, dan batasan

Migration membuat tabel `regions`, `weather_forecasts`, `risk_forecasts`, `historical_events`, dan `model_metadata`; semua mengaktifkan RLS. Kebijakan anon/authenticated hanya memberi SELECT, sedangkan penulisan tidak dibuka ke browser. Migration `20261225000000_add_browser_push_subscriptions.sql` menambahkan tabel privat browser push yang hanya diakses `service_role`; migration tersebut perlu diterapkan sebelum penyimpanan push Supabase digunakan. Migration menggunakan `region_type` serta JSONB `dem_stats`/`dibi_history` untuk mempertahankan profil sumber. Migration tambahan menambahkan `weather_source` ke `risk_forecasts` dan sudah diterapkan pada proyek aktif. Publish terverifikasi menyimpan 99 baris cuaca dan 198 baris risiko.

Seed idempoten untuk tepat 33 wilayah dibuat dari profil gabungan dengan:

```powershell
cd backend
python pipeline/generate_supabase_seed.py
python pipeline/generate_supabase_seed.py --check
```

Migration dan seed telah diterapkan ke proyek Supabase pemilik workspace, lalu diverifikasi melalui backend: 33 wilayah unik tersedia, permintaan anon untuk menulis ditolak, dan skor hasil pipeline terpublikasi. Kredensial tetap lokal di `backend/.env` dan tidak masuk Git. Konfigurasi CORS menolak wildcard dan default hanya mengizinkan localhost port Vite. Ganti `CORS_ORIGINS` dengan origin frontend production sebelum konfigurasi hosting. Kegagalan koneksi Supabase dikembalikan sebagai 503; bila cache skor tersedia, hasil diberi status `fallback`.

Pipeline skor dapat dijalankan dari folder `backend` dengan `python -m pipeline.run_forecasts`; dry-run membuat cache, sedangkan `--publish` memerlukan `SUPABASE_SERVICE_ROLE_KEY` backend-only setelah migration diterapkan. Frontend memakai API dan menampilkan status data, hujan, sumber, lima wilayah teratas, serta tren tiga hari. Cache berstatus `fallback`; jangan menganggapnya sudah tersimpan di Supabase.

## Refresh data internal

- `POST /internal/refresh` menjalankan satu refresh utuh (cuaca Open-Meteo, skor 33 wilayah, cache, publikasi Supabase bila terkonfigurasi, notifikasi kenaikan level). Wajib header `X-Refresh-Key` yang cocok dengan `REFRESH_INTERNAL_KEY` (>=32 karakter) di env backend; tanpa kunci yang benar respons 401, dan 503 bila kunci belum dikonfigurasi. Refresh yang sedang berjalan menghasilkan 409. Respons adalah catatan run (waktu, wilayah berhasil/33, status data Live/Parsial/Fallback/Error, publikasi, notifikasi).
- `GET /internal/refresh/runs?limit=20` mengembalikan catatan run terakhir dari log persisten lokal, dengan kunci yang sama. Saat publikasi Supabase aktif catatan juga tersimpan di tabel `forecast_refresh_runs`.
- Penjadwalan produksi utama: GitHub Actions cron setiap 3 jam menjalankan pipeline yang sama dengan `--publish`. Scheduler backend opsional: `REFRESH_SCHEDULER_ENABLED=true`, `REFRESH_INTERVAL_HOURS=3`. Kegagalan satu run tercatat jujur, tidak menimpa data baik, dan tidak mematikan jadwal berikutnya.
