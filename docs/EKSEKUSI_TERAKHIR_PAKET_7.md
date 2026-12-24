# Eksekusi Terakhir Paket 7 SiagaSumut

**Tanggal keputusan:** 20 Desember 2026
**Status:** eksekusi pengembangan terakhir sebelum tahap pengecekan dan pengembangan lanjutan.
**Batas kerja:** jangan masuk Paket Kerja 8, jangan push, dan jangan deploy sebelum Reski memerintahkan.

> Arsip instruksi per 20 Desember 2026; larangan push di dokumen ini telah digantikan oleh permintaan pengguna yang lebih baru. Spesifikasi notifikasi Telegram/WhatsApp juga telah diganti dengan browser push. Lihat [panduan notifikasi browser](PAKET_7_NOTIFIKASI_LIVE.md) dan [status terbaru](../STATUS_CAPAIAN_SIAGASUMUT.md).

Dokumen ini adalah instruksi kerja untuk agent Copilot. Kerjakan lima poin berikut secara berurutan, buat commit lokal terpisah untuk setiap poin yang menghasilkan perubahan kode/dokumentasi, dan laporkan hasilnya dengan bukti pengujian.

Keputusan jadwal terbaru:

- 20–26 Desember 2026: perbaikan dan pengembangan Paket 7.
- 27 Desember 2026: Paket Kerja 8 dikerjakan dan ditargetkan hampir selesai.
- 28 Desember 2026: pengumpulan dan penyimpanan bukti submit.
- Setelah eksekusi ini selesai, Copilot membuat laporan lengkap. Reski kemudian push ke GitHub agar Muse dapat memeriksa seluruh hasil. Tahap berikutnya adalah pengecekan dan pengembangan lanjutan berdasarkan hasil pemeriksaan.

---

## 1. Selesaikan skor lokal Paket 7.5

### Kondisi awal

- Subset batas BIG Sumatera Utara sudah dipakai dengan atribusi.
- Peta dapat dibuka sampai kecamatan dan desa/kelurahan.
- Data dimuat hanya untuk kabupaten/kota terpilih.
- Warna tingkat bawah saat ini hanya membedakan batas/seleksi dan belum menyatakan risiko.
- Skor kecamatan/desa, faktor lokal, titik cuaca, dan pemetaan DIBI pada granularitas lokal belum tersedia.

### Pekerjaan

1. Hitung statistik DEM dan kerentanan banjir/longsor untuk kecamatan dan desa/kelurahan.
   - Banjir: elevasi rendah, dataran landai, dan faktor lokal lain yang benar-benar tersedia.
   - Longsor: elevasi, kemiringan lereng, dan proporsi area curam.
   - Dokumentasikan sumber DEM, resolusi, metode agregasi, normalisasi, dan keterbatasannya.
2. Tentukan titik representatif setiap kecamatan dan desa/kelurahan.
   - Titik harus berada di dalam geometri wilayah bila memungkinkan.
   - Simpan kode wilayah, nama, kabupaten/kota induk, kecamatan induk, dan koordinat representatif.
3. Ambil prakiraan hujan Open-Meteo untuk titik representatif.
   - Gunakan batch dan cache.
   - Jangan meminta cuaca seluruh 6.108 desa/kelurahan secara boros setiap halaman dibuka.
   - Muat dan hitung wilayah lokal secara bertahap sesuai kabupaten/kota/kecamatan yang dibuka pengguna.
4. Hitung skor banjir dan longsor untuk Hari Ini, Besok, dan Lusa.
   - Gunakan formula yang konsisten dengan skor kabupaten/kota atau jelaskan secara eksplisit bila formula lokal berbeda.
   - Simpan versi formula dan waktu pembaruan.
   - Skor adalah indeks estimasi risiko, bukan probabilitas pasti dan bukan peringatan resmi.
5. Tampilkan hasil lokal di peta dan panel detail:
   - warna risiko;
   - skor dan level;
   - hujan hari target serta akumulasi yang dipakai formula;
   - faktor utama;
   - waktu pembaruan;
   - resolusi data;
   - tingkat kepercayaan data;
   - sumber data dan atribusi BIG/Open-Meteo/DEM.
