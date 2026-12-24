# Status Capaian SiagaSumut

## Status aktual setelah Tugas 1–10 — 24 Desember 2026

Laporan bukti, tes akhir, commit per tugas, dan langkah operasional yang masih menunggu tersedia di [docs/LAPORAN_PENYELESAIAN_FUNGSI.md](docs/LAPORAN_PENYELESAIAN_FUNGSI.md).
Laporan implementasi dan bukti chatbot tersedia di [docs/LAPORAN_CHATBOT_GEMINI.md](docs/LAPORAN_CHATBOT_GEMINI.md).

Bagian Paket Kerja di bawah ini menyimpan catatan historis bertanggal. Untuk status operasional terkini, gunakan ringkasan ini dan definisi status data di [README.md](README.md), [docs/API.md](docs/API.md), dan halaman Metode.

- Verifikasi API lokal: `/health` mengembalikan `status=ok`, `dataSource=supabase`, `regionCount=33`. `/risks?date=2026-12-24` mengembalikan 66 record; semua berstatus `live`.
- **Tugas 1 — refresh data (`b75bda8`):** workflow terjadwal aktif; refresh manual/API telah diverifikasi. Pemeriksaan Actions terkini masih menunjukkan nol workflow run, jadi refresh terjadwal berurutan belum terbukti.
- **Tugas 2 — pembanding ML (`4cf8603`):** 66 skor eksperimen tahunan tersedia, terpisah dari risiko harian `formula-v1`. Backtest November 2026 tidak dapat direkonstruksi tanpa arsip forecast dan label harian terkait.
- **Tugas 3 — penjelasan LLM (`a1f7dd1`):** template dan fallback teruji; key Gemini ada di environment lokal, tetapi generasi gagal dengan HTTP 404, HTTP 503, atau timeout. Jangan klaim Gemini live sampai pertanyaan uji lolos validator dan mengembalikan `answerSource=gemini`.
- **Tugas 4 — notifikasi:** spesifikasi Telegram/WhatsApp lama telah diganti dengan Web Push browser; status terbaru dirinci pada bagian berikut.
- **Tugas 5 — radar/kamera (`91193aa`):** tautan radar BMKG resmi tersedia; kamera individual Sumatera Utara belum terverifikasi.
- **Tugas 6 — sensor/evakuasi (`62fefb4`):** tidak ada registri titik sensor atau evakuasi resmi yang dapat diverifikasi; UI tidak mengarang titik maupun jarak.
- **Tugas 7 — responsivitas (`333c372`):** peta, zoom/pan, pencarian, filter, bottom sheet, panduan, metode, asisten, laporan, dan notifikasi diuji pada ponsel sekitar 360/412 CSS px, tablet, dan desktop. UI chatbot baru juga diuji pada viewport HP 390 px. Tidak ditemukan horizontal overflow; tombol/zoom ponsel memenuhi target sentuh 44 px.
- **Tugas 8 — status dan teks:** definisi Live, Fallback, Parsial, Simulasi, Error, Cache lokal/Offline, dan Memuat diselaraskan di README, halaman Metode, dan dokumentasi API. Pemeriksaan source dan dokumentasi tidak menemukan karakter encoding rusak; smoke browser menampilkan `Live · formula-v1 · Open-Meteo`.
- **Tugas 9 — deploy:** konfigurasi Vite/Vercel dan instruksi manual sudah disiapkan; production build menolak API URL localhost/non-HTTPS. Production preview lokal memberi HTTP 200 pada `/`, `/panduan`, `/metode`, dan `/asisten`. Belum ada akses akun/proyek Vercel atau origin API publik, sehingga deployment dan rewrite publik belum dapat diverifikasi. Tidak ada deploy yang dilakukan.

## Notifikasi Browser — status implementasi

