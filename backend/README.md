# Backend SiagaSumut

FastAPI menyajikan profil wilayah terproses secara lokal, atau membaca tabel Supabase jika `SUPABASE_URL` dan `SUPABASE_ANON_KEY` dikonfigurasi.

## Menjalankan lokal

Dari folder repository:

```powershell
cd backend
.venv\Scripts\python.exe -m pip install -r requirements.txt
Copy-Item .env.example .env
.venv\Scripts\python.exe -m uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

Jika virtual environment belum tersedia, buat dengan `python -m venv .venv` dari folder `backend`, lalu gunakan `.venv\Scripts\python.exe`. Tanpa konfigurasi Supabase, API memakai profil gabungan lokal dan hanya satu fixture risiko simulasi; tidak ada prakiraan live.

Dokumentasi interaktif tersedia di `http://127.0.0.1:8000/docs`. Kontrak, filter, mode data, dan contoh respons ada di [../docs/API.md](../docs/API.md).

## Menyiapkan Supabase

1. Buat proyek Supabase dan jalankan `supabase/migrations/20261219000000_create_siagasumut_schema.sql` melalui SQL Editor.
2. Dari folder `backend`, jalankan `python pipeline/generate_supabase_seed.py`. Skrip menghasilkan `supabase/seed.sql` dari profil 33 wilayah terproses; periksa lalu jalankan berkas itu melalui SQL Editor.
3. Isi `SUPABASE_URL` dan `SUPABASE_ANON_KEY` pada `backend/.env`. Keduanya wajib diisi bersama untuk pembacaan data umum. Endpoint laporan warga juga memerlukan `SUPABASE_SERVICE_ROLE_KEY` di backend; jangan masukkan service-role key ke frontend atau repository.
4. Atur `CORS_ORIGINS` ke origin frontend yang tepat, pisahkan beberapa origin dengan koma. Wildcard `*` ditolak.
5. Paket Kerja 3 menggunakan migration tambahan `supabase/migrations/20261220000000_add_weather_source_to_risk_forecasts.sql`; migration ini sudah diterapkan pada proyek Supabase aktif.
6. Untuk laporan warga, terapkan migration `20261222000000_add_citizen_reports.sql`, `20261223000000_disable_direct_public_report_access.sql`, lalu `20261224000000_add_citizen_report_area_details.sql` secara berurutan. Migration terakhir menambahkan kolom kecamatan/desa dan penanda akurasi lokasi; semua harus tersedia sebelum backend revisi menerima laporan detail.

Kredensial tetap lokal di `backend/.env` dan diabaikan Git. Migration serta seed telah diterapkan pada proyek Supabase; API remote diverifikasi mengembalikan tepat 33 wilayah. `/health` mengembalikan 503 jika koneksi gagal atau jumlah wilayah bukan 33.

## Menghitung skor formula

```powershell
.venv\Scripts\python.exe -m pipeline.run_forecasts
```

Perintah default mengambil prakiraan untuk 33 titik, menghitung skor tiga hari, lalu menulis cache lokal yang diabaikan Git. Untuk meng-upsert ke Supabase, tambahkan `SUPABASE_SERVICE_ROLE_KEY` (secret server-side, tidak pernah publishable key) secara lokal ke `backend/.env`, jalankan migration tambahan, lalu gunakan:

```powershell
.venv\Scripts\python.exe -m pipeline.run_forecasts --publish
```

Jalankan backend API dari folder `backend` sesudah pipeline. Jika remote belum memiliki hasil atau sedang tidak tersedia, API memakai cache terakhir dengan `dataStatus: "fallback"`; tanpa cache hasilnya tetap kosong atau 503, bukan data sukses rekaan.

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

Model dilatih pada 2015–2022 dan diuji pada 2023–2025; artefak lokal tersimpan pada `backend/data/models/` dan tidak dimuat API. Hasil dan batasannya didokumentasikan pada halaman Metode dan `docs/LANJUTAN_DARI_CAPAIAN.md`.

