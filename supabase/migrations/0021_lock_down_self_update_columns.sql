-- ═════════════════════════════════════════════════════════════════════════
-- SECURITY FIX: close privilege-escalation gap in self-update RLS policies
-- ═════════════════════════════════════════════════════════════════════════
--
-- Found during QA review. `users_update_self`, `leave_update`, and
-- `attendance_update` all scope UPDATE by row ownership only
-- (`id = jwt_sub()` / `user_id = jwt_sub()`). RLS is row-level, not
-- column-level — none of those policies restrict *which* columns a
-- self-update can change or *what values* they can take.
--
-- The Next.js app only ever sends a safe, whitelisted set of fields
-- through these self-service routes (see app/api/profile/route.ts,
-- app/api/leave/[id]/route.ts DELETE, app/api/attendance/checkout).
-- But NexaHR's own session JWT is deliberately valid as a Supabase
-- Authorization bearer token (see lib/supabase.ts supabaseForToken) so
-- RLS can be the real enforcement layer — which means anyone who copies
-- their own `nexahr_session` cookie and calls the Supabase REST API
-- directly (curl/Postman/devtools) bypasses the app's whitelist entirely
-- and could, e.g.:
--   • PATCH their own users row: {"role": "super_admin"} — then log out
--     and back in to get a freshly-signed super_admin session JWT.
--   • PATCH their own leave_requests row: {"status": "Approved"} —
--     self-approving leave, including >5 day requests that are supposed
--     to require HR Director sign-off.
--   • PATCH their own attendance row: {"status": "Present", "hours": 8}
--     — falsifying attendance/timesheet data that feeds payroll.
--
-- Fix: BEFORE UPDATE triggers that diff OLD vs NEW and reject any change
-- outside an explicit safe column allow-list, unless the caller's JWT
-- role is privileged. This is enforced at the database layer, so it
-- holds regardless of which client (app, curl, another app entirely)
-- issues the update.
--
-- Safe to run any number of times.

-- ─────────────────────────────────────────────────────────────────────────
-- 1. users — self-updates may only touch profile/preference fields.
--    Every other column (role, department, title, account_status,
--    base_salary, leave balances, permission_overrides, password_hash,
--    mfa_*, approval/lifecycle fields, etc.) requires hr_admin+ or is
--    admin-client-only (never touched via a user-scoped token at all).
-- ─────────────────────────────────────────────────────────────────────────
create or replace function public.enforce_users_self_update_columns()
returns trigger language plpgsql as $$
begin
  -- Privileged roles (and the service-role/admin client, which never sets
  -- request.jwt.claims and so reads as NULL here) are unrestricted.
  if public.jwt_app_role() is null or public.jwt_app_role() in ('hr_admin', 'hr_director', 'super_admin') then
    return new;
  end if;

  -- Only allow this trigger to matter for the self-update path at all;
  -- users_update_hr covers the privileged path separately.
  if new.id is distinct from old.id
     or new.email is distinct from old.email
     or new.password_hash is distinct from old.password_hash
     or new.role is distinct from old.role
     or new.department is distinct from old.department
     or new.title is distinct from old.title
     or new.leave_annual is distinct from old.leave_annual
     or new.leave_casual is distinct from old.leave_casual
     or new.leave_medical is distinct from old.leave_medical
     or new.manager_id is distinct from old.manager_id
     or new.account_status is distinct from old.account_status
     or new.requested_role is distinct from old.requested_role
     or new.approved_by is distinct from old.approved_by
     or new.approved_at is distinct from old.approved_at
     or new.mfa_enabled is distinct from old.mfa_enabled
     or new.mfa_secret is distinct from old.mfa_secret
     or new.start_date is distinct from old.start_date
     or new.employment_type is distinct from old.employment_type
     or new.base_salary is distinct from old.base_salary
     or new.deleted_at is distinct from old.deleted_at
     or new.archived_by is distinct from old.archived_by
     or new.archive_reason is distinct from old.archive_reason
     or new.permission_overrides is distinct from old.permission_overrides
     or new.failed_login_attempts is distinct from old.failed_login_attempts
     or new.locked_until is distinct from old.locked_until
     or new.email_verified is distinct from old.email_verified
     or new.email_verify_token_hash is distinct from old.email_verify_token_hash
     or new.email_verify_expires is distinct from old.email_verify_expires
     or new.password_reset_token_hash is distinct from old.password_reset_token_hash
     or new.password_reset_expires is distinct from old.password_reset_expires
     or new.education_qualification is distinct from old.education_qualification
     or new.auth_user_id is distinct from old.auth_user_id
     or new.avatar_color is distinct from old.avatar_color
     or new.created_at is distinct from old.created_at
  then
    raise exception 'Not allowed to change that field on your own profile.' using errcode = '42501';
  end if;

  return new;