6. Tambahkan pencarian kecamatan dan desa/kelurahan.
   - Pencarian harus menunjukkan kabupaten/kota dan kecamatan induk agar nama yang sama tidak membingungkan.
   - Klik hasil pencarian membuka wilayah lokal yang benar.
7. Riwayat DIBI hanya ditampilkan pada tingkat yang benar-benar didukung data.
   - Jangan mengarang pemetaan kejadian ke desa.
   - Bila hanya tersedia tingkat kabupaten/kota, tampilkan sebagai riwayat kabupaten/kota dan jelaskan batasnya.
8. Uji performa dan pengalaman pengguna:
   - kabupaten/kota dengan jumlah desa/kelurahan terbanyak;
   - desktop dan viewport ponsel sekitar 390 px;
   - keadaan loading, kosong, API gagal, data fallback, dan coba lagi;
   - tidak ada horizontal overflow;
   - peta kabupaten/kota dan panel detail lama tidak rusak.

### Selesai bila

- Kecamatan dan desa/kelurahan memiliki skor banjir/longsor yang dapat dijelaskan.
- Warna tingkat bawah benar-benar menyatakan estimasi risiko lokal.
- Pengguna dapat mencari dan membuka wilayah lokal.
- Metode, sumber, resolusi, kepercayaan, dan keterbatasan ditampilkan secara jujur.
- Seluruh tes, lint, dan build lulus.
- Checklist 7.5 diperbarui dan perubahan masuk commit lokal.

---

## 2. Aktifkan Telegram Paket 7.4 lebih dulu

### Kondisi awal

- Backend, UI, deduplikasi, anti-spam, unsubscribe, dan tes mock notifikasi sudah tersedia.
- Pengiriman live belum terbukti.
- Migration notifikasi tersedia di:
  `backend/supabase/migrations/20261221000000_add_notification_subscriptions.sql`
- WhatsApp membutuhkan akun/provider resmi, nomor pengirim, token, phone number ID, webhook, dan template yang disetujui.

### Pekerjaan Copilot

1. Pastikan migration notifikasi siap dijalankan Reski melalui Supabase SQL Editor.
2. Berikan query verifikasi tabel, RLS, dan policy setelah migration.
3. Dokumentasikan environment variable Telegram yang wajib diisi tanpa meminta nilai rahasia melalui chat:
   - `NOTIFICATIONS_ENABLED`
   - `NOTIFICATION_APP_URL`
   - `NOTIFICATION_MIN_INTERVAL_SECONDS`
   - `TELEGRAM_BOT_TOKEN`
   - `TELEGRAM_BOT_USERNAME`
   - `TELEGRAM_WEBHOOK_SECRET`
4. Siapkan langkah pendaftaran webhook Telegram:
   - callback `https://<host-backend>/webhooks/telegram`;
   - secret token webhook;
   - username bot yang sesuai.
5. Setelah Reski membuat bot, mengisi `backend/.env`, dan menjalankan migration, uji alur lengkap:
   - pengguna memilih wilayah favorit;
   - pengguna memilih bahaya dan ambang;
   - pengguna memberi persetujuan;
   - pengguna memulai percakapan dengan bot;
   - risiko naik mencapai ambang;
   - bot mengirim tepat satu pesan;
   - pesan memuat wilayah, bahaya, skor, level, tanggal, faktor, tindakan, waktu pembaruan, dan tautan website;
   - pengiriman tidak berulang untuk event yang sama;
   - pengguna dapat berhenti melalui UI dan `/stop`;
   - provider gagal tidak menghasilkan status sukses palsu.
6. WhatsApp tetap disiapkan, tetapi aktivasi live menunggu akun/provider resmi, nomor pengirim, token, phone number ID, webhook, app secret, verify token, dan template yang disetujui.
7. Jangan menaruh token/secret di chat, Git, frontend, atau variabel `VITE_`.

### Selesai bila

- Migration notifikasi terverifikasi di Supabase.
- Satu pesan Telegram nyata berhasil dikirim melalui alur persetujuan pengguna.
- Deduplikasi, anti-spam, berhenti berlangganan, dan kegagalan provider teruji.
- Status WhatsApp dinyatakan apa adanya bila akses resminya belum tersedia.
- Seluruh tes, lint, dan build lulus.
- Checklist 7.4 diperbarui dan perubahan masuk commit lokal.

---

## 3. Uji provider LLM sungguhan