## Penjelasan LLM Paket Kerja 5

Penjelasan risiko memakai template lokal secara default. Untuk mengaktifkan LLM, pilih satu provider pada `backend/.env`:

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

LLM dipanggil hanya ketika `pipeline.run_forecasts` menghitung record; route API dan pembukaan halaman hanya membaca penjelasan tersimpan. Satu refresh penuh dapat membutuhkan sampai 198 penjelasan (33 wilayah × 3 hari × 2 bahaya), tetapi hasil tervalidasi disimpan dalam `backend/data/cache/llm-explanations.json` dan dipakai ulang pada refresh selanjutnya bila fakta, provider, dan model sama. Cache key berupa SHA-256 dari fakta terstruktur, provider, dan model; perubahan cuaca/skor/faktor/tindakan, provider, atau model menghasilkan key baru. Cache lama dibatasi 2.048 entri dan pemangkasan memakai LRU. File cache diabaikan Git.

Panggilan dalam satu proses diserialkan (konkurensi maksimum 1) dan diberi jarak minimal `LLM_MIN_INTERVAL_SECONDS` (default 1 detik). Timeout default 12 detik per panggilan, maksimum 60. Belum ada retry otomatis; timeout, kegagalan jaringan, HTTP 429/provider rate limit, respons invalid, atau output yang ditolak menghasilkan warning dan template fallback. Pipeline mencetak JSON ringkasan dengan jumlah panggilan provider, cache hit, fallback, penolakan validator, panggilan yang dilewati karena limit, durasi panggilan dan total refresh.

Untuk tes terbatas tanpa publish, gunakan `--llm-max-explanations 3` (nilai yang diizinkan 1–3). Cache hit tetap dipakai; setelah batas panggilan uncached tercapai, record berikutnya memakai template. Flag ini ditolak bersama `--publish`.

## Chatbot Asisten SiagaSumut

`POST /assistant/chat` menggunakan konfigurasi provider LLM yang sama. Gemini menjadi provider utama saat `LLM_PROVIDER=gemini`; bila `GROQ_API_KEY` tersedia, Groq dicoba setelah kegagalan atau penolakan validator Gemini, lalu template berbasis fakta menjadi fallback terakhir. Panggilan Gemini memakai header `x-goog-api-key`, bukan parameter URL. Error provider hanya dicatat sebagai kelas error/status agar key, prompt, dan pertanyaan pengguna tidak ikut masuk log.

Setiap giliran hanya mengirim pertanyaan, beberapa pesan percakapan terakhir, fakta risiko terstruktur dari repository, dan panduan keselamatan yang relevan. Chatbot tidak menyimpan atau meng-cache prompt, konteks pribadi, atau jawabannya. Validator menolak angka, wilayah, bahaya, level, waktu, faktor, sumber cuaca, atau saran yang tidak cocok dengan fakta; pertanyaan yang melibatkan banyak record atau data yang tidak aktual tetap dijawab dari template. Tabel berasal dari fakta backend, grafik dikembalikan sebagai titik data terstruktur, dan panduan mitigasi bersama dibaca dari `src/data/mitigationGuidance.json` oleh backend maupun frontend.

## Notifikasi Telegram dan WhatsApp Paket Kerja 7.4

Notifikasi hanya diproses setelah pipeline menerbitkan forecast baru dengan `--publish`; permintaan halaman/API biasa tidak mengirim pesan. Pengguna harus memilih wilayah favorit, bahaya, ambang, dan menyetujui notifikasi. Aktivasi baru terjadi setelah pengguna sendiri membuka bot/akun resmi dan mengirim kode satu kali. Telegram menggunakan `/start <kode>`; WhatsApp menggunakan pesan `AKTIFKAN <kode>` pada WhatsApp Business. Kode aktivasi berlaku 20 menit. Pengguna dapat mengubah pengaturan dari tab sesi yang sama atau menghentikan langganan dengan `STOP` di kanal.

