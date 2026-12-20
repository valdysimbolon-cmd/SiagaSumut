# Status Capaian SiagaSumut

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
