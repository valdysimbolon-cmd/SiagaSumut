# Lanjutan Pengembangan SiagaSumut

> Dokumen ini adalah panduan kerja untuk melanjutkan SiagaSumut dari capaian per **19 Desember 2026** menuju target pada `Konsep_SiagaSumut.txt`.
>
> **Batas pengumpulan:** 28 Desember 2026
> **Capaian awal per 19 Desember 2026:** sekitar **46% terhadap target konsep**; paket kerja 0–3 dan eksperimen awal Paket 4 dilanjutkan setelah snapshot ini.
> **Keputusan cakupan 20 Desember 2026:** tidak ada lagi kategori “setelah lomba” dan tidak ada target MVP. SiagaSumut dikembangkan sebagai produk penuh melalui Paket Kerja 7, lalu difinalisasi dan dikumpulkan melalui Paket Kerja 8.
> **Status 20 Desember 2026:** Paket Kerja 0–6 selesai secara lokal. Awal Paket Kerja 7 selesai dalam commit lokal `434e76c`: riwayat DIBI per wilayah berfungsi, sedangkan Lihat Kondisi Langsung baru menyediakan fallback radar resmi BMKG karena kamera publik Sumatera Utara belum terverifikasi. Belum ada push atau deploy.
>
> **Catatan status:** baris-baris di atas adalah snapshot historis per 20 Desember, sebelum pekerjaan Tugas 1–7 berikutnya. Status operasional sesudahnya dicatat di [STATUS_CAPAIAN_SIAGASUMUT.md](../STATUS_CAPAIAN_SIAGASUMUT.md); definisi Live/Fallback/Parsial/Simulasi/Error ada di [README.md](../README.md) dan [docs/API.md](API.md).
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

1. Eksperimen 7.9 sudah memasangkan DIBI harian dengan ERA5 historis, tetapi label hanya menyatakan record tercatat/tidak tercatat dan belum memvalidasi kejadian aktual; model harian tetap non-operasional.
2. Skor formula aktif, tetapi belum dikalibrasi sebagai probabilitas atau divalidasi terhadap hidrologi/kejadian historis.
3. Integrasi provider LLM sudah tersedia di pipeline; uji provider nyata dan pilihan provider final masih harus ditutup. Tanpa provider aktif, penjelasan memakai template berbasis faktor.
4. Integrasi Paket 7 yang bergantung pada izin/sumber eksternal tetap tertunda; lihat status per subpaket sebelum menyatakan semuanya selesai.

### Aturan kejujuran selama pengembangan

- Selama data masih mock, label **Mode Simulasi** harus terlihat jelas.
- Halaman Metode tidak boleh menyebut ML/LLM seolah-olah sudah aktif sebelum benar-benar terhubung.
- Skor disebut **estimasi tingkat risiko**, bukan prediksi pasti.
- SiagaSumut bukan pengganti peringatan resmi BMKG/BPBD.
- Setiap angka yang tampil harus dapat ditelusuri ke sumber, rumus, atau model.

---

## 2. Target akhir sesuai konsep

### Fitur produk penuh

1. Peta risiko interaktif 33 kabupaten/kota Sumatera Utara, diperdalam ke kecamatan dan desa.
2. Prakiraan Hari Ini, Besok, dan Lusa mengikuti prakiraan curah hujan.
3. Skor 0–100 dengan level hijau, kuning, oranye, merah.
4. Penjelasan “Kenapa risikonya tinggi?” untuk setiap wilayah.
5. Panduan mitigasi sebelum, saat, dan sesudah banjir/longsor.
6. Halaman Tentang Metode: sumber data, cara hitung, hasil evaluasi, dan keterbatasan.
7. Wilayah Saya, wilayah favorit, tautan bagikan risiko, checklist kesiapsiagaan yang dicentang pengguna sendiri, dan mode offline data terakhir.
8. Riwayat kejadian DIBI per wilayah.
9. Lihat Kondisi Langsung melalui kamera publik terverifikasi dan radar resmi BMKG.
10. Notifikasi Telegram dan WhatsApp saat risiko wilayah favorit naik.
11. Laporan warga dengan lokasi, jenis kejadian, keterangan, foto, dan moderasi admin.
12. Tinggi muka air sungai dan integrasi sensor IoT.
13. Titik evakuasi resmi terverifikasi BPBD/instansi berwenang.
14. Chatbot asisten kebencanaan berbasis panduan, metode, dan data risiko terkini.
15. Klasifikasi foto untuk membantu moderator.

### Dua lapisan AI utama

1. **Machine Learning** mengevaluasi catatan banjir/longsor tahunan dan harian dari DIBI, cuaca, topografi, lokasi, dan riwayat. Kedua eksperimen belum menjadi model risiko operasional karena label laporan tidak membuktikan kejadian aktual.
2. **LLM** adalah opsi pada pipeline penjelasan, tetapi provider nyata belum diuji. Halaman `/asisten` saat ini memakai panduan dan aturan deterministik bersumber, bukan LLM.

Tidak ada fitur di atas yang dikategorikan sebagai pekerjaan setelah lomba. Ketergantungan eksternal—akses WhatsApp resmi, data BPBD, data tinggi muka air, sensor terpasang, batas kecamatan/desa berlisensi, dan kamera terverifikasi—harus dipenuhi atau dilaporkan apa adanya; data dan status live tidak boleh dikarang.

### Subtema

Ikuti konsep: **Lingkungan dan Keberlanjutan**, dengan irisan manfaat pelayanan publik. Karena guidebook meminta satu subtema, proposal dan presentasi harus konsisten memakai subtema tersebut.

---

## 3. Arsitektur yang akan dibangun

