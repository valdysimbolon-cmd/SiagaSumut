# SiagaSumut

Peta informasi kesiapsiagaan banjir dan tanah longsor untuk 33 kabupaten/kota di Sumatera Utara. Saat data API lengkap tersedia, peta menampilkan indeks `formula-v1` dari prakiraan Open-Meteo dan profil wilayah. Indeks ini bukan probabilitas terkalibrasi atau peringatan resmi.

## Status data peta

Status berlaku untuk tanggal prakiraan yang dipilih:

- **Live:** API menyediakan pasangan banjir dan longsor untuk seluruh 33 wilayah, dan semua record berstatus `live`. Jika timestamp tidak tersedia, berada di masa depan, atau lebih tua dari 12 jam, badge menjadi **Data Lama**.
- **Fallback:** pasangan data lengkap, tetapi setidaknya satu record memakai cache pipeline/API, bukan hasil live terbaru. Periksa waktu pembaruan.
- **Parsial:** ada pasangan wilayah/bahaya yang tidak lengkap; nilai yang tidak tersedia pada peta memakai simulasi lokal.
- **Simulasi:** API belum menyediakan record untuk tanggal tersebut, atau hanya data simulasi yang tersedia. Angka skenario bukan prakiraan aktual.
- **Error:** API gagal dan tidak ada cache browser yang dapat digunakan; peta menampilkan simulasi lokal serta pesan galat dan tombol coba lagi.
- **Cache lokal/Offline:** API tidak dipakai dan aplikasi menampilkan snapshot browser terakhir, dengan waktu sumber dan waktu penyimpanan terpisah.
- **Memuat:** permintaan API masih berlangsung dan belum ada cache browser yang dapat ditampilkan.

Label **Live** menerangkan status sumber dan kelengkapan data, bukan kepastian kejadian maupun peringatan resmi. Rincian kontrak API ada di [docs/API.md](docs/API.md).

## Menjalankan frontend

```powershell
npm ci
npm run dev
```

Tes dan build:

```powershell
npm test
npm run lint
npm run build
```

## Menjalankan backend lokal

```powershell
cd backend
.venv\Scripts\python.exe -m pip install -r requirements.txt
Copy-Item .env.example .env
.venv\Scripts\python.exe -m uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

Backend lokal memakai profil gabungan dan fixture risiko simulasi. Untuk skema, setup Supabase, konfigurasi, dan kontrak endpoint, lihat [backend/README.md](backend/README.md) dan [docs/API.md](docs/API.md).

## Laporan Warga

Buka halaman `/laporan` untuk mengirim dan membaca laporan warga. Form bisa dipakai tanpa login atau token; laporan langsung muncul di daftar bersama laporan lain. Laporan berasal dari warga, belum terverifikasi resmi, dan bukan peringatan BMKG/BNPB/BPBD.

Daftar publik/API hanya memuat laporan yang dibuat dalam 7 hari terakhir. Batasnya inklusif: laporan tepat berumur 7 hari masih tampil; laporan yang lebih tua tetap tersimpan di database tetapi tidak dikembalikan `GET /reports`. Daftar diurutkan dari waktu pembuatan terbaru. Foto JPEG/PNG maksimal 5 MiB dibersihkan dari metadata dan ditampilkan melalui tautan sementara privat. Batas kirim adalah lima laporan per alamat IP per jam per proses backend.

Untuk Supabase, terapkan migration laporan secara berurutan: `20261222000000_add_citizen_reports.sql`, lalu `20261223000000_disable_direct_public_report_access.sql`. Migration kedua mencabut akses baca langsung `anon`/`authenticated`; endpoint FastAPI tetap menyajikan laporan yang sudah dibatasi tujuh hari. Migration ini sudah ada di repo, tetapi belum diterapkan ke proyek Supabase live dari workspace ini.

## Deploy ke Vercel

**Status: menunggu akses akun dan origin API publik.** Di workspace ini tidak tersedia Vercel CLI, token/project link, atau URL publik untuk backend FastAPI. Vercel hanya meng-host frontend; jangan arahkan `VITE_API_BASE_URL` ke Supabase atau `localhost`. Build produksi Vercel akan gagal jika variabel API kosong, bukan HTTPS, atau mengarah ke localhost.

Persiapan Vercel:

- Repository GitHub: `valdysimbolon-cmd/SiagaSumut`, production branch: `main`.
- Root directory: `.`; framework: Vite; install command: `npm ci`; build command: `npm run build`; output directory: `dist`.
- [vercel.json](vercel.json) mengarahkan semua path aplikasi ke SPA entry point agar rute React dapat dimuat ulang.
- Production preview lokal mengembalikan HTTP 200 untuk `/`, `/panduan`, `/metode`, dan `/asisten`. Rewrite Vercel yang berjalan di deployment publik belum dapat diuji tanpa akses proyek.
- Tambahkan `VITE_API_BASE_URL` pada Vercel Project Settings → Environment Variables untuk Production (dan Preview jika preview deployments dipakai). Nilainya harus origin HTTPS backend FastAPI yang sudah publik, misalnya `https://api.<domain-tim>` tanpa path.