### Kondisi awal

- Kode Groq/Gemini, prompt aman, validator, cache persisten, rate limit, dan template fallback sudah tersedia.
- Provider belum diuji dengan API key sungguhan.
- Tanpa provider aktif, penjelasan memakai template.
- LLM tidak menghitung skor; skor tetap dihitung formula dari hujan, DEM, dan riwayat DIBI.

### Pekerjaan

1. Reski/tim membuat API key Groq atau Gemini dan memasukkannya hanya ke `backend/.env`.
2. Pilih satu provider utama untuk pengujian.
3. Uji hanya tiga penjelasan terlebih dahulu:

   ```powershell
   python -m pipeline.run_forecasts --llm-max-explanations 3
   ```

4. Periksa hasil:
   - bahasa Indonesia mudah dipahami warga;
   - wilayah, tanggal, bahaya, skor, dan level benar;
   - angka tidak dikarang;
   - saran sesuai tindakan terstruktur dan panduan mitigasi;
   - tidak menyatakan kepastian bencana;
   - tidak memberi instruksi evakuasi spesifik yang tidak berasal dari panduan resmi.
5. Catat:
   - provider dan model;
   - jumlah panggilan;
   - cache hit;
   - fallback;
   - penolakan validator;
   - durasi panggilan;
   - durasi refresh;
   - contoh penjelasan yang lulus dan ditolak.
6. Jika tiga penjelasan pertama baik, jalankan refresh yang lebih besar secara terkendali.
7. Pastikan cache mencegah panggilan ulang untuk fakta/provider/model yang sama.
8. Pastikan kegagalan provider, timeout, dan HTTP 429 menghasilkan template fallback.
9. Perbarui dokumentasi status provider tanpa mencatat API key.

### Selesai bila

- Penjelasan LLM sungguhan terbukti lulus validator.
- Kualitas bahasa dan ketepatan fakta diperiksa manusia.
- Cache, rate limit, fallback, dan pencatatan metrik bekerja.
- Provider utama dipilih atau alasan belum memilih dicatat.
- Seluruh tes, lint, dan build lulus.
- Checklist Paket 5/7 terkait diperbarui dan perubahan masuk commit lokal.

---

## 4. Minta dan siapkan data resmi sensor serta titik evakuasi

### Kondisi awal

Audit sumber menunjukkan:

- Portal resmi yang diperiksa belum menyediakan feed tinggi muka air dengan stasiun, API/CSV, satuan, ambang, koordinat, dan waktu pembaruan yang dapat diaudit.
- Registri titik evakuasi resmi dengan koordinat, status aktif, kapasitas, dan tanggal verifikasi belum ditemukan.
- Data simulasi, crowdsourcing, atau lokasi tebakan tidak boleh dilabeli resmi.

### Pekerjaan

1. Siapkan registri dan integrasi sensor sungai/IoT:
   - nama dan ID stasiun;
   - nama sungai;
   - koordinat dan wilayah;
   - pemilik/pengelola;
   - satuan;
   - ambang normal/waspada/siaga/awas;
   - nilai terakhir dan tren;
   - waktu pengukuran;
   - status online/offline;
   - sumber, lisensi, dan atribusi.
2. Siapkan registri titik evakuasi:
   - nama tempat;
   - alamat dan koordinat;
   - kabupaten/kota, kecamatan, desa/kelurahan;
   - kapasitas dan fasilitas bila tersedia;
   - status aktif;
   - sumber resmi;
   - tanggal verifikasi;
   - jarak dari wilayah/lokasi pengguna.
3. Siapkan format impor data resmi, misalnya CSV/JSON dengan validasi skema.
4. Siapkan UI keadaan:
   - data tersedia;
   - data belum tersedia;
   - data lama/stale;
   - sensor offline;
   - wilayah tanpa titik evakuasi terverifikasi;
   - sumber gagal dimuat.
5. Buat draf permintaan data resmi untuk BPBD Sumatera Utara, BPBD kabupaten/kota, BBWS, atau instansi pengelola sungai.
   - Sebutkan kebutuhan data minimum di atas.
   - Minta format API/CSV/dokumen resmi, izin penggunaan, atribusi, dan tanggal pembaruan.
   - Jangan mengirim permintaan atas nama tim tanpa persetujuan Reski.