Terapkan migration `supabase/migrations/20261221000000_add_notification_subscriptions.sql` sebelum pendaftaran. Isi konfigurasi berikut hanya di `backend/.env`:

```dotenv
NOTIFICATION_APP_URL=https://alamat-frontend-resmi.example
NOTIFICATION_MIN_INTERVAL_SECONDS=1
NOTIFICATIONS_ENABLED=false
TELEGRAM_BOT_TOKEN=
TELEGRAM_BOT_USERNAME=
TELEGRAM_WEBHOOK_SECRET=
WHATSAPP_ACCESS_TOKEN=
WHATSAPP_PHONE_NUMBER_ID=
WHATSAPP_BUSINESS_PHONE=
WHATSAPP_APP_SECRET=
WHATSAPP_VERIFY_TOKEN=
WHATSAPP_TEMPLATE_NAME=
WHATSAPP_TEMPLATE_LANGUAGE=id
WHATSAPP_API_VERSION=v22.0
```

Setelah migration dijalankan, verifikasi tabel/RLS/hak tabel melalui SQL Editor:

```sql
select
  to_regclass('public.notification_subscriptions') as subscriptions_table,
  to_regclass('public.notification_deliveries') as deliveries_table;

select c.relname, c.relrowsecurity, c.relforcerowsecurity
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public'
  and c.relname in ('notification_subscriptions', 'notification_deliveries')
order by c.relname;

select tablename, policyname, roles, cmd, qual, with_check
from pg_policies
where schemaname = 'public'
  and tablename in ('notification_subscriptions', 'notification_deliveries')
order by tablename, policyname;
```

Kedua tabel harus ada dan RLS aktif. Jangan memberi policy baca/tulis publik; `service_role` adalah hak server-side yang dibutuhkan.

Daftarkan URL callback `https://alamat-backend-resmi.example/webhooks/telegram` di Bot API dengan secret token yang sama; daftarkan `/webhooks/whatsapp` di Meta/provider resmi memakai verify token dan app secret yang sama. Jangan kirim kredensial melalui frontend atau commit `.env`. Gunakan template WhatsApp Business yang sudah disetujui dengan sembilan parameter body teks berurutan: wilayah, bahaya, skor, level, tanggal, faktor, saran, waktu pembaruan, dan URL aplikasi.

Fitur backend mati secara default. Aktifkan `NOTIFICATIONS_ENABLED=true` hanya setelah migration, bot/webhook/provider resmi, template, dan URL HTTPS siap. UI juga dapat disembunyikan independen lewat `VITE_ENABLE_NOTIFICATIONS=false`.

Peringatan dikirim saat level naik dan mencapai ambang untuk wilayah/tanggal/bahaya/model yang sama; level tetap/turun atau refresh tanpa perubahan tidak memicu pengiriman. Delivery dideduplikasi per langganan dan event risiko, panggilan provider diserialkan dengan jeda konfigurabel, dan kegagalan dicoba maksimal tiga kali dengan jeda eksponensial 1/2 detik. Status `failed` dicatat tanpa mengubah forecast. Tidak ada retry otomatis pada refresh berikutnya untuk event yang sudah tercatat.

Kredensial provider belum tersedia pada environment lokal saat ini, sehingga pengiriman aktual dan verifikasi webhook eksternal tertunda. Tes menggunakan provider mock; endpoint pendaftaran tetap menolak kanal yang belum dikonfigurasi, tidak membuat status sukses simulasi.

## Pengujian

Jalankan dari folder repository:

```powershell
$env:PYTHONPATH = (Resolve-Path .\backend).Path
& .\backend\.venv\Scripts\python.exe -m unittest discover -s .\backend\tests -v
& .\backend\.venv\Scripts\python.exe .\backend\pipeline\generate_supabase_seed.py --check
```
