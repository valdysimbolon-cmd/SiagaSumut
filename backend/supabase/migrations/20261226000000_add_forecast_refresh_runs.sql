-- Catatan persisten tiap run refresh data terjadwal SiagaSumut.
-- Ditulis hanya oleh backend/pipeline dengan service role; tidak ada akses
-- baca langsung untuk anon/authenticated.
create table if not exists public.forecast_refresh_runs (
  run_id uuid primary key,
  trigger text not null,
  started_at timestamptz not null,
  finished_at timestamptz not null,
  duration_seconds double precision not null,
  source text not null,
  regions_succeeded integer not null,
  regions_total integer not null,
  data_status text not null check (data_status in ('live', 'partial', 'fallback', 'error')),
  status text not null check (status in ('complete', 'failed')),
  published boolean not null default false,
  forecast_dates jsonb not null default '[]'::jsonb,
  generated_at timestamptz,
  notifications jsonb not null default '{}'::jsonb,
  error text,
  created_at timestamptz not null default now()
);

create index if not exists forecast_refresh_runs_started_at_idx
  on public.forecast_refresh_runs (started_at desc);

alter table public.forecast_refresh_runs enable row level security;
alter table public.forecast_refresh_runs force row level security;

revoke all on public.forecast_refresh_runs from anon, authenticated;
grant select, insert, update, delete on public.forecast_refresh_runs to service_role;
