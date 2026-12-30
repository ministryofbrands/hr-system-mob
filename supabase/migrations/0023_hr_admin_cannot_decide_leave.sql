-- ═════════════════════════════════════════════════════════════════════════
-- Found while testing the two-step leave flow: the 0021/0022 self-update
-- trigger treated hr_admin and hr_director/super_admin identically (both
-- fully bypassed), because the original trigger's job was only "protect
-- against a self-service employee update". That's no longer sufficient —
-- HR Admin is now supposed to only ever CONFIRM a leave request, never
-- make the final decision. The app's PATCH route already enforces that
-- (canDecideLeave requires hr_director/super_admin), but the database
-- didn't back it up: an HR Admin using their own valid session JWT
-- directly against Supabase's REST API could still set
-- status: "Approved"/"Rejected" on any row, bypassing the two-step
-- process the same way the original privilege-escalation issue did.
--
-- This narrows the bypass: hr_admin can still freely confirm/forward and
-- touch anything else, but setting status to Approved/Rejected is now
-- reserved for hr_director/super_admin (or the service-role admin
-- client) at the database layer too, not just in the API route.
-- ═════════════════════════════════════════════════════════════════════════

create or replace function public.enforce_leave_requests_self_update()
returns trigger language plpgsql as $$
begin
  -- Full bypass: service-role/admin client (no app_role claim in a raw
  -- SQL/migration context) and the roles allowed to make the final call.
  if public.jwt_app_role() is null or public.jwt_app_role() in ('hr_director', 'super_admin') then
    return new;
  end if;

  -- HR Admin can confirm/forward and edit anything else about a request,
  -- but the final Approve/Reject decision is reserved for HR Director or
  -- Super Admin — enforced here too, not just in the app's PATCH route.
  if public.jwt_app_role() = 'hr_admin' then
    if new.status is distinct from old.status and new.status in ('Approved', 'Rejected') then
      raise exception 'Only an HR Director or Super Admin can approve or reject a leave request.' using errcode = '42501';
    end if;
    return new;
  end if;

  -- Everyone else (the applicant themselves — RLS already limits visibility
  -- to their own row for any other role): strict self-service rules.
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
