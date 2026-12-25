# Notifikasi browser SiagaSumut

## Keputusan dan status

Kanal peringatan otomatis SiagaSumut adalah **Web Push di browser**. Telegram dan WhatsApp bukan kanal yang digunakan. Pengguna mengaktifkan peringatan satu kali dari website dan memilih satu atau lebih kabupaten/kota; service worker menerima push meskipun tab website tertutup.

Backend subscription, penyimpanan, dispatch level naik, dan endpoint uji lokal telah diimplementasikan dan diuji dengan layanan push palsu. Backend lokal sehat dan VAPID aktif. **Uji nyata saat tab tertutup belum terbukti** karena izin notifikasi browser uji berstatus ditolak. Deployment publik juga belum dilakukan; Tahap 7 menunggu HTTPS Vercel dan backend publik.

## Persyaratan browser

- Website dan API memakai HTTPS untuk pemakaian publik. `localhost`/`127.0.0.1` diizinkan sebagai secure context untuk pengujian lokal.
- Browser harus mendukung Notification API, Push API, dan service worker, serta pengguna harus mengizinkan notifikasi untuk origin website.
- Di iPhone/iPad, tambahkan website ke Layar Utama lalu buka dari ikon tersebut. Web Push untuk web app terpasang tersedia pada iOS/iPadOS 16.4 atau lebih baru.
- Klik notifikasi membuka `/?region=<kode>&hazard=<bahaya>` pada origin website yang sama.

## Environment backend

Isi rahasia hanya pada `backend/.env` lokal yang diabaikan Git atau secret manager backend. Jangan mengirimkan nilainya melalui chat atau menaruh rahasia di frontend:

```text
PUSH_NOTIFICATIONS_ENABLED
PUSH_SUBSCRIPTION_STORE
VAPID_PUBLIC_KEY
VAPID_PRIVATE_KEY
VAPID_SUBJECT
PUSH_TEST_SECRET
NOTIFICATION_APP_URL
NOTIFICATION_MIN_INTERVAL_SECONDS
SUPABASE_URL
SUPABASE_ANON_KEY
SUPABASE_SERVICE_ROLE_KEY
CORS_ORIGINS
```

VAPID public/private key dan subject harus diisi berpasangan; private key hanya berada di backend. Untuk lokal, store `memory` hanya diizinkan bila CORS origins seluruhnya localhost dan datanya hilang saat proses backend berhenti. Produksi harus memakai Supabase dan service-role key backend-only. `PUSH_TEST_SECRET` hanya untuk localhost, minimal 32 karakter, dan tidak boleh diisi pada server publik. Pertahankan `PUSH_NOTIFICATIONS_ENABLED=false` sampai konfigurasi dan migration siap.

## Migration penyimpanan

Terapkan `backend/supabase/migrations/20261225000000_add_browser_push_subscriptions.sql` pada proyek Supabase sebelum mengaktifkan store Supabase. Migration membuat tabel:

- `push_subscriptions` — endpoint push, hash endpoint unik, dan kunci subscription;
- `push_subscription_regions` — wilayah terpilih serta level terakhir per bahaya;
- `push_notification_deliveries` — deduplikasi dan status pengiriman.

Ketiga tabel mengaktifkan RLS, tidak memberi akses kepada `anon`/`authenticated`, dan hanya memberi akses backend `service_role`. Verifikasi setelah migration:

```sql
select
  c.relname,
  c.relrowsecurity
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public'
  and c.relname in (
    'push_subscriptions',
    'push_subscription_regions',
    'push_notification_deliveries'
  )
order by c.relname;

select
  tablename,
  policyname,
  roles,
  cmd
from pg_policies
where schemaname = 'public'
  and tablename in (
    'push_subscriptions',
    'push_subscription_regions',
    'push_notification_deliveries'
  )
order by tablename, policyname;
```

Pastikan ketiga tabel ditemukan dan `relrowsecurity` bernilai `true`. Jangan membuat policy publik untuk tabel subscription/delivery.

## Endpoint dan dispatch

- `GET /notifications/vapid-public-key` — mengembalikan VAPID public key bila push aktif.
- `POST /notifications/push-subscriptions` — menyimpan subscription dan kode wilayah. Endpoint yang sama memperbarui daftar wilayah tanpa membuat duplikat.
- `DELETE /notifications/push-subscriptions` — menghapus subscription saat pengguna mematikan peringatan.
- `POST /notifications/push-test` — uji subscription tersimpan yang memantau wilayah pada payload `{"regionCode":"1205"}` (payload subscription lengkap lama juga didukung), respons hanya jumlah `sent`/`failed`; hanya loopback, butuh bearer `PUSH_TEST_SECRET`, dan tidak tersedia bila secret kosong. Jangan mengekspos secret uji ke frontend atau mengaktifkannya pada layanan publik.

Setelah forecast tersimpan melalui `python -m pipeline.run_forecasts --publish`, backend mengelompokkan forecast per wilayah/bahaya dan membandingkannya dengan level terakhir subscription. Hanya kenaikan yang mengirim push; level awal menjadi baseline dan level tetap/turun tidak mengirim. Isi notifikasi mencakup nama wilayah, bahaya, level dan skor, ringkasan hujan, tanggal prakiraan, arahan memantau BMKG/BPBD, dan tautan ke wilayah terkait. HTTP 404/410 dari push service membersihkan subscription kedaluwarsa. Kegagalan satu penerima dicatat tanpa endpoint/kunci dan tidak menghentikan forecast atau penerima lain.

## Bukti dan langkah berikutnya

- Tes backend mencakup validasi endpoint, deduplikasi/update pilihan wilayah, penghapusan, baseline, kenaikan/level tetap/penurunan, cleanup HTTP 410, kegagalan terisolasi, dan batas keamanan endpoint uji loopback.
- Di sesi ini backend lokal mengembalikan HTTP 200 untuk `/health` dan `/notifications/vapid-public-key`; izin browser uji ditolak sehingga subscription nyata tidak dibuat.
- Jangan menyatakan notifikasi muncul saat tab tertutup atau klik notifikasi sudah tervalidasi sampai dibuktikan pada browser/perangkat nyata.
- Tahap 7 tetap menunggu deploy HTTPS ke Vercel dan backend publik. Setelah deploy, terapkan migration, set `VITE_API_BASE_URL`, `CORS_ORIGINS`, konfigurasi VAPID dan Supabase pada host yang benar, kemudian ulangi uji end-to-end.
