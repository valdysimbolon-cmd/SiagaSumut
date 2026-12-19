# Laporan Capaian Proyek SiagaSumut

**Tanggal pemeriksaan:** 19 Desember 2026
**Dasar pemeriksaan:** dokumen [Konsep_SiagaSumut.txt](./Konsep_SiagaSumut.txt), source code, data GeoJSON, konfigurasi proyek, dan hasil build/lint.

## 1. Ringkasan eksekutif

SiagaSumut saat ini sudah memiliki **prototipe frontend interaktif** untuk menyajikan peta risiko banjir dan longsor Sumatera Utara, panel informasi wilayah, panduan mitigasi, dan halaman metode. Peta memuat batas 33 kabupaten/kota dan beberapa interaksi utama yang diminta dalam konsep.

Namun, skor risiko, nilai curah hujan, perubahan prakiraan, serta penjelasan pada peta masih berbasis **data contoh statis dan simulasi di sisi frontend**. Sumber cuaca, agregat historis DIBI, dan statistik raster elevasi/slope GLO-30 kini tersedia secara lokal, tetapi belum dihubungkan ke skor yang tampil. Backend, database yang dipakai aplikasi, serta model Machine Learning/LLM yang benar-benar berjalan belum tersedia.

**Paket Kerja 1 selesai pada 19 Desember 2026:** koordinat representatif ditinjau manual, DIBI diberi metadata lisensi/filter/atribusi, batas GeoBoundaries dikunci pada snapshot, dan profil gabungan 33 wilayah divalidasi. **Paket Kerja 0** juga telah dirapikan: lint/build lulus, status simulasi dibuat lebih jelas, dan tampilan peta dibatasi ke Sumatera Utara. Backend/API Paket Kerja 2 menjadi langkah berikutnya; deployment publik tetap belum dilakukan.

### Estimasi kemajuan terhadap MVP: **sekitar 46%**

Nilai ini merupakan estimasi kemajuan fitur berdasarkan enam kelompok target MVP yang diberi bobot sama. Rinciannya:

| Kelompok target | Estimasi capaian |
|---|---:|
| Peta interaktif kabupaten/kota | 75% |
| Prakiraan risiko beberapa hari | 30% |
| Machine Learning | 0% |
| Penjelasan risiko | 45% |
| Panduan mitigasi | 100% |
| Metode, dokumentasi, dan kesiapan rilis | 25% |
| **Rata-rata sederhana** | **45,8% ≈ 46%** |

Persentase ini bukan ukuran kualitas visual, jumlah baris kode, ataupun ukuran kesiapan produksi. Angka digunakan untuk memperkirakan seberapa jauh fitur yang sudah tampak di source code memenuhi target MVP dalam dokumen konsep.

## 2. Capaian yang sudah diimplementasikan

### 2.1 Kerangka aplikasi dan teknologi

- Aplikasi frontend menggunakan **React** dan **Vite**.
- Navigasi antarhalaman menggunakan **React Router**.
- Styling menggunakan **Tailwind CSS**.
- Peta dibangun dengan **Leaflet** dan **React-Leaflet**.
- Grafik pada halaman metode menggunakan **Recharts**.
- Ikon antarmuka menggunakan **Lucide React**.
- Paket Supabase tercantum sebagai dependensi, tetapi dari source code yang diperiksa belum tampak dipakai untuk koneksi database atau layanan aplikasi.
- Struktur yang tampak pada source terdiri dari halaman utama, panduan, metode, komponen panel wilayah, data risiko simulasi, dan helper klasifikasi risiko.

File terkait: [package.json](./package.json), [App.jsx](./src/App.jsx), [main.jsx](./src/main.jsx).

### 2.2 Peta risiko Sumatera Utara

Halaman peta telah mengimplementasikan:

- Peta dasar OpenStreetMap melalui Leaflet.
- Batas wilayah kabupaten/kota dari file GeoJSON lokal.
- **33 fitur wilayah** pada GeoJSON; masing-masing memiliki kode BPS `CC_2` dan ID sumber GeoBoundaries `shapeID`.
- Pewarnaan peta berdasarkan empat tingkat: rendah, sedang, tinggi, dan sangat tinggi.
- Legenda skor 0–100 dengan rentang:
  - 0–25: Rendah (hijau)
  - 26–50: Sedang (kuning)
  - 51–75: Tinggi (oranye)
  - 76–100: Sangat tinggi (merah)
