# SiagaSumut

Peta informasi kesiapsiagaan banjir dan tanah longsor untuk 33 kabupaten/kota di Sumatera Utara. Saat data API lengkap tersedia, peta menampilkan indeks `formula-v1` dari prakiraan Open-Meteo dan profil wilayah. Indeks ini bukan probabilitas terkalibrasi atau peringatan resmi.

**Situs live: <https://siagasumut.vercel.app>** — frontend di-host di Vercel, backend FastAPI di-host di Railway pada <https://siagasumut-production.up.railway.app>. Chatbot Asisten dan notifikasi browser sudah terbukti bekerja dari alamat publik tersebut pada 27 Desember 2026.

## Prasyarat

- Git — untuk mengambil kode dari GitHub.
- Node.js 22.12+ (dengan npm) — untuk frontend React + Vite, sesuai `engines` di `package.json`.
- Python 3.11+ — untuk backend FastAPI.
- Akun Supabase (opsional untuk mode simulasi lokal; wajib untuk mode data live).
- Untuk notifikasi browser: HTTPS, service worker, pasangan kunci VAPID (lihat bagian Notifikasi).

## Struktur proyek

- src/ — frontend React + Vite (halaman, komponen, hooks, services, utils, data).
- backend/ — FastAPI (app/, pipeline/, supabase/migrations/, tests/).
- docs/ — dokumentasi API dan sumber data.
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

## Instalasi dan menjalankan lokal

SiagaSumut terdiri dari dua bagian yang berjalan bersamaan: **backend** (server data dan chatbot) dan **frontend** (tampilan web). Keduanya dijalankan di dua terminal terpisah, dan kedua terminal itu harus tetap terbuka selama situs dipakai. Ikuti langkah berikut berurutan; contoh perintah memakai PowerShell Windows.

### Langkah 1 — Ambil kode dari GitHub

Kegunaan: menyalin seluruh kode proyek ke komputer.

```powershell
git clone https://github.com/valdysimbolon-cmd/SiagaSumut.git
cd SiagaSumut
```

Tanda berhasil: folder `SiagaSumut` terbentuk dan terminal berada di dalamnya. Semua langkah berikutnya dijalankan dari folder ini, kecuali disebutkan lain.

### Langkah 2 — Siapkan dan jalankan backend (terminal pertama)

Kegunaan: menyiapkan server data; tanpa backend, peta hanya menampilkan data simulasi dan chatbot tidak bisa menjawab.

```powershell
cd backend
python -m venv .venv
.venv\Scripts\python.exe -m pip install -r requirements.txt
Copy-Item .env.example .env
```

Perintah `python -m venv .venv` hanya perlu sekali saat pertama kali; berikutnya langsung mulai dari `pip install`. Di Linux/macOS, python venv berada di `.venv/bin/python`. Tanda berhasil: pemasangan paket selesai tanpa pesan error merah.

Sesudah itu atur isi `backend/.env` sesuai tabel variabel di bawah, lalu jalankan backend:

```powershell
.venv\Scripts\python.exe -m uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

Tanda berhasil: muncul tulisan `Application startup complete`. Biarkan terminal pertama ini terbuka. Untuk memeriksa, buka `http://127.0.0.1:8000/health` di browser; jawaban sehat berbunyi `"status":"ok"` dan `"regionCount":33`.

### Variabel lingkungan backend (`backend/.env`)

