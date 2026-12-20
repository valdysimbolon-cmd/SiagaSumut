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
3. Isi `SUPABASE_URL` dan `SUPABASE_ANON_KEY` pada `backend/.env`. Keduanya wajib diisi bersama. API hanya memakai anon key untuk baca publik; jangan masukkan service-role key ke frontend atau repository.
4. Atur `CORS_ORIGINS` ke origin frontend yang tepat, pisahkan beberapa origin dengan koma. Wildcard `*` ditolak.
5. Paket Kerja 3 menggunakan migration tambahan `supabase/migrations/20261220000000_add_weather_source_to_risk_forecasts.sql`; migration ini sudah diterapkan pada proyek Supabase aktif.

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

## Eksperimen machine learning tahunan

Dataset tahunan eksperimen menggunakan record DIBI 2015–2025 pada granularitas wilayah-tahun. Label nol hanya berarti tidak ada record pada ekspor, bukan bukti tidak ada kejadian. Karena pasangan cuaca historis tidak tersedia, model ini tidak memprediksi risiko harian dan tidak mengisi `mlScore`.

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
```

Alternatif Gemini:

```dotenv
LLM_PROVIDER=gemini
GEMINI_API_KEY=...
LLM_MODEL=gemini-2.0-flash
LLM_TIMEOUT_SECONDS=12
```

Key hanya dibaca backend. Output LLM divalidasi untuk panjang, wilayah, level, skor, larangan kepastian mutlak, dan instruksi evakuasi tambahan. Jika provider gagal, timeout, atau output tidak lolos, pipeline menyimpan `explanationSource: "template"` dan tetap menggunakan template. LLM tidak mengubah skor, level, hujan, atau `mlScore`.

LLM dipanggil hanya ketika `pipeline.run_forecasts` menghitung record; route API dan pembukaan halaman hanya membaca penjelasan tersimpan. Satu refresh bisa memanggil provider sampai 198 kali (33 wilayah × 3 hari × 2 bahaya), bukan setiap kali halaman dibuka. Timeout default 12 detik per panggilan. Otomatisasi retry dan limiter laju lokal belum diterapkan; 429, timeout, atau kegagalan lain menghasilkan warning dan template fallback. Cache LRU berkapasitas 512 di proses pipeline memakai fakta prakiraan serta provider/model/timeout sebagai key; bila skor/cuaca/faktor berubah, key berubah dan penjelasan dibangun ulang. Cache ini hanya bertahan selama proses. Record hasil disimpan ke cache forecast lokal dan/atau Supabase untuk dibaca API, tetapi proses pipeline baru saat ini tidak memuat record lama untuk menghindari panggilan ulang.

## Pengujian

Jalankan dari folder repository:

```powershell
$env:PYTHONPATH = (Resolve-Path .\backend).Path
& .\backend\.venv\Scripts\python.exe -m unittest discover -s .\backend\tests -v
& .\backend\.venv\Scripts\python.exe .\backend\pipeline\generate_supabase_seed.py --check
```