- Tooltip ketika pengguna mengarahkan pointer ke wilayah.
- Pemilihan wilayah dengan klik pada peta.
- Pencarian/pemilihan kabupaten atau kota melalui daftar.
- Penyesuaian tampilan peta ke wilayah yang dipilih.
- Filter untuk menampilkan risiko semua bencana, banjir, atau longsor.
- Tab Hari Ini, Besok, dan Lusa.
- Panel detail yang menampilkan skor, curah hujan contoh, skor banjir dan longsor, alasan risiko, serta saran tindakan.
- Pesan error jika file GeoJSON gagal dimuat.

File terkait: [HomePage.jsx](./src/pages/HomePage.jsx), [RegionDetailPanel.jsx](./src/components/RegionDetailPanel.jsx), [sumut-kabkota.geojson](./public/data/sumut-kabkota.geojson).

**Batas capaian peta:** interaksi peta sudah nyata, tetapi nilai risikonya belum berasal dari API atau model. Tab hari mengubah angka memakai penyesuaian tetap; bukan hasil prakiraan cuaca untuk tanggal tertentu. Angka-angka itu tidak boleh disampaikan sebagai kondisi aktual.

### 2.3 Data dan perhitungan risiko simulasi

Sumber data identitas/koordinat wilayah ada di [regions.js](./src/data/regions.js): 33 kode BPS, nama, tipe, titik cuaca representatif, dan elevasi titik. Dua titik interior generik diperbarui ke Panyabungan (`1202`) dan Lahomi (`1225`) setelah pemeriksaan manual; dua titik interior (`1201`, `1274`) dipertahankan setelah dicek di daratan dan dekat pusat administratif. Semua 33 titik berada di batas wilayah dan menunjukkan elevasi darat pada sampel GLO-30.

Batas GeoJSON lokal telah diganti dari GADM ke subset GeoBoundaries ADM2 dengan lisensi CC BY 3.0 IGO, dipadankan ke kode BPS. Open-Meteo Forecast API berhasil diuji untuk 33 koordinat dan fixture offline tersimpan di `tests/fixtures/open-meteo-forecast-sample.json`; elevasi Copernicus GLO-90 juga tersedia sebagai sampel pada titik representatif. Fixture cuaca dan elevasi titik **belum dipakai menghitung skor peta**. Statistik GLO-30 raster sudah tersedia terpisah sebagai indeks topografi awal, tetapi juga belum dipakai oleh aplikasi.

Detail asal, tanggal akses, lisensi, atribusi, dan keterbatasan sumber ada di [SUMBER_DATA.md](./docs/SUMBER_DATA.md).

Ekspor DIBI yang diberikan pengguna mencakup 785 catatan banjir dan 118 catatan longsor (2015–2025), dengan filter Sumatera Utara dan jenis Banjir/Tanah Longsor. Lisensi ODC-By 1.0, tanggal unduh (berdasarkan timestamp file), URL sumber, dan atribusi BNPB/DIBI dicatat di README dan [SUMBER_DATA.md](./docs/SUMBER_DATA.md). Catatan diagregasi berdasarkan nama wilayah ke kode BPS karena kode DIBI berbeda urutannya; nilai `0.5` dipertahankan.

Raster Copernicus DEM GLO-30 juga telah diproses menjadi statistik elevasi/slope dan dua indeks penyaringan DEM-only di [dem-susceptibility-glo30.json](./backend/data/processed/dem-susceptibility-glo30.json). Profil gabungan [region-profiles-2015-2025-glo30.json](./backend/data/processed/region-profiles-2015-2025-glo30.json) menyatukan 33 wilayah, riwayat DIBI, metrik DEM, dan indeks susceptibility. Indeks belum dikalibrasi terhadap hidrologi/kejadian historis (Paket Kerja 3–4) dan belum dipakai aplikasi (Paket Kerja 2/3/6); Mode Simulasi tetap ditampilkan.

Source code menyediakan profil dasar untuk 33 kode wilayah, berisi nilai contoh risiko banjir, risiko longsor, dan curah hujan. Saat peta meminta data untuk suatu wilayah, aplikasi membentuk hasil yang mencakup:

