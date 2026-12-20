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
- Model adalah eksperimen/pembanding tahunan, bukan prediksi risiko harian: cuaca historis berpasangan tidak tersedia; inference API belum diaktifkan; `mlScore` tetap null dan skor live utama adalah `formula-v1`.
- Perintah pelatihan ulang: `cd backend; .\\.venv\\Scripts\\python.exe -m pipeline.train_annual_models`.

Machine Learning tetap eksperimen tahunan non-operasional. LLM terintegrasi opsional pada pipeline; template tetap default. Skor aktif pada peta tetap `formula-v1`.

## Paket Kerja 5 - Penjelasan Otomatis

Tanggal verifikasi kode: 20 Desember 2026

- Template fallback terstruktur aktif pada pipeline skor dan cache/Supabase.
- Prompt, validator, dan cache proses tersedia untuk provider Groq atau Gemini.
- API key LLM tetap berada di backend melalui variabel lingkungan.
- Validator memeriksa wilayah, tanggal, jenis bahaya, level, skor, dan semua angka; menolak level yang bertentangan, saran tindakan di luar data terstruktur, serta klaim kepastian mutlak.
- Jika provider gagal, timeout, atau output ditolak, `explanationSource` menjadi `template`.
- LLM dipanggil pipeline refresh saja; request API/halaman hanya membaca record yang tersimpan. Timeout default 12 detik; tidak ada retry atau rate limiter lokal; kegagalan/429 memakai template.
- Cache LRU in-process memakai fakta wilayah/tanggal/bahaya/skor/level/hujan/faktor/tindakan dan provider/model/timeout; perubahan fakta menghasilkan cache key baru. Hasil pipeline tersimpan untuk dibaca API, tetapi pipeline baru belum menggunakan ulang hasil lama: refresh baru dapat melakukan sampai 198 panggilan. LRU hilang saat proses restart.
- Panel menampilkan sumber penjelasan dan halaman Metode konsisten dengan status template/LLM.
- Pemilihan provider produksi masih menunggu key dan uji nyata; tanpa key, skor dan penjelasan tetap memakai template.
