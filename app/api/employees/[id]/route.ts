import { NextRequest, NextResponse } from "next/server";
import crypto from "crypto";
import { getSession, requireRole } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase";
import { notify } from "@/lib/notify";
import { hasPermission } from "@/lib/permissions";
import { computeAPIT, getSalaryModifierPercentages } from "@/lib/payroll-tax";
import { sendEmail, passwordResetEmailHtml, APP_URL, EmailNotConfiguredError } from "@/lib/email";

function hashResetToken(token: string) {
  return crypto.createHash("sha256").update(token).digest("hex");
}

// PUT: HR/Admin (or anyone granted the employees.edit permission) edit an
// existing (already-active) employee's record — the thing that was
// previously impossible after onboarding. HR can update
// department/title/manager/leave balances/salary; only Super Admin can
// change role or employment type.
export async function PUT(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!requireRole(session, ["hr_admin", "hr_director", "super_admin"]) && !(await hasPermission(session, "employees.edit"))) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  const { id } = await params;
  const body = await req.json();

  const { data: target } = await supabaseAdmin
    .from("users")
    .select(
      "id, name, email, phone, passport_number, nic_number, department, title, start_date, manager_id, leave_annual, leave_casual, leave_medical, role, employment_type, base_salary, education_qualification, deleted_at, company_id"
    )
    .eq("id", id)
    .single();
  if (!target) return NextResponse.json({ error: "Not found" }, { status: 404 });
  if (!session!.isPlatformAdmin && target.company_id !== session!.companyId) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  // Super Admin accounts are invisible to (and untouchable by) anyone but
  // another Super Admin — reported as "not found" rather than 403 so HR
  // can't even confirm a super_admin account exists at this id.
  if (target.role === "super_admin" && session!.role !== "super_admin") {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  if (target.deleted_at) return NextResponse.json({ error: "This employee is archived — restore it first" }, { status: 400 });

  const update: Record<string, unknown> = {};
  if (typeof body.name === "string" && body.name.trim()) update.name = body.name.trim();
  if (typeof body.department === "string") update.department = body.department;
  if (typeof body.title === "string") update.title = body.title;
  if (typeof body.phone === "string") update.phone = body.phone.trim();
  if ("passportNumber" in body) update.passport_number = body.passportNumber ? String(body.passportNumber).trim() : null;
  if ("nicNumber" in body) update.nic_number = body.nicNumber ? String(body.nicNumber).trim() : null;
  if (typeof body.startDate === "string" || body.startDate === null) update.start_date = body.startDate || null;
  if ("managerId" in body) update.manager_id = body.managerId || null;
  if (typeof body.leaveAnnual === "number") update.leave_annual = body.leaveAnnual;
  if (typeof body.leaveCasual === "number") update.leave_casual = body.leaveCasual;
  if (typeof body.leaveMedical === "number") update.leave_medical = body.leaveMedical;

  // Admin-only fields — silently ignored (not rejected) if an HR user
  // includes them, so a single PUT payload from the edit form still works
  // for both roles without the client needing to know who's logged in.
  if (session!.role === "super_admin" || session!.role === "system_admin") {
    if (typeof body.role === "string" && ["super_admin", "system_admin", "hr_director", "hr_admin", "stock_manager", "accountant", "head_of_sales", "employee"].includes(body.role)) update.role = body.role;
    if (typeof body.employmentType === "string") update.employment_type = body.employmentType;
  }

  // Salary: HR Admin, HR Director, or Super Admin can set it (per the HR
  // workflow — deciding compensation is an HR/Director responsibility, not
  // just a Super Admin one). Changing role/employment type stays
  // Super-Admin-only above since that's a technical/access-tier change.
  if (requireRole(session, ["hr_admin", "hr_director", "super_admin"]) && "baseSalary" in body) {
    update.base_salary = body.baseSalary === "" || body.baseSalary === null ? null : Number(body.baseSalary);
  }
  if (requireRole(session, ["hr_admin", "hr_director", "super_admin"]) && "educationQualification" in body) {
    update.education_qualification = body.educationQualification || null;
  }

  if (id === session!.sub && "role" in update) delete update.role; // can't change your own role

  if (Object.keys(update).length === 0) {
    return NextResponse.json({ error: "Nothing to update" }, { status: 400 });
  }

  const before: Record<string, unknown> = {};
  for (const key of Object.keys(update)) before[key] = (target as Record<string, unknown>)[key];

  const { data: employee, error } = await supabaseAdmin
    .from("users")
    .update(update)
    .eq("id", id)
    .select(
      "id, name, email, phone, passport_number, nic_number, role, department, title, account_status, leave_annual, leave_casual, leave_medical, manager_id, start_date, employment_type, base_salary, education_qualification"
    )
    .single();
  if (error || !employee) return NextResponse.json({ error: "Could not update employee" }, { status: 500 });

  const diff = { before, after: update };
  await supabaseAdmin.from("audit_log").insert({
    actor_id: session!.sub,
    actor_name: session!.name,
    action: "employee.update",
    target: id,
    meta: { before, after: update },
    diff,
  });

  // Payroll auto-sync: if base_salary just changed, refresh any auto-synced
  // payslip for the current month so payroll never drifts from the
  // employee record. Manual/paid payslips are left untouched.
  if ("base_salary" in update || "education_qualification" in update) {
    await syncPayrollForUser(id, session!);
  }

  return NextResponse.json({ employee });
}

