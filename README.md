# SiagaSumut

Peta informasi kesiapsiagaan banjir dan tanah longsor untuk 33 kabupaten/kota di Sumatera Utara. Saat data API lengkap tersedia, peta menampilkan indeks `formula-v1` dari prakiraan Open-Meteo dan profil wilayah. Indeks ini bukan probabilitas terkalibrasi atau peringatan resmi.

## Prasyarat

- Node.js 18+ (dengan npm) — untuk frontend React + Vite.
- Python 3.11+ — untuk backend FastAPI.
- Akun Supabase (opsional untuk mode simulasi lokal; wajib untuk mode data live).
- Untuk notifikasi browser: HTTPS, service worker, pasangan kunci VAPID (lihat bagian Notifikasi).

## Struktur proyek

- src/ — frontend React + Vite (halaman, komponen, hooks, services, utils, data).
- backend/ — FastAPI (app/, pipeline/, supabase/migrations/, tests/).
- docs/ — dokumentasi API, sumber data, paket kerja.
- public/ — aset statis & data GeoJSON.
- .github/workflows/ — CI & refresh terjadwal.

## Status data peta

Status berlaku untuk tanggal prakiraan yang dipilih:

- **Live:** API menyediakan pasangan banjir dan longsor untuk seluruh 33 wilayah, dan semua record berstatus `live`. Jika timestamp tidak tersedia, berada di masa depan, atau lebih tua dari 12 jam, badge menjadi **Data tersimpan (lama)**.
- **Fallback:** pasangan data lengkap, tetapi setidaknya satu record memakai cache pipeline/API, bukan hasil live terbaru. Di antarmuka ditampilkan sebagai **Data tersimpan**. Periksa waktu pembaruan.
- **Parsial:** ada pasangan wilayah/bahaya yang tidak lengkap; nilai yang tidak tersedia pada peta memakai simulasi lokal.
- **Simulasi:** API belum menyediakan record untuk tanggal tersebut, atau hanya data simulasi yang tersedia. Angka skenario bukan prakiraan aktual.
- **Error:** API gagal dan tidak ada cache browser yang dapat digunakan; peta menampilkan simulasi lokal serta pesan galat dan tombol coba lagi.
- **Cache lokal/Offline:** API tidak dipakai dan aplikasi menampilkan snapshot browser terakhir, dengan waktu sumber dan waktu penyimpanan terpisah. Di antarmuka ditampilkan sebagai **Data tersimpan di perangkat** (online) / **Offline · data tersimpan** (offline).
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

Variabel `.env` minimal: SUPABASE_URL, SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY, LLM_PROVIDER, GEMINI_API_KEY. Detail ada di .env.example.

Tes backend:

```powershell
cd backend
.venv\Scripts\python.exe -m pytest
```

Backend lokal memakai profil gabungan dan fixture risiko simulasi. Untuk skema, setup Supabase, konfigurasi, dan kontrak endpoint, lihat [backend/README.md](backend/README.md) dan [docs/API.md](docs/API.md).

## Lapisan peta

Peta menyediakan filter **Indeks Bahaya**, **Laporan Warga**, **Kamera**, dan **Evakuasi** yang dapat dinyalakan sendiri-sendiri maupun bersamaan. Indeks bahaya tetap merupakan indeks kewaspadaan, bukan probabilitas atau peringatan resmi. Laporan baru langsung muncul sebagai pin selama termasuk dalam jendela publik 7 hari; koordinat pin publik dibulatkan dua desimal (perkiraan sekitar 1 km), diberi label belum terverifikasi resmi, dan tidak mengubah skor risiko.

