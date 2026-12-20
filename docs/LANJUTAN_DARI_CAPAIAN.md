# Lanjutan Pengembangan SiagaSumut

> Dokumen ini adalah panduan kerja untuk melanjutkan SiagaSumut dari capaian per **19 Desember 2026** menuju target pada `Konsep_SiagaSumut.txt`.
>
> **Batas pengumpulan:** 28 Desember 2026
> **Capaian awal per 19 Desember 2026:** sekitar **46% terhadap MVP konsep**; paket kerja 0–3 dan eksperimen awal Paket 4 dilanjutkan setelah snapshot ini.
> **Sikap pengerjaan:** optimis mengikuti konsep. Fitur inti dan dua lapisan AI dikejar penuh, sedangkan fitur tambahan dikerjakan setelah checkpoint fitur inti tercapai.
>
> Dokumen pendamping:
> - `Konsep_SiagaSumut.txt` — target produk.
> - `STATUS_CAPAIAN_SIAGASUMUT.md` — bukti capaian dan gap per 19 Desember 2026.
> - `docs/RENCANA_PENGEMBANGAN.md` — referensi web serupa dan rencana umum.

---

## 1. Titik berangkat: jangan mengulang yang sudah jadi

### Capaian yang sudah nyata

| Kelompok target konsep | Capaian | Bukti |
|---|---:|---|
| Peta interaktif 33 kabupaten/kota | 75% | GeoJSON 33 wilayah, choropleth, pencarian, klik, tooltip, filter banjir/longsor, tab hari, legenda, panel detail |
| Prakiraan Hari Ini/Besok/Lusa | 30% | Tab dan perubahan nilai sudah ada, tetapi masih delta tetap dari data mock |
| Machine Learning | Eksperimen awal | Dataset tahunan DIBI, evaluasi temporal dan pembanding tersedia; belum layak untuk skor operasional |
| Penjelasan risiko | 45% | Panel “Kenapa risikonya segini?” dan saran tindakan sudah ada, tetapi berbasis template dan skor contoh |
| Panduan mitigasi | 100% | Banjir/longsor, sebelum/saat/sesudah, nomor darurat |
| Metode, dokumentasi, kesiapan rilis | 25% | Halaman metode, simulator, disclaimer; README/proposal/deploy belum selesai |
| **Total** | **±46%** | Rata-rata sederhana enam kelompok target |

### Fondasi teknis yang dipertahankan

- React + Vite.
- React Router.
- Tailwind CSS.
- Leaflet + React-Leaflet.
- Recharts.
- Lucide React.
- GeoJSON 33 wilayah dengan kode BPS `CC_2`.
- Struktur halaman Peta, Panduan, dan Metode.
- Panel detail responsif.
- Simulator rumus berbobot di halaman Metode.

### Gap terbesar yang harus ditutup

1. Model harian memungkinkan secara teknis, tetapi label DIBI harian hanya menyatakan kejadian tercatat/tidak tercatat; tanpa pasangan cuaca historis dan label kejadian yang tervalidasi, belum layak menjadi skor live.
2. Skor formula aktif, tetapi belum dikalibrasi sebagai probabilitas atau divalidasi terhadap hidrologi/kejadian historis.
3. Integrasi provider LLM sudah tersedia secara opsional di pipeline; tanpa key, penjelasan tetap memakai template berbasis faktor.
4. Deployment publik, proposal final, dan video demo masih memerlukan akses/pekerjaan lanjutan.

### Aturan kejujuran selama pengembangan

- Selama data masih mock, label **Mode Simulasi** harus terlihat jelas.
- Halaman Metode tidak boleh menyebut ML/LLM seolah-olah sudah aktif sebelum benar-benar terhubung.
- Skor disebut **estimasi tingkat risiko**, bukan prediksi pasti.
- SiagaSumut bukan pengganti peringatan resmi BMKG/BPBD.
- Setiap angka yang tampil harus dapat ditelusuri ke sumber, rumus, atau model.

---

## 2. Target akhir sesuai konsep

### Fitur inti wajib

1. Peta risiko interaktif 33 kabupaten/kota Sumatera Utara.
2. Prakiraan Hari Ini, Besok, dan Lusa mengikuti prakiraan curah hujan.
3. Skor 0–100 dengan level hijau, kuning, oranye, merah.
4. Penjelasan “Kenapa risikonya tinggi?” untuk setiap wilayah.
5. Panduan mitigasi sebelum, saat, dan sesudah banjir/longsor.
6. Halaman Tentang Metode: sumber data, cara hitung, hasil evaluasi, dan keterbatasan.

### Dua lapisan AI utama

1. **Machine Learning** mengestimasi risiko banjir dan longsor dari hujan, topografi, lokasi, dan riwayat bencana.
2. **LLM** mengubah hasil model dan faktor-faktornya menjadi penjelasan awam serta saran tindakan, dengan template sebagai fallback.

### Fitur tambahan sesuai urutan konsep

Dikerjakan hanya setelah fitur inti stabil:

1. Laporan warga dengan lokasi, jenis kejadian, keterangan, foto, dan verifikasi admin.
2. Notifikasi Telegram saat risiko naik di wilayah pilihan.
3. Chatbot asisten kebencanaan dengan RAG sederhana.
4. Riwayat kejadian per wilayah.
5. Klasifikasi foto laporan.

Urutan praktis boleh menukar riwayat kejadian ke lebih awal karena datanya juga dibutuhkan ML. Klasifikasi foto tetap terakhir.

### Subtema

Ikuti konsep: **Lingkungan dan Keberlanjutan**, dengan irisan manfaat pelayanan publik. Karena guidebook meminta satu subtema, proposal dan presentasi harus konsisten memakai subtema tersebut.

---

## 3. Arsitektur yang akan dibangun

```text
Open-Meteo ───────┐
BNPB/DIBI ────────┤
Copernicus GLO-30 ┼─> Backend FastAPI + Pipeline Python
Batas wilayah ────┘        │
                           ├─ ambil dan validasi data
                           ├─ hitung skor rumus berbobot
                           ├─ inference model ML
                           ├─ buat penjelasan template/LLM
                           └─ simpan hasil dan metadata
                                      │
                                      v
                                  Supabase
                                      │
                                      v
                              API risiko publik
                                      │
                                      v
                       React + Vite + Leaflet
                                      │
                    ┌─────────────────┴─────────────────┐
                    v                                   v
              Live demo publik                 Telegram Bot opsional
```

### Keputusan implementasi

- **Backend:** FastAPI, karena pipeline data dan ML memakai Python.
- **Database:** Supabase/PostgreSQL.
- **Frontend:** React + Vite yang sudah ada; jangan migrasi ke Next.js di tengah jalan.
- **ML:** Python, pandas, scikit-learn.
- **LLM:** Gemini atau Groq free tier, dipilih setelah uji kuota dan latensi.
- **Peta:** Leaflet + OpenStreetMap.
- **Deploy frontend:** Vercel atau Netlify.
- **Deploy backend:** Render, Hugging Face Spaces, atau Railway free tier yang paling stabil saat diuji.
- **Fallback demo:** hasil risiko terakhir disimpan sebagai JSON dan video demo disiapkan.

Backend tidak boleh menjadi titik gagal tunggal. Jika backend tidur atau API eksternal gagal, frontend menampilkan hasil terakhir dari Supabase/JSON beserta waktu pembaruannya.

### Struktur repo target