- skor banjir;
- skor longsor;
- skor keseluruhan;
- curah hujan;
- bencana dominan;
- penjelasan singkat;
- daftar saran tindakan.

Skor keseluruhan yang ditampilkan dihitung dengan memilih nilai yang lebih tinggi antara skor banjir dan skor longsor. Data untuk besok/lusa diperoleh dengan menambah atau mengurangi nilai tetap dari skor dasar, kemudian nilainya dibatasi dalam rentang tertentu. Bila kode wilayah tidak dikenali, helper menyediakan nilai fallback.

File terkait: [mockRiskData.js](./src/data/mockRiskData.js), [riskHelpers.js](./src/utils/riskHelpers.js).

**Makna status:** fungsi di atas berguna untuk demonstrasi UI dan alur interaksi. Karena profil dan pergeseran hari ditetapkan di kode, ini bukan hasil pengukuran lapangan, prakiraan cuaca, ataupun prediksi bencana yang tervalidasi.

### 2.4 Penjelasan risiko dan saran tindakan

- Panel wilayah menyediakan bagian “Kenapa Risikonya Segini?”.
- Penjelasan dibuat dalam beberapa template sesuai rentang skor dan jenis risiko dominan.
- Saran tindakan berubah sesuai tingkat risiko dan jenis bencana dominan.
- Panel memiliki tautan menuju panduan mitigasi lengkap.

File terkait: [RegionDetailPanel.jsx](./src/components/RegionDetailPanel.jsx), [mockRiskData.js](./src/data/mockRiskData.js).

**Batas capaian:** penjelasan saat ini adalah template berbasis skor contoh. Belum ditemukan permintaan ke LLM, pipeline penjelasan dari model, ataupun kontribusi faktor aktual yang diturunkan dari data cuaca/topografi/riwayat kejadian.

### 2.5 Panduan mitigasi

Halaman panduan menyediakan dua kategori:

- **Banjir**
- **Tanah longsor**

Untuk masing-masing bencana, panduan dibagi menjadi:

- langkah sebelum bencana;
- langkah saat bencana;
- langkah setelah bencana.

Halaman juga menampilkan nomor panggilan darurat sebagai tautan telepon, serta pengingat untuk mengikuti informasi dan arahan resmi.

File terkait: [MitigationPage.jsx](./src/pages/MitigationPage.jsx).

**Penilaian:** fitur panduan statis ini sudah sesuai dengan inti target mitigasi MVP pada tingkat implementasi antarmuka dan konten yang tersedia di aplikasi.

### 2.6 Halaman metode dan simulator

Halaman metode memiliki:

- penjelasan umum tentang skor risiko 0–100;
- bagian yang menerangkan konsep Machine Learning dan penjelasan otomatis;
- simulator *what-if* untuk banjir dan longsor;
- slider curah hujan, kerentanan wilayah/topografi, dan riwayat kejadian;
- hasil skor, label tingkat risiko, indikator visual, dan penjelasan skenario;
- grafik bobot faktor risiko;
- daftar sumber data yang direncanakan/disebutkan;
- disclaimer bahwa informasi bukan pengganti peringatan BMKG atau BPBD;
- keterangan resolusi wilayah kabupaten/kota.

Rumus simulator yang tertulis di frontend adalah rumus berbobot. Untuk skenario banjir, bobotnya 55% hujan, 25% kerentanan medan, dan 20% riwayat. Untuk skenario longsor, bobotnya 45% hujan, 40% medan, dan 15% riwayat. Nilai simulator dibatasi ke rentang 5–99.

File terkait: [MethodPage.jsx](./src/pages/MethodPage.jsx), [riskHelpers.js](./src/utils/riskHelpers.js).

**Batas capaian:** simulator tersebut merupakan perhitungan frontend untuk menguji skenario, bukan bukti model risiko operasional. Grafik feature importance memakai angka statis dan belum tersinkron dengan pelatihan model atau metadata dari database.

### 2.7 Antarmuka dan navigasi

- Header menyediakan navigasi ke Peta, Panduan, dan Metode.
- Halaman menggunakan layout responsif melalui kelas styling untuk ukuran layar yang berbeda.
- Panel detail wilayah menyesuaikan bentuk tampilan untuk layar kecil dan besar.
- Legenda, filter, pencarian, dan panel detail mendukung alur demo dari peta ke informasi risiko dan panduan.