Filter **Kamera** menampilkan 303 titik kamera publik Sumatera Utara: Kota Medan 201 (200 ATCS Indonesia + 1 MedanHub), Kota Pematangsiantar 50, Kab. Asahan 23, Kab. Karo 19, Kota Sibolga 8, dan Kab. Langkat 2. Marker CCTV dikelompokkan saat peta jauh dan dapat dibuka untuk melihat nama, keterangan lokasi, wilayah, sumber, status terakhir, catatan koordinat, dan tautan **Lihat Siaran Langsung** yang membuka halaman sumber di tab baru; video sumber tidak ditanamkan. Daftar diambil 25 Desember 2026 dari halaman Sumatera Utara ATCS Indonesia yang memuat 305 kamera (Medan 200, Pematangsiantar 50, Asahan 23, Karo 22, Sibolga 8, Langkat 2); tiga kamera gedung/kompleks DPRD Karo dikecualikan karena kamera kantor, bukan pantauan jalan/sungai. Koordinat tiap titik berasal dari metadata GeoCoordinates halaman kamera individual sumber. Status mengikuti halaman sumber saat pengambilan: 292 live dan 10 offline dari titik ATCS yang dipetakan, ditambah tiga kamera awal berstatus online. Kamera dalam gedung pengadilan tidak dimasukkan. Wilayah lain di Sumatera Utara belum mempunyai kamera jalan/sungai publik pada sumber ini. Pengguna mengonfirmasi tayangan Sungai Deli Suprapto bergerak di Chrome biasa pada malam 24 Desember 2026; tayangan titik lain tidak diklaim telah diputar manual satu per satu. Kamera yang tercantum hanya menunjukkan titik kamera, bukan kondisi seluruh wilayah. Lihat [audit sumber](docs/PAKET_7_AUDIT_SUMBER_DAN_HAMBATAN.md), [registri kamera](src/data/publicCameraRegistry.js), [data titik kamera](src/data/publicCameras.json), dan [dokumentasi sumber](docs/SUMBER_DATA.md).

Filter **Evakuasi** menampilkan 4 titik pengungsian yang tercatat pada publikasi resmi pemerintah saat bencana banjir-longsor akhir November–Desember 2025: GOR Pandan (Kab. Tapanuli Tengah), MAN 1 Langkat (Kab. Langkat), serta Gedung Nasional dan SMP Negeri 5 Sibolga (Kota Sibolga), masing-masing dengan sumber resmi dan tanggal verifikasi 25 Desember 2026. Pencarian di BPBD Sumut, BNPB/InaRISK, data.go.id/PASADA, Pemprov Sumut, Pemko Medan, dan Pemko Sibolga tidak menemukan registri terbuka titik evakuasi seluruh Sumatera Utara, jadi 30 kabupaten/kota lain berlabel belum tersedia dengan arahan mengikuti BPBD/perangkat desa setempat. Titik ini bukan daftar tempat evakuasi permanen dan status kesiapan saat ini tidak diklaim.

## Laporan Warga

Halaman `/laporan` langsung menampilkan daftar laporan terbaru; formulir hanya dibuka setelah tombol **Kirim laporan** ditekan. Form tampil sebagai modal di desktop dan lembar penuh yang dapat digulir di HP, bisa ditutup tanpa menghapus daftar, dan setelah berhasil mengirim laporan baru langsung muncul di urutan teratas serta sebagai pin pada lapisan Laporan Warga. Tidak ada login, token, admin, atau persetujuan untuk membaca dan mengirim laporan. Laporan berasal dari warga, belum terverifikasi resmi, dan bukan peringatan BMKG/BNPB/BPBD.

Form memiliki dua opsi lokasi: **Gunakan lokasi saya** (izin perangkat baru diminta setelah dipilih; koordinat dicocokkan ke wilayah yang tersedia) dan **Pilih sendiri** (kabupaten/kota, kecamatan, lalu desa/kelurahan yang saling menyaring). Data pilihan memakai batas wilayah lokal untuk 33 kabupaten/kota, 455 kecamatan, dan 6.108 desa/kelurahan. Jika data desa tidak tersedia untuk kecamatan tertentu, laporan tetap dapat dikirim dengan kabupaten/kota dan kecamatan. Alamat atau patokan tambahan bersifat opsional. Koordinat yang tersedia tetap disimpan; titik dari pilihan wilayah diberi label perkiraan, sedangkan pin/lokasi perangkat memiliki koordinat titik.

Sesudah laporan warga asli, daftar dan pin peta menampilkan enam **contoh** berlabel CONTOH dari kejadian banjir/longsor Sumatera Utara November 2025 (foto arsip BNPB) supaya pengunjung paham bentuk laporan yang baik; contoh bukan laporan warga nyata, tidak dihitung laporan aktif, dan tidak masuk API/chatbot. Data uji lama berketerangan satu huruf berulang atau tempelan kode disaring backend dan dapat dibersihkan permanen dengan `backend/supabase/cleanup_test_reports.sql` di Supabase SQL Editor.

Daftar publik/API hanya memuat laporan yang dibuat dalam 7 hari terakhir. Batasnya inklusif: laporan tepat berumur 7 hari masih tampil; laporan yang lebih tua tetap tersimpan di database tetapi tidak dikembalikan `GET /reports`. Daftar diurutkan dari waktu pembuatan terbaru. Foto JPEG/PNG maksimal 5 MiB dibersihkan dari metadata dan ditampilkan melalui tautan sementara privat. Batas kirim adalah lima laporan per alamat IP per jam per proses backend.

