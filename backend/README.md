# Backend SiagaSumut

FastAPI menyajikan profil wilayah terproses secara lokal, atau membaca tabel Supabase jika `SUPABASE_URL` dan `SUPABASE_ANON_KEY` dikonfigurasi.

## Menjalankan lokal

Dari folder repository:

```powershell
cd backend
python -m venv .venv
.venv\Scripts\python.exe -m pip install -r requirements.txt
Copy-Item .env.example .env
.venv\Scripts\python.exe -m uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

Jika virtual environment belum tersedia, buat dengan `python -m venv .venv` dari folder `backend`, lalu gunakan `.venv\Scripts\python.exe`. Tanpa konfigurasi Supabase, API memakai profil gabungan lokal dan hanya satu fixture risiko simulasi; tidak ada prakiraan live.

Dokumentasi interaktif tersedia di `http://127.0.0.1:8000/docs`. Kontrak, filter, mode data, dan contoh respons ada di [../docs/API.md](../docs/API.md).

## Menyiapkan Supabase

1. Buat proyek Supabase dan jalankan `supabase/migrations/20261219000000_create_siagasumut_schema.sql` melalui SQL Editor.
2. Jalankan isi berkas `supabase/seed.sql` melalui SQL Editor untuk mengisi data awal 33 wilayah. Berkas seed itu sudah tersedia di repository dan tinggal dijalankan, tidak perlu dibangkitkan ulang.
3. Isi `SUPABASE_URL` dan `SUPABASE_ANON_KEY` pada `backend/.env`. Keduanya wajib diisi bersama untuk pembacaan data umum. Endpoint laporan warga juga memerlukan `SUPABASE_SERVICE_ROLE_KEY` di backend; jangan masukkan service-role key ke frontend atau repository.
4. Atur `CORS_ORIGINS` ke origin frontend yang tepat, pisahkan beberapa origin dengan koma. Wildcard `*` ditolak.
5. Paket Kerja 3 menggunakan migration tambahan `supabase/migrations/20261220000000_add_weather_source_to_risk_forecasts.sql`; migration ini sudah diterapkan pada proyek Supabase aktif.
6. Untuk laporan warga, terapkan migration `20261222000000_add_citizen_reports.sql`, `20261223000000_disable_direct_public_report_access.sql`, lalu `20261224000000_add_citizen_report_area_details.sql` secara berurutan. Migration terakhir menambahkan kolom kecamatan/desa dan penanda akurasi lokasi; semua harus tersedia sebelum backend revisi menerima laporan detail.
7. Untuk notifikasi browser terapkan `20261225000000_add_browser_push_subscriptions.sql`, dan untuk catatan refresh terjadwal `20261226000000_add_forecast_refresh_runs.sql`.

Urutan lengkap dari database kosong adalah kedelapan berkas di `supabase/migrations/` sesuai urutan nama berkas (20261219 sampai 20261226); daftar beserta kegunaan tiap berkas ada di README utama bagian "Urutan migration database".

Kredensial tetap lokal di `backend/.env` dan diabaikan Git. Migration serta seed telah diterapkan pada proyek Supabase; API remote diverifikasi mengembalikan tepat 33 wilayah. `/health` mengembalikan 503 jika koneksi gagal atau jumlah wilayah bukan 33.

## Menghitung skor formula

```powershell
.venv\Scripts\python.exe -m pipeline.run_forecasts
```

Perintah default mengambil prakiraan untuk 33 titik, menghitung skor tiga hari, lalu menulis cache lokal yang diabaikan Git. Untuk meng-upsert ke Supabase, tambahkan `SUPABASE_SERVICE_ROLE_KEY` (secret server-side, tidak pernah publishable key) secara lokal ke `backend/.env`, jalankan migration tambahan, lalu gunakan:

```powershell
.venv\Scripts\python.exe -m pipeline.run_forecasts --publish
```

Jalankan backend API dari folder `backend` sesudah pipeline. Cache hasil refresh terakhir yang masih segar (<=12 jam) berstatus `live` sesuai `generated_at`-nya; yang basi menjadi `fallback`, dan data lama tidak pernah dilabeli live. Tanpa cache hasilnya tetap kosong atau 503, bukan data sukses rekaan.

