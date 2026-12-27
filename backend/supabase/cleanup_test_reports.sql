-- Pembersihan data uji Laporan Warga SiagaSumut (BUKAN migration).
--
-- Cara pakai di Supabase SQL Editor, satu tahap dalam satu waktu:
--   Tahap 1: jalankan SELECT kandidat di bawah, periksa hasilnya.
--   Tahap 2: bila daftarnya benar semua data uji, jalankan DELETE-nya.
--   Tahap 3: foto uji di bucket citizen-report-photos hapus manual lewat
--            Storage, memakai daftar photo_path dari hasil Tahap 1/2.
--
-- Kriteria kandidat sengaja sempit, hanya pola yang jelas data uji tim:
--   * keterangan satu huruf berulang, mis. "Keterangan: aaaaaaaaaaaa"
--   * keterangan berisi tempelan kode program / teks uji yang dikenal
-- Laporan warga sungguhan tidak memenuhi pola ini. Laporan uji lain yang
-- keterangannya tampak wajar (mis. foto orang dengan keterangan biasa)
-- tidak tertangkap kriteria ini: periksa daftar lengkap di Tahap 1b lalu
-- hapus per id memakai Tahap 2b.

-- Tahap 1: daftar kandidat hapus (periksa dulu, belum menghapus apa pun).
select id, region_code, hazard_type, created_at, photo_path, description
from public.citizen_reports
where description ~* 'keterangan:\s*([a-z])\1{7,}\s*$'
   or description ~ '^\s*([a-zA-Z])\1{9,}\s*$'
   or description ilike '%printf(%'
   or description ilike '%int main(%'
   or description ilike '%I''m Happy%'
order by created_at;

-- Tahap 1b (opsional): semua laporan 30 hari terakhir untuk diperiksa mata,
-- mencari data uji lain yang keterangannya tampak wajar.
-- select id, region_code, hazard_type, created_at, photo_path, description
-- from public.citizen_reports
-- where created_at >= now() - interval '30 days'
-- order by created_at;

-- Tahap 2: hapus kandidat Tahap 1. Jalankan hanya sesudah daftarnya
-- diperiksa dan benar semua data uji. Hasilnya menampilkan baris terhapus
-- beserta photo_path untuk pembersihan Storage di Tahap 3.
-- delete from public.citizen_reports
-- where description ~* 'keterangan:\s*([a-z])\1{7,}\s*$'
--    or description ~ '^\s*([a-zA-Z])\1{9,}\s*$'
--    or description ilike '%printf(%'
--    or description ilike '%int main(%'
--    or description ilike '%I''m Happy%'
-- returning id, photo_path, description;

-- Tahap 2b (opsional): hapus laporan uji tertentu hasil pemeriksaan
-- Tahap 1b, isi id-nya satu per satu.
-- delete from public.citizen_reports
-- where id in (
--   '00000000-0000-0000-0000-000000000000'
-- )
-- returning id, photo_path, description;