Untuk Supabase, terapkan migration laporan secara berurutan: `20261222000000_add_citizen_reports.sql`, `20261223000000_disable_direct_public_report_access.sql`, lalu `20261224000000_add_citizen_report_area_details.sql`. Migration akses mencabut baca langsung `anon`/`authenticated`; migration terakhir menambah nama/kode kecamatan/desa dan penanda akurasi lokasi. Endpoint FastAPI tetap menyajikan daftar publik yang dibatasi tujuh hari. Ketiga migration tersedia di repo; penerapan ke proyek Supabase live belum diverifikasi dari workspace ini.

## Refresh data terjadwal

Data skor diperbarui sendiri setiap **3 jam** (aturan segar data 12 jam, jadi ada empat kesempatan sebelum data berlabel lama). Satu refresh utuh mengambil cuaca Open-Meteo terbaru, menghitung ulang 33 kabupaten/kota, menulis cache, mempublikasikan ke Supabase bila terkonfigurasi, memperbarui waktu pembaruan, lalu mengirim notifikasi browser untuk wilayah yang levelnya naik. Refresh idempoten dan aman diulang; run yang gagal tidak menimpa data baik, statusnya jujur Fallback/Error, dan jadwal berikutnya tetap hidup. Wilayah yang datanya rusak menghasilkan status Parsial tanpa menghapus wilayah lain dari cache.

Setiap run dicatat persisten (waktu mulai/selesai, pemicu, sumber, wilayah berhasil dari 33, status data, publikasi, notifikasi, error) di `backend/data/cache/refresh-runs.jsonl` dan, saat publikasi Supabase aktif, di tabel `forecast_refresh_runs` (migration `20261226000000_add_forecast_refresh_runs.sql`). Rahasia tidak pernah dicatat.

Mekanisme produksi utama adalah GitHub Actions cron `.github/workflows/refresh-forecasts.yml` (`0 */3 * * *`), yang tetap hidup walau backend tidur. Alternatifnya scheduler di backend (`REFRESH_SCHEDULER_ENABLED=true`, `REFRESH_INTERVAL_HOURS=3`) untuk host yang selalu menyala, atau cron eksternal yang memanggil `POST /internal/refresh` dengan header `X-Refresh-Key` dari `REFRESH_INTERNAL_KEY`. Nyalakan salah satu mekanisme saja.

**Pengaktifan sesudah deploy (persis):**

1. Terapkan migration `backend/supabase/migrations/20261226000000_add_forecast_refresh_runs.sql` di Supabase SQL Editor (dan migration browser push bila notifikasi diaktifkan).
2. Di GitHub repo → Settings → Secrets and variables → Actions, isi `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`. Untuk notifikasi kenaikan level sekalian isi `PUSH_NOTIFICATIONS_ENABLED=true`, `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`, `NOTIFICATION_APP_URL` (origin HTTPS situs).
3. Pastikan workflow ada di branch `main`, lalu jalankan sekali manual lewat Actions → Refresh SiagaSumut forecasts → Run workflow dan periksa artifact `refresh-run-record` serta baris terbaru `forecast_refresh_runs`.
4. Alternatif endpoint: set `REFRESH_INTERNAL_KEY` (>=32 karakter) di env backend publik, lalu jadwalkan cron eksternal tiap 3 jam memanggil `POST https://<backend>/internal/refresh` dengan header `X-Refresh-Key`. Catatan run dibaca dari `GET /internal/refresh/runs` dengan kunci yang sama.

Jadwal publik **belum diklaim aktif** sebelum langkah di atas dilakukan dan dua run terjadwal di GitHub terbukti sukses; pembuktian lokal dua run berurutan tercatat di STATUS_CAPAIAN_SIAGASUMUT.md.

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