```text
SiagaSumut/
├─ README.md
├─ docs/
│  ├─ LANJUTAN_DARI_CAPAIAN.md
│  ├─ RENCANA_PENGEMBANGAN.md
│  ├─ SUMBER_DATA.md
│  └─ API.md
├─ public/
│  └─ data/
│     └─ sumut-kabkota.geojson
├─ src/
│  ├─ components/
│  ├─ data/
│  │  ├─ regions.js
│  │  └─ fallbackRiskData.js
│  ├─ pages/
│  ├─ services/
│  │  ├─ riskApi.js
│  │  └─ supabaseClient.js
│  └─ utils/
│     ├─ riskHelpers.js
│     └─ riskScoring.js
├─ backend/
│  ├─ README.md
│  ├─ requirements.txt
│  ├─ app/
│  │  ├─ main.py
│  │  ├─ config.py
│  │  ├─ models.py
│  │  ├─ services/
│  │  │  ├─ weather.py
│  │  │  ├─ scoring.py
│  │  │  ├─ explanation.py
│  │  │  └─ repository.py
│  │  └─ routers/
│  │     ├─ regions.py
│  │     ├─ risks.py
│  │     └─ health.py
│  ├─ pipeline/
│  │  ├─ fetch_weather.py
│  │  ├─ build_region_profiles.py
│  │  ├─ import_history.py
│  │  └─ publish_forecasts.py
│  └─ ml/
│     ├─ build_dataset.py
│     ├─ train_models.py
│     ├─ evaluate_models.py
│     └─ artifacts/
└─ supabase/
   └─ schema.sql
```

Artefak model besar dan dataset mentah besar tidak wajib masuk Git. Yang wajib masuk adalah kode untuk membangun ulang, metadata hasil, dan instruksi memperoleh data.

---

## 4. Paket kerja 0 — Bereskan fondasi frontend

**Tujuan:** prototipe yang sudah ada bersih, jujur, dan dapat dideploy sebelum data live masuk.

### Tugas

- [x] Perbaiki dua error `no-useless-assignment` di `mockRiskData.js` dan `MethodPage.jsx`.
- [x] Jalankan `npm run lint` sampai bersih.
- [x] Jalankan `npm run build` sampai berhasil.
- [x] Peta awal memakai `fitBounds` ke Sumatera Utara.
- [x] Tambahkan `minZoom`, `maxBounds`, kontrol zoom, dan tombol reset tampilan.
- [x] Label **Mode Simulasi** terlihat di peta dan panel detail.
- [x] Ubah klaim halaman Metode menjadi status yang benar: aktif, simulasi, atau rencana.
- [x] Ganti judul browser menjadi `SiagaSumut — Peta Risiko Banjir & Longsor Sumatera Utara`.
- [x] Ubah bahasa HTML menjadi `id`.
- [x] Ganti nama package dari `frontend` menjadi `siagasumut`.
- [x] Tambahkan `.env*` ke `.gitignore`, kecuali `.env.example`.
- [x] Hapus aset template Vite yang tidak dipakai (`react.svg` dan `vite.svg`).
- [x] Tambahkan konfigurasi fallback SPA Vercel.
- [ ] Deploy preview publik; route `/panduan` dan `/metode` telah diuji pada production preview lokal, tetapi akun/domain deployment tidak tersedia di workspace.
- [x] Uji responsivitas dan keberadaan kontrol pada HP, tablet, laptop, dan monitor lebar; tidak ditemukan horizontal overflow.
- [x] Selaraskan metadata engine Node dan `.nvmrc` dengan dependency Supabase (Node `>=22.12.0`); lingkungan pemeriksaan saat ini masih Node 20.

**Status paket:** seluruh perubahan lokal Paket Kerja 0 sudah diterapkan dan diverifikasi. Satu hal yang belum dapat diselesaikan adalah deployment preview publik: workspace tidak memiliki akses akun/proyek Vercel atau domain. Production preview lokal dan navigasi langsung ke `/panduan` serta `/metode` sudah diuji.

### Selesai bila

- Link preview dapat dibuka tanpa login.
- Peta langsung fokus ke Sumatera Utara.
- Tidak ada klaim data live/ML yang belum benar.
- Lint dan build bersih.

---

## 5. Paket kerja 1 — Kunci data wilayah dan sumber eksternal

**Tujuan:** semua sumber data yang disebut konsep terbukti dapat diakses dan dipetakan ke 33 kode BPS.

**Status: SELESAI untuk keluaran data dan provenance Paket Kerja 1.** Kalibrasi indeks DEM-only dan integrasi skor aplikasi adalah pekerjaan paket berikutnya, bukan syarat penutupan paket ini. Mode Simulasi tetap wajib terlihat sampai integrasi dan validasi operasional selesai.

### 5.1 Profil 33 wilayah

Buat satu sumber kebenaran profil wilayah:

```json
{
  "code": "1275",
  "name": "Kota Medan",
  "type": "Kota",
  "latitude": 3.5952,
  "longitude": 98.6722,
  "coordinates": { "latitude": 3.5952, "longitude": 98.6722 },
  "dibiHistory": { "flood": {}, "landslide": {} },
  "dem": { "elevationMedianM": 22.19, "slopeMedianDeg": 1.15 },
  "floodSusceptibility": 35.269,
  "landslideSusceptibility": 0.0062
}
```

Tugas:

- [x] Isi 33 kode BPS, nama, dan tipe wilayah.
- [x] Tentukan koordinat representatif: 29 titik GeoNames/Open-Meteo, 2 titik pusat permukiman hasil tinjauan OSM Nominatim, dan 2 titik interior yang dipertahankan setelah review manual.
- [x] Tinjau manual koordinat wilayah kepulauan dan kabupaten luas. Perbarui `1202` ke Panyabungan dan `1225` ke Lahomi; seluruh 33 titik berada di poligon dan sampel GLO-30 menunjukkan daratan. Bukti/reason perubahan ada di `docs/SUMBER_DATA.md`.
- [x] Cocokkan kode profil dengan seluruh `CC_2` GeoJSON.
- [x] Buat validasi otomatis: tepat 33 wilayah, tidak ada kode ganda, tidak ada kode hilang, serta koordinat di dalam geometri.
- [x] Bangun profil gabungan 33 wilayah berisi kode BPS, nama/tipe, koordinat, riwayat DIBI, statistik DEM GLO-30, dan indeks susceptibility di `backend/data/processed/region-profiles-2015-2025-glo30.json`.

### 5.2 Open-Meteo

- [x] Uji endpoint prakiraan untuk satu koordinat.
- [x] Uji permintaan banyak koordinat untuk 33 wilayah dalam satu request.
- [x] Ambil presipitasi harian untuk cakupan Hari Ini, Besok, dan Lusa.
- [x] Ambil data hari sebelumnya untuk akumulasi 3 dan 7 hari (tersedia dalam fixture untuk pipeline berikutnya).
- [x] Ambil probabilitas hujan harian.
- [x] Tetapkan zona waktu `Asia/Jakarta`.
- [x] Simpan respons contoh untuk pengujian tanpa jaringan di `tests/fixtures/open-meteo-forecast-sample.json`.
- [x] Dokumentasikan variabel, satuan, lisensi/ketentuan, atribusi, dan keterbatasan di `docs/SUMBER_DATA.md`.

Catatan: Open-Meteo telah diuji dan fixture tersedia, tetapi aplikasi belum meminta data tersebut atau menggunakannya untuk menentukan skor/warna peta.

### 5.3 BNPB/DIBI

