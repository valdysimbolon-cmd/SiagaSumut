# Laporan Penyelesaian Fungsi SiagaSumut

Status verifikasi: 24 Desember 2026

Branch: `main`

Laporan ini merangkum perubahan Tugas 1–9 dan pemeriksaan akhir Tugas 10. Status "selesai" pada implementasi berarti bagian kode dan tes lokalnya sudah dikerjakan; pengoperasian yang memerlukan akun, token, migration, atau sumber resmi tetap ditandai menunggu dan tidak diklaim berhasil.

## Ringkasan akhir

- Tugas 1–9 masing-masing memiliki commit tersendiri di `main`; seluruh commit tersebut sudah dipush.
- Suite akhir frontend setelah integrasi chatbot: `npm test` — 54 tes lulus.
- Lint frontend: `npm run lint` — lulus.
- Build frontend: `npm run build` — lulus.
- Suite akhir backend setelah integrasi chatbot: dari `backend`, dengan `PYTHONPATH` ke root repo, `.venv\Scripts\python.exe -m unittest discover -s tests -q` — 132 tes lulus.
- Production preview lokal merespons HTTP 200 pada `/`, `/panduan`, `/metode`, dan `/asisten`. Ini bukan bukti deploy atau rewrite pada Vercel publik.
- Tidak ada rahasia nyata yang ditemukan pada file tracked. Hasil pencarian assignment yang tampak seperti key hanya contoh literal `...` untuk `GROQ_API_KEY` dan `GEMINI_API_KEY` di `backend/README.md`.
- `backend/.env` tetap diabaikan Git. File instruksi pengguna `COPILOT_SIAGASUMUT_FUNGSI.md` dan `COPILOT_CHATBOT_GEMINI_SIAGASUMUT.md` tetap untracked dan tidak dimasukkan commit.
- Implementasi dan bukti chatbot tahap 1–6 dicatat terpisah di [LAPORAN_CHATBOT_GEMINI.md](LAPORAN_CHATBOT_GEMINI.md); hasilnya termasuk dalam hitungan tes akhir di atas.

## Tugas 1 — Refresh otomatis dan kesegaran data

**Commit:** `b75bda8` — `Add scheduled forecast refresh`

- Workflow refresh berkala tersedia dengan interval di bawah 12 jam dan konfigurasi rahasia melalui GitHub Actions secrets.
- API Supabase pernah diverifikasi memberi `/health` sehat, 33 wilayah, serta 66 record risiko harian berstatus `live`. Urutan pipeline menyimpan cache lokal sebelum publikasi; validasi kesegaran menolak timestamp kosong, tidak valid, dan masa depan.
- Tes backend kesegaran, fallback publikasi, dan urutan cache/publish lulus pada validasi tugas; cakupannya termasuk dalam suite akhir backend 93/93.
- **Menunggu manusia:** workflow belum mempunyai dua run terjadwal berurutan yang tercatat. Jalankan workflow dari tab **Actions** dengan secrets Supabase yang benar, lalu pastikan dua run terjadwal berturut-turut sukses dan periksa `/health` serta `/risks` setelah tiap run. Status Live yang pernah diamati tidak membuktikan run terjadwal.

## Tugas 2 — Machine Learning sebagai pembanding

**Commit:** `4cf8603` — `Expose annual ML comparison scores`

- 66 skor eksperimen tahunan ditampilkan sebagai pembanding untuk 33 wilayah × dua bahaya, terpisah dari skor operasional `formula-v1`.
- UI dan dokumentasi menjelaskan label DIBI sebagai record pada ekspor, bukan kepastian kejadian maupun ketiadaan kejadian. Eksperimen tidak dipasarkan sebagai prediksi harian atau prediksi AI.
- Tes API dan frontend untuk ketersediaan serta label pembanding lulus; hasilnya termasuk dalam suite akhir 93 tes backend dan 49 tes frontend.
- **Batasan:** skor merupakan eksperimen tahunan non-operasional. Uji balik November 2026 tidak dapat direkonstruksi tanpa arsip forecast dan label harian historis yang diperlukan.

## Tugas 3 — Penjelasan LLM dan fallback template

**Commit:** `a1f7dd1` — `Document bounded LLM fallback verification`