| Variabel | Wajib? | Kegunaan |
|---|---|---|
| `CORS_ORIGINS` | Wajib | Alamat frontend yang boleh mengakses backend. Contoh lokal di `.env.example` sudah benar, tidak perlu diubah. |
| `SUPABASE_URL`, `SUPABASE_ANON_KEY` | Opsional | Membaca data live dari Supabase. Tanpa keduanya backend berjalan mode simulasi lokal: situs tetap terbuka, tetapi angka peta bukan prakiraan aktual. |
| `SUPABASE_SERVICE_ROLE_KEY` | Opsional | Menulis data ke Supabase: menerbitkan skor hasil pipeline dan menerima laporan warga. Hanya di backend, jangan pernah di frontend. |
| `LLM_PROVIDER`, `GEMINI_API_KEY` | Opsional | Menghidupkan chatbot Asisten. Contoh env berisi `LLM_PROVIDER=none` sehingga chatbot mati; ubah menjadi `LLM_PROVIDER=gemini` dan isi `GEMINI_API_KEY` dengan API key Gemini sendiri. |
| `LLM_MODEL` | Opsional | Model Gemini chatbot; contoh env sudah mengisi `gemini-3.5-flash-lite`, biarkan apa adanya. |
| `PUSH_NOTIFICATIONS_ENABLED`, `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` | Opsional | Notifikasi browser. Cara membuat pasangan kunci VAPID ada di bagian Notifikasi. |
| `NOTIFICATION_APP_URL` | Opsional | Alamat situs yang dibuka saat notifikasi diklik; contoh lokal sudah benar. |

Variabel lain di `.env.example` adalah pengaturan lanjutan (refresh terjadwal, batas panggilan LLM) dan aman dibiarkan bawaan untuk menjalankan lokal.

### Langkah 3 — Siapkan dan jalankan frontend (terminal kedua)

Kegunaan: menyiapkan tampilan web yang dibuka pengguna. Buka terminal baru, masuk folder `SiagaSumut`, lalu:

```powershell
Copy-Item .env.example .env
npm ci
npm run dev
```

`.env` frontend hanya memuat `VITE_API_BASE_URL`, alamat backend, bawaannya `http://127.0.0.1:8000` dan sudah cocok dengan langkah 2. Jangan masukkan secret apa pun ke variabel `VITE_*` karena nilainya ikut terkirim ke browser. Tanda berhasil: muncul tulisan `Local: http://127.0.0.1:5173/`. Biarkan terminal kedua ini juga terbuka.

### Langkah 4 — Buka situs

Buka `http://127.0.0.1:5173` di browser. Tanda berhasil: peta Sumatera Utara tampil dengan 33 kabupaten/kota. Label status data menunjukkan sumbernya: **Live** bila Supabase terkonfigurasi dan data segar, **Simulasi** atau **Data tersimpan** bila berjalan tanpa Supabase. Untuk berhenti, tekan `Ctrl+C` di kedua terminal.

### Langkah 5 — Menjalankan tes (opsional)

Kegunaan: membuktikan kode tidak rusak. Tes frontend dijalankan dari folder `SiagaSumut`:

```powershell
npm test
npm run lint
npm run build
```

Tes backend juga dijalankan dari folder `SiagaSumut` (bukan dari folder `backend`), memakai `unittest` bawaan Python tanpa paket tes tambahan:

```powershell
$env:PYTHONPATH = "$((Get-Location).Path);$((Resolve-Path .\backend).Path)"
& .\backend\.venv\Scripts\python.exe -m unittest discover -s .\backend\tests -v
```

Tanda berhasil: tes frontend semua lulus dan tes backend berakhir `OK`.

### Database Supabase (opsional, untuk data live)

Mode simulasi lokal tidak membutuhkan database. Untuk data live, buat proyek Supabase lalu jalankan berkas di `backend/supabase/migrations/` lewat SQL Editor **berurutan sesuai nama berkas**:

1. `20261219000000_create_siagasumut_schema.sql` — skema awal wilayah dan prakiraan risiko.
2. `20261220000000_add_weather_source_to_risk_forecasts.sql` — sumber cuaca pada prakiraan.
3. `20261221000000_add_notification_subscriptions.sql` — langganan notifikasi awal.
4. `20261222000000_add_citizen_reports.sql` — tabel dan bucket foto laporan warga.
5. `20261223000000_disable_direct_public_report_access.sql` — mencabut baca langsung laporan oleh `anon`/`authenticated`.
6. `20261224000000_add_citizen_report_area_details.sql` — kecamatan/desa dan penanda akurasi lokasi laporan.
7. `20261225000000_add_browser_push_subscriptions.sql` — subscription notifikasi browser (Web Push).
8. `20261226000000_add_forecast_refresh_runs.sql` — catatan run refresh terjadwal.

