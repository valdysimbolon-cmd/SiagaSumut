# Sumber Data SiagaSumut

**Terakhir diverifikasi:** 20 Desember 2026
**Cakupan dokumen:** sumber data, profil wilayah, skor formula, dan eksperimen ML tahunan. Sumber yang sudah diproses tidak otomatis berarti sudah dipakai untuk menghitung risiko pada aplikasi.

## Status ringkas

| Sumber | Status saat ini | Data yang dipakai |
|---|---|---|
| Batas ADM2 Sumatera Utara | **Aktif sebagai data peta lokal** | 33 geometri dari GeoBoundaries, dipadankan ke kode BPS. |
| Open-Meteo Forecast API | **Aktif pada pipeline skor formula** | Prakiraan 33 lokasi digunakan untuk indeks 1–3 hari dan disimpan ke cache/Supabase. |
| Open-Meteo Geocoding API / GeoNames | **Dipakai untuk mencari koordinat representatif** | 29 lokasi permukiman; hasil dipertahankan hanya bila titik berada di geometri wilayah. |
| Open-Meteo Elevation API / Copernicus GLO-90 | **Sampel elevasi titik tersedia** | Elevasi untuk 33 titik representatif; bukan elevasi rata-rata wilayah atau kemiringan lereng. |
| Copernicus DEM GLO-30 Public | **Dipakai sebagai input formula, belum dikalibrasi** | Elevasi/slope dan indeks DEM-only diagregasi untuk 33 kode BPS. |
| BNPB/DIBI | **Agregat dipakai formula; label tahunan dipakai eksperimen; record bertanggal di panel riwayat** | Ekspor 2015–2025 memuat 785 baris banjir dan 118 baris longsor; ketiadaan catatan bukan bukti kejadian nihil. |
| Kerentanan DEM-only | **Dipakai sebagai indeks formula** | Indeks topografi belum menjadi probabilitas dan belum dikalibrasi terhadap hidrologi/kejadian. |

Skor formula telah tersedia melalui pipeline dan API, tetapi belum menjadi probabilitas terkalibrasi atau peringatan resmi. Data historis belum memadai untuk validasi risiko harian; karena itu eksperimen ML tahunan di bawah tidak menggantikan skor formula.

## Foto arsip hero Beranda

Slideshow latar hero memakai empat foto arsip bencana Sumatera Utara dari BNPB yang diterbitkan melalui Wikimedia Commons. Keempatnya dinyatakan **domain publik di Indonesia** pada halaman berkasnya karena diterbitkan/didistribusikan oleh Pemerintah Republik Indonesia menurut Pasal 43 UU 28 Tahun 2014 tentang Hak Cipta. Foto diperkecil dan dikompres untuk web; keterangan di hero selalu diawali "Arsip Sumut" dan tidak mengklaim kondisi langsung. Diakses 25 Desember 2026.

