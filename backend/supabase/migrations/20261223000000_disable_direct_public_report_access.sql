drop policy if exists "public_read_verified_reports" on public.citizen_reports;
drop policy if exists "public_read_recent_reports" on public.citizen_reports;

revoke select on public.citizen_reports from anon, authenticated;

create index if not exists citizen_reports_created_at_idx
  on public.citizen_reports (created_at desc);
