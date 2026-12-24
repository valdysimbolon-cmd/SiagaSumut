# Laporan Chatbot Asisten SiagaSumut

## Status

Alur chat bebas, pengenalan wilayah dan maksud, pengambilan fakta backend, validator provider, fallback, panduan keselamatan, serta UI responsif sudah diimplementasikan. Gemini belum terbukti menghasilkan jawaban yang lolos validator; jawaban yang diuji ditampilkan sebagai `template`, bukan diklaim sebagai jawaban Gemini.

API key tetap hanya berada di konfigurasi lokal backend. Nilainya tidak dibaca ke laporan, frontend, atau commit. `backend/.env` tetap diabaikan Git.

## Tahapan dan commit

| Tahap | Hasil | Commit |
| --- | --- | --- |
| 1 | Endpoint `POST /assistant/chat`, validasi input, rate limit, timeout, response terstruktur | `dc9cd0d` |
| 2 | Resolusi kabupaten/kota, kecamatan/desa, riwayat, maksud gabungan, dan klarifikasi | `7af9c3d` |
| 3 | Fakta risiko repository, status/waktu data, tabel dan deret grafik terstruktur | `497c4a7` |
| 4 | Gemini-first, validator fakta, fallback Groq/template, panduan keselamatan bersama | `1ad0c29` |
| 5 | UI chat, konteks dropdown, rujukan, Markdown aman, tabel responsif, grafik backend | `c8fb2da` |
| 6 | Pengujian unit/API, skenario batas, dan validasi alur UI | Diuji pada `c8fb2da` |

Semua commit di atas sudah dipush ke `main`.

## Bukti pengujian

- `npm test` — **54/54 lulus**.
- `npm run lint` — lulus.
- `npm run build` — lulus.
- Tes frontend terarah `node --test tests/assistant-api.test.js tests/assistant-markdown.test.js` — **5/5 lulus**.
- Backend, dijalankan dari `backend` dengan virtualenv proyek dan `PYTHONPATH` ke root repo: `python -m unittest discover -s tests -q` — **132/132 lulus**.
- Tes backend mencakup pertanyaan gabungan persis yang diminta, Balige → Kab. Toba, angka dan status dari fixture, konteks rumah kayu dua lantai, panduan aman, kelanjutan konteks, wilayah ambigu/tidak dikenal, perbandingan, risiko tertinggi, prakiraan, tabel/grafik, status fallback/simulasi/error, validasi angka provider, timeout/429, dan pertanyaan di luar cakupan.
- Browser `/asisten` diuji pada viewport HP dengan respons endpoint di-mock untuk verifikasi UI: wilayah berubah ke Kab. Toba; tabel dan grafik tampil; HTML mentah tampil sebagai teks (tidak membuat elemen gambar); status, waktu, sumber dan rujukan terlihat; composer tersedia. Uji dua giliran berikutnya memastikan pertanyaan “kalau longsornya bagaimana?” mengirim `selectedRegionCode=1206` dan riwayat percakapan sebelumnya. Screenshot uji browser ditampilkan pada percakapan ini. Uji UI tersebut memakai mock response, bukan bukti Gemini live.
- Uji endpoint lokal dengan repository nyata sebelumnya menghasilkan data `live` untuk Kab. Toba pada prakiraan 24 Desember 2026: indeks banjir **9.66/Rendah**, longsor **16.58/Rendah**, hujan **2.0/20.0/60.4 mm** untuk 1/3/7 hari, waktu pembaruan tercatat **13:35 WIB**. Nilai ini berskala kabupaten/kota, bukan pengukuran khusus Balige. `answerSource` hasil uji adalah **template**.
- `git check-ignore backend/.env` mengembalikan `backend/.env`; file tersebut tidak masuk commit.

## Status provider Gemini

Daftar model Gemini berhasil diakses dengan HTTP 200, tetapi percobaan generasi pada model/alias yang tersedia gagal dengan HTTP 404, HTTP 503, atau timeout. Daftar model yang bisa dibaca bukan bukti generasi berhasil. Karena itu Gemini **belum dinyatakan live**. Uji endpoint dengan data nyata tetap memberikan jawaban template yang menggunakan fakta SiagaSumut.

Langkah berikutnya untuk pemilik kredensial: periksa akses generasi, model yang diizinkan, kuota, dan ketersediaan pada Google AI Studio untuk key yang sudah disimpan lokal; jangan memindahkan key ke frontend atau repository. Setelah akses pulih, jalankan ulang pertanyaan gabungan persis di atas melalui `POST /assistant/chat` dan pastikan `answerSource=gemini`, fakta cocok, serta jawaban lolos validator. Jika kredensial/model harus diganti, lakukan hanya pada variabel lingkungan backend yang sudah ada (`LLM_PROVIDER=gemini`, `GEMINI_API_KEY`, dan bila perlu `LLM_MODEL`).

## Batas yang masih ada

- Keberhasilan jawaban Gemini secara live masih menunggu akses generasi provider yang valid; Groq belum dikonfigurasi untuk uji live.
- Grafik ditampilkan hanya dari `chartData` backend; data kosong tidak menghasilkan grafik dan seri simulasi diberi label eksplisit.
- Asisten menyajikan data cakupan kabupaten/kota dan bukan pemantauan langsung di tingkat rumah/kecamatan; bukan pengganti peringatan BMKG/BNPB/BPBD.