- [x] Gunakan ekspor lokal `backend/data/raw/dibi_banjir_sumut_2015_2025.csv` dan `backend/data/raw/dibi_tanah_longsor_sumut_2015_2025.csv` (2015–2025).
- [x] Periksa kolom tanggal, kabupaten/kota, jenis bencana, jumlah kejadian, dan dampak; 785 baris banjir dan 118 baris longsor lolos validasi kolom dan tipe.
- [x] Petakan wilayah ke kode BPS berdasarkan nama; jangan menganggap `Kode Kabupaten` DIBI sebagai kode BPS (mis. `12.01` Tapanuli Tengah -> `1204`).
- [x] Hitung jumlah record, nilai `Jumlah Kejadian`, dan dampak per kode BPS/per tahun di `backend/data/processed/dibi-region-history-2015-2025.json`.
- [x] Nilai kecukupan untuk label ML harian: ekspor kejadian saja belum menyediakan contoh negatif harian maupun pasangan fitur cuaca historis.
- [x] Simpan catatan kualitas: seluruh ID unik, 18/2 nilai `Jumlah Kejadian` pecahan `0.5`, delapan wilayah tidak memiliki catatan longsor pada ekspor, dan kelengkapan/revisi data belum terverifikasi.
- [x] Catat lisensi ekspor ODC-By 1.0, URL sumber/lisensi, tanggal unduh berdasarkan timestamp file, filter, rentang, dan atribusi BNPB/DIBI di `README.md` dan `docs/SUMBER_DATA.md`.

Regenerasi agregat setelah file sumber diperbarui:

```powershell
npm run data:dibi
npm run test:dibi
```

Bangun dan validasi profil gabungan setelah DIBI/DEM/profil koordinat diperbarui:

```powershell
npm run data:region-profile
npm run test:region-profile
```

### 5.4 DEM dan kerentanan wilayah

- [x] Gunakan Copernicus DEM GLO-30 Public (1 arc-second, sekitar 30 m); GLO-90 titik tetap menjadi sampel terpisah, bukan pengganti raster.
- [x] Tentukan proxy banjir DEM-only: persentase pixel elevasi `<=10 m`; kedekatan sungai dan tata guna lahan belum tersedia.
- [x] Tentukan proxy longsor dari kelas slope `>15°` dan `>25°`.
- [x] Tentukan tile secara otomatis dari bounding box GeoJSON dan irisan aktual poligon: 24 kandidat bbox, 18 tile beririsan.
- [x] Unduh 18 tile publik yang diperlukan (459,215,438 byte); semua HTTP 200, tidak ada tile 404.
- [x] Gabungkan tile per wilayah, potong dengan poligon `CC_2`, reproject ke EPSG:32647 / 30 m, hitung slope, dan agregasikan untuk 33 kode BPS.
- [x] Simpan hasil lengkap elevasi, slope, persentase area, coverage, dan indeks DEM-only ke `backend/data/processed/dem-susceptibility-glo30.json`.
- [x] Dokumentasikan lisensi, atribusi, metode, rumus, sumber, resolusi, dan keterbatasan di `docs/SUMBER_DATA.md`.
- [x] Periksa kewajaran: Medan (median elevasi 22.19 m; median slope 1.15°) dibandingkan Karo (1,050.36 m; 12.12°), Dairi (926.47 m; 10.11°), dan Tapanuli Utara (1,084.97 m; 12.30°).
- [x] Tetapkan validasi indeks DEM-only terhadap kejadian terverifikasi/faktor hidrologi sebagai tugas Paket Kerja 3–4, bukan penghalang Paket Kerja 1. Indeks belum boleh dipakai sebagai skor operasional.

Jalankan pemrosesan ulang setelah memasang dependensi `backend/requirements.txt`:

```powershell
python backend/pipeline/build_dem_susceptibility.py
python -m unittest discover -s backend/tests -v
```

### 5.5 Batas wilayah dan lisensi

GeoJSON sebelumnya berasal dari GADM. Lisensi GADM yang diperiksa membatasi redistribusi tanpa izin; geometri lokal kini diganti dengan subset GeoBoundaries ADM2 dari sumber BPS/WFP/OCHA.

- [x] mengganti batas wilayah dengan sumber berlisensi terbuka yang jelas; atau
- [ ] memperoleh izin redistribusi tertulis.

Skema pengganti mempertahankan `CC_2`, `NAME_2`, dan `TYPE_2`; 33 fitur hanya memakai geometri GeoBoundaries dari snapshot yang dipin.

### Selesai bila

- [x] Data batas, profil wilayah, geocoding, sampel prakiraan, dan elevasi titik dapat dipadankan melalui kode BPS.
- [x] `docs/SUMBER_DATA.md` menjelaskan sumber yang diuji, tanggal akses, variabel, lisensi/atribusi, serta keterbatasan.
- [x] Ekspor kejadian DIBI tersedia, tervalidasi secara struktural, dipetakan ke 33 kode BPS, dan diagregasi.
- [x] DEM GLO-30 diproses menjadi statistik elevasi/slope dan indeks DEM-only untuk 33 kode BPS.
- [x] Lisensi dan atribusi DIBI dicatat; CSV mentah tidak masuk repository.
- [x] Profil gabungan dan tes validasi 33 wilayah tersedia.

Kalibrasi indeks terhadap hidrologi/kejadian historis tetap pekerjaan Paket Kerja 3–4. Integrasi skor ke peta tetap pekerjaan Paket Kerja 2, 3, dan 6. Sampai itu selesai, label Mode Simulasi harus terlihat dan indeks topografi tidak disebut risiko operasional.

---

## 6. Paket kerja 2 — Backend, database, dan API

**Tujuan:** arsitektur konsep benar-benar berjalan, bukan hanya disebut di halaman Metode.

**Status: SELESAI — 20 Desember 2026.** Backend lokal terhubung ke Supabase remote. Migration dan seed telah dijalankan oleh pemilik proyek; pemeriksaan API mengonfirmasi 33 kode BPS unik.

### 6.1 Skema Supabase

#### `regions`

- `code` text primary key
- `name` text
- `type` text
- `latitude` double precision
- `longitude` double precision
- `flood_susceptibility` numeric
- `landslide_susceptibility` numeric
- `flood_history_score` numeric
- `landslide_history_score` numeric
- `updated_at` timestamptz

#### `weather_forecasts`

- `id` bigint identity primary key
- `region_code` text references `regions(code)`
- `forecast_date` date
- `rainfall_mm` numeric
- `rainfall_3d_mm` numeric
- `rainfall_7d_mm` numeric
- `rain_probability_max` numeric
- `source` text
- `fetched_at` timestamptz
- unique: `(region_code, forecast_date, source)`

#### `risk_forecasts`

- `id` bigint identity primary key
- `region_code` text references `regions(code)`
- `forecast_date` date
- `hazard_type` text: `flood` atau `landslide`
- `score` numeric
- `level` text
- `formula_score` numeric
- `ml_score` numeric nullable
- `main_factors` jsonb
- `explanation` text
- `actions` jsonb
- `explanation_source` text: `template` atau nama LLM
- `model_version` text
- `data_status` text: `live`, `fallback`, atau `simulation`
- `generated_at` timestamptz
- unique: `(region_code, forecast_date, hazard_type, model_version)`

#### `historical_events`

- `id` bigint identity primary key
- `region_code` text references `regions(code)`
- `event_date` date nullable
- `event_year` integer
- `hazard_type` text
- `description` text nullable
- `impact` jsonb nullable
- `source` text

#### `model_metadata`

- `id` bigint identity primary key
- `hazard_type` text
- `model_name` text
- `model_version` text
- `trained_at` timestamptz
- `dataset_description` text
- `metrics` jsonb
- `feature_importance` jsonb
- `limitations` text

Aktifkan Row Level Security. Publik hanya membaca data yang memang ditampilkan. Penulisan pipeline memakai kredensial server di environment variable, tidak pernah di repo atau bundle frontend.

