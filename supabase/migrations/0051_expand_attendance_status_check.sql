-- Migration 0051: Drop restrictive check constraint on public.attendance.status to allow Half Day and WFH statuses
do $$
begin
  -- Drop constraint if exists
  alter table public.attendance drop constraint if exists attendance_status_check;
exception
  when undefined_object then null;
end $$;

-- Add updated check constraint allowing Half Day and WFH statuses
alter table public.attendance
  add constraint attendance_status_check
  check (status in ('Present', 'Late', 'Absent', 'On Leave', 'Half Day', 'Present (WFH)', 'Half Day (WFH)'));
