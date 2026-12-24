alter table public.citizen_reports
  add column if not exists district_code text,
  add column if not exists district_name text,
  add column if not exists village_code text,
  add column if not exists village_name text,
  add column if not exists location_precision text not null default 'approximate'
    check (location_precision in ('exact', 'approximate'));

alter table public.citizen_reports
  add constraint citizen_reports_village_requires_district
    check (village_code is null or district_code is not null),
  add constraint citizen_reports_district_code_name_pair
    check ((district_code is null) = (district_name is null)),
  add constraint citizen_reports_village_code_name_pair
    check ((village_code is null) = (village_name is null));