### 6.2 Endpoint FastAPI

```text
GET  /health
GET  /regions
GET  /regions/{code}
GET  /risks?date=YYYY-MM-DD&hazard=flood
GET  /risks/{code}?days=3
GET  /models/metadata
POST /admin/refresh        (terlindungi, untuk pipeline)
```

Respons risiko minimal:

```json
{
  "regionCode": "1275",
  "regionName": "Kota Medan",
  "forecastDate": "2026-12-20",
  "hazardType": "flood",
  "score": 72,
  "level": "Tinggi",
  "formulaScore": 68,
  "mlScore": 76,
  "rainfallMm": 64.5,
  "rainfall3dMm": 128.0,
  "rainfall7dMm": 176.0,
  "mainFactors": [
    "Prakiraan hujan lebat",
    "Akumulasi hujan 3 hari tinggi",
    "Kerentanan banjir wilayah tinggi"
  ],
  "explanation": "Risiko banjir Kota Medan diperkirakan tinggi karena...",
  "actions": ["...", "..."],
  "dataStatus": "live",
  "generatedAt": "2026-12-19T14:45:00Z"
}
```

### Tugas

- [x] Buat aplikasi FastAPI dan endpoint `/health`; pemeriksaan mensyaratkan tepat 33 wilayah.
- [x] Buat konfigurasi environment tanpa secret di repo.
- [x] Buat skema Supabase dengan RLS dan generator seed idempoten untuk 33 wilayah.
- [x] Buat endpoint wilayah, risiko, dan metadata model.
- [x] Tambahkan validasi input, respons 404/422, serta kegagalan sumber remote yang eksplisit.
- [x] Tambahkan CORS dengan allowlist eksplisit untuk localhost dan origin konfigurasi.
- [x] Dokumentasikan API di `docs/API.md`.
- [x] Buat perintah menjalankan backend di `backend/README.md`.
- [x] Tambahkan helper frontend untuk meminta respons risiko; UI peta tetap menggunakan mock sampai integrasi skor Paket Kerja 3.
- [x] Migration dan seed dijalankan di Supabase; backend remote mengembalikan tepat 33 wilayah/kode unik.
- [x] Verifikasi RLS dengan publishable key: baca wilayah berhasil (HTTP 200), uji INSERT tanpa kode BPS valid ditolak (HTTP 401 / PostgreSQL `42501`), dan jumlah/kode wilayah tetap 33.

### Selesai bila

- Backend lokal menjawab `/health`, `/regions`, `/risks`, dan `/models/metadata` melalui Supabase.
- Supabase berisi 33 wilayah; RLS mengizinkan pembacaan publik namun menolak uji penulisan anon.
- Frontend helper dapat membaca respons risiko simulasi ketika backend memakai mode lokal.

### Hasil dan batas

Uji remote pada 20 Desember 2026: `/health` melaporkan `dataSource=supabase` dan 33 wilayah; `/regions` menghasilkan 33 baris dengan kode unik; `/risks` berhasil dengan array kosong; `/models/metadata` melaporkan `not-trained`. Array risiko kosong dan belum adanya model adalah kondisi yang diharapkan sebelum Paket Kerja 3. Uji INSERT anon ditolak dan data tetap tidak berubah.

Frontend belum mengganti sumber skor peta: Mode Simulasi harus tetap terlihat sampai cuaca dan skor Paket Kerja 3 dihasilkan serta divalidasi. Paket ini tidak mendaftarkan key Supabase atau `.env` ke Git.

---

## 7. Paket kerja 3 — Skor rumus end-to-end

**Tujuan:** demo live pertama yang dapat dipertanggungjawabkan sebelum ML masuk. Ini mengikuti strategi aman pada konsep.

**Status: SELESAI — 20 Desember 2026.** Migration tambahan diterapkan, pipeline dipublish ke Supabase, dan API mengembalikan data live. Cache tetap disiapkan sebagai fallback bila tabel atau koneksi remote tidak tersedia.

### Faktor

- Hujan hari target.
- Akumulasi hujan 3 hari.
- Akumulasi hujan 7 hari.
- Kerentanan wilayah sesuai jenis bahaya.
- Riwayat kejadian sesuai jenis bahaya.

### Normalisasi awal

```text
rainTodayScore = min(100, rainToday / 100 * 100)
rain3dScore    = min(100, rain3d / 180 * 100)
rain7dScore    = min(100, rain7d / 300 * 100)
```

Ambang ini adalah titik awal indeks relatif. Jika diubah setelah melihat distribusi data, catat alasan dan nilai barunya di halaman Metode.

### Rumus banjir

```text
floodScore =
  0.40 * rainTodayScore +
  0.25 * rain3dScore +
  0.10 * rain7dScore +
  0.15 * floodSusceptibility +
  0.10 * floodHistoryScore
```

### Rumus longsor

```text
landslideScore =
  0.30 * rainTodayScore +
  0.30 * rain3dScore +
  0.15 * rain7dScore +
  0.20 * landslideSusceptibility +
  0.05 * landslideHistoryScore
```

Simulator yang sudah ada memakai bobot berbeda. Samakan simulator dan pipeline, atau jelaskan secara eksplisit mengapa keduanya berbeda. Untuk kepercayaan juri, pilihan terbaik adalah **satu rumus yang sama** di simulator, backend, proposal, dan presentasi.

### Tugas

- [x] Ambil prakiraan Open-Meteo untuk 33 wilayah, tiga tanggal (`Asia/Jakarta`).
- [x] Hitung skor banjir/longsor, level, tiga faktor kontribusi utama, dan penjelasan template.
- [x] Terapkan indeks riwayat DIBI logaritmik yang dipilih pengguna.
- [x] Jalankan migration `20261220000000_add_weather_source_to_risk_forecasts.sql` pada Supabase.
- [x] Simpan 99 baris cuaca dan 198 baris risiko ke Supabase menggunakan secret backend-only.
- [x] Frontend membaca API; menggunakan skor formula saat pasangan bahaya lengkap dan tetap menandai simulasi bila data belum tersedia.
- [x] Tampilkan tanggal, hujan 1/3/7 hari, probabilitas hujan, sumber, waktu pembaruan, dan status data.
- [x] Tambahkan daftar lima wilayah tertinggi dan tren tiga hari.
- [x] Siapkan cache fallback runtime; respons cache ditandai `fallback`.

### Uji wajib

- Hujan nol tidak menghasilkan risiko sangat tinggi hanya karena riwayat.
- Hujan lebat di dataran rendah menaikkan skor banjir.
- Hujan berhari-hari di wilayah curam menaikkan skor longsor.
- Hujan ekstrem di wilayah datar tidak otomatis membuat longsor sangat tinggi.
- Distribusi 33 wilayah masuk akal, tidak semuanya merah atau hijau.
- API gagal menghasilkan fallback berlabel, bukan halaman kosong.

### Verifikasi lokal 20 Desember 2026

Pipeline berhasil mengambil 33 lokasi dan membentuk 99 baris cuaca serta 198 skor (33 wilayah × 3 tanggal × 2 bahaya). Untuk 20 Desember, banjir: 15 Rendah/18 Sedang; longsor: 23 Rendah/10 Sedang; tidak ada skor Tinggi/Sangat Tinggi pada snapshot tersebut. Publish berhasil: Supabase memuat 99 baris `weather_forecasts` dan 198 baris `risk_forecasts`. Verifikasi REST mengembalikan kedua jumlah tersebut, sementara API `/health` melaporkan `dataSource=supabase` dan `/risks` mengembalikan 198 record dengan `dataStatus=live`. Pengujian aturan mencakup hujan nol, perbedaan topografi curam/datar, dan kelengkapan data.