1. Deploy backend FastAPI ke host publik yang disetujui tim; set `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, dan `CORS_ORIGINS` di lingkungan server. Pertahankan `PUSH_NOTIFICATIONS_ENABLED=false` sampai migration browser push, VAPID, HTTPS, dan pengiriman uji terverifikasi.
2. Di Vercel Dashboard pilih **Add New → Project**, import `valdysimbolon-cmd/SiagaSumut`, pilih branch `main`, dan pastikan pengaturan build/output di atas.
3. Isi `VITE_API_BASE_URL` dengan origin HTTPS backend, lalu deploy Production dari `main`.
4. Buka URL Vercel, periksa `/`, `/panduan`, `/metode`, dan `/asisten` langsung serta setelah refresh. Pastikan `/health` backend sehat, status data di peta sesuai respons API, pencarian/detail berfungsi, dan browser console tidak memiliki error yang menghalangi.
5. Catat URL Vercel publik yang lolos pemeriksaan di bagian ini dan di [STATUS_CAPAIAN_SIAGASUMUT.md](STATUS_CAPAIAN_SIAGASUMUT.md).

Belum ada URL live yang dapat dicatat atau diuji dari luar; langkah deploy publik menunggu akses akun Vercel serta URL backend produksi.

## Notifikasi

Kanal peringatan otomatis adalah **notifikasi browser (Web Push)**, bukan Telegram atau WhatsApp. Pengguna mengaktifkannya sekali dari panel wilayah, memilih satu atau lebih kabupaten/kota, lalu dapat menerima push saat tab situs tertutup. Pengiriman mensyaratkan izin browser, service worker, backend HTTPS, pasangan kunci VAPID, dan migration Supabase; `localhost` diizinkan untuk uji lokal. Di iPhone/iPad, tambahkan situs ke Layar Utama dan buka dari ikon tersebut (iOS/iPadOS 16.4 atau lebih baru).

Implementasi dan pengujian backend tersedia, termasuk uji lokal terkunci yang hanya menerima loopback dan `PUSH_TEST_SECRET`. Bukti notifikasi nyata ketika tab tertutup belum didapat karena izin browser uji ditolak; notifikasi di origin publik juga belum diuji. Tahap 7 menunggu deploy HTTPS ke Vercel dan backend publik. Petunjuk, endpoint, migration, dan variabel lingkungan ada di [docs/PAKET_7_NOTIFIKASI_LIVE.md](docs/PAKET_7_NOTIFIKASI_LIVE.md) dan [docs/API.md](docs/API.md).

## Data dan atribusi

- **Riwayat kejadian:** Badan Nasional Penanggulangan Bencana (BNPB), Data dan Informasi Bencana Indonesia (DIBI), <https://dibi.bnpb.go.id/>. Ekspor terfilter Provinsi Sumatera Utara, Banjir dan Tanah Longsor, tahun 2015–2025; diunduh/diterima 19 Desember 2026 (tanggal berdasarkan timestamp file lokal). Lisensi ekspor: Open Data Commons Attribution License (ODC-By) v1.0, <https://opendatacommons.org/licenses/by/1-0/>. Atribusi: “Data kejadian: BNPB, Data dan Informasi Bencana Indonesia (DIBI); ekspor terfilter 2015–2025; ODC-By 1.0.”
- **Batas ADM2:** geoBoundaries Indonesia ADM2, boundary ID `IDN-ADM2-22746128`, tahun batas 2020; sumber BPS, World Food Programme, dan OCHA ROAP. Lisensi CC BY 3.0 IGO. Atribusi lengkap, versi, dan URL snapshot ada di [docs/SUMBER_DATA.md](docs/SUMBER_DATA.md).
- **Koordinat permukiman:** Open-Meteo/GeoNames dan, untuk dua titik yang ditinjau manual, OpenStreetMap Nominatim. Atribusi peta: © OpenStreetMap contributors, <https://www.openstreetmap.org/copyright>.
- **Topografi:** Copernicus DEM GLO-30, dengan syarat lisensi/atribusi Copernicus yang dicatat di [docs/SUMBER_DATA.md](docs/SUMBER_DATA.md).
- **Cuaca historis eksperimen:** Open-Meteo Historical Weather API, ERA5 reanalysis (33 titik Sumatera Utara, 2015–2025), CC BY 4.0 dan ketentuan API gratis nonkomersial; atribusi dan batas penggunaan ada di [docs/SUMBER_DATA.md](docs/SUMBER_DATA.md).

CSV mentah DIBI dan GeoTIFF mentah tidak disertakan dalam repository. Snapshot ERA5 hanya memuat subset hujan untuk 33 titik yang diperlukan. Cara memperoleh, memproses ulang, lisensi, kualitas, dan keterbatasan sumber dirinci di [docs/SUMBER_DATA.md](docs/SUMBER_DATA.md).

## Paket kerja

Status pekerjaan, daftar validasi, dan langkah lanjutan tercatat di [docs/LANJUTAN_DARI_CAPAIAN.md](docs/LANJUTAN_DARI_CAPAIAN.md) dan [STATUS_CAPAIAN_SIAGASUMUT.md](STATUS_CAPAIAN_SIAGASUMUT.md).
