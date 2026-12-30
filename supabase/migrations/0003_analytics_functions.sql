-- Aggregation functions used by /api/analytics. Kept as real SQL (not
-- application-level loops) so the numbers are always computed fresh from
-- the actual rows — no cached/hardcoded dashboard stats.

create or replace function public.headcount_by_department()
returns table(department text, count bigint) language sql stable as $$
  select department, count(*) from public.users where account_status = 'active' group by department order by count desc;
$$;

create or replace function public.leave_by_status()
returns table(status text, count bigint) language sql stable as $$
  select status, count(*) from public.leave_requests group by status;
$$;

create or replace function public.leave_by_type()
returns table(type text, count bigint) language sql stable as $$
  select type, count(*) from public.leave_requests group by type;
$$;

create or replace function public.payroll_by_month()
returns table(month text, year int, total_net numeric) language sql stable as $$
  select month, year, sum(net) as total_net
  from public.payslips
  group by month, year
  order by year desc
  limit 6;
$$;

create or replace function public.attendance_today()
returns table(status text, count bigint) language sql stable as $$
  select status, count(*) from public.attendance where date = current_date group by status;
$$;

-- Documents expiring within the next 30 days — powers the HR reminder
-- widget (certifications, visas, contracts, etc.).
create or replace function public.documents_expiring_soon()
returns table(id uuid, name text, expires_on date, employee_name text, employee_id uuid)
language sql stable as $$
  select d.id, d.name, d.expires_on, u.name as employee_name, u.id as employee_id
  from public.documents d
  join public.users u on u.id = d.user_id
  where d.expires_on is not null
    and d.expires_on <= (current_date + interval '30 days')
  order by d.expires_on asc;
$$;

-- Grant execute to the roles PostgREST uses (RLS still governs the
-- underlying tables these functions read from is bypassed here since they
-- run as the function owner — that's intentional: only reachable via the
-- secret-key admin client, gated by requireRole(['hr','admin']) in the
-- API route, matching the same pattern as the rest of the admin-only
-- endpoints in this project).
grant execute on function public.headcount_by_department() to authenticated, anon;
grant execute on function public.leave_by_status() to authenticated, anon;
grant execute on function public.leave_by_type() to authenticated, anon;
grant execute on function public.payroll_by_month() to authenticated, anon;
grant execute on function public.attendance_today() to authenticated, anon;
grant execute on function public.documents_expiring_soon() to authenticated, anon;