```text
Open-Meteo ───────────┐
BNPB/DIBI ────────────┤
Copernicus GLO-30 ────┤
Batas kab/kec/desa ───┤
Kamera/radar resmi ───┼─> Backend FastAPI + Pipeline Python
Tinggi muka air/IoT ──┤        │
Titik evakuasi BPBD ──┘        ├─ ambil dan validasi data
                               ├─ hitung skor rumus berbobot
                               ├─ inference/evaluasi model ML
                               ├─ buat penjelasan template/LLM
                               ├─ moderasi laporan warga
                               └─ simpan hasil dan metadata
                                          │
                                          v
                                      Supabase
                                          │
                                          v
                                  API SiagaSumut
                                          │
                                          v
                           React + Vite + Leaflet
                                          │
              ┌───────────────────────────┼───────────────────────────┐
              v                           v                           v
        Live demo publik        Telegram + WhatsApp          Panel admin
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
- [x] Route `/panduan` dan `/metode` diuji pada production preview lokal. Deploy publik sengaja dilakukan terakhir pada Paket Kerja 8.
- [x] Uji responsivitas dan keberadaan kontrol pada HP, tablet, laptop, dan monitor lebar; tidak ditemukan horizontal overflow.
- [x] Selaraskan metadata engine Node dan `.nvmrc` dengan dependency Supabase (Node `>=22.12.0`); lingkungan pemeriksaan saat ini masih Node 20.

**Status paket:** seluruh perubahan lokal Paket Kerja 0 sudah diterapkan dan diverifikasi. Production preview lokal dan navigasi langsung ke `/panduan` serta `/metode` sudah diuji. Deploy publik dilakukan terakhir pada Paket Kerja 8.

### Selesai bila

- Production preview lokal dapat dibuka dan route langsung berfungsi.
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
$env:PYTHONPATH = (Resolve-Path .\backend).Path
& .\backend\.venv\Scripts\python.exe .\backend\pipeline\build_dem_susceptibility.py
& .\backend\.venv\Scripts\python.exe -m unittest discover -s .\backend\tests -v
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

**Status: SELESAI sebagai eksperimen/pembanding — bukan model operasional.** Paket 7.9 kini memasangkan record DIBI harian dengan subset reanalisis ERA5 historis untuk 33 titik. Target tetap “tercatat/tidak tercatat”; label itu bukan kejadian terverifikasi dan ketiadaan record bukan bukti kejadian nihil. Metrik uji dan kalibrasi belum mendukung inference yang dapat dipakai sebagai risiko bencana. Eksperimen tahunan dan harian tidak mengisi `mlScore`; skor live utama tetap `formula-v1`.

### 8.1 Bentuk dataset

Target konsep yang diinginkan tetap dua model harian:

1. Banjir: apakah banjir tercatat di wilayah pada tanggal target?
2. Longsor: apakah longsor tercatat di wilayah pada tanggal target?

Eksperimen tahunan terdahulu memakai satu baris per wilayah-tahun (2015–2025), dengan target “ada catatan DIBI pada tahun itu”. Paket 7.9 menambah eksperimen satu baris per wilayah-hari yang menyelaraskan tanggal ekspor DIBI dengan hujan harian ERA5; hasil dan metode baru dijelaskan pada subpaket 7.9. Ketiadaan record, pada granularitas tahunan maupun harian, bukan bukti kejadian nihil. Fitur eksperimen tahunan meliputi:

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
- [x] Pertahankan eksperimen tahunan sebagai pembanding; eksperimen harian tersedia terpisah di Paket 7.9 dan keterbatasan label didokumentasikan.

### 8.3 Model dan evaluasi

Bandingkan:

1. Logistic Regression.
2. Random Forest.
3. Persistensi catatan 3 tahun sebagai baseline data historis yang tersedia.
4. Baseline formula-v1 dengan hujan observasi ERA5 trailing tersedia pada eksperimen 7.9, tetapi bukan pengulangan persis forecast operasional karena arsip prakiraan historis tidak digunakan.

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
- [x] Bandingkan eksperimen harian dengan persistensi dan baseline bobot formula-v1 yang memakai hujan historis trailing; batas perbandingan dicatat.
- [x] Dokumentasikan cara membangun dataset dan melatih ulang.

Perintah dari folder `backend`:

```powershell
.\.venv\Scripts\python.exe -m pipeline.train_annual_models
```

Perintah menghasilkan dataset JSON pada `backend/data/processed/`, laporan evaluasi pada `public/data/`, dan artefak model eksperimen lokal pada `backend/data/models/` (diabaikan Git). Artefak tersebut bukan model inferensi risiko harian dan tidak dimuat oleh API.

### Checkpoint ML

ML hanya boleh menjadi skor utama setelah label kejadian/ketiadaan tervalidasi, sampel positif memadai, dan evaluasi forecast operasional yang kuat. Data ERA5 kini tersedia untuk eksperimen historis, tetapi model hanya mengukur catatan DIBI dan gagal mendeteksi positif pada threshold 0,5; karena itu eksperimen tahunan maupun harian tetap non-operasional dan skor rumus menjadi skor aplikasi.

### Selesai bila

Juri dapat melihat dataset, cara pelatihan, metrik, feature importance, serta alasan model belum memengaruhi skor risiko yang tampil.

---

## 9. Paket kerja 5 — LLM penjelasan otomatis

**Tujuan:** penjelasan terasa manusiawi tanpa mengorbankan kebenaran data.

**Status: BERJALAN — template, cache lintas refresh, pembatas panggilan, dan instrumentasi tersedia; uji provider nyata masih menunggu API key yang disimpan aman.** Prosedur tiga panggilan dan kriteria manusia ada di [`docs/PAKET_7_LLM_LIVE.md`](PAKET_7_LLM_LIVE.md). Tidak ada API key yang dibaca atau dicatat.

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

## 11. Paket kerja 7 — Pengembangan penuh SiagaSumut

Keputusan Reski pada 20 Desember 2026: tidak ada lagi kategori “setelah lomba” dan tidak ada target MVP. Seluruh subpaket di bawah dikembangkan sekarang dan diselesaikan sebelum Paket Kerja 8. “100%” berarti setiap fitur memiliki implementasi, integrasi sumber yang sah, pengujian, dokumentasi, dan status operasional yang jujur. Data, titik evakuasi, pembacaan sensor, kamera, persetujuan WhatsApp, dan label ML tidak boleh dikarang.

### Status awal Paket 7

Commit lokal `434e76c — feat: add Paket Kerja 7 DIBI history and conditions` sudah menyelesaikan pekerjaan awal berikut:

- **7.2 Riwayat DIBI per wilayah: selesai.** Panel menampilkan ringkasan banjir/longsor serta filter jenis dan tahun dari 903 record ekspor 2015–2025 (785 banjir dan 118 longsor). Tanggal/teks waktu sumber dipertahankan tanpa menebak zona waktu. Atribusi, lisensi, dan keterbatasan dicantumkan, termasuk bahwa tidak adanya record bukan bukti bencana tidak terjadi. Implementasi berada di `RegionHistory.jsx`; endpoint dijelaskan di `docs/API.md`; sumber dijelaskan di `docs/SUMBER_DATA.md`.
- **7.3 Lihat Kondisi Langsung: sebagian; kamera individual tertunda.** Sumber resmi Pemko Medan mempublikasikan portal CCTV ITS, tetapi daftar kamera per titik, koordinat, status streaming, waktu pembaruan, dan izin embed tidak dapat diverifikasi. Panel hanya menautkan halaman HTTPS MedanHub untuk Kota Medan, tanpa menyematkan stream atau mengarang jarak/status. Radar resmi BMKG tetap tersedia sebagai fallback dan batas kamera lalu lintas dijelaskan. Kamera terdekat, jarak, playback, serta uji feed tersedia/offline/error tetap tertunda sampai metadata/feed resmi yang aman ditautkan tersedia.
- Kedua fitur dapat dimatikan terpisah melalui `VITE_ENABLE_DIBI_HISTORY=false` dan `VITE_ENABLE_LIVE_CONDITIONS=false`.
- Validasi awal: 43 tes backend dan 21 tes frontend/data lulus; lint dan build lulus. Browser diuji pada desktop 1440×900 dan ponsel 391×844, termasuk data tersedia, filter kosong, kegagalan API 503 tanpa mengganggu panel skor, fallback radar, fitur nonaktif, dan tidak ada horizontal overflow.
- Worktree bersih; belum ada push atau deploy.

### 7.1 Wilayah Saya, favorit, bagikan risiko, checklist, dan offline

- [x] Tombol lokasi perangkat meminta lokasi hanya setelah tindakan pengguna, mencocokkan koordinat terhadap batas lokal di perangkat, dan tidak mengirim/menyimpan koordinat mentah.
- [x] Pengguna dapat menyimpan wilayah favorit dan melihatnya kembali setelah halaman dibuka ulang; kode wilayah lama yang tidak dikenal diabaikan dan diberi keterangan.
- [x] Tautan risiko memulihkan wilayah/tanggal/bahaya; tombol salin tautan dan WhatsApp menyertakan wilayah, bahaya, level, skor, tanggal, dan URL.
- [x] Checklist banjir/longsor menyesuaikan level, mencatat pilihan pengguna di perangkat, menunjukkan progres, dan menjelaskan bahwa checklist bukan penilaian admin atau pengganti arahan resmi.
- [x] Snapshot risiko API yang valid disimpan lokal; jika request gagal/offline, data ditandai fallback dan menampilkan waktu data sumber serta waktu snapshot. Cache tidak disebut live.
- [x] Uji penolakan izin, lokasi di luar Sumut, favorit lama, pemulihan tautan, checklist, live API (respons uji), dan fallback offline (API diblokir). Browser diuji pada desktop dan viewport ponsel 390×844; tanpa horizontal overflow.
- Validasi Paket 7.1: tes frontend/data, lint, dan build lulus. Backend API tidak berjalan pada smoke test browser; alur live diuji dengan respons API terkontrol dan error/fallback diuji dengan request API diblokir.

### 7.2 Riwayat kejadian per wilayah

- [x] Ringkasan banjir/longsor, filter jenis dan tahun, atribusi, lisensi, dan keterbatasan DIBI tampil di panel wilayah.
- [x] Tanggal/teks waktu sumber dipertahankan tanpa menebak zona waktu.
- [x] Kegagalan API riwayat tidak mengganggu panel skor.
- [ ] Setelah resolusi kecamatan/desa tersedia, tampilkan riwayat pada tingkat wilayah terdalam yang benar-benar didukung pemetaan DIBI; jangan mengarang pemetaan desa.

### 7.3 Lihat Kondisi Langsung

- [x] Fallback radar resmi BMKG dan penjelasan keterbatasan kamera tersedia.
- [x] Skema registri kamera memuat nama, koordinat, kode wilayah, pemilik, jenis akses, URL resmi, status, dan atribusi.
- [x] Verifikasi portal publik ITS Kota Medan dan kepemilikan oleh Dishub melalui halaman MedanHub dan berita resmi Pemko; tambahkan tautan HTTPS saja. Ini portal kota, bukan record kamera individual.
- [ ] Verifikasi record kamera individual beserta koordinat, kode wilayah, status, waktu pembaruan, dan izin tautan/embed. Host streaming hanya menampilkan status memuat dan tidak diakses lewat endpoint lain.
- [ ] Tampilkan kamera terdekat, jarak, pemilik/sumber, status online/offline, dan waktu pembaruan.
- [ ] Hanya satu video diputar dalam satu waktu; uji kamera tersedia, offline, error, dan wilayah tanpa kamera.
- [x] Jelaskan kamera lalu lintas hanya menunjukkan titik kamera, bukan kondisi seluruh wilayah, sungai, atau lereng.
- [x] Tidak mengakses CCTV pribadi, endpoint tersembunyi, atau pembatasan penyedia; tidak menjanjikan kamera untuk 33 kabupaten/kota.

### 7.4 Notifikasi Telegram dan WhatsApp

- [x] UI favorit menyediakan pilihan bahaya, ambang, kanal, dan checkbox persetujuan; aktivasi meminta pengguna memulai percakapan pada kanal resmi.
- [x] Pipeline publish mengirim hanya saat level meningkat mencapai ambang; ada deduplikasi per langganan/event, konkurensi serial, jeda konfigurabel, dan tiga percobaan terbatas.
- [x] Pesan memuat wilayah, bahaya, skor, level, tanggal, faktor, tindakan, waktu pembaruan, dan tautan website.
- [x] Tersedia status, perubahan pengaturan dengan konfirmasi ulang, berhenti melalui UI, `/stop` Telegram, atau `STOP` WhatsApp.
- [ ] Adapter Telegram memakai Bot API resmi dan token tetap di backend, tetapi username/token bot resmi tim belum tersedia untuk konfigurasi atau uji live.
- [ ] Integrasi WhatsApp Business memakai Graph API dan template resmi, tetapi akun/token/nomor/template yang disetujui belum tersedia untuk konfigurasi atau uji live.
- [x] Tes mock mencakup kenaikan, level tetap/turun, deduplikasi, provider gagal, tiga percobaan, dan status delivery. Uji kanal live serta alur berhenti melalui provider tertunda.

**Status: implementasi backend/UI dan tes mock tersedia; aktivasi operasional diblokir oleh dependensi akun resmi.** Query Supabase live pada 20 Desember 2026 mengembalikan `notification_subscriptions` dan `notification_deliveries` sebagai `NULL`, sehingga migration belum diterapkan. `NOTIFICATIONS_ENABLED` default `false`; endpoint pendaftaran menolak fitur/provider yang belum dikonfigurasi. Tidak ada nilai rahasia yang dibaca atau dicatat. Lanjutkan verifikasi live setelah tim mengisi `backend/.env`, menerapkan migration, dan mendaftarkan webhook resmi. Langkah dan query ada di [`docs/PAKET_7_NOTIFIKASI_LIVE.md`](PAKET_7_NOTIFIKASI_LIVE.md).

### 7.5 Resolusi kecamatan dan desa

- [x] Periksa sumber resmi BIG, edisi Juni 2026, metadata penggunaan, atribusi, batas redistribusi, jumlah administratif, dan query subset; keputusan penggunaan bernilai tambah dengan atribusi dan tanpa penjualan ulang data mentah dicatat di audit.
- [x] Ambil subset Sumut saja dari `KDPPUM='12'`; simpan per kabupaten/kota dan tampilkan atribusi BIG pada peta.
- [x] Validasi 33 kabupaten/kota, 455 `KDCPUM`, 6.108 fitur desa/kelurahan berkode, kode PUM, crosswalk nama ke kode BPS, dan geometri. Empat belas fitur `TIPADM=999` dikecualikan; dua geometri sumber yang tidak valid diperbaiki secara eksplisit.
- [x] Hitung statistik DEM GLO-30 dan kerentanan lokal untuk 455 kecamatan serta 6.108 desa/kelurahan. Banjir memakai elevasi rendah dan dataran landai; longsor memakai kemiringan >15° dan >25°.
- [ ] Petakan riwayat DIBI hanya sejauh granularitas sumber mendukung.
- [x] Hitung skor `formula-local-v1` untuk Hari Ini, Besok, dan Lusa dari titik representatif, hujan Open-Meteo, dan kerentanan DEM. Riwayat DIBI sengaja tidak dipetakan ke tingkat lokal karena granularitas sumber tidak mendukung.
- [x] Peta kabupaten/kota tetap menjadi ringkasan; pengguna dapat membuka kecamatan/desa, dan browser hanya memuat berkas kabupaten/kota yang dipilih.
- [x] Tampilkan warna risiko, skor/level, hujan target/akumulasi, faktor utama, waktu snapshot, resolusi, kepercayaan, serta atribusi BIG/Open-Meteo/DEM.
- [x] Tambahkan pencarian kecamatan/desa dengan nama induk, navigasi balik, status loading/error/retry, dan pesan batas penggunaan.
- [x] Uji pemilihan wilayah, pencarian, panel detail, drilldown kecamatan/desa, atribusi, fallback HTTP gagal, dan overflow di browser desktop; viewport emulasi ponsel tidak memiliki overflow horizontal.

**Status:** skor lokal Paket 7.5 telah diimplementasikan untuk 455 kecamatan dan 6.108 desa/kelurahan. Data DEM GLO-30 diaggregasi per poligon; titik cuaca Open-Meteo memakai titik representatif yang berada di dalam geometri. Formula lokal eksplisit tidak memakai DIBI karena pemetaan kejadian ke desa tidak didukung. Data adalah snapshot 20–22 Desember 2026, bukan live atau peringatan resmi. Peta lokal hanya dimuat per kabupaten/kota. Rujuk [`docs/PAKET_7_AUDIT_SUMBER_DAN_HAMBATAN.md`](PAKET_7_AUDIT_SUMBER_DAN_HAMBATAN.md) dan [`docs/SUMBER_DATA.md`](SUMBER_DATA.md).

### 7.6 Laporan warga dengan moderasi

- [x] Form laporan berisi wilayah, lokasi, jenis kejadian, waktu, keterangan, dan unggah foto JPEG/PNG opsional (maksimum 5 MiB; 20 MP).
- [x] Form warga tidak meminta lintang/bujur manual; lokasi perangkat hanya diminta setelah tombol ditekan, dan pin dapat dipilih/digeser pada peta.
- [x] Wilayah otomatis mengikuti pin dan tetap bisa dipilih; pin divalidasi terhadap batas Sumatera Utara serta kabupaten/kota pilihan. Izin lokasi ditolak tetap dapat menggunakan peta atau alamat/patokan; tanpa pin alamat disimpan dengan koordinat representatif yang jelas diberi label perkiraan.
- [x] Status awal `menunggu verifikasi`; laporan belum tampil publik sebelum disetujui admin.
- [x] Panel admin visual `/admin/laporan` memakai token `X-Admin-Token` dan mendukung melihat foto privat, menyetujui, menolak, meminta perbaikan, mencatat alasan, dan menghapus laporan/foto.
- [x] Persetujuan memeriksa ulang pin; pin tidak valid menonaktifkan tombol dengan alasan di dekatnya, sedangkan laporan Langkat valid dapat disetujui. Foto yang gagal dimuat tidak lagi menonaktifkan persetujuan tanpa penjelasan.
- [x] Uji browser desktop dan viewport HP 390 px: pilih pin, izin lokasi disetujui/ditolak, fallback alamat, tidak ada input koordinat manual, dan layout peta tidak meluber horizontal.
- [x] Server memeriksa format MIME dan signature gambar, menolak file rusak/animasi/terlalu besar, menghapus metadata melalui decode-reencode, serta tidak menyimpan nama file asli.
- [x] Foto masuk bucket Storage privat; signed URL hanya dibuat untuk laporan approved (publik, 60 detik) atau untuk admin (300 detik).
- [x] Cegah duplikasi berdasarkan wilayah, bahaya, jam kejadian, koordinat pembulatan, dan deskripsi ternormalisasi; batasi lima kiriman/IP/jam per proses.
- [x] Skema publik hanya membaca laporan `approved`; UI menampilkan sumber “laporan warga terverifikasi”.
- [x] Tes API end-to-end dengan fake store mencakup kirim foto, tidak tampil publik saat pending/ditolak, tampil setelah disetujui, akses tanpa token/token salah, foto invalid/terlalu besar, EXIF/GPS, duplikat, spam, dan penghapusan.
- [x] Tes frontend memastikan permintaan unggah memakai multipart/form-data dan tidak menimpa boundary `Content-Type`.
- [x] Migration diterapkan dan diverifikasi di Supabase SQL Editor: RLS aktif, SELECT publik hanya `approved`, hak tulis service role, bucket privat 5 MiB JPEG/PNG, RLS storage aktif tanpa policy object.
- [x] Uji live Supabase memakai foto JPEG dan PNG; cek EXIF/GPS hilang, URL object publik ditolak, status publik hanya setelah approve, reject tersembunyi, akses admin, invalid/oversized, duplikat, spam 429, dan delete.
- [x] Hapus seluruh laporan dan foto fixture uji setelah verifikasi; tidak ada fixture Paket 7.6 yang tertinggal.
- [x] Uji live Supabase terbaru: dua fixture berpin valid di Kab. Langkat berstatus pending dan tersembunyi untuk anon; satu disetujui lalu terlihat publik, satu ditolak dan tetap tersembunyi; kedua row dihapus dan ketiadaan row dikonfirmasi.
- [x] Validasi lengkap setelah perubahan: backend 79 tes, frontend 32 tes, lint, dan production build lulus.

**Status:** implementasi dan uji live pada project Supabase terkonfigurasi selesai. Validasi geometri mencegah pin di luar Sumut/salah kabupaten saat pengiriman dan persetujuan. UI diuji pada desktop dan viewport HP; pengujian HP berupa emulasi browser, bukan perangkat fisik. Fixture live sudah dibersihkan. Rate limit aplikasi tetap in-memory/per-process; gunakan lapisan WAF/proxy untuk multi-worker.

**Rekonsiliasi tes:** catatan penutupan 7.6 mencatat 32 tes frontend saat itu. Commit `ddb8633` menambahkan enam tes asisten, bukan menghapus tes; `npm test` kini menjalankan suite penuh. Angka 24 yang dilaporkan sebelumnya berasal dari subset skrip tes, bukan seluruh suite. Satu tes validasi data BIG ditambahkan dalam audit ini; bukti dan angka hasil terkini ada di [`docs/PAKET_7_AUDIT_SUMBER_DAN_HAMBATAN.md`](PAKET_7_AUDIT_SUMBER_DAN_HAMBATAN.md).

### 7.7 Tinggi muka air sungai dan sensor IoT

- [ ] Integrasikan data tinggi muka air resmi yang tersedia dan/atau sensor IoT tim melalui API/MQTT yang aman.
- [ ] Registri sensor/stasiun berisi nama, sungai, koordinat, wilayah, pemilik, satuan, ambang status, dan waktu pembaruan.
- [ ] Tampilkan nilai terakhir, tren, status normal/waspada/siaga/awas sesuai ambang sumber, serta status online/offline.
- [ ] Hubungkan status sungai ke penjelasan risiko banjir tanpa mengklaim hubungan yang tidak didukung data.
- [ ] Sensor yang belum terpasang atau belum mengirim data dinyatakan apa adanya; jangan membuat pembacaan simulasi yang tampak nyata.
- [ ] Uji data terlambat, sensor offline, nilai di luar rentang, autentikasi perangkat, dan kegagalan broker/API.

**Status: registri/import/validasi/UI siap menerima data resmi; live tetap tertunda.** Validator JSON/CSV menolak field yang hilang, koordinat invalid, threshold tidak berurutan, timestamp/status invalid, dan ID duplikat. Registri aplikasi tetap kosong dan UI menyatakan belum terhubung. Draf permintaan resmi tersedia di [`docs/PAKET_7_SENSOR_EVAKUASI_REQUEST.md`](PAKET_7_SENSOR_EVAKUASI_REQUEST.md), tetapi belum dikirim tanpa persetujuan Reski.

### 7.8 Titik evakuasi resmi terverifikasi BPBD

- [ ] Registri titik evakuasi hanya berasal dari data/dokumen resmi BPBD atau instansi berwenang.
- [ ] Setiap titik berisi nama, alamat/koordinat, wilayah, kapasitas bila tersedia, fasilitas bila tersedia, sumber, tanggal verifikasi, dan status aktif.
- [ ] Pengguna dapat melihat titik terdekat dari wilayah/lokasinya serta jaraknya.
- [ ] Titik yang belum terverifikasi tidak ditampilkan sebagai titik resmi.
- [ ] Uji wilayah dengan titik, tanpa titik, titik tidak aktif, dan data yang tanggal verifikasinya sudah lama.

**Status: registri/import/validasi/UI siap menerima data resmi; live tetap tertunda.** Validator memerlukan koordinat, wilayah, status, sumber, tanggal verifikasi, kapasitas/fasilitas, dan atribusi. Registri tetap kosong; lokasi crowdsourcing atau tebakan tidak diberi label resmi. Draf permintaan resmi tersedia tetapi belum dikirim tanpa persetujuan Reski.

### 7.9 Model ML harian tervalidasi

- [x] Bangun dataset wilayah-hari DIBI dan hujan ERA5 yang tanggalnya sejajar.
- [x] Deduplicasi ID sumber, validasi wilayah/tanggal/nilai, serta bedakan record tercatat dari tanggal tanpa record; dokumentasikan bahwa negatif bukan ketiadaan kejadian.
- [x] Gunakan hujan 1/3/7 hari sebelum target, riwayat DIBI sebelum target, kerentanan DEM, dan fitur musiman tanpa kebocoran tanggal target/masa depan.
- [x] Fit 2015–2019, kalibrasi sigmoid 2020–2021, uji 2022–2025; bandingkan dengan persistensi 7 hari serta bobot formula-v1 dengan observasi trailing.
- [x] Laporkan precision, recall, F1, PR-AUC, Brier/calibration bins, confusion matrix, positif uji, dan feature importance; artefak/model version dibuat ulang lewat pipeline.
- [x] Pertahankan `mlScore` null dan formula-v1 operasional karena hasil threshold 0,5 tidak mendeteksi positif dan target bukan kejadian terverifikasi.
- [x] Halaman Metode, README, `backend/README.md`, dan `docs/SUMBER_DATA.md` menjelaskan hasil, lisensi/atribusi, reproduksi, dan batasan.

**Hasil uji aktual:** 131.769 baris per bahaya. Banjir: 709 hari positif keseluruhan; 402 positif dari 47.850 baris uji. Longsor: 113 hari positif keseluruhan; 46 positif uji. Di threshold 0,5, Logistic Regression dan Random Forest sama-sama menghasilkan 0 true positive untuk kedua bahaya. PR-AUC Logistic/Random Forest: banjir 0,0273/0,0219; longsor 0,0023/0,0021. Formula-v1 trailing (threshold 26/100) punya recall 0,3955 banjir dan 0,4130 longsor, namun precision hanya 0,0231 dan 0,0035. Lihat confusion matrix dan Brier aktual di [laporan evaluasi](../public/data/ml-daily-reported-events-evaluation.json).

### 7.10 Chatbot mitigasi dan klasifikasi foto moderator

- [x] Asisten deterministik `/asisten` menjawab dari bagian panduan, halaman metode, serta record risiko API yang diminta saat pertanyaan; tiap jawaban menyertakan tautan sumber.
- [x] Pertanyaan di luar cakupan/evakuasi diarahkan ke BPBD/BMKG; keadaan darurat disarankan menghubungi petugas, dan 112 hanya disebut bila layanan tersedia di wilayah.
- [x] Tidak memakai LLM/provider, tidak menghitung skor, menolak simulasi sebagai kondisi aktual, dan memberi fallback transparan saat API gagal atau hanya tersedia cache.
- [ ] Klasifikasi foto membantu moderator menandai dugaan banjir/longsor/bukan kejadian beserta tingkat keyakinan.
- [x] Keputusan publikasi tetap pada admin; asisten menyatakan belum ada klasifikasi foto otomatis dan tidak menyatakan laporan valid.
- [x] Tes helper mencakup panduan per bahaya/fase, darurat, data risiko fallback/simulasi, API gagal, registry evakuasi yang belum tersedia, dan klasifikasi foto yang belum tersedia.

**Status: chatbot selesai secara deterministik; klasifikasi foto belum tersedia.** Tidak ada dataset foto berlabel dan model yang tervalidasi untuk banjir/longsor/bukan kejadian. Jangan mengunggah foto laporan ke provider pihak ketiga atau menampilkan tebakan confidence sebagai hasil moderasi; perlukan dataset berizin, evaluasi moderator, dan persetujuan privasi terlebih dahulu.

### Ketergantungan eksternal yang harus dipenuhi tim

- Token bot Telegram serta akses WhatsApp Business Platform/provider resmi.
- Sumber data kecamatan/desa BIG telah dipilih dengan atribusi; faktor dan skor kecamatan/desa masih perlu sumber/validasi.
- Kamera publik dengan pemilik, akses, lokasi, dan ketentuan yang terverifikasi.
- Data titik evakuasi resmi BPBD/instansi dan tanggal verifikasinya.
- Data tinggi muka air resmi atau perangkat sensor IoT yang benar-benar terpasang dan mengirim data.
- Akun admin/moderator dan penyimpanan foto yang aman.
- Provider LLM final dan API key untuk uji nyata.
- Data foto berlabel dengan hak penggunaan dan persetujuan privasi untuk classifier moderator.
- Validasi kejadian/ketiadaan harian di luar record DIBI; pasangan cuaca ERA5 historis sudah disiapkan untuk eksperimen, tetapi tidak mengatasi label negatif yang lemah.

### Aturan penyelesaian Paket 7

- Kerjakan subpaket dalam commit lokal terpisah dan laporkan file berubah, perilaku baru, sumber data, tes, hasil tes, commit, serta ketergantungan yang belum terpenuhi.
- Setiap fitur diuji pada HP dan desktop serta tidak boleh merusak peta, skor, panel detail, panduan, dan halaman Metode.
- Fitur yang menunggu data/persetujuan eksternal dibangun sampai integrasinya siap, tetapi tidak boleh diklaim live sebelum sumber nyata terhubung dan terverifikasi.
- Jangan masuk Paket Kerja 8 sebelum seluruh subpaket selesai atau ketergantungan eksternalnya terbukti tidak tersedia dan statusnya didokumentasikan secara jujur.
- Jangan push atau deploy selama Paket 7; deploy tetap dilakukan terakhir pada Paket Kerja 8.

---

## 11A. Paket kerja 8 — Finalisasi, deploy terakhir, dan pengumpulan

Paket ini adalah paket terakhir setelah pengembangan penuh Paket Kerja 7.

### Tugas

- [ ] Bekukan fitur; hanya perbaiki bug fungsi utama.
- [ ] Jalankan lint, build, tes backend, tes frontend, dan uji lokal menyeluruh.
- [ ] Uji provider LLM nyata dengan batas panggilan kecil sebelum refresh penuh.
- [ ] Deploy frontend dan backend pada tahap terakhir.
- [ ] Uji live demo dari HP, laptop, dan mode incognito.
- [ ] Uji refresh rute, API gagal, backend tidur, data kosong, offline, notifikasi, moderasi, dan fallback.
- [ ] Selesaikan README final.
- [ ] Selesaikan proposal PDF enam bagian.
- [ ] Rekam video demo cadangan dari versi final.
- [ ] Siapkan presentasi 10 menit dan latihan tanya jawab 5 menit.
- [ ] Lengkapi administrasi: KTM, screenshot Instagram, pembayaran, nama kelompok, asal kampus, ketua/anggota, dan format nama file.
- [ ] Kumpulkan proposal, link live demo/video, dan repo publik sebelum 28 Desember 2026.
- [ ] Simpan bukti pengumpulan dan catat commit versi final.
- [ ] Setelah deadline, jangan ubah source code tanpa persetujuan panitia.

### Keputusan dan akses yang harus diisi tim

- Nama kelompok, asal kampus, anggota, dan ketua tim.
- Platform deploy final dan akses loginnya.
- Provider LLM final dan API key.
- Akses Telegram/WhatsApp resmi.
- Data BPBD, kamera, tinggi muka air/sensor, dan batas kecamatan/desa.
- Status akhir ML harian sebagai skor live, pendamping, atau pembanding berdasarkan evaluasi.

### Selesai bila

Seluruh fitur Paket 7 yang sumbernya tersedia berfungsi, ketergantungan eksternal yang belum tersedia dinyatakan apa adanya, live demo aktif, repo publik siap, proposal PDF dan video cadangan selesai, administrasi lengkap, dan seluruh berkas sudah terkumpul.

---

## 12. Jadwal kerja 20–28 Desember 2026

Paket Kerja 0–6 dan awal Paket Kerja 7 sudah selesai secara lokal pada 20 Desember 2026. Sisa jadwal dipakai untuk pengembangan penuh Paket 7, administrasi paralel, lalu Paket 8. Deploy tetap terakhir.

### 20 Desember — Kunci cakupan penuh dan mulai 7.1

- Perbarui dokumen ini menjadi cakupan pengembangan penuh.
- Selesaikan Wilayah Saya, favorit, bagikan risiko, checklist, dan offline.
- Mulai pengumpulan akses/data eksternal: Telegram, WhatsApp resmi, batas kecamatan/desa, kamera, BPBD, tinggi muka air/sensor, dan provider LLM.
- Administrasi: nama kelompok, kampus, ketua/anggota, KTM, screenshot Instagram, dan pembayaran.

**Checkpoint:** 7.1 teruji dan daftar ketergantungan eksternal memiliki penanggung jawab serta status yang jelas.

### 21 Desember — Notifikasi dan resolusi wilayah

- Paket 7.4 notifikasi Telegram dan WhatsApp.
- Paket 7.5 batas, kode, DEM, dan skor kecamatan/desa.
- Lanjutkan verifikasi kamera untuk 7.3.

**Checkpoint:** notifikasi naik level teruji dan peta dapat diperdalam ke kecamatan/desa dengan data berlisensi.

### 22 Desember — Laporan warga dan moderasi

- Paket 7.6 form laporan, unggah foto aman, panel admin, dan moderasi.
- Uji keamanan, spam, duplikasi, dan privasi pelapor.

**Checkpoint:** laporan hanya tampil publik setelah disetujui admin.

### 23 Desember — Sungai, IoT, dan titik evakuasi

- Paket 7.7 tinggi muka air/sensor IoT.
- Paket 7.8 titik evakuasi resmi BPBD/instansi.
- Tutup verifikasi kamera 7.3 sejauh sumber nyata tersedia.

**Checkpoint:** status sungai/sensor dan titik evakuasi tampil hanya dari sumber terverifikasi.

### 24 Desember — ML harian

- Paket 7.9 dataset wilayah-tanggal, validasi label, pelatihan, evaluasi temporal, kalibrasi, dan perbandingan dengan formula-v1/persistensi.
- Tentukan status ML harian berdasarkan bukti evaluasi.

**Checkpoint:** metrik, feature importance, keterbatasan, dan keputusan penggunaan ML terdokumentasi.

### 25 Desember — Chatbot, klasifikasi foto, dan integrasi penuh

- Paket 7.10 chatbot mitigasi dan klasifikasi foto moderator.
- Integrasikan seluruh subpaket Paket 7 ke peta, panel detail, panduan, dan metode.
- Uji HP/desktop, error state, offline, dan aksesibilitas.

**Checkpoint:** seluruh fitur Paket 7 yang sumbernya tersedia dapat didemokan sebagai satu produk.

### 26 Desember — Penyelesaian dan bukti Paket 7

- Selesaikan perbaikan Paket 7 yang masih dapat dikerjakan lokal.
- Tutup atau dokumentasikan hambatan eksternal secara jujur.
- Jalankan tes backend/frontend, lint, build, dan uji HP/desktop.
- Jangan deploy atau push.

**Checkpoint:** Paket 7 selesai atau diblokir oleh dependensi eksternal yang terdokumentasi.

### 27 Desember — Paket 8: deploy terakhir dan QA

- Bekukan fitur.
- Uji provider LLM nyata secara terbatas, lalu refresh penuh bila aman.
- Deploy frontend dan backend hanya setelah Reski memerintahkan.
- Uji live demo, API gagal, backend tidur, refresh rute, notifikasi, moderasi, dan fallback dari perangkat/jaringan berbeda.
- Finalisasi proposal, README, video, dan presentasi.

**Checkpoint:** live demo stabil dan siap direkam.

### 28 Desember — Pengumpulan dan penyimpanan bukti submit

- Simpan proposal PDF, README, video, naskah presentasi, screenshot, log tes, dan bukti live.
- Rekam bukti submit dan pastikan tidak ada secret atau `.env` dalam repository.
- Kumpulkan hasil pengecekan Muse setelah push oleh Reski.

**Checkpoint:** bukti pengumpulan lengkap dan dapat diaudit.
- Periksa nama file dan seluruh administrasi.

**Checkpoint:** proposal, repo, demo, dan video menceritakan produk yang sama.

### 28 Desember — Pengumpulan

- Submit pagi/siang, bukan menunggu malam.
- Buka proposal, repo, demo, dan video dalam mode incognito.
- Simpan bukti pengumpulan dan commit final.
- Setelah deadline, jangan ubah source code tanpa persetujuan panitia.

---

## 13. Pembagian kerja

### Orang 1 — Frontend, peta, dan pengalaman pengguna

- Paket Kerja 0, 6, 7.1, 7.2, 7.3, dan tampilan 7.5–7.8.
- Deploy frontend pada Paket 8.
- Pengujian mobile/responsif/offline.
- Video demo bersama Orang 3.

### Orang 2 — Backend, database, notifikasi, dan integrasi data

- Paket Kerja 1, 2, 3, 7.4, 7.6, dan 7.7.
- Open-Meteo, BNPB/DIBI, Copernicus DEM GLO-30, batas kecamatan/desa, kamera, tinggi muka air/IoT, dan titik evakuasi.
- Supabase, FastAPI, moderasi, fallback, deploy backend.

### Orang 3 — Model risiko, AI, proposal, README

- Paket Kerja 4, 5, 7.9, dan 7.10 bersama Orang 2.
- Evaluasi ML harian, chatbot, klasifikasi foto, dan halaman metode.
- Proposal, README, naskah presentasi, bank pertanyaan juri, dan administrasi bersama ketua tim.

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
VITE_ENABLE_DIBI_HISTORY=
VITE_ENABLE_LIVE_CONDITIONS=
```