- Integrasi provider, validator keluaran, cache, batas uji, dan fallback template diuji dengan mock. Dry-run mencakup 33 wilayah/198 risiko, nol panggilan provider, dan template untuk seluruh record.
- Tes mock LLM (11 tes terarah pada perubahan) dan seluruh suite backend akhir lulus. Kesalahan provider, timeout, rate limit, serta keluaran yang ditolak tidak menghentikan pipeline dan menggunakan template.
- **Belum terbukti live:** kredensial Gemini tersedia lokal sesuai konfigurasi tim, tetapi percobaan generasi pada model/alias yang tersedia gagal dengan HTTP 404, HTTP 503, atau timeout. Daftar model yang merespons 200 tidak membuktikan generasi berhasil. Jawaban chatbot memakai data nyata, tetapi mencatat `answerSource=template`. Verifikasi akses generasi/kuota/model dengan pemilik kredensial, lalu ulangi dry-run `.\.venv\Scripts\python.exe -m pipeline.run_forecasts --llm-max-explanations 3` dari `backend` tanpa `--publish`; periksa ringkasan panggilan dan `explanationSource` sebelum refresh penuh.

## Tugas 4 — Kanal notifikasi (catatan historis)

**Commit:** `7f12f0a` — `Mark Telegram as planned notification channel`

- Endpoint dan alur notifikasi diuji dengan mock penyedia, termasuk pengelolaan langganan, penghentian, deduplikasi, dan kegagalan pengiriman.
- Telegram ditandai sebagai kanal yang direncanakan, bukan pengiriman live terverifikasi. WhatsApp Business tidak ditawarkan sebagai kanal aktif di antarmuka.
- Tes backend terkait serta suite akhir 93/93 lulus.
- **Menunggu manusia:** terapkan migration `backend/supabase/migrations/20261221000000_add_notification_subscriptions.sql`; isi token, username bot, webhook secret, URL HTTPS, dan `NOTIFICATIONS_ENABLED=true` hanya pada secret manager backend. Daftarkan webhook `/webhooks/telegram`, uji langganan dan penerimaan pesan dengan akun uji, lalu kirim `/stop` dan pastikan pesan selanjutnya berhenti. Jangan aktifkan layanan sebelum tes end-to-end sukses.

**Pembaruan:** rencana historis di atas telah diganti dengan browser push; Telegram/WhatsApp bukan kanal peringatan yang digunakan. Tahap 1–4 Web Push dipush pada `86ad3aa`, `870ca00`, `465d4af`, dan `a0946fc`. Izin browser uji saat ini ditolak, sehingga notifikasi nyata ketika tab tertutup belum terbukti. Lihat [panduan browser push](PAKET_7_NOTIFIKASI_LIVE.md) dan [status terbaru](../STATUS_CAPAIAN_SIAGASUMUT.md).

## Tugas 5 — Kondisi langsung

**Commit:** `91193aa` — `Label verified BMKG radar source accurately`

- Fitur diberi label radar BMKG dengan tautan sumber resmi; tidak menjanjikan kamera publik Sumatera Utara yang belum diverifikasi. Dokumentasi mencatat keterbatasan sumber dan status kamera.
- Tes UI terkait dan suite akhir lulus.
- **Batasan:** belum ditemukan kamera publik resmi yang dapat diverifikasi dari segi izin, sumber, dan kestabilan. Jika radar gagal dimuat, gunakan tautan resmi; tidak ada klaim bahwa umpan radar pihak ketiga dijamin tersedia.

## Tugas 6 — Sensor dan titik evakuasi

**Commit:** `62fefb4` — `Clarify unavailable official sensor and evacuation data`

- Antarmuka dan dokumentasi menyatakan sensor live serta registri titik evakuasi resmi tidak tersedia untuk diverifikasi; aplikasi tidak mengarang titik atau jarak. Validasi skema mensyaratkan metadata verifikasi resmi sebelum data evakuasi dapat diterima.
- Tes validasi data dan suite akhir backend lulus.
- **Menunggu sumber resmi:** sediakan registri titik evakuasi yang dapat diaudit beserta tanggal data, lisensi, koordinat, dan cakupan wilayah. Setelah sumber disetujui, impor dan uji tampilan titik serta jarak terdekat. Sampai itu tersedia, fitur titik evakuasi bukan data live yang terverifikasi.

## Tugas 7 — Responsivitas

**Commit:** `333c372` — `Fix responsive map controls`