### Yang diperlukan untuk menutup sisa Paket 3

Jalankan migration tambahan di SQL Editor Supabase, lalu tambahkan `SUPABASE_SERVICE_ROLE_KEY` sebagai secret di `backend/.env` lokal (jangan kirim nilainya). Setelah itu jalankan `python -m pipeline.run_forecasts --publish` dari folder `backend`, verifikasi 198 baris risiko melalui API berstatus `live`, dan ulangi pemeriksaan peta.

### Selesai bila

Warna peta dan panel detail berubah karena prakiraan hujan aktual, bukan delta mock.

---

## 8. Paket kerja 4 — Machine Learning

**Tujuan:** memenuhi lapisan AI inti pada konsep dengan model yang dapat dijelaskan dan dievaluasi.

**Status: SELESAI sebagai eksperimen/pembanding — bukan model operasional.** Model risiko harian tidak mustahil secara teknis. Namun label harian dari DIBI hanya dapat berarti “kejadian tercatat/tidak tercatat” pada tanggal tersebut; label itu belum sama dengan label kejadian terverifikasi, dan ketiadaan record bukan bukti kejadian nihil. Pasangan cuaca historis dan validasi label yang memadai belum tersedia, jadi model berlabel proxy tersebut belum layak menjadi skor live. Eksperimen yang saat ini dapat direproduksi memakai agregat tahunan dan tidak mengisi `mlScore`; skor live utama tetap `formula-v1` selama `mlScore` null.

### 8.1 Bentuk dataset

Target konsep yang diinginkan tetap dua model harian:

1. Banjir: apakah banjir tercatat di wilayah pada tanggal target?
2. Longsor: apakah longsor tercatat di wilayah pada tanggal target?

Pemodelan harian secara teknis dapat dibuat, tetapi data cuaca historis berpasangan dan validasi untuk menafsirkan label DIBI sebagai kejadian aktual belum tersedia. Label harian “tercatat/tidak tercatat” berisiko mempelajari cakupan pelaporan, sehingga belum layak mendasari skor live. Eksperimen yang dapat direproduksi saat ini memakai satu baris per wilayah-tahun (2015–2025), dengan target “ada catatan DIBI pada tahun itu”. Ketiadaan record, pada granularitas tahunan maupun harian, bukan bukti kejadian nihil. Fitur yang tersedia:

- kode wilayah dan tahun;
- indeks kerentanan DEM banjir dan longsor;
- jumlah catatan DIBI sebelum tahun target;
- jumlah catatan pada tiga tahun sebelumnya;
- jumlah tahun sebelumnya dengan catatan kejadian.

Dataset banjir dan longsor masing-masing berisi 363 baris (33 wilayah × 11 tahun). Generator menyimpan indikator apakah tahun target memiliki record sumber, jumlah record positif, dan tahun tanpa record sumber. Label nol berarti “tidak ada catatan pada ekspor”, bukan kejadian nihil yang terverifikasi.

### 8.2 Aturan kualitas dataset

- [x] Fitur riwayat hanya memakai kejadian sebelum tahun target.
- [x] Informasi dampak tidak digunakan sebagai fitur.
- [x] Pemisahan waktu: latih 2015–2022, uji 2023–2025.
- [x] Catat rentang tahun, jumlah baris, jumlah positif, dan tahun tanpa record sumber.
- [x] Tangani ketidakseimbangan kelas dengan `class_weight="balanced"` pada classifier.
- [x] Saat label harian tidak tersedia, gunakan granularitas tahunan dan dokumentasikan keterbatasannya.

### 8.3 Model dan evaluasi

Bandingkan:

1. Logistic Regression.
2. Random Forest.
3. Persistensi catatan 3 tahun sebagai baseline data historis yang tersedia.
4. Baseline skor formula belum dapat dihitung pada split historis karena input hujan historis tidak tersedia.

Hasil holdout eksperimen (99 wilayah-tahun uji per bahaya; threshold klasifikasi 0,5):

| Target catatan DIBI | Positif uji | Baseline persistensi (PR-AUC / F1) | Logistic Regression (PR-AUC / F1) | Random Forest (PR-AUC / F1) |
|---|---:|---:|---:|---:|
| Banjir | 88 | 0,9475 / 0,8876 | 0,9492 / 0,7273 | 0,9552 / 0,8471 |
| Longsor | 25 | 0,4312 / 0,5128 | 0,3108 / 0,2985 | 0,4678 / 0,5063 |

Angka ini mengukur klasifikasi catatan tahunan DIBI pada periode uji, bukan prakiraan bencana. Random Forest sedikit meningkatkan PR-AUC dibanding baseline persistensi, tetapi hasil belum membuktikan generalisasi: data hanya 33 wilayah, label dipengaruhi cakupan pelaporan, dan data banjir 2023–2025 memiliki prevalensi tinggi. Feature importance eksperimen menggunakan impurity importance untuk Random Forest; ini bukan hubungan kausal.

Laporan juga memuat precision, recall, confusion matrix, jumlah positif, dan feature importance per model.

Untuk tiap kandidat, laporan juga menyimpan:

- precision;
- recall;
- F1;
- PR-AUC;
- confusion matrix;
- jumlah kejadian positif pada data uji;
- feature importance model terpilih.

Akurasi boleh ditampilkan, tetapi tidak boleh menjadi satu-satunya metrik karena kejadian bencana adalah kelas langka.

### 8.4 Integrasi model

- [x] Simpan artefak model eksperimen lokal yang dapat dibangun ulang, beserta versi model.
- [ ] Backend memuat model saat startup — ditahan karena target tahunan tidak sesuai risiko harian.
- [ ] Inference menghasilkan `mlScore` — `mlScore` tetap null.
- [x] Pertahankan `formulaScore` dan `mlScore` secara terpisah.
- [x] Tegaskan `formula-v1` sebagai skor live utama selama `mlScore` null.
- [ ] Pilih ML sebagai skor utama — belum layak.
- [x] Simpan metrik dan feature importance pada laporan evaluasi generator.
- [ ] Daftarkan eksperimen ke Supabase `model_metadata` — ditahan karena model bukan inferensi risiko yang siap digunakan.
- [x] Halaman Metode menampilkan laporan eksperimen aktual.
- [x] Bandingkan dengan persistensi; baseline formula ditandai tidak tersedia.
- [x] Dokumentasikan cara membangun dataset dan melatih ulang.

Perintah dari folder `backend`:

```powershell
.\.venv\Scripts\python.exe -m pipeline.train_annual_models
```

Perintah menghasilkan dataset JSON pada `backend/data/processed/`, laporan evaluasi pada `public/data/`, dan artefak model eksperimen lokal pada `backend/data/models/` (diabaikan Git). Artefak tersebut bukan model inferensi risiko harian dan tidak dimuat oleh API.

### Checkpoint ML

ML hanya boleh menjadi skor utama setelah tersedia data historis hujan yang disejajarkan dengan tanggal kejadian, label negatif yang tervalidasi, evaluasi temporal yang kuat, dan evaluasi sebanding dengan rumus. Sampai itu tersedia, eksperimen tahunan tetap non-operasional dan skor rumus menjadi skor aplikasi.

### Selesai bila

Juri dapat melihat dataset, cara pelatihan, metrik, feature importance, serta alasan model belum memengaruhi skor risiko yang tampil.

---

## 9. Paket kerja 5 — LLM penjelasan otomatis

**Tujuan:** penjelasan terasa manusiawi tanpa mengorbankan kebenaran data.

