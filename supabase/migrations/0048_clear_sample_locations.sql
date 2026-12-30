-- Migration 0048: Clear sample employee location data from database to enforce real GPS tracking
update public.users
set live_lat = null,
    live_lng = null,
    live_location_name = null,
    last_location_ping_at = null,
    work_city = null;
