-- ═════════════════════════════════════════════════════════════════════════
-- Two-step leave approval: Employee submits -> HR Admin confirms (reviews
-- and forwards, with an optional note) -> HR Director (or Super Admin)
-- makes the final Approve/Reject call. Replaces the old model where any
-- HR role or the applicant's direct manager could approve/reject directly,
-- with escalation to HR Director only for requests over 5 days.
-- ═════════════════════════════════════════════════════════════════════════

alter table public.leave_requests
  add column if not exists hr_confirmed_by uuid references public.users(id) on delete set null,
  add column if not exists hr_confirmed_at timestamptz,
  add column if not exists hr_confirmation_note text not null default '';

alter table public.leave_requests drop constraint if exists leave_requests_status_check;
alter table public.leave_requests add constraint leave_requests_status_check
  check (status in ('Pending', 'Pending Director Approval', 'Approved', 'Rejected', 'Cancelled'));

-- Re-defines the self-update guard from 0021 to also cover the three new
-- columns (an employee must never be able to set their own
-- hr_confirmed_by/at/note) and to allow self-cancelling out of the new
-- "Pending Director Approval" state, not just "Pending"/"Approved".
create or replace function public.enforce_leave_requests_self_update()
returns trigger language plpgsql as $$
begin
  if public.jwt_app_role() is null or public.jwt_app_role() in ('hr_admin', 'hr_director', 'super_admin') then
    return new;
  end if;

  if new.user_id is distinct from old.user_id then
    raise exception 'Not allowed to reassign this leave request.' using errcode = '42501';
  end if;

  if new.type is distinct from old.type
     or new.from_date is distinct from old.from_date
     or new.to_date is distinct from old.to_date
     or new.days is distinct from old.days
     or new.unpaid_days is distinct from old.unpaid_days
     or new.reason is distinct from old.reason
     or new.reviewed_by is distinct from old.reviewed_by
     or new.review_note is distinct from old.review_note
     or new.escalated is distinct from old.escalated
     or new.hr_confirmed_by is distinct from old.hr_confirmed_by
     or new.hr_confirmed_at is distinct from old.hr_confirmed_at
     or new.hr_confirmation_note is distinct from old.hr_confirmation_note
     or new.created_at is distinct from old.created_at
  then
    raise exception 'Not allowed to change that field on your own leave request.' using errcode = '42501';
  end if;

  if new.status is distinct from old.status then
    if new.status is distinct from 'Cancelled' or old.status not in ('Pending', 'Pending Director Approval', 'Approved') then
      raise exception 'You may only cancel your own pending or approved leave requests.' using errcode = '42501';
    end if;
  end if;

  return new;
end;
$$;