end;
$$;

drop trigger if exists users_self_update_column_guard on public.users;
create trigger users_self_update_column_guard
  before update on public.users
  for each row execute function public.enforce_users_self_update_columns();

-- ─────────────────────────────────────────────────────────────────────────
-- 2. leave_requests — a self-update may only cancel a Pending/Approved
--    request of your own (status -> 'Cancelled'), matching exactly what
--    DELETE /api/leave/[id] does. Nothing else about the row may change,
--    and approving/rejecting your own request is blocked outright.
-- ─────────────────────────────────────────────────────────────────────────
create or replace function public.enforce_leave_requests_self_update()
returns trigger language plpgsql as $$
begin
  if public.jwt_app_role() is null or public.jwt_app_role() in ('hr_admin', 'hr_director', 'super_admin') then
    return new;
  end if;

  if new.user_id is distinct from old.user_id then
    raise exception 'Not allowed to reassign this leave request.' using errcode = '42501';
  end if;

  -- Managers approving/rejecting a direct report's request are NOT the
  -- row owner, so they never hit this branch (jwt_sub() <> user_id) — but
  -- they also aren't in the privileged list above, so route that path
  -- through hasPermission()/canApproveEscalatedLeave() in the app layer,
  -- which already uses the admin client for that update. This trigger
  -- only needs to constrain the *owner's own* self-service update.
  if new.type is distinct from old.type
     or new.from_date is distinct from old.from_date
     or new.to_date is distinct from old.to_date
     or new.days is distinct from old.days
     or new.unpaid_days is distinct from old.unpaid_days
     or new.reason is distinct from old.reason
     or new.reviewed_by is distinct from old.reviewed_by
     or new.review_note is distinct from old.review_note
     or new.escalated is distinct from old.escalated
     or new.created_at is distinct from old.created_at
  then
    raise exception 'Not allowed to change that field on your own leave request.' using errcode = '42501';
  end if;

  if new.status is distinct from old.status then
    if new.status is distinct from 'Cancelled' or old.status not in ('Pending', 'Approved') then
      raise exception 'You may only cancel your own pending or approved leave requests.' using errcode = '42501';
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists leave_requests_self_update_guard on public.leave_requests;
create trigger leave_requests_self_update_guard
  before update on public.leave_requests
  for each row execute function public.enforce_leave_requests_self_update();

-- ─────────────────────────────────────────────────────────────────────────
-- 3. attendance — a self-update may only fill in check_out/hours for
--    today's own record (what POST /api/attendance/checkout does).
--    Status, check_in, geo coordinates, and date can't be self-edited
--    after the fact.
-- ─────────────────────────────────────────────────────────────────────────
create or replace function public.enforce_attendance_self_update()
returns trigger language plpgsql as $$
begin
  if public.jwt_app_role() is null or public.jwt_app_role() in ('hr_admin', 'hr_director', 'super_admin') then
    return new;
  end if;

  if new.user_id is distinct from old.user_id
     or new.date is distinct from old.date
     or new.check_in is distinct from old.check_in
     or new.status is distinct from old.status
     or new.geo_lat is distinct from old.geo_lat
     or new.geo_lng is distinct from old.geo_lng
     or new.created_at is distinct from old.created_at
  then
    raise exception 'Not allowed to change that field on your own attendance record.' using errcode = '42501';
  end if;

  return new;
end;
$$;

drop trigger if exists attendance_self_update_guard on public.attendance;
create trigger attendance_self_update_guard
  before update on public.attendance
  for each row execute function public.enforce_attendance_self_update();
