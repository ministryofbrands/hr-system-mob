-- 0046: Company Office Location & Geofence Boundaries
alter table public.companies
  add column if not exists office_lat double precision default 6.9034,
  add column if not exists office_lng double precision default 79.8542,
  add column if not exists office_name text default 'Headquarters Office',
  add column if not exists geofence_radius_meters integer default 500;