Refresh terjadwal setiap 3 jam memakai perintah yang sama lewat GitHub Actions cron (utama), scheduler backend (`REFRESH_SCHEDULER_ENABLED=true`), atau `POST /internal/refresh` berkunci `REFRESH_INTERNAL_KEY`. Tiap run tercatat di `data/cache/refresh-runs.jsonl` dan tabel Supabase `forecast_refresh_runs` saat publikasi aktif. Langkah pengaktifan persis sesudah deploy ada di README utama bagian "Refresh data terjadwal".

## Eksperimen machine learning harian

Eksperimen Paket 7.9 menggunakan record DIBI 2015–2025 dan cuaca historis ERA5 (Open-Meteo) pada 33 titik representatif. Pengambilan hanya meminta variabel hujan untuk koordinat tersebut, bukan data global:

```powershell
cd backend
.\.venv\Scripts\python.exe -m pipeline.fetch_daily_weather
.\.venv\Scripts\python.exe -m pipeline.train_daily_models
```

Snapshot di `data/source/` mencatat sumber, model, periode, koordinat yang diminta/dikembalikan, dan lisensi. Periksa [docs/SUMBER_DATA.md](../docs/SUMBER_DATA.md) untuk atribusi, resolusi, batas penggunaan nonkomersial, dan keterbatasan. Model memakai hujan/riwayat sebelum hari target; fit 2015–2019, kalibrasi 2020–2021, uji 2022–2025. Target hanya “record DIBI tercatat/tidak tercatat”, bukan kejadian terverifikasi. Hasil non-operasional dipublikasikan di `public/data/ml-daily-reported-events-evaluation.json`; artefak lokal tidak dimuat API dan `mlScore` tetap null.

## Eksperimen machine learning tahunan

Dataset tahunan eksperimen menggunakan record DIBI 2015–2025 pada granularitas wilayah-tahun. Label nol hanya berarti tidak ada record pada ekspor, bukan bukti tidak ada kejadian. Eksperimen harian telah dibuat sebagai pembanding setelah cuaca ERA5 historis tersedia. Label DIBI harian hanya menyatakan record tercatat/tidak tercatat dan belum tervalidasi sebagai kejadian aktual; model harian karena itu belum layak menjadi skor live. Eksperimen tahunan juga tidak mengisi `mlScore`.

Bangun ulang dataset, evaluasi temporal, laporan UI, dan artefak lokal dari folder `backend`:

```powershell
.\.venv\Scripts\python.exe -m pipeline.train_annual_models
```

Model dilatih pada 2015–2022 dan diuji pada 2023–2025; artefak lokal tersimpan pada `backend/data/models/` dan tidak dimuat API. Hasil dan batasannya didokumentasikan pada halaman Metode.

## Penjelasan LLM Paket Kerja 5

Bagian ini tentang teks penjelasan per record yang dibuat pipeline refresh, bukan chatbot Asisten (chatbot dibahas di bagian Chatbot Asisten SiagaSumut dan selalu Gemini-first tanpa template). Penjelasan risiko pipeline memakai template lokal secara default. Untuk mengaktifkan LLM, pilih satu provider pada `backend/.env`:

```dotenv
LLM_PROVIDER=groq
GROQ_API_KEY=...
LLM_MODEL=llama-3.3-70b-versatile
LLM_TIMEOUT_SECONDS=12
LLM_MIN_INTERVAL_SECONDS=1
```

Alternatif Gemini:

```dotenv
LLM_PROVIDER=gemini
GEMINI_API_KEY=...
LLM_MODEL=gemini-3.8-flash
LLM_TIMEOUT_SECONDS=12
```

Key hanya dibaca backend. Default model Gemini adalah `gemini-3.8-flash`; konfigurasi lama `gemini-2.0-flash` dinormalisasi ke model tersebut karena model lama tidak lagi tersedia pada API. Output LLM divalidasi untuk panjang, wilayah, level, skor, larangan kepastian mutlak, dan instruksi evakuasi tambahan. Jika provider gagal, timeout, atau output tidak lolos, pipeline menyimpan `explanationSource: "template"` dan tetap menggunakan template. LLM tidak mengubah skor, level, hujan, atau `mlScore`.

