# Laporan Chatbot Asisten SiagaSumut

## Status

Alur chat bebas, pengenalan wilayah dan maksud, pengambilan fakta backend, validator provider, fallback, panduan keselamatan, serta UI responsif sudah diimplementasikan. Uji live akhir 24 Desember 2026 memakai model yang terkonfigurasi lokal (`gemini-3.5-flash-lite`): kedua pertanyaan wajib menghasilkan `answerSource=gemini` dan lolos validator grounding. Pengujian seluruh wilayah memakai data live lengkap dari 33 kabupaten/kota.

API key tetap hanya berada di konfigurasi lokal backend. Nilainya tidak dibaca ke laporan, frontend, atau commit. `backend/.env` tetap diabaikan Git.

## Verifikasi live akhir

Kedua pertanyaan dikirim persis melalui `POST /assistant/chat` dengan model dari `.env` lokal. `answerSource=gemini` hanya diberikan setelah `validate_conversation_response` menerima jawaban; validator tidak dilonggarkan.

1. **“berapa kemungkinan banjir di taput saat ini, dalam bentuk presentase”** — HTTP **200**, `answerSource=gemini`, validator **PASS**, `dataStatus=live`. Taput dikenali sebagai Kab. Tapanuli Utara. Jawaban menjelaskan skor bukan persentase peluang, lalu menyebut indeks banjir **16.93/100**, level **Rendah**, dan arti level sebagai kelompok indeks kewaspadaan (bukan jaminan tanpa risiko). Tidak ada blok fakta mentah atau panduan keselamatan yang tidak diminta.
2. **“apa daerah yg sedang hujan 3 hari berturut turut sampai sekarang??”** — HTTP **200**, `answerSource=gemini`, validator **PASS**, `dataStatus=live`. Jawaban menyebut Kab. Labuhanbatu, Kota Gunungsitoli, dan Kab. Nias Utara sebagai wilayah teratas, serta terus terang bahwa akumulasi prakiraan tidak membuktikan hujan turun setiap hari atau sedang berlangsung saat ini. Tabel backend menampilkan perbandingan hujan prakiraan 3/7 hari dan skor risiko untuk lima wilayah teratas; peringkat dihitung dari seluruh 33 wilayah.

Data terstruktur untuk lima wilayah teratas (nilai live saat uji):

| Wilayah | Hujan 3 hari (mm) | Hujan 7 hari (mm) | Skor banjir / level | Skor longsor / level |
| --- | ---: | ---: | --- | --- |
| Kab. Labuhanbatu | 74.9 | 160.4 | 31.79 / Sedang | 23.13 / Rendah |
| Kota Gunungsitoli | 61.4 | 152.9 | 26.26 / Sedang | 26.38 / Sedang |
| Kab. Nias Utara | 53.4 | 193.2 | 26.03 / Sedang | 22.99 / Rendah |
| Kab. Pakpak Bharat | 48.5 | 155.2 | 18.8 / Rendah | 30.74 / Sedang |
| Kab. Langkat | 46.9 | 101.0 | 23.34 / Rendah | 22.0 / Rendah |

Angka, tanggal, status, dan sumber hanya berasal dari backend. Angka hujan adalah akumulasi prakiraan, bukan pengamatan yang membuktikan hujan turun berturut-turut.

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

- `npm test` — **55/55 lulus**.
- `npm run lint` — lulus.
- `npm run build` — lulus.
- Tes frontend terarah `node --test tests/assistant-api.test.js tests/assistant-markdown.test.js` — **5/5 lulus**.
- Backend, dijalankan dengan virtualenv proyek dan `PYTHONPATH` ke root repo: `python -m unittest discover -s backend/tests -q` — **148/148 lulus**.
- Tes backend mencakup pertanyaan gabungan persis yang diminta, Balige → Kab. Toba, angka dan status dari fixture, konteks rumah kayu dua lantai, panduan aman, kelanjutan konteks, wilayah ambigu/tidak dikenal, perbandingan, risiko tertinggi, prakiraan, tabel/grafik, status fallback/simulasi/error, validasi angka provider, timeout/429, dan pertanyaan di luar cakupan.
- Browser `/asisten` diuji pada viewport HP dengan respons endpoint di-mock untuk verifikasi UI: wilayah berubah ke Kab. Toba; tabel dan grafik tampil; HTML mentah tampil sebagai teks (tidak membuat elemen gambar); status, waktu, sumber dan rujukan terlihat; composer tersedia. Uji dua giliran berikutnya memastikan pertanyaan “kalau longsornya bagaimana?” mengirim `selectedRegionCode=1206` dan riwayat percakapan sebelumnya. Screenshot uji browser ditampilkan pada percakapan ini. Uji UI tersebut memakai mock response, bukan bukti Gemini live.
- Uji endpoint lokal dengan repository nyata sebelumnya menghasilkan data `live` untuk Kab. Toba pada prakiraan 24 Desember 2026: indeks banjir **9.66/Rendah**, longsor **16.58/Rendah**, hujan **2.0/20.0/60.4 mm** untuk 1/3/7 hari, waktu pembaruan tercatat **13:35 WIB**. Nilai ini berskala kabupaten/kota, bukan pengukuran khusus Balige. `answerSource` hasil uji adalah **template**.
- Uji live sebelumnya mengirim pertanyaan gabungan Balige tentang kondisi risiko dan tindakan saat banjir melalui `POST /assistant/chat`. Data respons menunjukkan Balige → **Kab. Toba** (cakupan kabupaten/kota), `dataStatus=live`, prakiraan **2026-12-24**, banjir **9.66/Rendah**, longsor **16.58/Rendah**, hujan 1/3/7 hari **2.0/20.0/60.4 mm**, dan pembaruan **24 Desember 2026 pukul 13:35 WIB** (`generatedAt=2026-12-24T06:35:14.998350Z`). Faktor, skor, level, tanggal, status, waktu, dan sumber cuaca cocok dengan `riskFacts` backend. Saran keselamatan rumah kayu dua lantai berasal dari panduan deterministik backend, bukan keluaran Gemini.
- Dengan `LLM_MODEL=gemini-3.8-flash`, endpoint mengembalikan HTTP **200** dan `answerSource=template`; panggilan Gemini sendiri gagal HTTP **503**, status provider `UNAVAILABLE`, dengan pesan persis: `This model is currently experiencing high demand. Spikes in demand are usually temporary. Please try again later.`
- Model pembanding `gemini-3.5-flash-lite` awalnya menjawab HTTP 200 tetapi ditolak validator. Setelah instruksi prompt diperjelas dan panduan keselamatan dikeluarkan dari konteks generasi (tetap ditambahkan secara deterministik), uji ulang menghasilkan HTTP **200**, `answerSource=gemini`, dan validator **PASS**. Berkas `backend/.env` diabaikan Git dan tidak disertakan dalam commit.
- `git check-ignore backend/.env` mengembalikan `backend/.env`; file tersebut tidak masuk commit.