/** Regenerate (insert or update) this month's auto-synced payslip from the employee's current base_salary. */
async function syncPayrollForUser(userId: string, session: { sub: string; name: string }) {
  const { data: user } = await supabaseAdmin
    .from("users")
    .select("base_salary, education_qualification, account_status, deleted_at, company_id")
    .eq("id", userId)
    .single();
  if (!user || user.base_salary == null || user.deleted_at) return;

  const now = new Date();
  const month = now.toLocaleString("en-US", { month: "long" });
  const year = now.getFullYear();
  const basic = Number(user.base_salary);

  // Don't clobber any allowance/bonus HR already keyed in for this cycle.
  const { data: existing } = await supabaseAdmin
    .from("payslips")
    .select("allowances, bonus, overtime")
    .eq("user_id", userId)
    .eq("month", month)
    .eq("year", year)
    .eq("source", "auto_sync")
    .maybeSingle();
  const allowances = Number(existing?.allowances) || 0;
  const bonus = Number(existing?.bonus) || 0;
  const overtime = Number(existing?.overtime) || 0;

  const { data: compData } = user.company_id ? await supabaseAdmin.from("companies").select("active_modules").eq("id", user.company_id).maybeSingle() : { data: null };
  const compModules = (compData?.active_modules as Record<string, boolean>) || {};
  const isEpfEtfEnabled = compModules.epf_etf !== false;
  const isApitEnabled = compModules.apit !== false;

  const epf = isEpfEtfEnabled ? Math.round(basic * 0.08 * 100) / 100 : 0;
  const etf = isEpfEtfEnabled ? Math.round(basic * 0.03 * 100) / 100 : 0;
  const apit = isApitEnabled ? computeAPIT(basic + allowances + bonus + overtime) : 0;
  const { qualificationPct, disciplinaryPct } = await getSalaryModifierPercentages(supabaseAdmin, userId, user.education_qualification, user.company_id);
  const qualificationAllowance = Math.round(((basic * qualificationPct) / 100) * 100) / 100;
  const disciplinaryDeduction = Math.round(((basic * disciplinaryPct) / 100) * 100) / 100;
  const net =
    Math.round((basic + allowances + bonus + overtime + qualificationAllowance - epf - apit - disciplinaryDeduction) * 100) / 100;

  await supabaseAdmin.from("payslips").upsert(
    {
      user_id: userId,
      month,
      year,
      basic,
      allowances,
      bonus,
      overtime,
      epf,
      etf,
      apit,
      qualification_allowance: qualificationAllowance,
      disciplinary_deduction: disciplinaryDeduction,
      net,
      status: "Processing",
      source: "auto_sync",
      synced_at: new Date().toISOString(),
    },
    { onConflict: "user_id,month,year,source", ignoreDuplicates: false }
  );

  await supabaseAdmin.from("audit_log").insert({
    actor_id: session.sub,
    actor_name: session.name,
    action: "payroll.auto_sync",
    target: userId,
    meta: { month, year, basic, epf, etf, apit, net },
  });
}

