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

## Pengujian

Jalankan dari folder repository:

```powershell
$env:PYTHONPATH = (Resolve-Path .\backend).Path
& .\backend\.venv\Scripts\python.exe -m unittest discover -s .\backend\tests -v
& .\backend\.venv\Scripts\python.exe .\backend\pipeline\generate_supabase_seed.py --check
```
