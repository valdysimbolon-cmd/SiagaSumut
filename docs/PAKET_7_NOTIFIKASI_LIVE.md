# Persiapan Notifikasi Telegram dan WhatsApp Paket 7.4

**Tanggal pemeriksaan:** 20 Desember 2026
**Cakupan:** migration Supabase, query verifikasi, variabel environment, webhook, dan status live.
**Rahasia:** tidak ada nilai API key/token/secret yang dibaca, dicatat, atau ditampilkan.

## Status live saat ini

Pemeriksaan SQL Editor pada project Supabase terkonfigurasi menemukan:

```text
subscriptions_table = NULL
deliveries_table = NULL
```

Jadi migration `20261221000000_add_notification_subscriptions.sql` belum diterapkan pada project live yang diperiksa. Aktivasi Telegram/WhatsApp belum dapat diuji sampai migration dijalankan dan kredensial resmi tersedia.

## Migration dan query verifikasi

Migration:

```text
backend/supabase/migrations/20261221000000_add_notification_subscriptions.sql
```

Setelah Reski menjalankan migration melalui Supabase SQL Editor, jalankan query berikut:

```sql
select
  to_regclass('public.notification_subscriptions') as subscriptions_table,
  to_regclass('public.notification_deliveries') as deliveries_table;

select
  c.relname,
  c.relrowsecurity,
  c.relforcerowsecurity
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public'
  and c.relname in (
    'notification_subscriptions',
    'notification_deliveries'
  )
order by c.relname;

select
  tablename,
  policyname,
  roles,
  cmd,
  qual,
  with_check
from pg_policies
where schemaname = 'public'
  and tablename in (
    'notification_subscriptions',
    'notification_deliveries'
  )
order by tablename, policyname;

select
  has_table_privilege('anon', 'public.notification_subscriptions', 'SELECT') as anon_subscriptions_select,
  has_table_privilege('authenticated', 'public.notification_subscriptions', 'SELECT') as authenticated_subscriptions_select,
  has_table_privilege('service_role', 'public.notification_subscriptions', 'ALL') as service_subscriptions_all,
  has_table_privilege('service_role', 'public.notification_deliveries', 'ALL') as service_deliveries_all;
```

Hasil yang diharapkan:

- Kedua tabel muncul.
- `relrowsecurity = true`.
- Tidak ada policy publik `anon/authenticated` untuk tabel notifikasi.
- `service_role` memiliki hak tabel yang dibutuhkan.
- Tabel tidak boleh dapat dibaca atau ditulis oleh frontend/anon.

## Environment Telegram

Isi hanya di `backend/.env` atau secret manager server; jangan masukkan ke frontend atau chat:

```dotenv
NOTIFICATIONS_ENABLED=false
NOTIFICATION_APP_URL=https://alamat-frontend-resmi.example
NOTIFICATION_MIN_INTERVAL_SECONDS=1
TELEGRAM_BOT_TOKEN=
TELEGRAM_BOT_USERNAME=
TELEGRAM_WEBHOOK_SECRET=
```

Jangan mengirim nilai rahasia melalui chat. `NOTIFICATIONS_ENABLED=true` hanya setelah migration, bot, webhook, dan HTTPS siap.

## Langkah webhook Telegram

1. Buat bot resmi melalui BotFather dan catat username bot.
2. Simpan bot token dan secret webhook hanya di backend.
3. Daftarkan callback:

   ```text
   https://<host-backend>/webhooks/telegram
   ```

4. Gunakan secret token webhook yang sama dengan `TELEGRAM_WEBHOOK_SECRET`.
5. Pastikan backend menerima update Bot API dan memverifikasi secret sebelum memproses `/start` atau `/stop`.
6. Uji dengan akun Telegram uji:
   - pengguna memilih wilayah/bahaya/ambang dan memberi persetujuan;
   - pengguna membuka bot dan mengirim `/start <kode>`;
   - risiko naik mencapai ambang;
   - tepat satu pesan dikirim;
   - pesan memuat wilayah, bahaya, skor, level, tanggal, faktor, tindakan, waktu pembaruan, dan tautan;
   - event sama tidak mengirim ulang;
   - `/stop` dan UI menghentikan langganan;
   - provider gagal tidak menghasilkan status sukses palsu.

## WhatsApp

WhatsApp tetap menunggu akun/provider resmi, nomor pengirim, token, phone number ID, webhook, app secret, verify token, dan template disetujui. Environment yang dipersiapkan adalah:

```text
WHATSAPP_ACCESS_TOKEN
WHATSAPP_PHONE_NUMBER_ID
WHATSAPP_BUSINESS_PHONE
WHATSAPP_APP_SECRET
WHATSAPP_VERIFY_TOKEN
WHATSAPP_TEMPLATE_NAME
WHATSAPP_TEMPLATE_LANGUAGE
WHATSAPP_API_VERSION
```

Jangan mengaktifkan WhatsApp sebelum akun, nomor, template, dan callback resmi tersedia. Tidak ada nilai rahasia yang perlu dikirim melalui chat.

## Keputusan

- Migration siap dan ditautkan, tetapi belum diterapkan pada project live yang diperiksa.
- Uji Telegram nyata ditunda sampai Reski menerapkan migration dan mengisi environment bot.
- WhatsApp ditunda sampai akun/provider resmi tersedia.
- Tes mock, anti-spam, deduplikasi, status delivery, dan fallback provider tetap tersedia.