- **Tahap 1–4 selesai dan dipush ke `main`:** VAPID `86ad3aa`; service worker/UI `870ca00`; subscription, migration, dan store `465d4af`; dispatch setelah forecast tersimpan `a0946fc`.
- Backend memvalidasi dan mendeduplikasi subscription, menyimpan pilihan wilayah dan level baseline, mengirim hanya saat level naik, menghapus endpoint HTTP 404/410, dan mengisolasi kegagalan per subscription. Endpoint uji `POST /notifications/push-test` dibatasi loopback dan bearer secret uji.
- **Bukti tes tahap 3–4:** 46 tes backend terarah lulus (6 tes kanal pesan lama dilewati karena sudah dipensiunkan); `compileall` berhasil. Suite backend penuh mencatat dua kegagalan E2E laporan warga saat repository Supabase uji tidak tersedia; bagian itu tidak terkait push.
- Backend lokal `/health` dan `/notifications/vapid-public-key` mengembalikan HTTP 200. Penyimpanan lokal memakai mode memory; nilai rahasia tidak dicatat pada status ini.
- **Tahap 5 belum selesai:** izin browser uji saat ini ditolak, dan interaksi Chrome terhenti saat pengguna sedang memakai browser. Karena itu tidak ada subscription uji nyata, bukti notifikasi ketika tab tertutup, atau bukti klik menuju wilayah. Jangan mengklaim pengujian perangkat tersebut lulus.
- Migration `20261225000000_add_browser_push_subscriptions.sql` sudah dipush tetapi belum diterapkan pada Supabase live.
- **Tahap 7 menunggu deploy:** belum ada website Vercel/backend publik HTTPS dan belum ada uji push publik. Telegram/WhatsApp bukan saluran yang dipakai.

## Laporan Warga — revisi 24 Desember 2026

- `/laporan` sekarang menampilkan daftar laporan sebagai halaman utama. Tombol **Kirim laporan** membuka form modal di desktop/lembar penuh di HP; form tersembunyi sebelum tombol dipilih, dapat ditutup, dan setelah sukses laporan baru langsung muncul di urutan teratas.
- Form publik tanpa login, token, admin, atau persetujuan menyediakan **Gunakan lokasi saya** (izin hanya setelah dipilih) dan **Pilih sendiri** bertingkat. Batas wilayah lokal mencakup 33 kabupaten/kota, 455 kecamatan, serta 6.108 desa/kelurahan. Kegagalan pencocokan/izin ditangani dengan pesan dan pilihan manual.
- Kode/nama kecamatan/desa dan penanda lokasi tepat/perkiraan tersimpan dan tampil pada daftar. Perkiraan wilayah diberi label; koordinat tidak dibuka di respons publik. Keterangan belum terverifikasi resmi/bukan peringatan BMKG/BNPB/BPBD tetap tampil. Foto tetap dibersihkan dari EXIF/lokasi dan teks dirender sebagai teks aman.
- `GET /reports` tetap mengembalikan hanya laporan tujuh hari terakhir, inklusif di batas, terbaru dahulu. Batas lima kiriman/IP/jam tetap berlaku.
- **Bukti verifikasi:** `npm test` 62/62; backend `unittest discover` 152/152; `npm run lint` dan `npm run build` lulus. Uji browser lokal membuktikan daftar tanpa form, buka/tutup modal, izin lokasi tidak diminta sebelum dipilih dan penolakan memberi jalan ke pilihan manual, pencocokan perangkat, filter/reset kabupaten→kecamatan→desa, serta kirim uji dengan lokasi detail yang tampil paling atas. API browser dimock untuk UI; backend E2E memakai store in-memory, tanpa menulis laporan ke Supabase.
- **Commit implementasi Tahap 1–4:** `36837dd`, `008c97c`, `28a949e`, `402f6e1` (semuanya dipush ke `main`). Dokumentasi diselaraskan pada Tahap 5.
- **Belum diverifikasi live:** migration laporan `20261222000000`, `20261223000000`, dan `20261224000000` belum diterapkan ke Supabase dari workspace ini. Terapkan berurutan sebelum memakai backend terbaru pada database tersebut; detail ada di [README.md](README.md) dan [docs/API.md](docs/API.md).