**Status: BERJALAN — template, cache lintas refresh, pembatas panggilan, dan instrumentasi tersedia; uji penuh provider masih menunggu key.**

Provider diatur dengan `LLM_PROVIDER=groq|gemini|none`, API key masing-masing `GROQ_API_KEY` atau `GEMINI_API_KEY`, model dengan `LLM_MODEL`, dan jarak panggilan dengan `LLM_MIN_INTERVAL_SECONDS`. Jika tidak disetel, pipeline memakai `template`.

LLM hanya dipanggil saat `pipeline.run_forecasts` menghitung prakiraan. API `/risks` hanya membaca hasil yang telah disimpan; membuka atau memuat ulang halaman tidak memanggil provider.

Cache penjelasan persisten menggunakan key SHA-256 dari fakta terstruktur, provider, dan model; cache dibatasi 2.048 entri dengan pemangkasan LRU. Refresh akan menggunakan kembali penjelasan jika key sama; perubahan cuaca/skor/faktor/tindakan, provider, atau model menghasilkan key baru. File cache diabaikan Git. Pipeline membatasi konkurensi menjadi satu panggilan dan memberi jeda minimal `LLM_MIN_INTERVAL_SECONDS` (default 1 detik). Timeout default 12 detik; tidak ada retry otomatis, dan provider 429/kegagalan/output tertolak memakai template.

Flag tes `--llm-max-explanations 3` membatasi panggilan uncached menjadi paling banyak tiga dan tidak boleh digabungkan dengan `--publish`. Output JSON pipeline melaporkan jumlah panggilan, cache hit, fallback, penolakan validator, panggilan yang dibatasi, durasi panggilan, dan total durasi refresh.

### Alur

```text
Fakta terstruktur
  ├─ wilayah, tanggal, jenis bahaya
  ├─ skor dan level
  ├─ hujan hari target, 3 hari, 7 hari
  ├─ faktor pendorong
  └─ saran tindakan yang diizinkan
          │
          v
       LLM
          │
          v
Penjelasan awam 2–4 kalimat
```

### Aturan prompt dan keamanan

- LLM hanya boleh memakai fakta yang diberikan; validator menolak angka yang tidak ada pada fakta, nama wilayah/jenis bahaya/tanggal/skor/level yang berbeda, dan saran tindakan yang bukan satu dari tindakan terstruktur.
- LLM tidak boleh menyatakan bencana pasti terjadi.
- LLM tidak boleh memberi instruksi evakuasi spesifik yang tidak berasal dari panduan resmi.
- Output dibatasi panjangnya.
- Hasil disimpan/cache agar tidak memanggil LLM setiap pengguna membuka panel.
- Jika API gagal, timeout, atau output tidak lolos validasi, gunakan template.
- API key hanya berada di backend.

### Tugas

- [ ] Pilih Gemini atau Groq berdasarkan uji nyata.
- [x] Buat prompt terstruktur.
- [x] Buat validator output sederhana.
- [x] Buat fallback template.
- [x] Simpan `explanation_source`.
- [ ] Uji wilayah risiko rendah, sedang, tinggi, dan sangat tinggi. (belum ada provider/key hasil uji nyata).
- [x] Uji banjir dan longsor secara terpisah pada validator/template.
- [x] Pastikan penjelasan panel dan halaman Metode konsisten.

### Selesai bila

Penjelasan berubah mengikuti faktor aktual, tetap akurat, dan website tetap berfungsi saat LLM dimatikan.

---

## 10. Paket kerja 6 — Integrasi frontend final

**Tujuan:** seluruh capaian backend, data, ML, dan LLM terlihat sebagai satu produk yang mudah didemokan.

### Halaman Peta

- [x] Ambil data dari API/Supabase; nilai lokal hanya dipakai sebagai simulasi berlabel bila data belum tersedia.
- [x] Tampilkan status `Live`, `Fallback`, `Simulasi`, parsial, loading, atau error.
- [x] Tampilkan waktu pembaruan dalam WIB bila timestamp tersedia.
- [x] Tab memakai tanggal hari ini, besok, dan lusa pada zona waktu WIB.
- [x] Filter Banjir dan Longsor tersedia sebagai mode utama; mode gabungan berlabel **Risiko Tertinggi**.
- [x] Daftar lima wilayah tertinggi dan daftar alternatif semua 33 wilayah dapat dipakai tanpa peta.
- [x] Keadaan loading, kosong, dan error memiliki pesan yang jelas; kegagalan API menyediakan retry.
- [x] Tombol reset mengembalikan tampilan Sumatera Utara.

### Panel detail

- [x] Skor banjir dan longsor.
- [x] Level risiko dengan teks dan warna.
- [x] Hujan hari target, akumulasi 3 hari, dan akumulasi 7 hari untuk record aktual.
- [x] Tren skor tiga hari dengan tanggal.
- [x] Hingga tiga faktor pendorong dari record API.
- [x] Penjelasan menyebut sumber `LLM` atau `template` sesuai data.
- [x] Saran tindakan dari record API.
- [x] Menyatakan keterbatasan sumber dan waktu update ditampilkan apa adanya.
- [x] Sumber cuaca dan waktu update ditampilkan; timestamp kosong disebutkan apa adanya.
- [x] Tautan Panduan dan rujukan BMKG/BPBD.

### Halaman Metode

- [x] Diagram alur data berurutan dan dapat dibaca pembaca layar.
- [x] Rumus dan normalisasi mengikuti pipeline `formula-v1`.
- [x] Simulator membulatkan skor ke dua desimal seperti pipeline.
- [x] Penjelasan ML tahunan dan kualitas/label dataset.
- [x] Metrik evaluasi asli, confusion matrix, dan feature importance asli.
- [x] Perbandingan dengan baseline catatan tahunan; batas pembandingan terhadap formula dijelaskan.
- [x] Penjelasan peran LLM dan template fallback.
- [x] Sumber data, lisensi, atribusi, dan keterbatasan.
- [x] Disclaimer serta tautan resmi BMKG/BPBD.

### Performa dan aksesibilitas

- [x] Lazy-load halaman Panduan dan Metode.
- [x] Pisahkan Leaflet ke chunk sendiri; Recharts tidak digunakan halaman aktif sehingga tidak menghasilkan chunk.
- [x] Kontrol utama dan tombol daftar memiliki target sentuh minimal 44 px.
- [x] Warna disertai label/angka dan indikator visual.
- [x] Fokus keyboard terlihat; navigasi menyediakan tautan lewati ke konten.
- [x] Sediakan daftar wilayah yang dapat dipakai dengan keyboard tanpa berinteraksi dengan peta.

### Selesai bila

Pengguna baru dapat membuka website, memilih wilayah melalui daftar, memahami risiko tiga hari, membaca faktor dan sumber penjelasan, dan membuka panduan tanpa diarahkan. Alur diuji pada viewport desktop 1440×900 dan ponsel 391×844, tanpa horizontal overflow. Status Live/Fallback/Kosong/Error diuji memakai respons API mock terstruktur; error API dapat dicoba ulang dan kembali ke status Live. Panel detail serta halaman Metode/Panduan juga diperiksa pada kedua ukuran viewport.

**Validasi Paket 6:** 41 tes backend (`unittest`), 19 tes Node frontend, ESLint, dan production build lulus. Browser test memakai fixture API terkontrol; bukan verifikasi terhadap provider cuaca atau database production. Deployment sengaja tidak dilakukan.

---

## 11. Paket kerja 7 — Fitur tambahan setelah checkpoint inti

Fitur tambahan hanya dimulai bila peta live, skor, ML/pembanding, penjelasan, deploy, dan fallback sudah stabil.