- Pengujian browser dilakukan pada sekitar 360 dan 412 CSS px, tablet, serta desktop untuk peta, zoom/pan, pencarian, filter, bottom sheet, panduan, metode, asisten, laporan, dan pengaturan notifikasi. UI chatbot baru juga diuji di viewport HP 390 px, termasuk tabel, grafik, dan pertanyaan lanjutan dengan response mock.
- Perbaikan memindahkan status peta agar tidak menutupi kontrol, membesarkan target sentuh ponsel menjadi 44 px, dan memastikan tombol tutup panel dapat dijangkau di bawah toolbar. Tidak ditemukan horizontal overflow pada ukuran yang diuji.
- `npm test` 44/44, `npm run lint`, dan `npm run build` lulus pada validasi tugas. Form laporan/langganan diperiksa tanpa membuat laporan atau langganan sungguhan.

## Tugas 8 — Konsistensi status dan encoding

**Commit:** `7f6cb0a` — `Clarify forecast status and fix encoding`

- README, halaman Metode, API, dan UI menyelaraskan arti Live, Fallback, Parsial, Simulasi, Error, Cache lokal/Offline, dan Memuat.
- Pencarian pada source dan dokumentasi tracked tidak menemukan karakter mojibake; smoke browser menampilkan `Live · formula-v1 · Open-Meteo`.
- `npm test` 44/44, `npm run lint`, dan `npm run build` lulus pada validasi tugas. Tes status frontend juga memastikan fallback dan simulasi tidak dinyatakan sebagai risiko live.

## Tugas 9 — Persiapan deployment

**Commit:** `6a37a69` — `Prepare Vercel production deployment`

- Konfigurasi Vercel, `.env.example`, validasi build untuk `VITE_API_BASE_URL`, serta instruksi deployment dan rewrite SPA disiapkan. Production build menolak URL API yang kosong, lokal, bukan HTTPS, atau mempunyai path.
- Tes konfigurasi Vercel 5/5 dan suite frontend saat validasi tugas 49/49 lulus; lint dan build lulus. Production preview lokal memberi HTTP 200 untuk `/`, `/panduan`, `/metode`, dan `/asisten`.
- **Menunggu akses manusia:** tidak tersedia Vercel CLI/token/proyek maupun origin publik backend FastAPI. Deploy publik, refresh route publik, dan verifikasi eksternal belum terjadi. Langkah deploy dan nilai environment yang harus disediakan tercatat di bagian **Deploy ke Vercel** pada README. Setelah backend HTTPS dan CORS siap, pemilik akun perlu mengimpor repo `valdysimbolon-cmd/SiagaSumut` pada branch `main`, mengisi `VITE_API_BASE_URL`, deploy Production, menguji route langsung/refresh dan alur UI, lalu mencatat URL publik di README.

## Tugas 10 — Pemeriksaan akhir

- `npm test`: 54 tes lulus.
- `npm run lint`: lulus.
- `npm run build`: lulus.
- Backend: 132 tes lulus dengan virtualenv proyek; tes dijalankan dari `backend` dengan `PYTHONPATH` menunjuk root repo agar modul `app`/`pipeline` serta paket `backend` sama-sama dapat diimpor.
- Tes UI memastikan status fallback/cache lokal/simulasi dibedakan dari data live; tes tidak memalsukan hasil layanan publik. Production preview lokal mencakup route SPA yang disebut pada Tugas 9.
- Alur peta, pencarian, detail wilayah dan Top 5, halaman panduan/metode/asisten, serta panel/form laporan dan notifikasi telah diperiksa pada validasi browser lokal sebelumnya. Tidak ada laporan atau langganan sungguhan yang dikirim. Alur admin/moderasi laporan yang lama telah dipensiunkan; halaman laporan saat ini tidak memerlukan admin dan menampilkan laporan sebagai belum terverifikasi resmi.
- Audit file tracked menemukan tidak ada file `.env` atau private key yang masuk repo; pola assignment key hanya cocok dengan placeholder `...` pada README backend. `git check-ignore backend/.env` memastikan file lokal tetap diabaikan. Kedua file instruksi pengguna tetap untracked dan dikecualikan.
- Push final Tugas 10 dilakukan setelah tes di atas lulus; deployment publik dan semua langkah yang secara eksplisit menunggu akses manusia tetap belum dapat diklaim.

## Revisi Halaman Laporan Warga — 24 Desember 2026