## Filter peta — status implementasi 24 Desember 2026

- Tahap 1: filter **Indeks Bahaya**, **Laporan Warga**, dan **Kamera** dapat dinyalakan sendiri-sendiri atau bersamaan; legenda mengikuti lapisan yang aktif.
- Tahap 2: laporan baru langsung tampil sebagai pin; respons publik membulatkan koordinat dua desimal, dan laporan yang lebih tua dari tujuh hari tidak ditampilkan/dikembalikan API. Tes backend dan frontend untuk laporan telah lulus pada pengerjaan sebelumnya.
- Tahap 3: **belum selesai; tidak ada kamera individual yang lolos**. Browser memeriksa kandidat MedanHub Imam Bonjol-Suprapto (Live/Online, tetapi iframe stream gagal), enam feed ATCS Medan, pilihan Pantaoo untuk Sungai Babura, serta Jembatan Sigagak (Pematangsiantar), Simpang Butong (Asahan), Simpang Enam (Karo), dan Jembatan Wampu (Langkat). Error player, gambar kosong, serta waktu verifikasi per kandidat dicatat di registri dan audit sumber. Tidak ada kamera dimasukkan.
- Tahap 4: **implementasi lapisan, marker, popup, daftar/hitung cakupan wilayah, tautan portal, dan fokus titik tersedia**. Interaksi marker/popup diuji dengan fixture sintetis sementara, bukan kamera nyata; registri produksi dikembalikan kosong. Pembukaan halaman sumber di tab baru belum dapat diamati di browser otomasi.
- Tahap 5: browser mengaktifkan ketiga lapisan lalu mengetuk marker fixture pada desktop 1280×900 CSS px dan HP 390×843 CSS px. Nama, wilayah, metadata, catatan koordinat, atribusi, dan tombol **Lihat Tayangan** tampak; atribut `target="_blank"` dan `rel="noopener noreferrer"` diperiksa. Pada HP, panel legenda/status/Top 5 disembunyikan hanya saat popup kamera terbuka dan pulih setelah popup ditutup. Ini membuktikan perilaku UI dengan data sintetis saja, bukan tayangan sumber atau kamera nyata. Pembukaan tab baru tidak berhasil diamati.
- Tahap 6: README, dokumentasi API, audit sumber, sumber data, dan laporan status diselaraskan dengan keadaan ini. Tidak ada kamera yang dijanjikan untuk seluruh 33 wilayah.

| Wilayah target | Kode | Titik kamera terverifikasi | Sumber/status verifikasi |
|---|---:|---:|---|
| Kota Medan | `1275` | 0 | MedanHub, Pantaoo, dan kandidat ATCS diperiksa 24 Desember 2026 22:51–22:57 WIB; tidak ada stream web yang terbukti bergerak. |
| Kota Pematangsiantar | `1273` | 0 | Jembatan Sigagak-Medan gagal `No compatible source`; 24 Desember 2026 22:55:10 WIB. |
| Kabupaten Asahan | `1208` | 0 | Simpang Butong gagal `No compatible source`; 24 Desember 2026 22:55:28 WIB. |
| Kabupaten Karo | `1211` | 0 | Simpang Enam gagal `No compatible source`; 24 Desember 2026 22:55:40 WIB. |
| Kabupaten Langkat | `1213` | 0 | Jembatan Wampu hanya menampilkan gambar kosong tanpa gerak teramati; 24 Desember 2026 22:56:05 WIB. |