// PATCH: HR/Admin approve or reject a self-registered account.
// body: { action: "approve", role?, department?, title? } | { action: "reject" }
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!requireRole(session, ["hr_admin", "hr_director", "super_admin"])) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  const { id } = await params;
  const { action, role, department, title, reason } = await req.json();

  const { data: target } = await supabaseAdmin.from("users").select("id, name, role, account_status, company_id").eq("id", id).single();
  if (!target) return NextResponse.json({ error: "Not found" }, { status: 404 });
  if (!session!.isPlatformAdmin && target.company_id !== session!.companyId) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  // Same invisibility rule as PUT above — a non-super-admin can't act on
  // (or discover) a super_admin account through any of these actions.
  if (target.role === "super_admin" && session!.role !== "super_admin") {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  if (action === "approve" || action === "reject") {
    if (target.account_status !== "pending") {
      return NextResponse.json({ error: "This account is not awaiting approval" }, { status: 400 });
    }
  }

  if (action === "approve") {
    const update: Record<string, unknown> = {
      account_status: "active",
      approved_by: session!.sub,
      approved_at: new Date().toISOString(),
    };
    if (role && ["super_admin", "system_admin", "hr_director", "hr_admin", "stock_manager", "accountant", "head_of_sales", "employee"].includes(role)) update.role = role;
    if (department) update.department = department;
    if (title) update.title = title;

    const { error } = await supabaseAdmin.from("users").update(update).eq("id", id);
    if (error) return NextResponse.json({ error: "Could not approve account" }, { status: 500 });

    await supabaseAdmin.from("onboarding").insert({ user_id: id, initiated_by: session!.sub });

    await notify(id, "Account approved", "Your NexaHR account has been approved. You can now sign in.");
    await supabaseAdmin
      .from("audit_log")
      .insert({ actor_id: session!.sub, actor_name: session!.name, action: "employee.approve", target: id });

    return NextResponse.json({ ok: true });
  }

  if (action === "reject") {
    const { error } = await supabaseAdmin.from("users").update({ account_status: "rejected" }).eq("id", id);
    if (error) return NextResponse.json({ error: "Could not reject account" }, { status: 500 });

    await supabaseAdmin
      .from("audit_log")
      .insert({ actor_id: session!.sub, actor_name: session!.name, action: "employee.reject", target: id });

    return NextResponse.json({ ok: true });
  }

  if (action === "archive") {
    if (!requireRole(session, ["super_admin"])) {
      return NextResponse.json({ error: "Only admins can archive employees" }, { status: 403 });
    }
    if (id === session!.sub) return NextResponse.json({ error: "You can't archive your own account" }, { status: 400 });
    const { data: fresh } = await supabaseAdmin.from("users").select("deleted_at").eq("id", id).single();
    if (fresh?.deleted_at) return NextResponse.json({ error: "Employee is already archived" }, { status: 400 });

    const { error } = await supabaseAdmin
      .from("users")
      .update({ deleted_at: new Date().toISOString(), archived_by: session!.sub, archive_reason: reason || null })
      .eq("id", id);
    if (error) return NextResponse.json({ error: "Could not archive employee" }, { status: 500 });

    await supabaseAdmin.from("audit_log").insert({
      actor_id: session!.sub,
      actor_name: session!.name,
      action: "employee.archive",
      target: id,
      meta: { reason: reason || null },
    });
    return NextResponse.json({ ok: true });
  }

  if (action === "restore") {
    if (!requireRole(session, ["super_admin"])) {
      return NextResponse.json({ error: "Only admins can restore employees" }, { status: 403 });
    }
    const { error } = await supabaseAdmin
      .from("users")
      .update({ deleted_at: null, archived_by: null, archive_reason: null })
      .eq("id", id);
    if (error) return NextResponse.json({ error: "Could not restore employee" }, { status: 500 });

    await supabaseAdmin
      .from("audit_log")
      .insert({ actor_id: session!.sub, actor_name: session!.name, action: "employee.restore", target: id });
    return NextResponse.json({ ok: true });
  }

  // Lock: immediately block sign-in, independent of the automatic
  // 10-failed-attempts lockout in /api/auth/login. hr_director+ only —
  // this is a more sensitive action than a routine approve/reject.
  if (action === "lock") {
    if (!requireRole(session, ["hr_director", "super_admin"])) {
      return NextResponse.json({ error: "Only HR Director or Super Admin can lock accounts" }, { status: 403 });
    }
    if (id === session!.sub) return NextResponse.json({ error: "You can't lock your own account" }, { status: 400 });

    const { data: targetUser } = await supabaseAdmin.from("users").select("role").eq("id", id).single();
    if (!targetUser) return NextResponse.json({ error: "Not found" }, { status: 404 });
    // hr_director can lock hr_admin/employee but not another hr_director or super_admin.
    if (session!.role === "hr_director" && ["hr_director", "super_admin"].includes(targetUser.role)) {
      return NextResponse.json({ error: "You can't lock an account at or above your own level" }, { status: 403 });
    }

    // Far-future timestamp = locked indefinitely, until explicitly unlocked
    // (as opposed to the login route's own 15-minute auto-expiring lock).
    const { error } = await supabaseAdmin
      .from("users")
      .update({ locked_until: "2099-12-31T23:59:59.000Z" })
      .eq("id", id);
    if (error) return NextResponse.json({ error: "Could not lock account" }, { status: 500 });

    await supabaseAdmin.from("audit_log").insert({
      actor_id: session!.sub,
      actor_name: session!.name,
      action: "employee.lock",
      target: id,
      meta: { reason: reason || null },
    });
    return NextResponse.json({ ok: true });
  }

  if (action === "unlock") {
    if (!requireRole(session, ["hr_director", "super_admin"])) {
      return NextResponse.json({ error: "Only HR Director or Super Admin can unlock accounts" }, { status: 403 });
    }
    const { error } = await supabaseAdmin
      .from("users")
      .update({ locked_until: null, failed_login_attempts: 0 })
      .eq("id", id);
    if (error) return NextResponse.json({ error: "Could not unlock account" }, { status: 500 });

    await supabaseAdmin
      .from("audit_log")
      .insert({ actor_id: session!.sub, actor_name: session!.name, action: "employee.unlock", target: id });
    return NextResponse.json({ ok: true });
  }

  // Admin-triggered password reset: reuses the exact same token + email
  // flow as the self-service /api/auth/forgot-password, rather than an
  // admin generating/handling the user's plaintext password directly.
  // If email isn't configured (e.g. local dev), the reset link is
  // returned in the response so the admin can hand it over manually.
  if (action === "reset_password") {
    if (!requireRole(session, ["hr_admin", "hr_director", "super_admin"])) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    const { data: targetUser } = await supabaseAdmin
      .from("users")
      .select("id, name, email, role, deleted_at")
      .eq("id", id)
      .single();
    if (!targetUser) return NextResponse.json({ error: "Not found" }, { status: 404 });
    if (targetUser.deleted_at) return NextResponse.json({ error: "This account is archived" }, { status: 400 });
    // hr_admin can't force-reset a director/super_admin's password.
    if (session!.role === "hr_admin" && ["hr_director", "super_admin"].includes(targetUser.role)) {
      return NextResponse.json({ error: "You can't reset the password of an account above your own level" }, { status: 403 });
    }

    const resetToken = crypto.randomBytes(32).toString("hex");
    const resetExpires = new Date(Date.now() + 60 * 60 * 1000).toISOString();
    await supabaseAdmin
      .from("users")
      .update({ password_reset_token_hash: hashResetToken(resetToken), password_reset_expires: resetExpires })
      .eq("id", id);

    const resetUrl = `${APP_URL}/reset-password?token=${resetToken}`;
    let emailed = true;
    try {
      await sendEmail({
        to: targetUser.email,
        subject: "Your NexaHR password was reset by an administrator",
        html: passwordResetEmailHtml(targetUser.name, resetUrl),
      });
    } catch (err) {
      emailed = false;
      if (!(err instanceof EmailNotConfiguredError)) {
        console.error("[employees.reset_password] failed to send email:", err);
      }
    }

    await supabaseAdmin.from("audit_log").insert({
      actor_id: session!.sub,
      actor_name: session!.name,
      action: "employee.reset_password",
      target: id,
      meta: { emailed },
    });

    return NextResponse.json({
      ok: true,
      emailed,
      // Only surfaced to the caller (an authorized admin) as a fallback —
      // never logged or shown to anyone else.
      resetUrl: emailed ? undefined : resetUrl,
    });
  }

  return NextResponse.json({ error: "Unknown action" }, { status: 400 });
}

