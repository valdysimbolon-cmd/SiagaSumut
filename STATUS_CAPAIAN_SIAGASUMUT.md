# Status Capaian SiagaSumut

## Status aktual setelah Tugas 1–10 — 24 Desember 2026

Laporan bukti, tes akhir, commit per tugas, dan langkah operasional yang masih menunggu tersedia di [docs/LAPORAN_PENYELESAIAN_FUNGSI.md](docs/LAPORAN_PENYELESAIAN_FUNGSI.md).
Laporan implementasi dan bukti chatbot tersedia di [docs/LAPORAN_CHATBOT_GEMINI.md](docs/LAPORAN_CHATBOT_GEMINI.md).

Bagian Paket Kerja di bawah ini menyimpan catatan historis bertanggal. Untuk status operasional terkini, gunakan ringkasan ini dan definisi status data di [README.md](README.md), [docs/API.md](docs/API.md), dan halaman Metode.

- Verifikasi API lokal: `/health` mengembalikan `status=ok`, `dataSource=supabase`, `regionCount=33`. `/risks?date=2026-12-24` mengembalikan 66 record; semua berstatus `live`.
- **Tugas 1 — refresh data (`b75bda8`):** workflow terjadwal aktif; refresh manual/API telah diverifikasi. Pemeriksaan Actions terkini masih menunjukkan nol workflow run, jadi refresh terjadwal berurutan belum terbukti.
- **Tugas 2 — pembanding ML (`4cf8603`):** 66 skor eksperimen tahunan tersedia, terpisah dari risiko harian `formula-v1`. Backtest November 2026 tidak dapat direkonstruksi tanpa arsip forecast dan label harian terkait.
- **Tugas 3 — penjelasan LLM (`a1f7dd1`):** template dan fallback teruji; key Gemini ada di environment lokal, tetapi generasi gagal dengan HTTP 404, HTTP 503, atau timeout. Jangan klaim Gemini live sampai pertanyaan uji lolos validator dan mengembalikan `answerSource=gemini`.
- **Tugas 4 — notifikasi (`7f12f0a`):** Telegram adalah kanal yang direncanakan; pengiriman live menunggu migration dan token bot.
- **Tugas 5 — radar/kamera (`91193aa`):** tautan radar BMKG resmi tersedia; kamera individual Sumatera Utara belum terverifikasi.
- **Tugas 6 — sensor/evakuasi (`62fefb4`):** tidak ada registri titik sensor atau evakuasi resmi yang dapat diverifikasi; UI tidak mengarang titik maupun jarak.
- **Tugas 7 — responsivitas (`333c372`):** peta, zoom/pan, pencarian, filter, bottom sheet, panduan, metode, asisten, laporan, dan notifikasi diuji pada ponsel sekitar 360/412 CSS px, tablet, dan desktop. UI chatbot baru juga diuji pada viewport HP 390 px. Tidak ditemukan horizontal overflow; tombol/zoom ponsel memenuhi target sentuh 44 px.
- **Tugas 8 — status dan teks:** definisi Live, Fallback, Parsial, Simulasi, Error, Cache lokal/Offline, dan Memuat diselaraskan di README, halaman Metode, dan dokumentasi API. Pemeriksaan source dan dokumentasi tidak menemukan karakter encoding rusak; smoke browser menampilkan `Live · formula-v1 · Open-Meteo`.
- **Tugas 9 — deploy:** konfigurasi Vite/Vercel dan instruksi manual sudah disiapkan; production build menolak API URL localhost/non-HTTPS. Production preview lokal memberi HTTP 200 pada `/`, `/panduan`, `/metode`, dan `/asisten`. Belum ada akses akun/proyek Vercel atau origin API publik, sehingga deployment dan rewrite publik belum dapat diverifikasi. Tidak ada deploy yang dilakukan.

## Laporan Warga — implementasi terkini

- Halaman `/laporan` menyediakan form universal dan daftar publik langsung tanpa login, token, atau moderasi. Setiap laporan berlabel belum terverifikasi resmi dan bukan peringatan BMKG/BNPB/BPBD.
- `GET /reports` mengembalikan laporan berdasarkan `created_at` dalam tujuh hari terakhir, terbaru dahulu, termasuk laporan tepat di batas tujuh hari; laporan lebih tua tetap tersimpan tetapi tidak tampil lewat API/UI. Foto publik memakai signed URL privat 60 detik dan hanya tersedia selama masa tampil.
- Pengaman yang diuji: validasi lokasi dan field, foto JPEG/PNG sampai 5 MiB, penghapusan metadata gambar, batas lima kiriman/IP/jam, serta teks laporan yang dirender aman.
- **Tahap 7 — verifikasi akhir:** suite frontend `npm test` lulus 60/60; suite backend Python 3.14 lulus 150/150; `npm run lint` dan `npm run build` lulus. Uji browser lokal `/laporan` memastikan form dan daftar langsung terbuka, laporan uji langsung terlihat setelah dikirim, lalu data dihapus dari store in-memory dan halaman dimuat ulang hingga daftar kosong. Uji tidak menulis ke Supabase.
- Commit implementasi per tahap telah dipush ke `main`; migration `20261223000000_disable_direct_public_report_access.sql` menutup akses tabel langsung `anon`/`authenticated`, tetapi belum diterapkan ke proyek Supabase live dari workspace ini. Terapkan migration laporan sesuai urutan di [README.md](README.md) sebelum deploy backend.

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