## Bukti live percakapan bebas

Uji terbaru memakai model lokal `gemini-3.5-flash-lite` melalui endpoint `POST /assistant/chat`; tidak ada nilai API key yang dibaca ke laporan.

1. Pertanyaan persis: **“apa saja kejadian yg bisa menaikkan resiko banjir di sibolga”**. Hasil: HTTP **200**, `answerSource=gemini`, validator **PASS**. Gemini menjelaskan pemicu umum—hujan berintensitas tinggi dan lama, pasang/rob, luapan sungai atau drainase, serta sampah dan alih fungsi lahan—dan menyatakan penjelasan itu bukan kondisi/kejadian terverifikasi di Sibolga. Jawaban tidak dipaksa menjadi ringkasan skor.
2. Tindak lanjut **“jelaskan lebih sederhana”**, dengan pertanyaan dan jawaban sebelumnya dikirim dalam `history` serta konteks wilayah Sibolga tetap tersedia. Hasil: HTTP **200**, `answerSource=gemini`, validator **PASS**. Gemini menyederhanakan penjelasan tentang hujan deras berkepanjangan, pasang yang menghambat aliran, dan saluran/sungai yang tidak mampu menampung air; jawaban kembali membedakan pengetahuan umum dari kejadian di Sibolga.

Fakta backend untuk Kota Sibolga yang menyertai pertanyaan pertama: prakiraan **2026-12-24**, indeks banjir **23.08/100 (Rendah)**, hujan prakiraan 1/3/7 hari **9.1/39.4/148.3 mm**, `dataStatus=live`, sumber cuaca **Open-Meteo Forecast API**, pembaruan **24 Desember 2026 pukul 13:35 WIB**. Angka-angka tersebut cocok dengan `riskFacts` API dan tidak dicampurkan ke jawaban pemicu umum. Nilai hujan adalah akumulasi prakiraan, bukan laporan hujan yang sudah terjadi.

`answerSource=gemini` hanya dikembalikan setelah respons lulus `validate_conversation_response`; permintaan kondisi yang menyertakan ringkasan tetap melewati `validate_summary` yang ketat. Tabel/grafik tetap disusun dari fakta terstruktur backend.

## Status provider Gemini

Model bawaan aplikasi `gemini-3.8-flash` **belum menghasilkan jawaban Gemini live** pada uji terdahulu karena provider mengembalikan HTTP 503 `UNAVAILABLE`; endpoint tetap aman dengan jawaban template berbasis fakta. `.env` lokal saat verifikasi akhir memakai `gemini-3.5-flash-lite`, dan kedua pertanyaan wajib berhasil tervalidasi seperti dicatat di atas. Keberhasilan model lokal ini tidak mengubah default aplikasi.

Langkah berikutnya: periksa ketersediaan/kuota `gemini-3.8-flash` di Google AI Studio dan ulangi pertanyaan melalui `POST /assistant/chat`. Jangan memindahkan key ke frontend, laporan, atau repository. Pengujian ini tidak membaca atau mencatat nilai API key.

## Batas yang masih ada

- Keberhasilan generasi `gemini-3.8-flash` masih menunggu provider pulih; `gemini-3.5-flash-lite` tervalidasi sebagai pembanding, bukan default.
- Grafik ditampilkan hanya dari `chartData` backend; data kosong tidak menghasilkan grafik dan seri simulasi diberi label eksplisit.
- Asisten menyajikan data cakupan kabupaten/kota dan bukan pemantauan langsung di tingkat rumah/kecamatan; bukan pengganti peringatan BMKG/BNPB/BPBD.