// DELETE: admin-only alias for archiving (soft-delete). Employee history —
// payroll, leave, attendance — is preserved; the row is just excluded from
// active views. There is deliberately no hard-delete endpoint.
export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!requireRole(session, ["super_admin"])) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  const { id } = await params;
  if (id === session!.sub) return NextResponse.json({ error: "You can't archive your own account" }, { status: 400 });

  const { data: target } = await supabaseAdmin.from("users").select("id, deleted_at, company_id").eq("id", id).single();
  if (!target) return NextResponse.json({ error: "Not found" }, { status: 404 });
  if (!session!.isPlatformAdmin && target.company_id !== session!.companyId) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  if (target.deleted_at) return NextResponse.json({ error: "Employee is already archived" }, { status: 400 });

  let reason: string | null = null;
  try {
    const body = await req.json();
    reason = body?.reason || null;
  } catch {
    // no body sent — that's fine, reason is optional
  }

  const { error } = await supabaseAdmin
    .from("users")
    .update({ deleted_at: new Date().toISOString(), archived_by: session!.sub, archive_reason: reason })
    .eq("id", id);
  if (error) return NextResponse.json({ error: "Could not archive employee" }, { status: 500 });

  await supabaseAdmin
    .from("audit_log")
    .insert({ actor_id: session!.sub, actor_name: session!.name, action: "employee.archive", target: id, meta: { reason } });

  return NextResponse.json({ ok: true });
}