Sesudah migration pertama, isi data awal 33 wilayah dengan menjalankan isi berkas `backend/supabase/seed.sql` di SQL Editor. Berkas seed itu sudah tersedia di repository dan tinggal dijalankan, tidak perlu dibangkitkan ulang. Terakhir isi `SUPABASE_URL`, `SUPABASE_ANON_KEY`, dan `SUPABASE_SERVICE_ROLE_KEY` di `backend/.env`, lalu restart backend.

Rincian backend, pipeline penghitung skor, dan kontrak endpoint ada di [backend/README.md](backend/README.md) dan [docs/API.md](docs/API.md).

## Lapisan peta

Peta menyediakan filter **Indeks Bahaya**, **Laporan Warga**, **Kamera**, dan **Evakuasi** yang dapat dinyalakan sendiri-sendiri maupun bersamaan. Indeks bahaya tetap merupakan indeks kewaspadaan, bukan probabilitas atau peringatan resmi. Laporan baru langsung muncul sebagai pin selama termasuk dalam jendela publik 7 hari; koordinat pin publik dibulatkan dua desimal (perkiraan sekitar 1 km), diberi label belum terverifikasi resmi, dan tidak mengubah skor risiko.

Filter **Kamera** menampilkan 303 titik kamera publik Sumatera Utara: Kota Medan 201 (200 ATCS Indonesia + 1 MedanHub), Kota Pematangsiantar 50, Kab. Asahan 23, Kab. Karo 19, Kota Sibolga 8, dan Kab. Langkat 2. Marker CCTV dikelompokkan saat peta jauh dan dapat dibuka untuk melihat nama, keterangan lokasi, wilayah, sumber, status terakhir, catatan koordinat, dan tautan **Lihat Siaran Langsung** yang membuka halaman sumber di tab baru; video sumber tidak ditanamkan. Daftar diambil 25 Desember 2026 dari halaman Sumatera Utara ATCS Indonesia yang memuat 305 kamera (Medan 200, Pematangsiantar 50, Asahan 23, Karo 22, Sibolga 8, Langkat 2); tiga kamera gedung/kompleks DPRD Karo dikecualikan karena kamera kantor, bukan pantauan jalan/sungai. Koordinat tiap titik berasal dari metadata GeoCoordinates halaman kamera individual sumber. Status mengikuti halaman sumber saat pengambilan: 292 live dan 10 offline dari titik ATCS yang dipetakan, ditambah tiga kamera awal berstatus online. Kamera dalam gedung pengadilan tidak dimasukkan. Wilayah lain di Sumatera Utara belum mempunyai kamera jalan/sungai publik pada sumber ini. Pengguna mengonfirmasi tayangan Sungai Deli Suprapto bergerak di Chrome biasa pada malam 24 Desember 2026; tayangan titik lain tidak diklaim telah diputar manual satu per satu. Kamera yang tercantum hanya menunjukkan titik kamera, bukan kondisi seluruh wilayah. Lihat [registri kamera](src/data/publicCameraRegistry.js), [data titik kamera](src/data/publicCameras.json), dan [dokumentasi sumber](docs/SUMBER_DATA.md).

Filter **Evakuasi** menampilkan 4 titik pengungsian yang tercatat pada publikasi resmi pemerintah saat bencana banjir-longsor akhir November–Desember 2025: GOR Pandan (Kab. Tapanuli Tengah), MAN 1 Langkat (Kab. Langkat), serta Gedung Nasional dan SMP Negeri 5 Sibolga (Kota Sibolga), masing-masing dengan sumber resmi dan tanggal verifikasi 25 Desember 2026. Pencarian di BPBD Sumut, BNPB/InaRISK, data.go.id/PASADA, Pemprov Sumut, Pemko Medan, dan Pemko Sibolga tidak menemukan registri terbuka titik evakuasi seluruh Sumatera Utara, jadi 30 kabupaten/kota lain berlabel belum tersedia dengan arahan mengikuti BPBD/perangkat desa setempat. Titik ini bukan daftar tempat evakuasi permanen dan status kesiapan saat ini tidak diklaim.