6. Bila data resmi diterima:
   - validasi sumber, tanggal, koordinat, status, dan cakupan;
   - impor hanya data yang terverifikasi;
   - uji tampilan, jarak, tren, status, dan fallback;
   - dokumentasikan sumber dan keterbatasannya.
7. Bila data belum diterima:
   - tampilkan status belum terhubung secara jujur;
   - jangan menampilkan angka sensor atau titik evakuasi contoh sebagai data nyata;
   - catat instansi yang diminta, tanggal permintaan, dan jawaban yang diterima.

### Selesai bila

- Registri, impor, validasi, UI, dan pengujian siap menerima data resmi.
- Data yang tampil hanya berasal dari sumber resmi terverifikasi.
- Bila sumber belum tersedia, hambatan dan upaya permintaan data terdokumentasi.
- Seluruh tes, lint, dan build lulus.
- Checklist 7.7 dan 7.8 diperbarui dan perubahan masuk commit lokal.

---

## 5. Perbarui jadwal Paket 8 dan siapkan laporan akhir eksekusi

### Kondisi awal

- `LANJUTAN_DARI_CAPAIAN.md` masih menempatkan Paket Kerja 8 mulai 26 Desember 2026.
- Keputusan terbaru Reski: Paket 8 dikerjakan pada 27–28 Desember 2026.
- Sekarang fokusnya perbaikan dan pengembangan.
- Setelah eksekusi ini selesai, tahap berikutnya adalah pengecekan dan pengembangan lanjutan.

### Pekerjaan

1. Perbarui jadwal dalam `LANJUTAN_DARI_CAPAIAN.md`:
   - 20–26 Desember 2026: perbaikan dan pengembangan Paket 7.
   - 27 Desember 2026: Paket Kerja 8 dikerjakan dan ditargetkan hampir selesai.
   - 28 Desember 2026: pengumpulan dan penyimpanan bukti submit.
2. Tegaskan Paket 8 belum dimulai selama eksekusi ini.
3. Jangan deploy dan jangan push sebelum Reski memerintahkan.
4. Setelah lima poin selesai atau hambatan eksternalnya terbukti dan terdokumentasi, buat laporan akhir eksekusi yang memuat:
   - status setiap subpaket 7.1–7.10;
   - commit lokal setiap perubahan;
   - file utama yang berubah;
   - perilaku baru;
   - sumber data dan lisensi/atribusi;
   - hasil seluruh tes, lint, dan build;
   - hasil uji browser HP/desktop;
   - hasil uji Supabase/provider live;
   - hambatan eksternal yang masih tersisa;
   - risiko demo dan tanya jawab;
   - daftar pekerjaan Paket 8 untuk 27–28 Desember.
5. Pastikan worktree bersih setelah laporan dan commit terakhir.
6. Berhenti setelah laporan selesai dan tunggu instruksi Reski untuk push ke GitHub.

### Selesai bila

- Jadwal Paket 8 sesuai keputusan 27–28 Desember 2026.
- Laporan akhir eksekusi lengkap dan dapat diaudit.
- Worktree bersih.
- Tidak ada push atau deploy yang dilakukan tanpa perintah Reski.
- Proyek siap masuk tahap pengecekan oleh Muse setelah Reski push ke GitHub, lalu pengembangan lanjutan berdasarkan hasil pengecekan.

---

## Aturan umum eksekusi

- Kerjakan satu poin sampai terverifikasi sebelum berpindah ke poin berikutnya, kecuali menunggu akses/data eksternal.
- Buat commit lokal terpisah untuk setiap poin yang menghasilkan perubahan.
- Jangan mengarang kamera, sensor, titik evakuasi, label ML, lisensi, persetujuan WhatsApp, atau status live.
- Jangan menaruh API key, token, secret, kata sandi, atau isi `.env` di chat, Git, frontend, dan dokumentasi.
- Setiap fitur diuji di HP dan desktop serta tidak boleh merusak peta, skor, panel detail, panduan, metode, halaman laporan warga, dan notifikasi.
- Laporkan file berubah, perilaku baru, sumber data, tes, hasil tes, commit, dan hambatan yang belum terpenuhi.
- Jangan masuk Paket Kerja 8, jangan push, dan jangan deploy selama eksekusi ini.