| Berkas aplikasi | Keterangan hero | Sumber |
|---|---|---|
| `public/hero/padangsidimpuan.jpg` | Banjir di Padangsidimpuan, 26 November 2025 | BNPB melalui [Wikimedia Commons](https://commons.wikimedia.org/wiki/File:Floods_in_Padangsidimpuan_caused_by_Cyclone_Senyar.jpg) |
| `public/hero/longsor-tapsel.jpg` | Longsor menutup jalan di Tapanuli Selatan, 25 November 2025 | BNPB melalui [Wikimedia Commons](https://commons.wikimedia.org/wiki/File:Landslide_in_North_Tapanuli_following_heavy_rainfall.jpg); deskripsi halaman berkas menyebut Tapanuli Selatan walaupun nama berkasnya menyebut Tapanuli Utara |
| `public/hero/jembatan-taput.jpg` | Jembatan rusak akibat banjir bandang di Tapanuli Utara, 25 November 2025 | BNPB melalui [Wikimedia Commons](https://commons.wikimedia.org/wiki/File:Bridge_broken_due_to_flash_flooding_in_North_Sumatra.jpg) |
| `public/hero/rumah-taput.jpg` | Rumah terendam banjir di Tapanuli Utara, 25 November 2025 | BNPB melalui [Wikimedia Commons](https://commons.wikimedia.org/wiki/File:House_flooded_in_North_Tapanuli,_Sumatra_caused_by_Cyclone_Senyar.jpg) |

## Radar cuaca BMKG dan kamera publik Sumatera Utara

- **Radar BMKG:** [Radar Cuaca BMKG](https://www.bmkg.go.id/cuaca/radar) memuat judul “Radar Cuaca” dan menjelaskan peta interaktif untuk sebaran hujan di Indonesia. Saat diperiksa 24 Desember 2026, halaman menampilkan waktu produk 13.40 WIB, 24 Desember 2026, serta kategori hujan; BMKG mewajibkan atribusi dan melarang gambar dipotong tanpa logo/sumber.
- **Batas verifikasi:** aplikasi tidak menyematkan peta atau mengambil tile radar. Halaman sumber mencakup Indonesia, tetapi SiagaSumut tidak memvalidasi pixel/produk radar khusus Sumatera Utara atau status per kabupaten/kota. Pengguna diminta memilih/memeriksa cakupan Sumut dan waktu data langsung di BMKG. Bila sumber gagal dibuka, UI menampilkan arahan dan tautan resmi; tidak ada tampilan radar kosong yang menyiratkan feed aktif.
- **Kamera:** peta memuat 303 titik kamera publik Sumatera Utara: Kota Medan 201 (200 ATCS Indonesia + 1 MedanHub), Kota Pematangsiantar 50, Kab. Asahan 23, Kab. Karo 19, Kota Sibolga 8, dan Kab. Langkat 2. Daftar diambil 25 Desember 2026 dari halaman Sumatera Utara ATCS Indonesia yang memuat 305 kamera (Medan 200, Pematangsiantar 50, Asahan 23, Karo 22, Sibolga 8, Langkat 2); tiga kamera gedung/kompleks DPRD Karo dikecualikan karena kamera kantor, bukan pantauan jalan/sungai. Koordinat tiap titik berasal dari metadata GeoCoordinates halaman kamera individual sumber. Status mengikuti halaman sumber saat pengambilan: 292 live dan 10 offline dari titik ATCS yang dipetakan, ditambah tiga kamera awal berstatus online. Kamera dalam gedung pengadilan tidak dimasukkan. Wilayah lain di Sumatera Utara belum mempunyai kamera jalan/sungai publik pada sumber ini. Operator/penyedia feed dicantumkan per titik pada popup. Pengguna mengonfirmasi tayangan Sungai Deli Suprapto bergerak di Chrome biasa pada malam 24 Desember 2026; browser otomasi sebelumnya gagal memuat player ATCS dan iframe MedanHub, dan kegagalan itu bukan klaim bahwa semua feed sudah diputar manual. Halaman sumber dibuka dari popup di tab baru; video tidak disematkan. Data titik ada di `src/data/publicCameras.json`, loader dan catatan verifikasi historis di `src/data/publicCameraRegistry.js`. Sumber daftar: [ATCS Indonesia — Sumatera Utara](https://atcsindonesia.com/cctv/sumatera-utara) dan [MedanHub](https://medanhub.medan.go.id/cctv).
- **Laporan warga di peta:** pin dibentuk dari respons publik tujuh hari terakhir; koordinat dibulatkan dua desimal untuk privasi dan merupakan perkiraan lokasi sekitar 1 km. Laporan tetap tanpa admin dan berlabel belum terverifikasi resmi.

## Profil wilayah

Satu sumber kebenaran untuk kode, nama, tipe, koordinat, elevasi titik, dan field risiko yang belum diketahui ada di [regions.js](../src/data/regions.js).

- Ada 33 kode BPS (`CC_2`) unik, sama dengan 33 fitur pada file peta GeoBoundaries.
- `name` dan `type` menjadi nama/tipologi tampilan yang dipakai aplikasi.
- Titik kota/kecamatan yang dapat dipadankan dipakai sebagai titik cuaca representatif; setiap titik diuji berada di daratan (nilai sampel GLO-30 positif) dan di dalam geometri ADM2 terkait.
- Peninjauan manual 19 Desember 2026 memperbarui titik kode `1202` ke Panyabungan dan `1225` ke Lahomi. Alasan dan koordinat sebelum/sesudah dicatat pada bagian “Tinjauan koordinat representatif”.
- Untuk `1201` Nias, titik interior dipertahankan: kandidat geocoding Gido yang ditemukan mengarah ke Kota Gunungsitoli, bukan Kabupaten Nias; titik terpilih tetap berada di geometri Nias dan memiliki sampel elevasi darat GLO-30 44,8 m.
- Untuk `1274` Tebing Tinggi, titik interior tetap dipakai karena berada di pusat wilayah administratif dan berjarak sekitar 0,3 km dari pusat kota hasil pencarian OSM; elevasi sampel GLO-30 24,9 m.
- Titik dan elevasi GLO-90 tetap merupakan sampel satu lokasi, bukan statistik atau prakiraan mewakili seluruh wilayah luas/kepulauan.
- Profil gabungan [region-profiles-2015-2025-glo30.json](../backend/data/processed/region-profiles-2015-2025-glo30.json) berisi kode BPS, nama/tipe, koordinat, riwayat DIBI, metrik DEM GLO-30, serta indeks `floodSusceptibility` dan `landslideSusceptibility` untuk seluruh 33 wilayah. Field kosong/coverage nol membuat proses build gagal.
- `regions.js` tetap menjadi profil koordinat dan identitas yang digunakan frontend; nilai risiko di frontend tetap simulasi sampai integrasi paket berikutnya.

Jalankan validasi profil dan geometri dengan:

```powershell
npm run test:regions
```

Tes `npm run test:regions` memeriksa 33 kode, kode unik/cocok antara profil dan GeoJSON serta koordinat di dalam geometri. `npm run test:region-profile` memeriksa profil gabungan dan field metrik lintas sumber.

### Tinjauan koordinat representatif

Pemeriksaan dilakukan 19 Desember 2026 dengan menggabungkan pemeriksaan nama tempat, point-in-polygon pada GeoBoundaries, sampel daratan Copernicus GLO-30, dan pemeriksaan hasil pencarian OpenStreetMap Nominatim. Dua titik interior yang tidak berlabel permukiman diganti dengan pusat permukiman yang lebih masuk akal untuk query cuaca:

| Kode BPS | Sebelum (lat, lon) | Sesudah (lat, lon) | Alasan |
|---|---|---|---|
| `1202` Mandailing Natal | `0.735690, 99.325350` | `0.8612873, 99.5611905` | Mengganti titik interior generik dengan Panyabungan, pusat permukiman di Mandailing Natal yang terverifikasi berada di poligon wilayah. Sampel elevasi darat GLO-30 224,6 m; Open-Meteo Elevation API memberi 223 m. |
| `1225` Nias Barat | `1.017940, 97.467950` | `0.9969804, 97.4956798` | Mengganti titik interior generik dengan Lahomi, pusat permukiman Nias Barat yang terverifikasi berada di poligon wilayah. Sampel elevasi GLO-30 103,6 m; Open-Meteo Elevation API memberi 106 m. |

Titik lain tidak diubah. Seluruh 33 koordinat lolos pemeriksaan berada di geometri dan memiliki elevasi raster positif; termasuk titik pulau Nias, Nias Selatan, Nias Utara, Nias Barat, Samosir, dan Gunungsitoli. Koordinat `1274` yang dipertahankan berjarak sekitar 0,3 km dari lokasi pusat administratif Kota Tebing Tinggi yang ditemukan OSM. Atribusi koordinat hasil OSM: © OpenStreetMap contributors, ODbL 1.0 (<https://www.openstreetmap.org/copyright>).

## Batas administrasi

- **Dataset:** geoBoundaries, Indonesia ADM2, geometri sederhana (`simplifiedGeometryGeoJSON`).
- **Metadata/API:** <https://www.geoboundaries.org/api/current/gbOpen/IDN/ADM2/>
- **Boundary ID tetap:** `IDN-ADM2-22746128` (gbOpen/IDN/ADM2); skrip menolak perubahan boundary ID, tahun, lisensi, atau URL snapshot tanpa peninjauan.
- **Snapshot GeoJSON yang digunakan:** <https://www.geoboundaries.org/data/snapshots/1c423398df24ddf6e730b116567d2181c9782778d0459c3f3b76ca2f9f12b6bc/gbOpen/IDN/ADM2/geoBoundaries-IDN-ADM2_simplified.geojson>
- **Sumber batas yang tercantum metadata:** Badan Pusat Statistik (BPS), World Food Programme, dan OCHA ROAP.
- **Tahun batas:** 2020.
- **Lisensi pada metadata:** Creative Commons Attribution 3.0 Intergovernmental Organisations (CC BY 3.0 IGO).
- **Teks lisensi:** <https://creativecommons.org/licenses/by/3.0/igo/>.
- **Tanggal akses metadata/snapshot:** 19 Desember 2026.
- **Pengolahan:** tepat 33 unit ADM2 Sumatera Utara dipilih berdasarkan nama unit dan dipadankan ke kode BPS dalam `regions.js`. Properti keluaran mempertahankan `CC_2`, `NAME_2`, dan `TYPE_2`; `shapeID` menyimpan ID fitur GeoBoundaries asli. Semua geometri berasal dari satu snapshot GeoBoundaries yang dipin; tidak ada geometri lama GADM atau fitur sumber tambahan yang masuk ke subset.
- **File aplikasi:** [sumut-kabkota.geojson](../public/data/sumut-kabkota.geojson).
- **Validasi:** kode `CC_2` harus unik dan sama dengan 33 kode BPS pada profil; geometri harus Polygon/MultiPolygon yang valid dan tidak kosong. Tes juga menolak nama fitur Danau/WaterBody. Skema frontend tetap menggunakan `CC_2`, `NAME_2`, dan `TYPE_2`; tidak ada perubahan konsumen peta.
- **Ukuran subset tersimpan:** 400.801 byte (sekitar 391,4 KiB) untuk `public/data/sumut-kabkota.geojson`, 33 fitur hasil simplifikasi.

File batas sebelumnya berasal dari GADM. Ketentuan GADM yang diperiksa membatasi data untuk penggunaan akademik/nonkomersial dan melarang redistribusi tanpa izin. Untuk menghindari menaruh data GADM dalam repo/demo publik tanpa izin tertulis, batas lokal diganti dengan GeoBoundaries berlisensi CC BY 3.0 IGO.

Untuk membangun ulang hasil turunan dari metadata dan batas GeoBoundaries terkini:

```powershell
npm run data:boundaries
```

Script berhenti dengan error jika lisensi API berubah, geometri yang dipetakan tidak ditemukan, atau jumlah/kode hasil tidak tepat 33. Tinjau perubahan data dan lisensinya sebelum commit hasil pembaruan.

**Atribusi yang disarankan:** “Administrative boundaries: geoBoundaries (source: BPS, World Food Programme, OCHA ROAP), Indonesia ADM2, boundary ID IDN-ADM2-22746128, 2020; adapted and crosswalked to BPS codes; CC BY 3.0 IGO.”

## Batas kecamatan dan desa/kelurahan BIG (Paket 7.5)

**Status:** subset Sumut telah diintegrasikan pada peta dengan atribusi. Katalog menandai kedua dataset “Terbuka”; lisensi spesifik dataset tidak dicantumkan, tetapi pemeriksaan tidak menemukan syarat dataset yang bertentangan dengan penggunaan bernilai tambah, atribusi BIG, dan tidak menjual ulang data mentah. Keputusan dan bukti terperinci ada di [audit sumber Paket 7](PAKET_7_AUDIT_SUMBER_DAN_HAMBATAN.md).

| Tingkat | Dataset/edisi | URL resmi |
|---|---|---|
| Desa/kelurahan | `BATAS_DESAKEL_AR`, Edisi Juni 2026, pemutakhiran edisi Desember 2025 | [Katalog data.go.id](https://data.go.id/dataset/dataset/batas_desakel_ar) · [BIG RBI MapServer](https://geoservices.big.go.id/rbi/rest/services/BATASWILAYAH/BATAS_DESAKEL_AR/MapServer) |
| Kecamatan/distrik | `BATAS_KECAMATAN_AR_2026`, Edisi Juni 2026; agregat desa/kelurahan dengan `KDCPUM` sama | [Katalog data.go.id](https://data.go.id/dataset/dataset/batas_kecamatan_ar_2026) |
| Layer yang diuji | `BATAS_DESAKEL_AR/MapServer/0`; GeoJSON, pagination, maksimum 1.000 record | [BIG MapServer layer 0](https://geoservices.big.go.id/rbi/rest/services/BATASWILAYAH/BATAS_DESAKEL_AR/MapServer/0) |

### Ketentuan, atribusi, dan batas penggunaan

- Katalog menyatakan data **Terbuka**, namun juga menyebut data masih dalam proses pemenuhan Prinsip SDI. Metadata machine-readable mencatat `isopen=false` dan `license_title=null`, sementara katalog menyediakan resource unduhan aktif; tidak ditemukan syarat dataset-spesifik yang melarang pengolahan/integrasi/distribusi beratribusi. Ketidakselarasan metadata dicatat, tetapi tidak diperlakukan sebagai larangan baru; data mentah tidak dijual ulang.
- Penggunaan dalam aplikasi mengikuti ketentuan data terbuka BIG yang dibandingkan dalam audit: atribusi BIG, pemanfaatan bernilai tambah, serta tidak mengomersialkan data mentah tanpa nilai tambah. Ini bukan klaim bahwa metadata katalog memuat lisensi universal.
- Atribusi peta: “Badan Informasi Geospasial (BIG), BATAS_DESAKEL_AR, Edisi Juni 2026; batas kecamatan merupakan data turunan yang diagregasi berdasarkan KDCPUM.”
- Catatan kualitas BIG: area tidak terdefinisi; desa tanpa geometri karena belum berkode atau berada di luar wilayah induk; potensi klaim pada batas indikatif; dan ketidakselarasan Kota Gunungsitoli–Kabupaten Nias. Batas visual bukan penetapan hukum.

### Subset, kode, dan hitungan

- Skrip `backend/pipeline/build_big_sumut_boundaries.py` mengambil hanya `KDPPUM = '12'` dan `TIPADM IN (1, 2)` dari layer BIG melalui GeoJSON/object ID batches; tidak meminta seluruh Indonesia.
- Query provinsi menghasilkan 6.122 fitur: 5.416 fitur `TIPADM=1` (desa), 692 `TIPADM=2` (kelurahan), dan 14 `TIPADM=999` (lainnya/area tanpa alokasi administratif lengkap). Hanya 6.108 desa/kelurahan berkode masuk peta; 14 fitur lainnya tidak diberi label desa.
- Terdapat 455 `KDCPUM` valid. Geometri kecamatan merupakan union desa/kelurahan berdasarkan `KDCPUM`, sesuai deskripsi katalog BIG. Data sektoral Sumut 2025 menyebut 455 kecamatan, 5.417 desa, dan 693 kelurahan (6.110 total); selisih dua unit geometri BIG tetap dicatat.
- `KDPKAB`, `KDCPUM`, `KDEPUM` adalah **kode PUM BIG**, bukan kode BPS. Contoh `KDPKAB=12.01` bernama Tapanuli Tengah, sedangkan kode BPS aplikasi `1204`. Skrip mencocokkan 33 nama wilayah ke kode BPS satu-ke-satu; kode PUM tetap disimpan sebagai atribut.
- Geometri keluaran disederhanakan untuk tampilan peta dengan toleransi `0.0001°` dan `preserve_topology`; fitur sumber yang invalid diperbaiki secara eksplisit dengan `make_valid` dan jumlah perbaikannya dicatat dalam metadata output. Data turunan bukan salinan koordinat tanpa perubahan.
- Berkas `public/data/sumut-big/<kode-BPS-kabkota>.geojson` memuat kecamatan dan desa/kelurahan untuk satu kabupaten/kota. Browser hanya meminta berkas kabupaten/kota yang dipilih; skor lokal dimuat dari berkas `sumut-big-risk` yang terpisah.
- Snapshot yang dibangun pada audit ini terdiri dari 33 berkas berukuran total 31.040.144 byte; dua geometri sumber yang invalid diperbaiki dengan `make_valid`.
- Untuk membangun ulang, gunakan lingkungan backend yang sudah memasang `httpx` dan `shapely`:

  ```powershell
  & .\backend\.venv\Scripts\python.exe .\backend\pipeline\build_big_sumut_boundaries.py
  ```

### Skor lokal kecamatan dan desa/kelurahan Paket 7.5

- **Snapshot:** `public/data/sumut-big-risk/<kode-BPS-kabkota>.json`, 33 berkas berukuran total 19.472.998 byte.
- **Cakupan:** 455 kecamatan dan 6.108 desa/kelurahan; tiga tanggal 20–22 Desember 2026.
- **Titik representatif:** `shapely.representative_point()` pada geometri BIG. Titik diuji berada di dalam poligon dan disimpan bersama koordinat.
- **DEM:** Copernicus DEM GLO-30 Public, 2021 release, grid pemrosesan 30 m. Untuk setiap poligon, elevasi mean/median/min/max, persentase elevasi <=10 m, persentase kemiringan <=5°, slope mean/median, persentase slope >15° dan >25°, serta cakupan pixel valid dihitung. Banjir: `0.7 × elevasi-rendah + 0.3 × dataran-landai`. Longsor: `0.5 × (15°–25°) + 1 × (>25°)`.
- **Cuaca:** Open-Meteo Forecast API, 7 hari lampau + 3 hari target, timezone `Asia/Jakarta`. Permintaan dilakukan bertahap 50 titik per batch dengan cache; tidak meminta seluruh 6.108 desa setiap kali peta dibuka.
- **Formula:** `formula-local-v1`: banjir `45% hujan hari target + 30% akumulasi 3 hari + 10% akumulasi 7 hari + 15% kerentanan DEM`; longsor `35% + 35% + 15% + 15%`. Riwayat DIBI sengaja tidak dipakai karena data kejadian belum dipetakan dengan aman ke desa/kelurahan.
- **Kepercayaan:** tinggi bila titik di dalam poligon dan cakupan DEM/slope >=95%; sedang bila cakupan >=80%; rendah bila tidak memenuhi ambang. Nilai ini bukan probabilitas atau validasi lapangan.
- **Keterbatasan:** satu titik cuaca per wilayah, agregat DEM per poligon, tidak ada sungai/drainase/tata guna lahan/paparan sosial, dan snapshot bukan live atau peringatan resmi.
- **Pembangunan ulang:** `npm run data:local-risk` menjalankan `backend/pipeline/build_local_risk_data.py`; script memakai `backend/data/cache/local-open-meteo-weather.json` dan data GLO-30 lokal.

## Open-Meteo Forecast API

- **Endpoint:** <https://api.open-meteo.com/v1/forecast>
- **Dokumentasi:** <https://open-meteo.com/en/docs>
- **Ketentuan penggunaan:** <https://open-meteo.com/en/terms>
- **Lisensi data API:** CC BY 4.0 (<https://creativecommons.org/licenses/by/4.0/>); pengguna harus memberi atribusi yang sesuai. Free API hanya untuk penggunaan nonkomersial dan memiliki batas panggilan yang dicantumkan pada ketentuan layanan (saat diperiksa: 10.000/hari, 5.000/jam, 600/menit).
- **Permintaan yang diuji:** 33 pasang koordinat dalam satu permintaan; `daily=precipitation_sum,precipitation_probability_max`, `past_days=7`, `forecast_days=3`, `timezone=Asia/Jakarta`.
- **Makna variabel:** `precipitation_sum` dalam mm adalah total presipitasi, bukan statistik curah hujan yang diagregasikan untuk seluruh kabupaten/kota; `precipitation_probability_max` dalam persen adalah probabilitas maksimum harian.
- Parameter `past_days=7` pada fixture memberikan deret hari lampau dari Forecast API; perlakukan sebagai nilai model/penyedia API, bukan pengamatan stasiun BMKG. Dataset historis untuk pelatihan harus memakai sumber historis yang didokumentasikan terpisah.
- **Hasil uji:** satu koordinat Medan dan satu batch 33 koordinat mengembalikan respons. Zona waktu respons adalah `Asia/Jakarta`; tiap lokasi menyediakan deret tanggal dan variabel harian.
- **Fixture offline:** [open-meteo-forecast-sample.json](../tests/fixtures/open-meteo-forecast-sample.json), diambil ulang setelah peninjauan koordinat pada 19 Desember 2026. Nilai di file adalah snapshot bertanggal, bukan data terkini untuk deployment.
- **Cara merekam ulang fixture:** `npm run data:weather-sample`.

Pipeline backend mengambil prakiraan untuk seluruh 33 koordinat sekali per eksekusi, bukan satu request per pengunjung. Respons divalidasi untuk 7 hari sebelumnya dan 3 hari target; cache runtime memiliki waktu pengambilan dan dipakai sebagai fallback eksplisit. Akses terbaru untuk uji skor formula: 20 Desember 2026. Data periode `past_days` adalah keluaran Forecast API, bukan pengamatan stasiun BMKG.

## Cuaca historis harian untuk eksperimen ML Paket 7.9

- **Endpoint:** <https://archive-api.open-meteo.com/v1/archive>
- **Dokumentasi:** <https://open-meteo.com/en/docs/historical-weather-api>
- **Model yang dipakai:** ERA5 reanalysis, 0,25° (sekitar 25 km), untuk konsistensi periode; `daily=precipitation_sum`, `timezone=Asia/Jakarta`.
- **Rentang snapshot:** 2015-01-08 sampai 2025-12-20, diambil 20 Desember 2026 untuk 33 koordinat representatif kabupaten/kota. Dataset hasil subset tersimpan di `backend/data/source/open-meteo-era5-historical-sumut.json`.
- **Subset tanpa mengunduh seluruh Indonesia:** API menerima banyak `latitude`/`longitude` terpisah koma. Gunakan hanya 33 titik dari profil SiagaSumut, `start_date`/`end_date` di atas, `daily=precipitation_sum`, dan `models=era5`; satu permintaan menghasilkan seri lokal per koordinat. Skrip `python -m pipeline.fetch_daily_weather` memvalidasi tepat 33 seri, rentang tanggal tanpa celah, dan nilai hujan yang tidak null sebelum menyimpan snapshot.
- **Makna/keterbatasan:** ERA5 adalah reanalisis yang menggabungkan observasi dengan model, bukan penakar hujan BMKG atau pengukuran di lokasi kejadian. Resolusi 0,25° dan satu titik representatif per kabupaten/kota tidak menangkap variasi lokal. Tanggal DIBI tidak mencantumkan zona waktu; eksperimen menyelaraskan tanggal kalender sumber dengan agregat harian `Asia/Jakarta`, bukan menebak jam kejadian.
- Untuk menghitung hujan tertinggal 7 hari hanya dari data sebelum target, tujuh hari kalender pertama dari rentang sumber tidak memiliki fitur lengkap dan dikeluarkan dari baris wilayah-hari yang dilatih/dievaluasi.
- **Lisensi dan ketentuan:** Open-Meteo menyatakan data API berlisensi CC BY 4.0, tetapi layanan API gratis dibatasi untuk penggunaan nonkomersial; pendidikan termasuk contoh yang diizinkan. Aplikasi dengan iklan/langganan atau penggunaan komersial perlu mematuhi paket berbayar yang berlaku. Periksa ulang [lisensi](https://open-meteo.com/en/licence) dan [ketentuan](https://open-meteo.com/en/terms) sebelum penggunaan selain eksperimen pendidikan.
- **Atribusi:** “Weather data by Open-Meteo.com; ERA5 reanalysis; CC BY 4.0.” Sertakan tautan ke Open-Meteo dan lisensi serta nyatakan bahwa koordinat/tanggal disubset dan nilai digunakan sebagai fitur historis.
- **Tidak ada lisensi data mentah penuh yang disalin:** snapshot hanya memuat variabel hujan harian untuk titik Sumut yang diperlukan, bukan grid global ERA5.

## Sumber tinggi muka air dan titik evakuasi (Paket 7.7–7.8)

- **BPBD Sumatera Utara:** <https://bpbd.sumutprov.go.id/> diperiksa ulang 24 Desember 2026. Portal memuat berita/peringatan, termasuk imbauan potensi hidrometeorologi Desember 2026, tetapi tidak menyediakan feed tinggi muka air/stasiun sensor atau unduhan titik evakuasi dengan koordinat, status aktif, tanggal verifikasi, dan kapasitas.
- **PDSDA Kementerian PUPR:** <https://pdsda.sda.pu.go.id/> mengembalikan HTTP 403 saat diperiksa; daftar stasiun/data dan metadata tidak dapat diverifikasi.
- **SIH3 BMKG:** <https://sih3.bmkg.go.id/> mengembalikan HTTP 404 pada alamat yang dicoba; ini tidak membuktikan tidak adanya layanan atau stasiun.
- **InaRISK BNPB:** <https://inarisk.bnpb.go.id/> memuat aplikasi peta risiko berbasis client-side; tidak ada registri/ekspor shelter dengan metadata verifikasi yang dapat diperiksa dari halaman tersebut.
- **Batas kesimpulan:** pemeriksaan situs yang tersedia bukan bukti bahwa data tidak dimiliki BPBD/PUPR. Tidak ada API stasiun dengan hak pakai, schema, freshness, koordinat, ambang, dan autentikasi yang dapat diverifikasi. Tidak ada endpoint perangkat/broker sensor atau daftar titik evakuasi yang diserahkan oleh tim.
- **Kebijakan produk:** UI menyatakan sensor belum terhubung; titik evakuasi hanya ditampilkan bila tercatat pada publikasi resmi pemerintah dengan koordinat fasilitas jelas (lihat subbagian berikut), wilayah lain berlabel belum tersedia dan jarak/tempat terdekat tidak dihitung. Portal berita dan lokasi crowdsourcing tidak diperlakukan sebagai data resmi. Tidak ada klaim sensor live; permintaan resmi tetap draf dan belum dikirim tanpa persetujuan tim.
### Titik evakuasi/pengungsian tercatat resmi — pencarian 25 Desember 2026

Sumber independen yang diperiksa: portal BPBD Sumut, BNPB/InaRISK (dashboard Sumut dan layanan GIS BNPB), data.go.id/PASADA Sumut, Pemprov Sumut/Diskominfo Sumut, Pemko Medan, Pemko Sibolga, dan pemerintah kabupaten terkait. Hasilnya: **tidak ditemukan registri terbuka titik evakuasi Sumatera Utara** berisi nama, koordinat, status, dan tanggal verifikasi; InaRISK memuat peta risiko dan rekomendasi TES/TEA pesisir, bukan daftar titik evakuasi Sumut berkoordinat. Pemko Medan menyebut inventarisasi 200+ lokasi pengungsian dan 305 lokasi dipakai pada banjir November 2025, tetapi daftarnya tidak diterbitkan terbuka.

Yang ditampilkan aplikasi (filter peta **Evakuasi**, data di `src/data/evacuationPoints.js`) hanya 4 titik pengungsian yang namanya disebut publikasi resmi pemerintah pada bencana banjir-longsor akhir November–Desember 2025 dan koordinat fasilitasnya jelas: GOR Pandan, Kab. Tapanuli Tengah (Diskominfo Sumut, 29 Nov 2025); MAN 1 Langkat, Tanjung Pura (Pemprov Sumut, 13 Des 2025); Gedung Nasional Sibolga dan SMP Negeri 5 Sibolga (Pemko Sibolga, 17 Des 2025). Koordinat berasal dari metadata tempat/lintang-bujur data sekolah, bukan dari sumber evakuasi. Ini **bukan** daftar tempat evakuasi permanen dan status kesiapan saat ini tidak diklaim; 30 kabupaten/kota lain berlabel titik evakuasi resmi belum tersedia dengan arahan mengikuti BPBD dan perangkat desa setempat. Kandidat lain (mis. posko Desa Batu Hula Batang Toru, masjid di Terjun Medan) tidak ditampilkan karena koordinat fasilitas persisnya tidak dapat diverifikasi.


## Koordinat: Geocoding API

- **Endpoint:** <https://geocoding-api.open-meteo.com/v1/search>
- **Dokumentasi:** <https://open-meteo.com/en/docs/geocoding-api>
- Geocoding API mengembalikan nama lokasi, koordinat, tipe fitur, serta administrasi jika tersedia.
- Open-Meteo menyebut database lokasi GeoNames sebagai sumber dan mengaitkannya dengan CC BY. Atribusi Open-Meteo/GeoNames harus dipertahankan.
- Hasil pencarian tidak otomatis dianggap benar: 33 titik diperiksa terhadap geometri ADM2. Dua lokasi OSM Nominatim dipakai untuk mengganti titik interior generik pada Panyabungan dan Lahomi, dengan atribusi OSM/ODbL sebagaimana dicatat di atas.
- Koordinat representatif satu titik per wilayah tidak menangkap variasi hujan/topografi di seluruh wilayah, terutama kabupaten yang luas dan kepulauan.

## Elevasi titik: Copernicus DEM GLO-90

- **Endpoint elevasi:** <https://api.open-meteo.com/v1/elevation>
- **Dokumentasi API:** <https://open-meteo.com/en/docs/elevation-api>
- **Model elevasi:** Copernicus DEM 2021 release GLO-90, resolusi 90 meter.
- **Data elevation API:** satu respons multi-koordinat untuk 33 titik berhasil diuji; nilainya disimpan pada `elevationM` di profil wilayah.
- **Lisensi/sumber:** dokumentasi Open-Meteo menyebut DEM tersedia dengan lisensi bebas dan meminta atribusi Copernicus serta Open-Meteo. Referensi Copernicus DEM: <https://doi.org/10.5270/ESA-c5d3d65>.
- **Batasan:** nilai ini tetap hanya elevasi satu titik per wilayah; bukan input analisis lereng raster. Analisis topografi regional sekarang menggunakan GLO-30 di bawah.

## Topografi raster: Copernicus DEM GLO-30 Public

- **Sumber:** AWS Open Data Registry <https://registry.opendata.aws/copernicus-dem/> dan bucket publik <https://copernicus-dem-30m.s3.amazonaws.com/>.
- **Dokumentasi tile/COG:** <https://copernicus-dem-30m.s3.amazonaws.com/readme.html>.
- **Lisensi dan kutipan resmi:** tersedia gratis untuk publik dengan syarat lisensi Copernicus DEM <https://dataspace.copernicus.eu/explore-data/data-collections/copernicus-contributing-missions/collections-description/COP-DEM>. Untuk komunikasi/distribusi data publik, sumber meminta atribusi “© DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018 provided under COPERNICUS by the European Union and ESA; all rights reserved”. Untuk data yang diadaptasi, gunakan pemberitahuan “Produced using Copernicus WorldDEM-30 © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018 provided under COPERNICUS by the European Union and ESA; all rights reserved.”
- **Produk:** GLO-30 Public, Copernicus DEM 2021 release, 1 arc-second (sekitar 30 m), GeoTIFF COG berpetak 1° × 1°. Raster memakai CRS horizontal EPSG:4326, satuan elevasi meter dan datum vertikal EGM2008.
- **Jenis permukaan:** Copernicus DEM adalah DSM (permukaan termasuk vegetasi/bangunan), bukan DTM bare-earth. Slope dapat merefleksikan objek permukaan dan tidak merupakan survei lereng lapangan.
- **Pemilihan tile:** batas tile dihitung dari bounding box 33 fitur GeoJSON, lalu tile hanya dipilih bila tile 1° memiliki irisan area dengan poligon wilayah. Tile bernama `N`/`S` dan `E`/`W` dibuat oleh skrip; tile HTTP 404 dilewati dan dicatat.
- **Hasil pemilihan:** bounding box GeoJSON aktual `97.059082, -0.6387605, 100.4257797, 4.3014918`; dari 24 tile kandidat bbox, 18 beririsan dengan poligon. Semua 18 mengembalikan HTTP 200; tidak ada 404 yang dilewati. Ukuran total unduhan **459.215.438 byte**.
- **Tile yang dipakai:** `S01_00_E097`, `S01_00_E098`; `N00_00_E097`, `N00_00_E098`, `N00_00_E099`, `N00_00_E100`; `N01_00_E097`, `N01_00_E098`, `N01_00_E099`, `N01_00_E100`; `N02_00_E097`, `N02_00_E098`, `N02_00_E099`, `N02_00_E100`; `N03_00_E097`, `N03_00_E098`, `N03_00_E099`; `N04_00_E098` (prefix lengkap `Copernicus_DSM_COG_10_`, suffix `_00_DEM`).
- **Metadata tile diperiksa:** 3600 × 3600 piksel, `float32`, EPSG:4326, pixel size `0.0002777778°`, blok COG 1024 × 1024, overview faktor 2/4/8. Tile tidak memiliki nilai nodata metadata; nilai 0 dipertahankan sebagai nilai sumber, sedangkan area tanpa sumber tile pada hasil merge memakai sentinel nodata terpisah.
- **Pengambilan:** file COG jarak jauh tidak dapat dibaca streaming melalui GDAL pada mesin ini karena validasi pencabutan sertifikat TLS Windows (`schannel`) gagal. Sesuai opsi yang diizinkan, skrip mengunduh hanya 18 tile yang beririsan; semua GeoTIFF mentah disimpan lokal di `backend/data/dem/raw/` dan diabaikan Git.
- **Pemrosesan:** tile per wilayah digabungkan pada grid sumber, kemudian dipotong menggunakan poligon BPS. Elevasi direproject ke UTM 47N / EPSG:32647 pada resolusi 30 m sebelum slope dihitung dengan beda tengah (central difference): `atan(sqrt((dz/dx)^2 + (dz/dy)^2))`, dalam derajat. Zonal statistics menggunakan pixel valid dengan pusat pixel di dalam poligon (`all_touched=False`); output menyimpan persentase coverage agar area nodata terlihat.
- **Ambang dan indeks DEM-only:** “elevasi rendah” ditetapkan sementara sebagai elevasi `<=10 m`; `floodSusceptibility = persentase piksel DEM valid <=10 m`. `landslideSusceptibility = 0.5 × persentase area slope 15–25° + 1.0 × persentase area slope >25°`. Keduanya indeks penyaringan topografi 0–100, **bukan probabilitas banjir/longsor**, tidak dikalibrasi dengan kejadian historis, dan tidak memasukkan hujan, sungai, tata guna lahan, drainase, maupun faktor sosial. Karena tidak ada water mask terpisah, nilai laut/air yang terekam 0 dalam poligon dapat memengaruhi persentase elevasi rendah.
- **Hasil per wilayah:** [dem-susceptibility-glo30.json](../backend/data/processed/dem-susceptibility-glo30.json) memuat metrik elevasi/slope, persentase area, indeks DEM-only, coverage, daftar tile per wilayah, ukuran dan SHA-256 tiap tile.
- **Pemeriksaan kewajaran contoh:** Medan memiliki elevasi median 22.19 m dan slope median 1.15°; Karo 1,050.36 m / 12.12°; Dairi 926.47 m / 10.11°; Tapanuli Utara 1,084.97 m / 12.30°. Coverage rasterisasi tercatat 100% untuk 33 poligon; ini coverage raster terhadap pixel mask, bukan validasi bahwa semua pixel adalah daratan.
- **Kode dan dependensi:** [build_dem_susceptibility.py](../backend/pipeline/build_dem_susceptibility.py), [requirements.txt](../backend/requirements.txt), dan [test_dem_pipeline.py](../backend/tests/test_dem_pipeline.py). Diuji dengan Python 3.14.3, NumPy 2.5.5, Rasterio 1.5.2, Shapely 2.2.0. Instalasi: `python -m pip install -r backend/requirements.txt`; proses: `python backend/pipeline/build_dem_susceptibility.py`; tes dari PowerShell di root repository:

  ```powershell
  $env:PYTHONPATH = (Resolve-Path .\backend).Path
  & .\backend\.venv\Scripts\python.exe -m unittest discover -s .\backend\tests -v
  ```
- **Tanggal akses dan daftar tile:** tercatat di metadata hasil JSON saat skrip dijalankan.

## BNPB/DIBI

- **Portal yang diuji:** <https://dibi.bnpb.go.id/>
- **Sumber/URL:** Portal DIBI BNPB <https://dibi.bnpb.go.id/> (dashboard: <https://dibi.bnpb.go.id/superset/dashboard/1/?standalone=0&expand_filters=0>). Ekspor CSV difilter dan diberikan pengguna; file bukan unduhan otomatis pipeline.
- **File ekspor:** `backend/data/raw/dibi_banjir_sumut_2015_2025.csv` dan `backend/data/raw/dibi_tanah_longsor_sumut_2015_2025.csv`.
- **Tanggal unduh/diterima:** 19 Desember 2026. Timestamp file lokal yang tercatat: banjir 22:40:45 WIB dan tanah longsor 22:45:12 WIB. CSV tidak menyertakan metadata waktu ekspor, jadi timestamp lokal ini adalah bukti tanggal unduh yang tersedia, bukan timestamp yang diterbitkan DIBI.
- **Filter ekspor:** Provinsi `Sumatera Utara`; jenis kejadian `Banjir` dan `Tanah Longsor` (file terpisah); rentang tahun `2015–2025`.
- **Lisensi ekspor:** Open Data Commons Attribution License (ODC-By) v1.0, teks resmi <https://opendatacommons.org/licenses/by/1-0/>. Persyaratan atribusi diverifikasi terhadap teks lisensi. CSV tidak menyematkan file lisensi; metadata ekspor dan instruksi pengguna menyatakan ODC-By. Pertahankan tautan lisensi dan atribusi saat membagikan dataset turunan.
- **Atribusi wajib:** “Data kejadian: Badan Nasional Penanggulangan Bencana (BNPB), Data dan Informasi Bencana Indonesia (DIBI); ekspor terfilter 2015–2025, diakses 19 Desember 2026; dilisensikan di bawah ODC-By 1.0.”
- **Rentang catatan aktual:** 2015-01-08 sampai 2025-12-20, dalam rentang filter ekspor 2015–2025.
- **Cakupan:** 785 baris banjir dan 118 baris longsor; total 903 ID unik. Banjir mencakup 33 nama wilayah, longsor 25. Delapan wilayah tanpa baris longsor pada ekspor tidak boleh dianggap pasti bebas kejadian.
- **Validasi isi:** seluruh baris bertanda `is_bencana=True`; kolom wajib dan kolom dampak tersedia serta numerik; tanggal konsisten dengan kolom tahun/bulan; kategori sesuai file; ID unik di kedua ekspor. Pemeriksaan ini tidak membuktikan kelengkapan pencatatan.
- **Crosswalk wilayah:** `Kode Kabupaten` DIBI **bukan** kode BPS aplikasi. Contohnya kode DIBI `12.01` berpasangan dengan Tapanuli Tengah (kode BPS `1204`), sedangkan `12.04` berpasangan dengan Nias (kode BPS `1201`). Pemroses mencocokkan nama wilayah ter-normalisasi ke profil BPS dan memakai alias eksplisit untuk Toba/Toba Samosir serta Kota Padang Sidempuan/Padangsidimpuan.
- Kolom `Jumlah Kejadian` berupa pecahan `0.5` pada 18 baris banjir dan 2 baris longsor. Karena itu ringkasan melaporkan dua hal terpisah: jumlah baris/record (785 dan 118) serta jumlah dari kolom tersebut (776 dan 117). Baris hanya dianggap duplikat bila ID sama; catatan bertanggal/wilayah sama tidak dihapus otomatis.
- **Agregat yang dapat direproduksi:** [dibi-region-history-2015-2025.json](../backend/data/processed/dibi-region-history-2015-2025.json), berisi jumlah baris dan `Jumlah Kejadian` tahunan per kode BPS beserta jumlah dampak. File sumber mentah diabaikan Git; simpan lokal pada path di atas lalu jalankan `npm run data:dibi` untuk membangunnya ulang.
- **Record bertanggal untuk panel wilayah:** [dibi-events-2015-2025.json](../backend/data/processed/dibi-events-2015-2025.json) mempertahankan 903 baris ekspor dengan ID dan teks tanggal/waktu sumber, kode BPS hasil crosswalk, jenis bahaya, dan `Jumlah Kejadian`. Zona waktu pada teks sumber tidak dinyatakan; record tidak dideduplikasi hanya karena tanggal/lokasi sama. Endpoint `GET /regions/{code}/history` menyajikan record dan atribusi. Berkas terproses dibangun ulang bersama agregat dengan `npm run data:dibi`.
- Halaman DIBI menjelaskan database dikompilasi dari BPBD dan diverifikasi, tetapi proses rekonsiliasi triwulanan dapat mengubah catatan dan data tahun berjalan dapat bersifat sementara. Status rekonsiliasi ekspor ini tidak tertera.
- Cuaca historis ERA5 untuk titik representatif kini tersedia dan dipasangkan dengan tanggal DIBI. Label tetap hanya menunjukkan adanya record ekspor, bukan validasi kejadian aktual; baris tanpa record bukan bukti kejadian nihil. Eksperimen harian 7.9 karenanya non-operasional dan hanya mengukur pola pencatatan.
- Agregat mencatat atribusi BNPB/DIBI dan ODC-By 1.0; file CSV mentah tetap diabaikan Git.

### Eksperimen ML tahunan non-operasional

Dataset model dibuat dari agregat tahunan di profil gabungan: 33 wilayah × 11 tahun (2015–2025) untuk setiap bahaya. Target adalah ada/tidaknya record DIBI pada tahun target; nol tidak boleh ditafsirkan sebagai bukti tidak ada kejadian. Fitur riwayat hanya memakai tahun sebelum target. Tidak ada input dampak kejadian atau hujan historis.

Model Logistic Regression dan Random Forest dilatih pada 2015–2022, diuji pada 2023–2025, dan dibandingkan dengan baseline persistensi catatan tiga tahun. Laporan aktual ada di [ml-annual-reported-events-evaluation.json](../public/data/ml-annual-reported-events-evaluation.json) dan ditampilkan pada halaman Metode. Hasilnya belum layak menjadi prediksi risiko harian; artefak eksperimen tidak dimuat oleh API dan `mlScore` tetap null.

### Eksperimen ML harian non-operasional Paket 7.9

Skrip `backend/pipeline/build_daily_dataset.py` membentuk satu baris per kabupaten/kota-hari untuk banjir dan longsor. Deduplikasi memakai ID record DIBI; target 1 berarti setidaknya satu record pada tanggal tersebut, sedangkan target 0 berarti tidak ada record pada ekspor. Fitur hujan ERA5 hanya memakai hari sebelum target (1/3/7 hari), ditambah kerentanan DEM, riwayat catatan DIBI sebelum target, dan musiman. Split temporal: fit 2015–2019, kalibrasi sigmoid 2020–2021, uji 2022–2025 sampai 20 Desember 2025. Tidak ada input dampak atau fitur dari tanggal sesudah target.

Laporan metrik aktual [ml-daily-reported-events-evaluation.json](../public/data/ml-daily-reported-events-evaluation.json) dan tabel ringkasnya ditampilkan pada halaman Metode. Setiap bahaya menghasilkan 131.769 baris (2015-01-15–2025-12-20); tujuh hari pertama sumber dikeluarkan agar fitur hujan trailing tidak memakai data yang tidak tersedia, menyisakan 780 record banjir dan 117 record longsor untuk dataset harian. Banjir: 709 hari positif pada seluruh rentang, 402 positif dari 47.850 baris uji; longsor: 113 hari positif seluruh rentang, 46 positif uji. Pada threshold probabilitas 0,5, kedua model menghasilkan nol true positive di uji untuk kedua bahaya. PR-AUC Logistic Regression/Random Forest masing-masing 0,0273/0,0219 untuk catatan banjir dan 0,0023/0,0021 untuk catatan longsor. Formula baseline memakai bobot formula-v1 dengan hujan ERA5 historis trailing dan threshold indeks 26/100, bukan arsip prakiraan historis; karena itu pembanding tersebut bukan replikasi forecast operasional.

Kalibrasi, confusion matrix, feature importance, model version, jumlah positif, dan batasan tersimpan dalam laporan. Model artifacts lokal dibuat di `backend/data/models/` dan tidak dimuat API. Label negatif yang lemah, jumlah positif longsor yang rendah, reanalisis grid kasar, dan presisi/recall operasional yang gagal menjadi alasan terukur untuk tetap mempertahankan formula-v1; `mlScore` tidak diaktifkan.

## Skor formula dan cache prakiraan

- `backend/pipeline/run_forecasts.py` mengambil hujan harian dan probabilitas hujan dari Open-Meteo untuk 33 titik. Target mencakup hari ini, besok, dan lusa pada zona waktu `Asia/Jakarta`; akumulasi 3/7 hari menjumlahkan target beserta hari-hari sebelumnya.
- Hujan dinormalisasi sebagai `min(100, mm/ambang × 100)`, dengan ambang 100 mm/hari, 180 mm/3 hari, dan 300 mm/7 hari.
- Riwayat DIBI dinormalisasi terpisah per bahaya: `100 × ln(1 + jumlah wilayah) / ln(1 + maksimum antardaerah)`, memakai `reportedEventCount` ekspor 2015–2025. Normalisasi log dipilih agar wilayah dengan hitungan terbesar tidak mendominasi secara linear. Nilai nol berarti tidak ada baris pada ekspor, bukan kepastian tidak ada kejadian.
- Skor banjir: `0.40 Hujan1h + 0.25 Hujan3h + 0.10 Hujan7h + 0.15 DEM + 0.10 DIBI`. Skor longsor: `0.30 Hujan1h + 0.30 Hujan3h + 0.15 Hujan7h + 0.20 DEM + 0.05 DIBI`. Nilai skor disamakan dengan `formulaScore`; `mlScore` tetap null.
- Skor merupakan indeks relatif/formula, bukan probabilitas terkalibrasi atau peringatan resmi. Indeks DEM-only tidak memakai jaringan sungai, tata guna lahan, drainase, atau faktor paparan sosial.
- Cache terakhir berada di `backend/data/cache/forecast-results.json` dan diabaikan Git. Saat sumber remote kosong/gagal, API menyajikannya dengan `dataStatus: "fallback"`; tidak ada penggantian diam-diam. Publikasi ke Supabase membutuhkan secret server-side `SUPABASE_SERVICE_ROLE_KEY` dan migration tambahan untuk `weather_source`.

## Keterbatasan penggunaan saat ini

1. Skor formula memakai prakiraan Open-Meteo, indeks DEM-only, dan agregat DIBI; belum dievaluasi sebagai probabilitas atau divalidasi terhadap faktor hidrologi/kejadian historis.
2. Prakiraan formula tersimpan di Supabase; bila sumber remote kosong/gagal, cache lokal secara eksplisit diberi status `fallback`.
3. Fixture prakiraan cepat menjadi kedaluwarsa; gunakan hanya untuk tes offline.
4. Nilai elevasi titik tidak boleh ditafsirkan sebagai skor risiko.
5. Atribusi semua sumber harus tetap terlihat di aplikasi dan proposal; lisensi sumber perlu diperiksa ulang sebelum rilis publik atau penggunaan komersial.