File terkait: [App.jsx](./src/App.jsx), [HomePage.jsx](./src/pages/HomePage.jsx), [RegionDetailPanel.jsx](./src/components/RegionDetailPanel.jsx), [MitigationPage.jsx](./src/pages/MitigationPage.jsx), [MethodPage.jsx](./src/pages/MethodPage.jsx).

## 3. Perbandingan lengkap dengan target pada konsep

### 3.1 Fitur inti MVP

| Target konsep | Status | Bukti dan gap |
|---|---|---|
| Peta risiko interaktif per 33 kabupaten/kota | **Sebagian besar tercapai** | GeoJSON berisi 33 wilayah dan peta memiliki interaksi, pencarian, pemilihan, zoom, tooltip, dan legenda. Skor dan warnanya tetap berbasis data simulasi. |
| Kode warna rendah, sedang, tinggi, sangat tinggi | **Tercapai untuk UI** | Helper dan legenda memakai empat kelas skor. Belum berarti kelas risiko tersebut valid terhadap kondisi lapangan. |
| Prakiraan Hari Ini/Besok/Lusa | **Sebagian** | Tab dan perubahan nilai ada. Belum ada prakiraan dari Open-Meteo/BMKG atau pemetaan berdasarkan tanggal dan lokasi nyata. |
| Alasan tingkat risiko | **Sebagian** | Panel menampilkan penjelasan yang mudah dibaca, tetapi dibuat dari template dan nilai contoh. |
| Panduan sebelum, saat, dan sesudah bencana | **Tercapai** | Tersedia untuk banjir dan tanah longsor. |
| Halaman tentang metode, data, dan keterbatasan | **Sebagian** | Halaman tersedia dan memuat disclaimer, tetapi sumber data serta metode yang diklaim belum terhubung ke implementasi data/model aktual. |

### 3.2 AI dan metode risiko

| Target konsep | Status | Catatan |
|---|---|---|
| Model ML yang dilatih dengan dataset historis | **Belum ditemukan** | Ekspor dan agregat riwayat DIBI tersedia, tetapi belum ada pasangan cuaca/label harian yang memadai, kode pelatihan, artefak model, evaluasi, atau inference. |
| Metrik evaluasi akurasi/precision/recall | **Belum** | Tidak tampak hasil evaluasi model. |
| Feature importance dari model | **Belum** | Grafik tersedia, tetapi angkanya statis; bukan output model yang terlatih. |
| Perbandingan model ML dan rumus manual | **Belum** | Simulator rumus berbobot ada, tetapi belum ada model ML sebagai pembanding. |
| LLM untuk penjelasan otomatis | **Belum ditemukan** | Tidak tampak integrasi LLM. Penjelasan aplikasi menggunakan template lokal. |
| Rumus berbobot sebagai fallback | **Sebagian** | Ada rumus di simulator dan profil risiko mock. Belum menjadi backend atau pipeline produksi yang memakai data terverifikasi. |
| Chatbot RAG | **Belum** | Belum tampak antarmuka atau integrasi chatbot. Fitur ini juga bersifat opsional dalam konsep. |

### 3.3 Sumber data dan arsitektur

| Target konsep | Status | Catatan |
|---|---|---|
| Open-Meteo/BMKG untuk prakiraan dan curah hujan | **Akses diuji, belum terintegrasi ke skor** | Open-Meteo diuji untuk 33 lokasi; ada fixture offline. Frontend belum membaca prakiraan untuk mewarnai peta. |
| DIBI/BNPB untuk riwayat bencana | **Ekspor divalidasi dan diagregasi; belum terintegrasi** | 785 catatan banjir dan 118 catatan longsor (2015–2025) dipetakan ke 33 kode BPS; agregat tahunan dan dampak tersedia lokal, belum dipakai skor atau label ML. |
| Elevasi/DEM dan lereng | **Statistik DEM tersedia; belum terintegrasi/terkalibrasi** | Copernicus GLO-30 direproject ke EPSG:32647 dan slope dihitung untuk 33 kode BPS; indeks elevasi rendah/lereng bersifat heuristik DEM-only, bukan prediksi tervalidasi. |
| OpenStreetMap dan batas administrasi | **Sebagian besar** | Tile OpenStreetMap dan 33 geometri GeoBoundaries dengan atribusi/lisensi terdokumentasi tersedia. |
| Backend untuk mengambil dan mengolah data berkala | **Belum ditemukan** | Struktur proyek yang diperiksa berfokus pada frontend. |
| Database | **Belum ditemukan penggunaannya** | Dependensi Supabase ada, tetapi belum tampak pemakaian di source. |
| API frontend ke backend | **Belum ditemukan** | Panggilan `fetch` yang tampak digunakan untuk memuat GeoJSON lokal, bukan API risiko. |

