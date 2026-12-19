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

Kredensial tetap lokal di `backend/.env` dan diabaikan Git. Migration serta seed telah diterapkan pada proyek Supabase; API remote diverifikasi mengembalikan tepat 33 wilayah. `/health` mengembalikan 503 jika koneksi gagal atau jumlah wilayah bukan 33.

## Pengujian

Jalankan dari folder repository:

```powershell
$env:PYTHONPATH = (Resolve-Path .\backend).Path
& .\backend\.venv\Scripts\python.exe -m unittest discover -s .\backend\tests -v
& .\backend\.venv\Scripts\python.exe .\backend\pipeline\generate_supabase_seed.py --check
```