Backend harus lebih dahulu tersedia di host publik dan lulus `GET /health` serta `GET /risks?date=YYYY-MM-DD`. Konfigurasikan `CORS_ORIGINS` pada backend hanya dengan origin Vercel/custom domain yang digunakan, tanpa wildcard. Simpan `SUPABASE_SERVICE_ROLE_KEY` dan token server lain hanya pada backend; jangan masukkan secret ke `VITE_*` atau Vercel frontend.

Langkah manual setelah pemilik akun memberikan akses:

1. Deploy backend FastAPI ke host publik yang disetujui tim; set `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, dan `CORS_ORIGINS` di lingkungan server. Pertahankan `NOTIFICATIONS_ENABLED=false` sampai integrasi dan kredensial kanal benar-benar diuji.
2. Di Vercel Dashboard pilih **Add New → Project**, import `valdysimbolon-cmd/SiagaSumut`, pilih branch `main`, dan pastikan pengaturan build/output di atas.
3. Isi `VITE_API_BASE_URL` dengan origin HTTPS backend, lalu deploy Production dari `main`.
4. Buka URL Vercel, periksa `/`, `/panduan`, `/metode`, dan `/asisten` langsung serta setelah refresh. Pastikan `/health` backend sehat, status data di peta sesuai respons API, pencarian/detail berfungsi, dan browser console tidak memiliki error yang menghalangi.
5. Catat URL Vercel publik yang lolos pemeriksaan di bagian ini dan di [STATUS_CAPAIAN_SIAGASUMUT.md](STATUS_CAPAIAN_SIAGASUMUT.md).

Belum ada URL live yang dapat dicatat atau diuji dari luar; langkah deploy publik menunggu akses akun Vercel serta URL backend produksi.

## Notifikasi

Telegram adalah kanal notifikasi yang direncanakan. Pengiriman live belum aktif atau terverifikasi; memerlukan migration Supabase, token bot, webhook HTTPS, dan uji penerimaan. WhatsApp Business belum terverifikasi dan tidak ditawarkan sebagai kanal notifikasi di antarmuka. Detail dan langkah aktivasi aman tercatat di [docs/PAKET_7_NOTIFIKASI_LIVE.md](docs/PAKET_7_NOTIFIKASI_LIVE.md).

## Data dan atribusi

- **Riwayat kejadian:** Badan Nasional Penanggulangan Bencana (BNPB), Data dan Informasi Bencana Indonesia (DIBI), <https://dibi.bnpb.go.id/>. Ekspor terfilter Provinsi Sumatera Utara, Banjir dan Tanah Longsor, tahun 2015–2025; diunduh/diterima 19 Desember 2026 (tanggal berdasarkan timestamp file lokal). Lisensi ekspor: Open Data Commons Attribution License (ODC-By) v1.0, <https://opendatacommons.org/licenses/by/1-0/>. Atribusi: “Data kejadian: BNPB, Data dan Informasi Bencana Indonesia (DIBI); ekspor terfilter 2015–2025; ODC-By 1.0.”
- **Batas ADM2:** geoBoundaries Indonesia ADM2, boundary ID `IDN-ADM2-22746128`, tahun batas 2020; sumber BPS, World Food Programme, dan OCHA ROAP. Lisensi CC BY 3.0 IGO. Atribusi lengkap, versi, dan URL snapshot ada di [docs/SUMBER_DATA.md](docs/SUMBER_DATA.md).
- **Koordinat permukiman:** Open-Meteo/GeoNames dan, untuk dua titik yang ditinjau manual, OpenStreetMap Nominatim. Atribusi peta: © OpenStreetMap contributors, <https://www.openstreetmap.org/copyright>.
- **Topografi:** Copernicus DEM GLO-30, dengan syarat lisensi/atribusi Copernicus yang dicatat di [docs/SUMBER_DATA.md](docs/SUMBER_DATA.md).
- **Cuaca historis eksperimen:** Open-Meteo Historical Weather API, ERA5 reanalysis (33 titik Sumatera Utara, 2015–2025), CC BY 4.0 dan ketentuan API gratis nonkomersial; atribusi dan batas penggunaan ada di [docs/SUMBER_DATA.md](docs/SUMBER_DATA.md).

CSV mentah DIBI dan GeoTIFF mentah tidak disertakan dalam repository. Snapshot ERA5 hanya memuat subset hujan untuk 33 titik yang diperlukan. Cara memperoleh, memproses ulang, lisensi, kualitas, dan keterbatasan sumber dirinci di [docs/SUMBER_DATA.md](docs/SUMBER_DATA.md).

## Paket kerja

Status pekerjaan, daftar validasi, dan langkah lanjutan tercatat di [docs/LANJUTAN_DARI_CAPAIAN.md](docs/LANJUTAN_DARI_CAPAIAN.md) dan [STATUS_CAPAIAN_SIAGASUMUT.md](STATUS_CAPAIAN_SIAGASUMUT.md).