### 3.4 Fitur tambahan

Fitur berikut belum tampak pada source yang diperiksa dan memang ditempatkan sebagai tambahan/opsional dalam konsep:

- laporan warga beserta lokasi dan foto;
- verifikasi laporan oleh admin;
- notifikasi Telegram;
- chatbot asisten kebencanaan;
- riwayat kejadian per wilayah;
- klasifikasi foto laporan;
- resolusi kecamatan/desa;
- integrasi sensor IoT atau kanal WhatsApp.

## 4. Dasar perhitungan persentase

Estimasi kemajuan menggunakan rata-rata enam kelompok target MVP berikut:

1. **Peta interaktif — 75%**
   Geometri 33 wilayah, warna, pencarian, klik, tooltip, filter, dan panel tersedia. Pengurangan nilai terutama karena skor belum memakai data aktual.
2. **Prakiraan — 30%**
   Kontrol tiga hari dan perubahan angka sudah ada, tetapi sifatnya pergeseran angka tetap tanpa API prakiraan.
3. **Machine Learning — 0%**
   Belum ditemukan implementasi model terlatih, data latih, evaluasi, atau inference.
4. **Penjelasan — 45%**
   Penjelasan dan saran tindakan tampil dalam bahasa sederhana, tetapi masih berbasis template dan simulasi.
5. **Mitigasi — 100%**
   Konten panduan banjir/longsor tersedia untuk tiga fase serta tersambung dari panel risiko.
6. **Metode, dokumentasi, dan rilis — 25%**
   Halaman metode, disclaimer, README proyek, dan dokumentasi sumber tersedia. Proposal PDF dan bukti deployment belum tersedia.

Rumus rata-rata:

```text
(75 + 30 + 0 + 45 + 100 + 25) / 6 = 45,8% ≈ 46%
```

Estimasi MVP tetap sekitar 46% setelah Paket Kerja 1 ditutup: penyelesaian pengumpulan/profil data belum mengaktifkan prediksi aktual. Skor pada peta masih simulasi sampai pipeline dan integrasi paket berikutnya selesai.

Persentase akan berubah apabila bobot disepakati berbeda. Karena konsep menekankan integrasi data dan ML sebagai bagian MVP, capaian terhadap **produk prediksi berbasis data** lebih rendah daripada capaian terhadap **prototipe frontend**.

## 5. Hasil pemeriksaan teknis

Pemeriksaan dilakukan setelah dependensi dipulihkan berdasarkan lockfile.

| Pemeriksaan | Hasil |
|---|---|
| `npm run build` | **Lulus** — Vite berhasil membuat build produksi. |
| Ukuran bundle | **Lulus tanpa peringatan ukuran** — berkas JavaScript utama sekitar 461,47 kB setelah minifikasi, di bawah ambang peringatan 500 kB. |
| `npm run lint` | **Lulus** — dua error ESLint `no-useless-assignment` yang ditemukan pada pemeriksaan awal sudah diperbaiki. |
| Validasi jumlah GeoJSON | **Lulus** — ditemukan 33 fitur, dengan `CC_2` dan `GID_2` pada 33 fitur. |
| `npm run test:regions` | **Lulus** — 4 tes memvalidasi 33 kode, kecocokan kode/geometri, titik di dalam wilayah, field risiko belum terverifikasi yang tetap kosong, dan fixture cuaca 33 lokasi. |
| Production preview lokal | **Lulus** — halaman utama dan navigasi langsung ke `/panduan` serta `/metode` merespons. Belum diuji pada deployment publik. |
| Responsivitas dasar | **Lulus** — peta dan kontrol tampil pada viewport HP (375 px), tablet (768 px), laptop (1366 px), dan monitor lebar (1920 px); tidak ditemukan horizontal overflow. |

