# Draf Permintaan Data Sensor Sungai dan Titik Evakuasi

**Tanggal:** 20 Desember 2026
**Status:** draf siap, belum dikirim. Permintaan atas nama tim membutuhkan persetujuan Reski.

## Tujuan

SiagaSumut memerlukan data resmi untuk menampilkan status sungai/IoT dan titik evakuasi. Data simulasi, crowdsourcing, atau lokasi tebakan tidak boleh diberi label resmi.

## Data sensor sungai/IoT minimum

1. ID dan nama stasiun.
2. Nama sungai.
3. Koordinat WGS84 dan kabupaten/kota.
4. Pemilik/pengelola.
5. Satuan pembacaan.
6. Ambang `normal`, `waspada`, `siaga`, dan `awas`.
7. Nilai terakhir, waktu pengukuran, dan status online/offline/stale.
8. Sumber, lisensi, atribusi, dan URL resmi.
9. Format API/CSV/JSON, autentikasi, interval pembaruan, dan batas penggunaan.

## Data titik evakuasi minimum

1. Nama tempat dan alamat.
2. Koordinat WGS84.
3. Kabupaten/kota, kecamatan, dan desa/kelurahan.
4. Kapasitas dan fasilitas bila tersedia.
5. Status aktif/tidak aktif.
6. Sumber resmi dan tanggal verifikasi.
7. Atribusi, lisensi, dan tanggal berlaku.

## Format impor

Validator lokal:

```powershell
python -m pipeline.validate_official_data --kind sensor --input <file.json|file.csv>
python -m pipeline.validate_official_data --kind evacuation --input <file.json|file.csv>
```

Validator menolak:

- field wajib yang hilang;
- koordinat di luar WGS84;
- kode wilayah bukan Sumut;
- threshold tidak berurutan;
- timestamp tidak valid;
- status tidak dikenal;
- ID duplikat.

Tidak ada data resmi yang dimasukkan ke registri sebelum sumber, tanggal, koordinat, status, cakupan, lisensi, dan atribusi diverifikasi.

## Draf permintaan kepada BPBD/BBWS/instansi pengelola

> Kepada Yth. Tim Pengelola Data BPBD/Instansi Pengelola Sungai,
>
> Kami sedang menyiapkan aplikasi mitigasi bencana Sumatera Utara. Untuk menampilkan status sungai/IoT dan titik evakuasi secara aman, kami memerlukan data resmi dengan metadata minimum yang tercantum di atas. Mohon informasikan format API/CSV/JSON atau dokumen resmi, metode autentikasi bila diperlukan, ketentuan penggunaan/atribusi, tanggal pembaruan, serta nama pemilik/pengelola.
>
> Data hanya akan ditampilkan setelah koordinat, status, tanggal verifikasi, cakupan, dan izin penggunaan diperiksa. Kami tidak meminta data rahasia atau kredensial. Mohon juga dijelaskan jika data belum tersedia atau hanya dapat dibagikan melalui jalur resmi tertentu.

Permintaan tidak dikirim sampai Reski menyetujui pihak penerima, isi, dan cara pengiriman.

## Status audit sumber

- BPBD Sumut: portal resmi memuat berita/peringatan, tetapi tidak menyediakan registri sensor atau titik evakuasi terverifikasi.
- BBWS Sumatera II/PDSDA: akses yang diuji ditolak HTTP 403, sehingga nama stasiun, format, dan metadata tidak dapat diverifikasi.
- SIH3: URL yang dicoba mengembalikan 404; ini bukan bukti bahwa stasiun tidak ada.
- InaRISK: aplikasi risiko bukan registri titik evakuasi terverifikasi.

Registri aplikasi tetap kosong. UI menyatakan data belum terhubung dan tidak menampilkan angka contoh.