### Cakupan Paket 7

#### Riwayat DIBI per wilayah

- [x] Pertahankan tanggal/ID record ekspor DIBI dan map ke kode BPS tanpa menganggap kode DIBI sebagai BPS.
- [x] Endpoint `GET /regions/{code}/history` menyertakan tanggal sumber, jenis bahaya, jumlah record, jumlah kejadian dilaporkan, sumber, lisensi/atribusi, dan keterbatasan.
- [x] Panel menampilkan ringkasan banjir/longsor, filter jenis dan tahun, serta membedakan record ekspor dari jumlah kejadian yang dilaporkan.
- [x] Teks tanggal/waktu sumber dipertahankan tanpa menebak zona waktu; nol record bukan bukti tidak terjadi bencana.
- [x] Flag `VITE_ENABLE_DIBI_HISTORY=false` mematikan panel riwayat tanpa memengaruhi peta, skor, panel utama, atau Metode.

#### Lihat Kondisi Langsung

- [x] Pemeriksaan menemukan radar resmi BMKG sebagai tautan fallback; atribusi BMKG disebutkan. Tidak ada embed atau pemutaran stream.
- [x] Skema registri kamera memuat nama, koordinat, kode BPS, pemilik, jenis akses, URL resmi, status, dan atribusi. Isinya kosong: belum ditemukan kamera Sumatera Utara dengan data kepemilikan/akses/lokasi yang dapat diverifikasi.
- [x] Panel menyatakan kamera belum tersedia/terverifikasi dan mengarahkan ke radar BMKG; batas kamera lalu lintas dijelaskan.
- [x] Flag `VITE_ENABLE_LIVE_CONDITIONS=false` mematikan bagian ini secara mandiri.
- [ ] Feed kamera, pemilihan kamera terdekat/jarak, satu-stream playback, dan uji kamera tersedia/offline/error ditunda. Tidak dibuat feed palsu; uji kegagalan feed tak dapat dilakukan tanpa sumber yang memenuhi syarat.

#### Ditunda di luar cakupan

- [ ] Notifikasi Telegram.
- [ ] Laporan warga.
- [ ] Chatbot RAG.
- [ ] Klasifikasi foto laporan.

#### Validasi Paket 7

- [x] Uji tanggal dan crosswalk event pada test pipeline DIBI.
- [x] Uji endpoint riwayat, kode wilayah, atribusi, dan format event pada tes backend.
- [x] Uji kontrak frontend riwayat API dan kondisi 503/format invalid.
- [x] Browser desktop 1440×900 dan ponsel 391×844: record tersedia, filter kosong, kegagalan API 503, tautan radar, dan tidak ada horizontal overflow.
- [x] Verifikasi flag kedua fitur off; skor, panel utama, dan pemilihan wilayah tetap berfungsi.
- [x] Tes backend: 43 lulus. Tes frontend/data: 21 lulus. ESLint dan production build lulus.
- [ ] Uji feed kamera tersedia/offline tidak dilakukan karena belum ada sumber kamera terverifikasi yang boleh ditautkan/ditanamkan.

**Aturan sumber kamera:** tidak menautkan/menanam feed yang kepemilikan, akses publik, atau lokasinya belum terverifikasi. Kamera lalu lintas hanya menunjukkan titik kamera, bukan kondisi semua wilayah/sungai/lereng. Fitur ini tidak menjanjikan kamera untuk seluruh 33 wilayah.

### Aturan penghentian

Jika fitur tambahan menimbulkan error pada fungsi utama, fitur tambahan dimatikan dari demo. Fungsionalitas website bernilai 30% pada penilaian penyisihan.

---

## 12. Jadwal kerja 20–28 Desember 2026

Konsep awal memakai rencana 14 hari. Karena frontend sudah jadi dan batas pengumpulan tinggal sembilan hari, urutannya dipadatkan tanpa membuang target inti.

### 20 Desember — Fondasi dan data

- Bereskan lint, label simulasi, zoom peta, README awal, dan deploy preview.
- Kunci profil 33 wilayah dan koordinat.
- Uji Open-Meteo, BNPB/DIBI, Copernicus DEM GLO-30, dan lisensi batas wilayah.
- Buat skema Supabase.

**Checkpoint:** preview publik aktif dan semua sumber data terbukti dapat diakses.

### 21 Desember — Backend dan cuaca live

- FastAPI `/health`, `/regions`, `/risks`.
- Seed Supabase.
- Ingestion Open-Meteo.
- Frontend membaca API untuk data hujan.

**Checkpoint:** panel wilayah menampilkan hujan aktual dan waktu update.

### 22 Desember — Skor rumus end-to-end

- Kerentanan dan riwayat wilayah masuk.
- Skor banjir/longsor tiga hari dihitung backend.
- Faktor pendorong dan penjelasan template.
- Peta tidak lagi memakai delta mock.
- Fallback JSON.

**Checkpoint:** demo live pertama selesai dan dapat ditunjukkan ke orang lain.

### 23 Desember — Dataset ML

- Bangun dataset historis banjir dan longsor.
- Periksa label, kebocoran data, dan pembagian waktu.
- Latih baseline Logistic Regression dan Random Forest.
- Evaluasi awal.

**Checkpoint:** diketahui apakah ML layak menjadi skor utama atau pembanding.

### 24 Desember — Integrasi ML

- Pilih model.
- Simpan metrik dan feature importance asli.
- Backend inference.
- Halaman Metode membaca metadata model.
- Perbandingan ML vs rumus.

**Checkpoint:** tidak ada lagi feature importance placeholder.

### 25 Desember — LLM dan polish produk

- Integrasi LLM dengan fallback template.
- Panel detail final.
- Daftar wilayah risiko tertinggi dan tren tiga hari.
- Polish mobile dan aksesibilitas.
- Fitur tambahan hanya bila checkpoint inti aman.

**Checkpoint:** alur demo utama lengkap dari peta sampai panduan.

### 26 Desember — Deploy final dan QA

- Deploy frontend, backend, dan database final.
- Uji API gagal, backend tidur, data kosong, dan refresh rute.
- Uji HP dan laptop.
- Minta orang di luar tim mencoba.
- Perbaiki bug fungsi utama.

**Checkpoint:** live demo stabil dan video cadangan dapat direkam dari versi yang sama.

### 27 Desember — Proposal, README, dan presentasi

- Proposal PDF enam bagian.
- README final.
- Video demo cadangan.
- Naskah presentasi 10 menit.
- Latihan tanya jawab 5 menit.
- Periksa nama file dan administrasi pendaftaran.

**Checkpoint:** proposal, repo, demo, dan video menceritakan produk yang sama.

### 28 Desember — Pengumpulan

- Submit pagi/siang.
- Buka proposal, repo, demo, dan video dalam mode incognito.
- Simpan bukti pengumpulan.
- Setelah deadline, jangan ubah source code tanpa persetujuan panitia.

---

## 13. Pembagian kerja

### Orang 1 — Frontend dan peta

- Paket kerja 0 dan 6.
- Deploy frontend.
- Pengujian mobile/responsif.
- Video demo bersama Orang 3.

### Orang 2 — Backend, database, integrasi data

- Paket kerja 1, 2, dan 3.
- Open-Meteo, BNPB/DIBI, Copernicus DEM GLO-30.
- Supabase, FastAPI, fallback, deploy backend.

### Orang 3 — Model risiko, proposal, README

- Paket kerja 4 dan 5 bersama Orang 2.
- Evaluasi ML dan halaman metode.
- Proposal, README, naskah presentasi, bank pertanyaan juri.
- Telegram hanya bila fitur inti stabil.