`/laporan` sekarang berawal dari daftar laporan, dengan form yang dibuka lewat tombol **Kirim laporan** dalam modal/lembar penuh. Form menyediakan lokasi perangkat secara opt-in dan pilihan manual bertingkat kabupaten/kota, kecamatan, serta desa/kelurahan dari batas wilayah repo. Detail pilihan tersimpan dan tampil pada daftar; titik dari pilihan wilayah ditandai perkiraan. Pelaporan tetap terbuka tanpa login/admin, langsung tampil, dan API publik membatasi laporan pada tujuh hari. Foto opsional tetap dibersihkan dari EXIF/lokasi.

Tahap 1–4 dipush berurutan: `36837dd`, `008c97c`, `28a949e`, `402f6e1`. Migration detail lokasi `20261224000000_add_citizen_report_area_details.sql` perlu diterapkan setelah dua migration laporan sebelumnya dan sebelum backend hasil revisi digunakan pada Supabase. Penerapan database live belum diverifikasi dari workspace ini.

## Filter peta: laporan warga dan kamera publik — diperbarui 25 Desember 2026

Peta menyediakan filter terpisah **Indeks Bahaya**, **Laporan Warga**, dan **Kamera**. Laporan yang berhasil terkirim langsung menjadi pin publik selama tujuh hari; koordinat publik dibulatkan dua desimal (perkiraan sekitar 1 km), popup tetap menyebut laporan belum terverifikasi resmi, dan skor risiko tidak berubah. Tidak ada admin atau antrean persetujuan.

Registry produksi berisi tiga titik kamera Kota Medan:

| Kamera | Koordinat | Dasar koordinat dan verifikasi |
|---|---|---|
| [Sungai Deli Suprapto](https://atcsindonesia.com/cctv/medan/sungai-deli-suprapto-pdk2v7) | `3.58044, 98.68064` | Perkiraan dari kandidat ATCS terdahulu dan pencocokan nama Sungai Deli/Jalan Suprapto pada peta; bukan posisi presisi perangkat. Pengguna mengonfirmasi tayangan bergerak di Chrome biasa pada malam 24 Desember 2026. |
| [Jembatan Suprapto](https://atcsindonesia.com/cctv/medan/jembatan-suprapto-1phyb78) | `3.58044, 98.68064` | Perkiraan area Jembatan Suprapto/Sungai Deli, bukan posisi presisi perangkat. Status Live pada halaman sumber tidak diklaim sebagai konfirmasi gerak manual. |
| [Imam Bonjol - Suprapto / Simpang Air Mancur Imanuel](https://medanhub.medan.go.id/cctv/imam-bonjol-suprapto-12711314) | `3.57787, 98.67712` | Koordinat resmi dari metadata MedanHub. Tayangan belum dikonfirmasi bergerak manual. |

Kegagalan player browser otomasi pada pemeriksaan sebelumnya tidak dipakai untuk menolak bukti Chrome pengguna atau mengosongkan registry. Popup berisi nama, penjelasan lokasi, wilayah, sumber, catatan koordinat/verifikasi, dan tombol **Lihat Siaran Langsung**. Implementasi tautan menetapkan `target="_blank"` dan `rel="noopener noreferrer"`; pembukaan tab baru belum diverifikasi dengan klik browser. Video tetap dibuka di halaman sumber, bukan di-embed.

**Bukti screenshot yang tersedia:**

- [Peta desktop](./evidence/kamera-desktop.png) menampilkan peta Medan, cluster tiga kamera, dan legenda kamera; baris filter terpotong dari tangkapan.
- [Popup desktop](./evidence/kamera-popup-desktop.png) menampilkan detail Sungai Deli Suprapto dan tautan siaran.
- Screenshot HP yang dicoba hanya menangkap footer, bukan peta, sehingga tidak dipakai sebagai bukti dan harus diambil ulang pada viewport HP dengan filter Kamera aktif.

**Validasi akhir lokal:** `npm test` lulus 81/81; `npm run lint` lulus; `npm run build` lulus. Node yang tersedia `v20.19.6`, di bawah engine repo `>=22.12.0`, jadi validasi perlu diulang pada Node yang didukung. Tidak ada deploy yang dilakukan.

**Commit implementasi kamera:** `93a4646784ba7a46de95b82ef242012e394e6159` (berhasil dipush ke `main`).

**Langkah berikutnya:** ambil screenshot peta HP yang valid, verifikasi klik tautan membuka tab baru tanpa menilai keberhasilan pemutaran lewat otomasi, dan ulangi tes/lint/build pada Node `>=22.12.0`. Tidak ada deploy yang dilakukan.