**Bukti tambahan peta:** setelah pengujian UI, fixture sementara dihapus dan registry diperiksa kembali kosong. `npm test` lulus 79/79, `npm run lint` dan `npm run build` lulus dengan Node `v20.19.6` (di bawah persyaratan `>=22.12.0`). Pembukaan tab baru melalui klik tautan tidak tertangkap oleh browser otomasi; verifikasi atribut target/rel bukan bukti tab berhasil dibuka. Untuk menuntaskan Tahap 3–5 sepenuhnya, perlu sumber feed individual yang dapat diputar di browser, metadata/operator serta koordinat yang dapat diaudit, kemudian mengulang uji dengan kamera nyata dan mengonfirmasi halaman sumber terbuka.

## Paket Kerja 3 - Selesai

Tanggal verifikasi: 20 Desember 2026

- Migration `20261220000000_add_weather_source_to_risk_forecasts.sql` diterapkan.
- `99` baris tersimpan pada `weather_forecasts`.
- `198` baris tersimpan pada `risk_forecasts`.
- API `/health` membaca data dari Supabase dengan 33 wilayah.
- API `/risks` mengembalikan 198 record berstatus `live`.
- Tidak ada record cache fallback pada hasil live.
- Frontend telah terhubung dengan API dan tampil sebagai skor formula.

## Paket Kerja 4 - Eksperimen ML awal

- Dataset DIBI tahunan dibuat terpisah untuk banjir dan longsor: 363 baris per bahaya (33 wilayah × 2015–2025).
- Label secara eksplisit berarti “ada/tidak ada record DIBI pada ekspor”, bukan kejadian terverifikasi atau ketiadaannya.
- Evaluasi temporal: train 2015–2022, test 2023–2025; Logistic Regression dan Random Forest dibandingkan dengan baseline persistensi 3 tahun.
- Hasil evaluasi dan feature importance ditampilkan pada halaman Metode.
- Model adalah eksperimen/pembanding tahunan, bukan prediksi risiko harian. Model harian mungkin dibuat secara teknis, tetapi label DIBI harian hanya menandai tercatat/tidak tercatat dan belum tervalidasi sebagai kejadian aktual; `mlScore` tetap null dan skor live utama adalah `formula-v1`.
- Perintah pelatihan ulang: `cd backend; .\\.venv\\Scripts\\python.exe -m pipeline.train_annual_models`.

Machine Learning tetap eksperimen tahunan non-operasional. LLM terintegrasi opsional pada pipeline; template tetap default. Skor aktif pada peta tetap `formula-v1`.

## Paket Kerja 5 - Penjelasan Otomatis

Tanggal verifikasi kode: 20 Desember 2026

- Template fallback terstruktur aktif pada pipeline skor dan cache/Supabase.
- Prompt, validator, dan cache persisten tersedia untuk provider Groq atau Gemini.
- API key LLM tetap berada di backend melalui variabel lingkungan.
- Validator memeriksa wilayah, tanggal, jenis bahaya, level, skor, dan semua angka; menolak level yang bertentangan, saran tindakan di luar data terstruktur, serta klaim kepastian mutlak.
- Jika provider gagal, timeout, atau output ditolak, `explanationSource` menjadi `template`.
- LLM dipanggil pipeline refresh saja; request API/halaman hanya membaca record tersimpan. Timeout default 12 detik; tidak ada retry otomatis; kegagalan/429 memakai template.
- Cache SHA-256 persisten memakai fakta+provider+model, maksimal 2.048 entri; perubahan fakta membuat key baru. Konkurensi pipeline satu panggilan, dengan jeda default satu detik.
- `--llm-max-explanations 3` memberi mode uji terbatas tanpa publish. Ringkasan pipeline mencatat calls, cache hits, fallbacks, validator rejections, batas limit, call duration, dan refresh duration.
- Panel menampilkan sumber penjelasan dan halaman Metode konsisten dengan status template/LLM.
- Pemilihan provider produksi masih menunggu key dan uji nyata; tanpa key, skor dan penjelasan tetap memakai template.