Penjelasan LLM per record di pipeline **mati secara bawaan** (`LLM_EXPLANATIONS_ENABLED=false`) agar refresh terjadwal tidak menghabiskan kuota Gemini: satu refresh penuh dapat membutuhkan sampai 198 penjelasan (33 wilayah × 3 hari × 2 bahaya) dan memicu HTTP 429. Chatbot Asisten tidak terpengaruh dan tetap Gemini-first. Bila dinyalakan, panggilan dibatasi `LLM_EXPLANATIONS_MAX_CALLS` (bawaan 30) dan berhenti total sesudah 429/401/403 pertama; sisa record memakai template dan skor/data refresh tetap sukses. API key Gemini selalu dikirim lewat header `x-goog-api-key`, tidak pernah query parameter URL, dan log error hanya memuat kelas error, status HTTP, dan model.

LLM dipanggil hanya ketika `pipeline.run_forecasts` menghitung record dan penjelasan diaktifkan; route API dan pembukaan halaman hanya membaca penjelasan tersimpan. Hasil tervalidasi disimpan dalam `backend/data/cache/llm-explanations.json` dan dipakai ulang pada refresh selanjutnya bila fakta, provider, dan model sama. Cache key berupa SHA-256 dari fakta terstruktur, provider, dan model; perubahan cuaca/skor/faktor/tindakan, provider, atau model menghasilkan key baru. Cache lama dibatasi 2.048 entri dan pemangkasan memakai LRU. File cache diabaikan Git.

Panggilan dalam satu proses diserialkan (konkurensi maksimum 1) dan diberi jarak minimal `LLM_MIN_INTERVAL_SECONDS` (default 1 detik). Timeout default 12 detik per panggilan, maksimum 60. Belum ada retry otomatis; timeout, kegagalan jaringan, HTTP 429/provider rate limit, respons invalid, atau output yang ditolak menghasilkan warning dan template fallback. Pipeline mencetak JSON ringkasan dengan jumlah panggilan provider, cache hit, fallback, penolakan validator, panggilan yang dilewati karena limit, durasi panggilan dan total refresh.

Untuk tes terbatas tanpa publish, gunakan `--llm-max-explanations 3` (nilai yang diizinkan 1–3); flag ini menyalakan penjelasan secara eksplisit hanya untuk run uji itu. Cache hit tetap dipakai; setelah batas panggilan uncached tercapai, record berikutnya memakai template. Flag ini ditolak bersama `--publish`.

## Chatbot Asisten SiagaSumut

`POST /assistant/chat` adalah agen percakapan **Gemini-first** (`app/chatbot_agent.py`): pengguna bebas bertanya apa pun tanpa dropdown atau daftar pertanyaan tetap. Gemini menelaah pertanyaan beserta riwayat percakapan, memutuskan alat data apa yang dibutuhkan, backend mengeksekusi alat itu, hasilnya dikembalikan ke Gemini, dan Gemini menyusun jawaban akhir dalam bahasa Indonesia yang nyambung dengan konteks. Backend tidak memilih jawaban dan tidak punya jawaban template untuk chatbot.

Alat yang tersedia (`app/chatbot_tools.py`): `search_regions`, `list_regions`, `get_risk`, `rank_regions`, `get_history`, `get_reports`, `get_cameras`, `get_guidance`, `get_method`, `get_data_status`, dan `search_web`. Angka SiagaSumut (skor, hujan, riwayat, laporan, kamera) wajib berasal dari alat data internal, tidak dijawab dari ingatan model. Hal di luar data SiagaSumut — penyebab dan lama kejadian historis, berita atau kejadian terbaru, konteks sungai/drainase/tata ruang — dicari dulu dengan `search_web` (`app/web_search.py`, Google News RSS dengan cadangan DuckDuckGo/Bing RSS, tanpa API key tambahan) dan diatribusikan ke sumbernya, sebelum asisten menyatakan tidak tahu. Pengetahuan umum model dipakai untuk mekanisme banjir/longsor dan penjelasan keselamatan.

