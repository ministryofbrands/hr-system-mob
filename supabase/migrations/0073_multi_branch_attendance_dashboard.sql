-- 0073_multi_branch_attendance_dashboard.sql
-- Multi-Branch Attendance Aggregation for System Administrators & HR Directors

-- 1. Ensure branch_name column exists on users table (defaults to 'Headquarters')
alter table if exists public.users
  add column if not exists branch_name text default 'Headquarters';

-- 2. Create or replace RPC to fetch branch-wise attendance summary for today
create or replace function public.multi_branch_attendance_today(p_company_id uuid default null)
returns table (
  branch_name text,
  total_employees bigint,
  present_count bigint,
  late_count bigint,
  on_leave_count bigint,
  absent_count bigint
)
language plpgsql
security definer
as $$
declare
  v_today date := (now() at time zone 'Asia/Colombo')::date;
begin
  return query
  select
    coalesce(u.branch_name, 'Headquarters') as branch_name,
    count(distinct u.id)::bigint as total_employees,
    count(distinct case when a.status in ('Present', 'Present (WFH)') then u.id end)::bigint as present_count,
    count(distinct case when a.status in ('Late', 'Late (WFH)') then u.id end)::bigint as late_count,
    count(distinct case when a.status in ('On Leave', 'Half Day', 'Half Day (WFH)') then u.id end)::bigint as on_leave_count,
    count(distinct case when a.status = 'Absent' or (a.id is null) then u.id end)::bigint as absent_count
  from public.users u
  left join public.attendance a 
    on a.user_id = u.id 
   and a.date = v_today
  where u.active = true
    and (p_company_id is null or u.company_id = p_company_id)
  group by coalesce(u.branch_name, 'Headquarters')
  order by branch_name;
end;
$$;

-- Grant execution permission
grant execute on function public.multi_branch_attendance_today(uuid) to authenticated, service_role;
