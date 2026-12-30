-- Adds date_of_birth so the dashboard greeting boxes can surface a
-- birthday reminder (personal, for the Employee portal; company-wide,
-- for HR Admin/HR Director/Super Admin). Optional field — employees who
-- haven't set it yet simply don't show up in the results below.

alter table public.users add column if not exists date_of_birth date;

-- Returns everyone whose next birthday (month/day, year ignored) falls
-- within the next `days_ahead` days, ordered soonest-first. Written as
-- plpgsql with a per-row loop (not a single set-based query) so a Feb 29
-- birthday can be safely handled with an exception handler instead of a
-- fragile date-arithmetic expression.
create or replace function public.upcoming_birthdays(days_ahead int default 30)
returns table(id uuid, name text, department text, avatar_color text, date_of_birth date, days_until int)
language plpgsql stable as $$
declare
  r record;
  this_year_bday date;
  cur_year int := extract(year from current_date)::int;
begin
  for r in
    select u.id, u.name, u.department, u.avatar_color, u.date_of_birth
    from public.users u
    where u.date_of_birth is not null and u.account_status = 'active'
  loop
    begin
      this_year_bday := make_date(cur_year, extract(month from r.date_of_birth)::int, extract(day from r.date_of_birth)::int);
    exception when others then
      -- Feb 29 birthday in a non-leap year: observe it on Feb 28 instead
      -- of erroring out of the whole function.
      this_year_bday := make_date(cur_year, 2, 28);
    end;

    if this_year_bday < current_date then
      this_year_bday := this_year_bday + interval '1 year';
    end if;

    if (this_year_bday - current_date) <= days_ahead then
      id := r.id;
      name := r.name;
      department := r.department;
      avatar_color := r.avatar_color;
      date_of_birth := r.date_of_birth;
      days_until := (this_year_bday - current_date)::int;
      return next;
    end if;
  end loop;

  return;
end;
$$;

grant execute on function public.upcoming_birthdays(int) to authenticated, anon;