Konfigurasi produksi: `LLM_PROVIDER=gemini`, `GEMINI_API_KEY` hanya di backend, `LLM_MODEL=gemini-3.5-flash-lite` (model yang terbukti dipakai tim), dengan model cadangan Gemini lewat `LLM_FALLBACK_MODEL` bila model utama gagal sesudah beberapa percobaan ulang. Panggilan Gemini memakai header `x-goog-api-key`, bukan parameter URL. Validator angka memeriksa jawaban akhir terhadap fakta alat; jawaban yang memuat angka tidak cocok diminta ditulis ulang, bukan diganti template. Bila layanan AI tetap tidak terjangkau sesudah percobaan ulang dan model cadangan, asisten menjawab jujur bahwa layanan AI sedang sibuk dan meminta pertanyaan dikirim lagi. Error provider hanya dicatat sebagai kelas error/status agar key, prompt, dan pertanyaan pengguna tidak ikut masuk log.

Chatbot tidak menyimpan atau meng-cache prompt, konteks pribadi, atau jawabannya. Tabel dan grafik pada jawaban berasal dari data terstruktur hasil alat, dan panduan mitigasi bersama dibaca dari `src/data/mitigationGuidance.json` oleh backend maupun frontend. Indeks yang dijelaskan tetap indeks kewaspadaan `formula-v1`, bukan prediksi tervalidasi atau peringatan resmi.

## Notifikasi browser (Web Push)

Saluran otomatis adalah browser push, bukan Telegram atau WhatsApp. Pengguna mengaktifkan peringatan dari website dan memilih wilayah. Service worker menerima notifikasi walaupun tab website tertutup; penggunaan publik mensyaratkan website dan backend HTTPS, izin notifikasi, VAPID, dan service worker aktif. `localhost` diperbolehkan untuk pengujian. Pada iPhone/iPad, pengguna perlu menambahkan website ke Layar Utama dan membuka dari ikon (iOS/iPadOS 16.4+).

Terapkan `supabase/migrations/20261225000000_add_browser_push_subscriptions.sql` sebelum memakai penyimpanan Supabase. Tabel `push_subscriptions`, `push_subscription_regions`, dan `push_notification_deliveries` mengaktifkan RLS serta hanya dapat diakses backend melalui `service_role`. `PUSH_SUBSCRIPTION_STORE=memory` hanya untuk origin localhost dan datanya sementara.

Variabel backend terkait (isi hanya di `backend/.env` yang diabaikan Git atau secret manager server):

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
SUPABASE_ANON_KEY
SUPABASE_SERVICE_ROLE_KEY
CORS_ORIGINS
```

Jangan memasukkan VAPID private key, service-role key, atau test secret ke frontend, `VITE_*`, repository, atau chat. `PUSH_TEST_SECRET` minimal 32 karakter dan hanya untuk loopback/local; route `POST /notifications/push-test` tidak tersedia bila secret kosong dan tidak boleh dipakai pada server publik.

API melayani `GET /notifications/vapid-public-key`, `POST /notifications/push-subscriptions`, `DELETE /notifications/push-subscriptions`, serta endpoint uji lokal tersebut. Pipeline mengirim hanya ketika level tertinggi wilayah/bahaya naik dari baseline; level tetap/turun tidak mengirim. Isi push memuat wilayah, bahaya, level/skor, ringkasan hujan, tanggal prakiraan, arahan memantau BMKG/BPBD, dan tautan ke wilayah. Push service 404/410 menghapus subscription kedaluwarsa; kegagalan penerima tidak membatalkan publish forecast atau penerima lain.

Tes backend memverifikasi kenaikan, level tetap/turun, deduplikasi, cleanup 410, kegagalan terisolasi, upsert wilayah, serta proteksi endpoint uji. Notifikasi nyata sudah terbukti di lokal pada 25 Desember 2026 (notifikasi Windows muncul dan klik membuka wilayah yang benar); peringatan dari alamat publik https://siagasumut.vercel.app terbukti aktif pada 27 Desember 2026.

## Pengujian

Jalankan dari folder repository `SiagaSumut` (folder terluar proyek, bukan folder `backend`):

```powershell
$env:PYTHONPATH = "$((Get-Location).Path);$((Resolve-Path .\backend).Path)"
& .\backend\.venv\Scripts\python.exe -m unittest discover -s .\backend\tests -v
& .\backend\.venv\Scripts\python.exe .\backend\pipeline\generate_supabase_seed.py --check
```