Metadata proyek sekarang menetapkan Node `>=22.12.0` melalui `package.json` dan `.nvmrc`. Lingkungan pemeriksaan masih menggunakan Node.js `v20.19.6`, sehingga build lokal berhasil tetapi kesesuaian runtime Node 22 belum diverifikasi di mesin ini.

Konfigurasi rewrite untuk SPA Vercel tersedia di `vercel.json`. Preview production lokal menguji navigasi langsung, tetapi link preview publik tetap memerlukan akun/proyek deployment.

## 6. Kesiapan kompetisi dan kelengkapan proyek

### Sudah tersedia

- Antarmuka frontend yang dapat didemokan.
- Peta wilayah Sumatera Utara dengan 33 fitur GeoJSON.
- Navigasi ke tiga bagian aplikasi.
- Panduan mitigasi banjir dan longsor.
- Halaman metode dengan simulator dan disclaimer.
- Build produksi berhasil dibuat.

### Belum tersedia atau belum terverifikasi

- README proyek yang menjelaskan aplikasi, instalasi, sumber data aktual, dan cara menjalankan. README yang ada masih template Vite.
- Proposal PDF dengan enam bagian sebagaimana daftar pada dokumen konsep.
- Bukti repository publik atau tautan deployment/live demo.
- Backend, database, API risiko, dan jadwal pemutakhiran data.
- Data curah hujan dan riwayat bencana yang benar-benar dipakai sistem.
- Model ML, dataset latih yang layak, metrik evaluasi, dan feature importance hasil pelatihan. Ekspor DIBI tersedia, tetapi belum memiliki pasangan cuaca/label harian yang memadai untuk melatih model.
- Pengujian fungsional/interaksi otomatis dan pengujian terhadap sumber data eksternal.

## 7. Pekerjaan lanjutan yang disarankan

Urutan berikut mempertahankan prioritas MVP yang ada di konsep:

1. **Pertahankan lint dan build tetap bersih** setelah setiap perubahan berikutnya.
2. **Pertahankan label simulasi di antarmuka** sampai data aktual benar-benar dipakai untuk menghitung skor.
3. **Integrasikan prakiraan Open-Meteo** melalui layanan yang memiliki caching dan validasi; fixture yang ada hanya untuk tes offline.
4. **Lanjutkan validasi ekspor DIBI**: verifikasi syarat penggunaan, kelengkapan/revisi, kemungkinan duplikasi lintas ID, dan definisi label sebelum dipakai untuk ML.
5. **Validasi indeks DEM-only terhadap kejadian dan faktor hidrologi** sebelum menggunakannya sebagai skor risiko; hasil raster saat ini hanya indikator penyaringan topografi.
6. **Bangun pipeline skor end-to-end** dengan metode transparan; simpan faktor input dan waktu pembaruan agar alasan risiko dapat ditelusuri.
7. **Siapkan dataset dan baseline**. Jika dataset belum cukup untuk ML, tampilkan rumus berbobot sebagai baseline dan jangan mengklaim prediksi ML.
8. **Jika model ML sudah dilatih**, tampilkan metrik evaluasi dan feature importance yang benar-benar berasal dari hasil model.
9. **Jaga dokumentasi metode dan sumber data tetap sinkron** dengan fitur yang benar-benar aktif.
10. **Lengkapi README, proposal PDF, dan deployment**, kemudian lakukan uji coba di perangkat seluler dan siapkan demo cadangan.
11. Setelah fitur inti stabil, baru pertimbangkan fitur opsional seperti laporan warga, notifikasi, atau chatbot.

## 8. Kesimpulan

Pencapaian paling nyata saat ini adalah **frontend prototipe yang telah berisi alur demo utama**: pengguna dapat membuka peta, memilih wilayah, melihat skor simulasi dan alasan, lalu menuju panduan mitigasi. Halaman metode juga menyediakan simulator berbobot untuk menjelaskan konsep perhitungan.

Kesenjangan terbesar terhadap konsep adalah **integrasi dan validitas estimasi**: prakiraan hujan dan agregat riwayat bencana belum dipakai skor; indeks topografi DEM-only belum dikalibrasi atau diintegrasikan; Machine Learning dan LLM belum berjalan. Sampai komponen tersebut ditambahkan dan diuji, aplikasi sebaiknya dipresentasikan sebagai **prototipe simulasi risiko**, bukan sistem peringatan dini atau prediksi operasional.
