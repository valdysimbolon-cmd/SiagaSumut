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

Machine Learning dan LLM tetap belum dilatih/diintegrasikan. Skor yang aktif saat ini adalah rumus formula berbobot.