## Laporan Warga

Halaman `/laporan` langsung menampilkan daftar laporan terbaru; formulir hanya dibuka setelah tombol **Kirim laporan** ditekan. Form tampil sebagai modal di desktop dan lembar penuh yang dapat digulir di HP, bisa ditutup tanpa menghapus daftar, dan setelah berhasil mengirim laporan baru langsung muncul di urutan teratas serta sebagai pin pada lapisan Laporan Warga. Tidak ada login, token, admin, atau persetujuan untuk membaca dan mengirim laporan. Laporan berasal dari warga, belum terverifikasi resmi, dan bukan peringatan BMKG/BNPB/BPBD.

Form memiliki dua opsi lokasi: **Gunakan lokasi saya** (izin perangkat baru diminta setelah dipilih; koordinat dicocokkan ke wilayah yang tersedia) dan **Pilih sendiri** (kabupaten/kota, kecamatan, lalu desa/kelurahan yang saling menyaring). Data pilihan memakai batas wilayah lokal untuk 33 kabupaten/kota, 455 kecamatan, dan 6.108 desa/kelurahan. Jika data desa tidak tersedia untuk kecamatan tertentu, laporan tetap dapat dikirim dengan kabupaten/kota dan kecamatan. Alamat atau patokan tambahan bersifat opsional. Koordinat yang tersedia tetap disimpan; titik dari pilihan wilayah diberi label perkiraan, sedangkan pin/lokasi perangkat memiliki koordinat titik.

Sesudah laporan warga asli, daftar dan pin peta menampilkan enam **contoh** berlabel CONTOH dari kejadian banjir/longsor Sumatera Utara November 2025 (foto arsip BNPB) supaya pengunjung paham bentuk laporan yang baik; contoh bukan laporan warga nyata, tidak dihitung laporan aktif, dan tidak masuk API/chatbot. Data uji lama berketerangan satu huruf berulang atau tempelan kode disaring backend dan dapat dibersihkan permanen dengan `backend/supabase/cleanup_test_reports.sql` di Supabase SQL Editor.

Daftar publik/API hanya memuat laporan yang dibuat dalam 7 hari terakhir. Batasnya inklusif: laporan tepat berumur 7 hari masih tampil; laporan yang lebih tua tetap tersimpan di database tetapi tidak dikembalikan `GET /reports`. Daftar diurutkan dari waktu pembuatan terbaru. Foto JPEG/PNG maksimal 5 MiB dibersihkan dari metadata dan ditampilkan melalui tautan sementara privat. Batas kirim adalah lima laporan per alamat IP per jam per proses backend.

Untuk Supabase, terapkan migration laporan secara berurutan: `20261222000000_add_citizen_reports.sql`, `20261223000000_disable_direct_public_report_access.sql`, lalu `20261224000000_add_citizen_report_area_details.sql`. Migration akses mencabut baca langsung `anon`/`authenticated`; migration terakhir menambah nama/kode kecamatan/desa dan penanda akurasi lokasi. Endpoint FastAPI tetap menyajikan daftar publik yang dibatasi tujuh hari. Ketiga migration sudah diterapkan ke proyek Supabase tim dan unggahan laporan berfoto sudah terbukti bekerja dari pengujian lokal tim pada 25 Desember 2026.

## Refresh data terjadwal