Hanya kunci publik/anon yang boleh masuk frontend, dengan Row Level Security yang benar.

### Environment variable backend

```text
SUPABASE_URL=
SUPABASE_ANON_KEY=
SUPABASE_SERVICE_ROLE_KEY=
LLM_PROVIDER=
GROQ_API_KEY=
GEMINI_API_KEY=
LLM_MODEL=
TELEGRAM_BOT_TOKEN=
WHATSAPP_PROVIDER_API_KEY=
WHATSAPP_PHONE_NUMBER_ID=
IOT_MQTT_URL=
IOT_MQTT_USERNAME=
IOT_MQTT_PASSWORD=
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
6. **Potensi Pengembangan** — perluasan cakupan kamera/sensor/titik evakuasi terverifikasi, kerja sama BPBD dan pemerintah daerah, peningkatan validasi ML, serta ekspansi provinsi. Fitur Paket 7 yang sudah dibangun dijelaskan sebagai hasil implementasi, bukan potensi.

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
2. Buka peta, gunakan Wilayah Saya/favorit, dan tunjukkan wilayah risiko tertinggi.
3. Perdalam wilayah ke kecamatan/desa dan pilih satu lokasi.
4. Jelaskan skor, hujan, faktor pendorong, riwayat DIBI, kondisi langsung, sungai/IoT, dan saran tindakan.
5. Ganti Hari Ini/Besok/Lusa dan Banjir/Longsor; tunjukkan checklist kesiapsiagaan dan bagikan risiko.
6. Tunjukkan notifikasi Telegram/WhatsApp, laporan warga terverifikasi, titik evakuasi, dan chatbot.
7. Buka halaman Metode: data, rumus, ML harian, metrik, feature importance, LLM, validator, dan fallback.
8. Tunjukkan simulator skenario dan panduan mitigasi.
9. Jelaskan keterbatasan sumber eksternal dan rencana perluasan cakupan terverifikasi.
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
- Bagaimana skor kabupaten/kota diperdalam ke kecamatan/desa dan apa tingkat kepercayaan datanya?
- Bagaimana notifikasi Telegram/WhatsApp mencegah spam dan memperoleh persetujuan pengguna?
- Bagaimana laporan warga dimoderasi dan privasi pelapor dilindungi?
- Dari mana data kamera, tinggi muka air/IoT, dan titik evakuasi berasal?
- Bagaimana lisensi data dan peta dipenuhi?
- Apa keterbatasan terbesar sistem?

---

## 16. Checklist akhir sebelum submit

### Produk

- [ ] Peta 33 kabupaten/kota tampil dan dapat diperdalam ke kecamatan/desa.
- [ ] Data hujan live atau fallback berlabel.
- [ ] Skor banjir/longsor berasal dari pipeline.
- [ ] Faktor pendorong sesuai data.
- [ ] Penjelasan dan saran tindakan tampil.
- [ ] Wilayah Saya, favorit, bagikan risiko, checklist, dan offline berfungsi.
- [ ] Riwayat DIBI dan kondisi langsung/radar berfungsi; status kamera dinyatakan apa adanya.
- [ ] Notifikasi Telegram dan WhatsApp berfungsi melalui kanal resmi.
- [ ] Laporan warga hanya tampil setelah moderasi.
- [ ] Tinggi muka air/IoT dan titik evakuasi hanya berasal dari sumber terverifikasi.
- [ ] Panduan mitigasi lengkap.
- [ ] Halaman metode jujur dan lengkap.
- [ ] ML harian dan metrik asli tersedia; status penggunaannya sesuai evaluasi.
- [ ] LLM teruji dengan provider nyata dan memiliki fallback template.
- [ ] Chatbot dan klasifikasi foto moderator berfungsi dengan batas yang jelas.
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
Kamu melanjutkan SiagaSumut sebagai produk penuh berdasarkan
Konsep_SiagaSumut.txt dan docs/LANJUTAN_DARI_CAPAIAN.md.

Paket Kerja 0–6 selesai secara lokal. Awal Paket Kerja 7 selesai
dalam commit lokal 434e76c: riwayat DIBI berfungsi dan Lihat
Kondisi Langsung baru menyediakan fallback radar BMKG karena
kamera publik belum terverifikasi.

Tidak ada lagi kategori “setelah lomba” dan tidak ada target MVP.
Selesaikan seluruh subpaket Paket Kerja 7 sebelum Paket Kerja 8.
Deploy dilakukan terakhir pada Paket Kerja 8.

Aturan:
1. Kerjakan subpaket 7.1–7.10 dan pertahankan progres yang sudah selesai.
2. Jangan mengklaim mock/simulasi sebagai live atau placeholder sebagai hasil ML.
3. Skor adalah estimasi tingkat risiko, bukan prediksi pasti.
4. LLM hanya memparafrase fakta terstruktur, wajib divalidasi, dan memiliki fallback template.
5. Jangan commit secret, token, API key, atau .env.
6. Jangan mengarang kamera, data BPBD, titik evakuasi, pembacaan sensor, batas wilayah, label ML, atau persetujuan WhatsApp.
7. WhatsApp harus memakai Business Platform/provider resmi; laporan warga harus dimoderasi sebelum tampil publik.
8. Setiap perubahan harus diuji di HP dan desktop serta dijelaskan cara verifikasinya.
9. Dokumentasikan sumber data, lisensi, metrik, status integrasi, dan keterbatasan.
10. Jaga peta, skor, panel detail, panduan, dan metode tetap stabil.

Kerjakan satu subpaket dalam satu waktu, buat commit lokal terpisah,
dan laporkan:
- file yang diubah;
- perilaku baru;
- sumber data dan lisensinya;
- perintah pengujian;
- hasil pengujian;
- commit lokal;
- ketergantungan eksternal dan pekerjaan lanjutan.

Jangan push atau deploy selama Paket Kerja 7.
```

### Definition of done

Tugas selesai bila perilaku dapat didemokan, pengujian lulus, error state ditangani, dokumentasi diperbarui, tidak ada secret, tidak ada klaim menyesatkan, dan anggota tim lain dapat menjalankan serta menjelaskan perubahan tersebut.
