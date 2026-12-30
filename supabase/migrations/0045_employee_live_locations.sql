-- Add live location tracking and work location columns to users
alter table public.users
  add column if not exists live_lat double precision,
  add column if not exists live_lng double precision,
  add column if not exists live_location_name text,
  add column if not exists last_location_ping_at timestamptz,
  add column if not exists work_city text;

-- Update existing sample/team employees with their real regional cities across Sri Lanka
update public.users set work_city = ' kandy Road,Kurunegala', live_location_name = 'MOB SOLUTIONS (Head Office)', live_lat = 6.9034, live_lng = 79.8542 where email in ('superadmin@mob.lk', 'munshif@mob.lk');
update public.users set work_city = 'Kandy', live_location_name = 'Kandy City Center', live_lat = 7.2906, live_lng = 80.6337 where email = 'kasun.p@nexahr.lk';
update public.users set work_city = 'Gampaha', live_location_name = 'Gampaha Town', live_lat = 7.0840, live_lng = 79.9939 where email = 'dilani.f@nexahr.lk';
update public.users set work_city = 'Galle', live_location_name = 'Galle Fort District', live_lat = 6.0535, live_lng = 80.2210 where email = 'nuwan.s@nexahr.lk';
update public.users set work_city = 'Negombo', live_location_name = 'Negombo Beach Road', live_lat = 7.2008, live_lng = 79.8736 where email = 'anoma.j@nexahr.lk';
update public.users set work_city = 'Kurunegala', live_location_name = 'Kurunegala Central', live_lat = 7.4863, live_lng = 80.3623 where email = 'isuru.f@nexahr.lk';
update public.users set work_city = 'Kalutara', live_location_name = 'Kalutara South', live_lat = 6.5854, live_lng = 79.9607 where email = 'imadudeshan1@gmail.com';
update public.users set work_city = 'Matara', live_location_name = 'Matara Fort', live_lat = 5.9549, live_lng = 80.5550 where email = 'sajithaanupama1@gmail.com';
update public.users set work_city = 'Batticaloa', live_location_name = 'Batticaloa Town', live_lat = 7.7310, live_lng = 81.6747 where email = 'abdhulrashidh@gmail.com';
update public.users set work_city = 'Jaffna', live_location_name = 'Jaffna City', live_lat = 9.6615, live_lng = 80.0255 where email = 'virajmadusanka2@gmail.com';
update public.users set work_city = 'Ratnapura', live_location_name = 'Ratnapura Town', live_lat = 6.6828, live_lng = 80.4036 where email = 'shakthidissanayake07@gmail.com';
update public.users set work_city = 'Panadura', live_location_name = 'Panadura Central', live_lat = 6.7132, live_lng = 79.9074 where email = 'kavindutheekshana56@gmail.com';
update public.users set work_city = 'Dehiwala', live_location_name = 'Dehiwala Mount Lavinia', live_lat = 6.8511, live_lng = 79.8653 where email = 'hafizfarook1@gmail.com';
update public.users set work_city = 'Kaduwela', live_location_name = 'Kaduwela Tech Hub', live_lat = 6.9319, live_lng = 79.9839 where email = 'akrammohamed4@gmail.com';
update public.users set work_city = 'Moratuwa', live_location_name = 'Moratuwa University Area', live_lat = 6.7969, live_lng = 79.9018 where email = 'thilinaprasad99@gmail.com';
update public.users set work_city = 'Nugegoda', live_location_name = 'Nugegoda High Level Road', live_lat = 6.8649, live_lng = 79.8997 where email = 'nimeshbandara3@gmail.com';
update public.users set work_city = 'Maharagama', live_location_name = 'Maharagama Town', live_lat = 6.8480, live_lng = 79.9267 where email = 'chamathkagamage2@gmail.com';
