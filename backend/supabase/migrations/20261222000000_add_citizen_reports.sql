create table if not exists public.citizen_reports (
  id uuid primary key,
  region_code text not null references public.regions(code) on delete restrict,
  hazard_type text not null check (hazard_type in ('flood', 'landslide')),
  occurred_at timestamptz not null,
  description text not null check (char_length(description) between 10 and 1000),
  latitude double precision not null check (latitude between -90 and 90),
  longitude double precision not null check (longitude between -180 and 180),
  photo_path text,
  dedupe_key text not null unique,
  status text not null default 'pending'
    check (status in ('pending', 'approved', 'rejected', 'needs_revision')),
  moderation_reason text check (moderation_reason is null or char_length(moderation_reason) <= 500),
  moderated_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists citizen_reports_status_created_idx
  on public.citizen_reports (status, created_at);
create index if not exists citizen_reports_region_occurred_idx
  on public.citizen_reports (region_code, occurred_at desc);

alter table public.citizen_reports enable row level security;

drop policy if exists "public_read_verified_reports" on public.citizen_reports;
create policy "public_read_verified_reports" on public.citizen_reports
  for select to anon, authenticated
  using (status = 'approved');

grant select on public.citizen_reports to anon, authenticated;
grant all on public.citizen_reports to service_role;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'citizen-report-photos',
  'citizen-report-photos',
  false,
  5242880,
  array['image/jpeg', 'image/png']
)
on conflict (id) do update
set public = false,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;