Data skor diperbarui sendiri setiap **3 jam** (aturan segar data 12 jam, jadi ada empat kesempatan sebelum data berlabel lama). Satu refresh utuh mengambil cuaca Open-Meteo terbaru, menghitung ulang 33 kabupaten/kota, menulis cache, mempublikasikan ke Supabase bila terkonfigurasi, memperbarui waktu pembaruan, lalu mengirim notifikasi browser untuk wilayah yang levelnya naik. Refresh idempoten dan aman diulang; run yang gagal tidak menimpa data baik, statusnya jujur Fallback/Error, dan jadwal berikutnya tetap hidup. Wilayah yang datanya rusak menghasilkan status Parsial tanpa menghapus wilayah lain dari cache.

Setiap run dicatat persisten (waktu mulai/selesai, pemicu, sumber, wilayah berhasil dari 33, status data, publikasi, notifikasi, error) di `backend/data/cache/refresh-runs.jsonl` dan, saat publikasi Supabase aktif, di tabel `forecast_refresh_runs` (migration `20261226000000_add_forecast_refresh_runs.sql`). Rahasia tidak pernah dicatat.

Di produksi ada dua mekanisme yang berjalan bersamaan, masing-masing setiap 3 jam: scheduler di backend Railway (`REFRESH_SCHEDULER_ENABLED=true`, `REFRESH_INTERVAL_HOURS=3`) dan GitHub Actions cron `.github/workflows/refresh-forecasts.yml` (`0 */3 * * *`), yang tetap hidup walau backend tidur. Karena refresh idempoten dan aman diulang, kedua jalur boleh berjalan bersamaan; run yang berdekatan tidak merusak data. Alternatif lain adalah cron eksternal yang memanggil `POST /internal/refresh` dengan header `X-Refresh-Key` dari `REFRESH_INTERNAL_KEY`.

**Pengaktifan sesudah deploy (persis):**

1. Terapkan migration `backend/supabase/migrations/20261226000000_add_forecast_refresh_runs.sql` di Supabase SQL Editor (dan migration browser push bila notifikasi diaktifkan).
2. Di GitHub repo → Settings → Secrets and variables → Actions, isi `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`. Untuk notifikasi kenaikan level sekalian isi `PUSH_NOTIFICATIONS_ENABLED=true`, `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`, `NOTIFICATION_APP_URL` (origin HTTPS situs).
3. Pastikan workflow ada di branch `main`, lalu jalankan sekali manual lewat Actions → Refresh SiagaSumut forecasts → Run workflow dan periksa artifact `refresh-run-record` serta baris terbaru `forecast_refresh_runs`.
4. Alternatif endpoint: set `REFRESH_INTERNAL_KEY` (>=32 karakter) di env backend publik, lalu jadwalkan cron eksternal tiap 3 jam memanggil `POST https://<backend>/internal/refresh` dengan header `X-Refresh-Key`. Catatan run dibaca dari `GET /internal/refresh/runs` dengan kunci yang sama.

Jadwal publik sudah aktif: scheduler backend Railway berjalan setiap 3 jam dan GitHub Actions cron berjalan setiap 3 jam sebagai jalur kedua. Pembuktian lokal dua run berurutan sudah dilakukan pada 25 Desember 2026.

## Deploy (frontend Vercel, backend Railway)

**Status per 27 Desember 2026: situs sudah live di <https://siagasumut.vercel.app>.** Frontend React + Vite di-host di Vercel; backend FastAPI di-host terpisah di Railway pada <https://siagasumut-production.up.railway.app>. Chatbot Asisten dan notifikasi browser sudah terbukti bekerja dari alamat publik pada 27 Desember 2026. Jangan arahkan `VITE_API_BASE_URL` ke Supabase atau `localhost`. Build produksi Vercel akan gagal jika variabel API kosong, bukan HTTPS, atau mengarah ke localhost.

Persiapan Vercel:

- Repository GitHub: `valdysimbolon-cmd/SiagaSumut`, production branch: `main`.
- Root directory: `.`; framework: Vite; install command: `npm ci`; build command: `npm run build`; output directory: `dist`.
- [vercel.json](vercel.json) mengarahkan semua path aplikasi ke SPA entry point agar rute React dapat dimuat ulang.
- Production preview lokal mengembalikan HTTP 200 untuk `/`, `/panduan`, `/metode`, dan `/asisten`.
- Tambahkan `VITE_API_BASE_URL` pada Vercel Project Settings → Environment Variables untuk Production (dan Preview jika preview deployments dipakai). Nilainya adalah origin HTTPS backend FastAPI di Railway, `https://siagasumut-production.up.railway.app`, tanpa path.

Backend harus lebih dahulu tersedia di host publik dan lulus `GET /health` serta `GET /risks?date=YYYY-MM-DD`. Konfigurasikan `CORS_ORIGINS` pada backend hanya dengan origin Vercel/custom domain yang digunakan, tanpa wildcard. Simpan `SUPABASE_SERVICE_ROLE_KEY` dan token server lain hanya pada backend; jangan masukkan secret ke `VITE_*` atau Vercel frontend.

Langkah manual deploy:

1. Deploy backend FastAPI ke Railway (root directory `backend`, build `pip install -r requirements.txt`, start `uvicorn app.main:app --host 0.0.0.0 --port $PORT`, health check `/health`); set env produksi di lingkungan server: `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `CORS_ORIGINS` (origin situs live, `https://siagasumut.vercel.app`), `LLM_PROVIDER=gemini`, `GEMINI_API_KEY`, `LLM_MODEL=gemini-3.5-flash-lite`, `PUSH_NOTIFICATIONS_ENABLED=true`, `PUSH_SUBSCRIPTION_STORE=supabase`, pasangan VAPID, `NOTIFICATION_APP_URL` (origin HTTPS situs live), serta `REFRESH_SCHEDULER_ENABLED=true` dan `REFRESH_INTERVAL_HOURS=3` untuk scheduler refresh backend. Jangan menyalin `backend/.env.example` apa adanya karena itu contoh lokal (`LLM_PROVIDER=none` dan push mati), dan jangan memasang `PUSH_TEST_SECRET` di server publik.
2. Di Vercel Dashboard pilih **Add New → Project**, import `valdysimbolon-cmd/SiagaSumut`, pilih branch `main`, dan pastikan pengaturan build/output di atas.
3. Isi `VITE_API_BASE_URL` dengan `https://siagasumut-production.up.railway.app`, lalu deploy Production dari `main`.
4. Buka URL Vercel, periksa `/`, `/panduan`, `/metode`, dan `/asisten` langsung serta setelah refresh. Pastikan `/health` backend sehat, status data di peta sesuai respons API, pencarian/detail berfungsi, dan browser console tidak memiliki error yang menghalangi.
5. URL live hasil deploy: frontend <https://siagasumut.vercel.app>, backend <https://siagasumut-production.up.railway.app>.

## Notifikasi

Kanal peringatan otomatis adalah **notifikasi browser (Web Push)**, bukan Telegram atau WhatsApp. Pengguna mengaktifkannya sekali dari panel wilayah, memilih satu atau lebih kabupaten/kota, lalu dapat menerima push saat tab situs tertutup. Pengiriman mensyaratkan izin browser, service worker, backend HTTPS, pasangan kunci VAPID, dan migration Supabase; `localhost` diizinkan untuk uji lokal. Di iPhone/iPad, tambahkan situs ke Layar Utama dan buka dari ikon tersebut (iOS/iPadOS 16.4 atau lebih baru).

Notifikasi nyata sudah terbukti di lokal pada 25 Desember 2026: notifikasi Windows muncul dari uji terkunci loopback dan kliknya membuka situs pada wilayah yang benar. Notifikasi browser juga sudah terbukti bekerja dari alamat publik <https://siagasumut.vercel.app> pada 27 Desember 2026, bersama chatbot Asisten. Untuk membuat pasangan kunci VAPID sendiri, jalankan perintah berikut di terminal mana pun yang sudah terpasang Node.js:

```powershell
npx web-push generate-vapid-keys --json
```

Perintah itu mencetak `publicKey` dan `privateKey`. Isi `VAPID_PUBLIC_KEY` dengan `publicKey`, `VAPID_PRIVATE_KEY` dengan `privateKey`, `VAPID_SUBJECT` dengan alamat kontak berbentuk `mailto:email@contoh.id`, lalu set `PUSH_NOTIFICATIONS_ENABLED=true` di `backend/.env` dan restart backend. Kunci privat hanya disimpan di backend, jangan dimasukkan ke frontend atau repository. Petunjuk, endpoint, migration, dan variabel lingkungan selengkapnya ada di [docs/API.md](docs/API.md).

## Data dan atribusi

- **Riwayat kejadian:** Badan Nasional Penanggulangan Bencana (BNPB), Data dan Informasi Bencana Indonesia (DIBI), <https://dibi.bnpb.go.id/>. Ekspor terfilter Provinsi Sumatera Utara, Banjir dan Tanah Longsor, tahun 2015–2025; diunduh/diterima 19 Desember 2026 (tanggal berdasarkan timestamp file lokal). Lisensi ekspor: Open Data Commons Attribution License (ODC-By) v1.0, <https://opendatacommons.org/licenses/by/1-0/>. Atribusi: “Data kejadian: BNPB, Data dan Informasi Bencana Indonesia (DIBI); ekspor terfilter 2015–2025; ODC-By 1.0.”
- **Batas ADM2:** geoBoundaries Indonesia ADM2, boundary ID `IDN-ADM2-22746128`, tahun batas 2020; sumber BPS, World Food Programme, dan OCHA ROAP. Lisensi CC BY 3.0 IGO. Atribusi lengkap, versi, dan URL snapshot ada di [docs/SUMBER_DATA.md](docs/SUMBER_DATA.md).
- **Koordinat permukiman:** Open-Meteo/GeoNames dan, untuk dua titik yang ditinjau manual, OpenStreetMap Nominatim. Atribusi peta: © OpenStreetMap contributors, <https://www.openstreetmap.org/copyright>.
- **Topografi:** Copernicus DEM GLO-30, dengan syarat lisensi/atribusi Copernicus yang dicatat di [docs/SUMBER_DATA.md](docs/SUMBER_DATA.md).
- **Basemap peta:** Esri World Street Map, ubin dari `server.arcgisonline.com`. Atribusi pada peta: “Tiles © Esri — Sources: Esri, TomTom, Garmin, FAO, NOAA, USGS, and the GIS User Community”.
- **Batas kecamatan dan desa/kelurahan:** Badan Informasi Geospasial (BIG), `BATAS_DESAKEL_AR`, Edisi Juni 2026 (pemutakhiran edisi Desember 2025), katalog data.go.id dan BIG RBI MapServer. Atribusi: “Badan Informasi Geospasial (BIG), BATAS_DESAKEL_AR, Edisi Juni 2026; batas kecamatan merupakan data turunan yang diagregasi berdasarkan KDCPUM.” Batas visual bukan penetapan hukum; rincian dan catatan kualitas ada di [docs/SUMBER_DATA.md](docs/SUMBER_DATA.md).
- **Cuaca historis eksperimen:** Open-Meteo Historical Weather API, ERA5 reanalysis (33 titik Sumatera Utara, 2015–2025), CC BY 4.0 dan ketentuan API gratis nonkomersial; atribusi dan batas penggunaan ada di [docs/SUMBER_DATA.md](docs/SUMBER_DATA.md).

CSV mentah DIBI dan GeoTIFF mentah tidak disertakan dalam repository. Snapshot ERA5 hanya memuat subset hujan untuk 33 titik yang diperlukan. Cara memperoleh, memproses ulang, lisensi, kualitas, dan keterbatasan sumber dirinci di [docs/SUMBER_DATA.md](docs/SUMBER_DATA.md).

