-- Powers the new "Total Employees / Present / On Leave / Absent" stat row
-- and the attendance donut + recent-attendance list on the HR dashboards.
--
-- "On Leave" is computed from leave_requests directly (Approved, today
-- between from_date/to_date) rather than relying on someone having
-- inserted an attendance row with status='On Leave' — nothing currently
-- populates that automatically, so reading it from leave_requests is the
-- reliable source of truth. "Absent" is then a derived remainder, same as
-- the existing HR Admin dashboard's attendance card already assumes.

-- ─────────────────────────────────────────────────────────────────────────
-- attendance_overview() — today's org-wide headcount split
-- ─────────────────────────────────────────────────────────────────────────
drop function if exists public.attendance_overview();
create or replace function public.attendance_overview()
returns table(
  total_active bigint,
  present bigint,
  late bigint,
  on_leave bigint,
  absent bigint
)
language sql stable as $$
  with active as (
    select count(*) as n from public.users
    where account_status = 'active' and deleted_at is null
  ),
  today_attendance as (
    select
      count(*) filter (where status = 'Present') as present,
      count(*) filter (where status = 'Late') as late
    from public.attendance
    where date = current_date
  ),
  on_leave_today as (
    select count(distinct user_id) as n
    from public.leave_requests
    where status = 'Approved'
      and current_date between from_date and to_date
  )
  select
    a.n as total_active,
    coalesce(t.present, 0) as present,
    coalesce(t.late, 0) as late,
    coalesce(l.n, 0) as on_leave,
    greatest(a.n - coalesce(t.present, 0) - coalesce(t.late, 0) - coalesce(l.n, 0), 0) as absent
  from active a, today_attendance t, on_leave_today l;
$$;

-- ─────────────────────────────────────────────────────────────────────────
-- recent_attendance_today() — most recent check-ins today, for the
-- "Recent Attendance" list widget (HR/Admin dashboards only)
-- ─────────────────────────────────────────────────────────────────────────
drop function if exists public.recent_attendance_today(int);
create or replace function public.recent_attendance_today(limit_count int default 8)
returns table(
  user_id uuid,
  name text,
  title text,
  department text,
  avatar_url text,
  avatar_color text,
  check_in text,
  status text
)
language sql stable as $$
  select u.id, u.name, u.title, u.department, u.avatar_url, u.avatar_color, a.check_in, a.status
  from public.attendance a
  join public.users u on u.id = a.user_id
  where a.date = current_date
  order by a.check_in desc nulls last
  limit limit_count;
$$;

grant execute on function public.attendance_overview() to authenticated, anon;
grant execute on function public.recent_attendance_today(int) to authenticated, anon;