Setiap orang wajib memahami alur keseluruhan. Review silang dilakukan sebelum pengumpulan karena final menilai pemahaman teknis dan tanya jawab.

### Cara kerja Git

- Branch kecil per paket kerja.
- Satu pull request untuk satu perubahan yang dapat diuji.
- Jangan commit `.env`, API key, token Telegram, atau service-role key.
- Sebelum merge frontend: `npm run lint` dan `npm run build`.
- Sebelum merge backend: jalankan tes dan uji endpoint utama.
- Commit message menjelaskan hasil perubahan.
- Tag atau catat commit versi pengumpulan.

---

## 14. Deploy dan kesiapan demo

### Environment variable frontend

```text
VITE_API_BASE_URL=
VITE_SUPABASE_URL=
VITE_SUPABASE_ANON_KEY=
```

Hanya kunci publik/anon yang boleh masuk frontend, dengan Row Level Security yang benar.

### Environment variable backend

```text
SUPABASE_URL=
SUPABASE_SERVICE_ROLE_KEY=
LLM_API_KEY=
TELEGRAM_BOT_TOKEN=
ADMIN_REFRESH_TOKEN=
```

Semua nilai di atas adalah secret server dan tidak boleh masuk Git.

### Checklist deploy

- [ ] Frontend dapat dibuka tanpa login.
- [ ] Refresh `/panduan` dan `/metode` tidak 404.
- [ ] Backend `/health` menjawab.
- [ ] CORS hanya mengizinkan domain yang diperlukan.
- [ ] Data risiko terbaru tampil.
- [ ] Fallback tampil bila backend/API gagal.
- [ ] Website diuji dari jaringan dan perangkat berbeda.
- [ ] Video demo direkam dari versi pengumpulan.
- [ ] Repo publik dapat di-clone dan dijalankan mengikuti README.

---

## 15. Proposal, README, dan presentasi

### Proposal PDF enam bagian

1. **Pendahuluan** — latar belakang dan identifikasi masalah.
2. **Solusi dan Nilai Inovasi** — peta lokal, penjelasan transparan, dua lapisan AI.
3. **Target Pengguna dan Fitur Utama** — warga, relawan/perangkat desa, admin.
4. **Arsitektur Sistem dan Spesifikasi Teknologi** — data, FastAPI, Supabase, ML, LLM, React/Leaflet.
5. **Petunjuk Penggunaan dan Hasil Implementasi** — screenshot, alur demo, metrik model, status data.
6. **Potensi Pengembangan** — kecamatan/desa, IoT, notifikasi, laporan warga, kerja sama BPBD, ekspansi provinsi.

### README wajib berisi

- Deskripsi SiagaSumut.
- Screenshot atau tautan live demo.
- Fitur yang benar-benar aktif.
- Arsitektur.
- Cara menjalankan frontend.
- Cara menjalankan backend/pipeline.
- Environment variable tanpa nilai secret.
- Sumber data dan atribusi.
- Cara melatih ulang model.
- Keterbatasan dan disclaimer.
- Anggota tim.

### Alur demo 10 menit

1. Masalah dan pengguna sasaran.
2. Buka peta dan tunjukkan wilayah risiko tertinggi.
3. Pilih satu wilayah.
4. Jelaskan skor, hujan, faktor pendorong, dan saran tindakan.
5. Ganti Hari Ini/Besok/Lusa dan Banjir/Longsor.
6. Buka halaman Metode: data, rumus, ML, metrik, feature importance.
7. Tunjukkan simulator skenario.
8. Buka panduan mitigasi.
9. Jelaskan keterbatasan dan potensi pengembangan.
10. Tutup dengan nilai inovasi lokal dan transparansi.

### Pertanyaan juri yang harus siap dijawab

- Apa bedanya dengan InaRISK, BMKG, dan PetaBencana?
- Data apa yang dipakai dan seberapa sering diperbarui?
- Bagaimana skor 0–100 dihitung?
- Mengapa banjir dan longsor dipisah?
- Dataset ML berasal dari mana?
- Bagaimana mencegah kebocoran data saat pelatihan?
- Mengapa precision/recall/PR-AUC penting?
- Apa peran LLM dan bagaimana mencegah halusinasi?
- Apa yang terjadi jika API atau backend gagal?
- Mengapa resolusinya kabupaten/kota, bukan desa?
- Bagaimana lisensi data dan peta dipenuhi?
- Apa keterbatasan terbesar sistem?

---

## 16. Checklist akhir sebelum submit

### Produk

- [ ] Peta 33 wilayah tampil dan fokus ke Sumatera Utara.
- [ ] Data hujan live atau fallback berlabel.
- [ ] Skor banjir/longsor berasal dari pipeline.
- [ ] Faktor pendorong sesuai data.
- [ ] Penjelasan dan saran tindakan tampil.
- [ ] Panduan mitigasi lengkap.
- [ ] Halaman metode jujur dan lengkap.
- [ ] ML dan metrik asli, atau status pembanding dijelaskan.
- [ ] LLM memiliki fallback template.
- [ ] Tidak ada mock/placeholder yang diklaim sebagai hasil akhir.

### Teknis

- [ ] Lint bersih.
- [ ] Build berhasil.
- [ ] Backend health check berhasil.
- [ ] Tidak ada secret di repo.
- [ ] README dapat diikuti orang lain.
- [ ] Live demo aktif.
- [ ] Video cadangan dapat diputar.
- [ ] Repo publik.

### Administrasi

- [ ] Tim dan ketua sesuai guidebook.
- [ ] KTM siap.
- [ ] Screenshot follow Instagram panitia siap.
- [ ] Biaya dan bukti pembayaran siap.
- [ ] Subtema konsisten: Lingkungan dan Keberlanjutan.
- [ ] Nama file mengikuti format guidebook.
- [ ] Proposal PDF, link demo/video, dan repo terkumpul sebelum 28 Desember 2026.

---

## 17. Instruksi untuk AI/coding agent

```text
Kamu melanjutkan SiagaSumut dari capaian 46% menuju target
Konsep_SiagaSumut.txt.

Baca Konsep_SiagaSumut.txt, STATUS_CAPAIAN_SIAGASUMUT.md, dan
docs/LANJUTAN_DARI_CAPAIAN.md sebelum mengubah kode.

Frontend peta, panel detail, panduan, dan simulator sudah ada. Jangan
membangun ulang dari nol. Fokus pada data live, backend, Supabase, skor
rumus, ML, LLM, integrasi frontend, deploy, README, dan proposal.

Aturan:
1. Optimis mengikuti konsep, tetapi fitur tambahan hanya setelah inti stabil.
2. Jangan mengklaim mock sebagai live atau placeholder sebagai hasil ML.
3. Skor adalah estimasi tingkat risiko, bukan prediksi pasti.
4. LLM hanya memparafrase fakta terstruktur dan wajib memiliki fallback.
5. Jangan commit secret atau .env.
6. Setiap perubahan harus diuji dan dijelaskan cara verifikasinya.
7. Dokumentasikan sumber data, lisensi, metrik, dan keterbatasan.
8. Jaga fungsi utama tetap stabil di HP dan laptop.

Kerjakan satu paket kerja dalam satu waktu dan laporkan:
- file yang diubah;
- perilaku baru;
- perintah pengujian;
- hasil pengujian;
- risiko atau pekerjaan lanjutan.
```

### Definition of done

Tugas selesai bila perilaku dapat didemokan, pengujian lulus, error state ditangani, dokumentasi diperbarui, tidak ada secret, tidak ada klaim menyesatkan, dan anggota tim lain dapat menjalankan serta menjelaskan perubahan tersebut.
