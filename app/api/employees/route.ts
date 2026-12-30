import { NextRequest, NextResponse } from "next/server";
import { getSession, requireRole, hashPassword } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase";
import { hasPermission, canAssignRole } from "@/lib/permissions";
import { createAuthUser } from "@/lib/supabase-auth-sync";
import { generateStrongPassword, checkPasswordStrength } from "@/lib/password-policy";

import { generateUniqueEmployeeCode, extractBiometricId } from "@/lib/employee-code";
import { clearScansForCode } from "@/lib/biometric-enrollment";

const SORTABLE = new Set(["employee_code", "name", "email", "department", "title", "role", "account_status", "start_date", "created_at"]);

// GET /api/employees?query=&department=&role=&status=&employmentType=&sort=name&dir=asc&page=1&pageSize=20
// query/department/role/status filters + pagination are applied server-side
// so the table stays fast as headcount grows. Omit page/pageSize to get
// every row back (used by CSV export and the org chart).
export async function GET(req: NextRequest) {
  const session = await getSession();
  if (!requireRole(session, ["hr_admin", "hr_director", "super_admin"]) && !(await hasPermission(session, "employees.view"))) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  const params = req.nextUrl.searchParams;
  const targetCompanyId = params.get("companyId") || session!.companyId;
  if (!targetCompanyId && !session!.isPlatformAdmin) {
    return NextResponse.json({ error: "Company context required" }, { status: 400 });
  }

  const query = params.get("query")?.trim() || "";
  const department = params.get("department") || "";
  const role = params.get("role") || "";
  const status = params.get("status") || "";
  const employmentType = params.get("employmentType") || "";
  const sort = params.get("sort") || "created_at";
  const dir = params.get("dir") === "asc";
  const page = Math.max(1, Number(params.get("page")) || 1);
  const pageSize = params.get("pageSize") ? Math.min(200, Math.max(1, Number(params.get("pageSize")))) : null;

  let q = supabaseAdmin
    .from("users")
    .select(
      "id, employee_code, name, email, phone, passport_number, nic_number, role, department, title, branch_name, account_status, permission_overrides, leave_annual, leave_casual, leave_medical, manager_id, start_date, employment_type, base_salary, education_qualification, dob, gender, marital_status, blood_group, permanent_address, emergency_contact_person, emergency_contact_phone, bank_name, bank_account_no, bank_branch, epf_number, etf_number, tin_number, created_at, deleted_at, archived_by, archive_reason, company_id, manager:users!manager_id(id, name)",
      { count: "exact" }
    );

  if (targetCompanyId) {
    q = q.eq("company_id", targetCompanyId);
  }

  // Escape PostgREST filter metacharacters (`,`, `.`, `(`, `)`, `%`, `\`) so a
  // search term can't break out of the ilike pattern or inject extra filters
  // into the .or() clause (e.g. a comma followed by another operator).
  const escapedQuery = query.replace(/[,.()%\\]/g, "\\$&");
  if (query) q = q.or(`name.ilike.%${escapedQuery}%,email.ilike.%${escapedQuery}%,title.ilike.%${escapedQuery}%,passport_number.ilike.%${escapedQuery}%,nic_number.ilike.%${escapedQuery}%`);
  if (department) q = q.eq("department", department);
  if (role) q = q.eq("role", role);
  if (employmentType) q = q.eq("employment_type", employmentType);

  // Super Admin accounts are invisible to everyone except other Super
  // Admins — HR Admin/Director should never see that a super_admin user
  // exists, let alone their name, so they're excluded from the roster,
  // org chart, manager pickers, and CSV export before the query runs.
  if (session!.role !== "super_admin") q = q.neq("role", "super_admin");

  // Archived employees are hidden by default so they don't clutter the
  // active roster, org chart, or headcount analytics. status=archived
  // shows only archived records; any other status filters account_status
  // as before, still scoped to non-archived rows.
  if (status === "archived") {
    q = q.not("deleted_at", "is", null);
  } else {
    q = q.is("deleted_at", null);
    if (status) {
      q = q.eq("account_status", status);
    }
  }

  q = q.order(SORTABLE.has(sort) ? sort : "created_at", { ascending: dir, nullsFirst: false });

  if (pageSize) {
    const from = (page - 1) * pageSize;
    q = q.range(from, from + pageSize - 1);
  }

  const { data: employees, error, count } = await q;
  if (error) return NextResponse.json({ error: "Could not load employees" }, { status: 500 });

  const mapped = (employees || []).map((emp: any) => {
    const overrides = emp.permission_overrides || {};
    return {
      ...emp,
      biometric_registered: Boolean(overrides.biometric_registered),
      biometric_id: overrides.biometric_id || extractBiometricId(emp.employee_code),
      biometric_device: overrides.biometric_device || "Hikvision DS-K1A8503MF",
      biometric_registered_at: overrides.biometric_registered_at || null,
    };
  });

  return NextResponse.json({ employees: mapped, total: count ?? mapped.length });
}

// HR Admin/Director/Super Admin can onboard a new employee/HR account
// directly (skips the self-registration approval queue). Which role can
// be assigned depends on the caller's own role — see assignableRoles().
export async function POST(req: NextRequest) {
  const session = await getSession();
  if (!requireRole(session, ["hr_admin", "hr_director", "super_admin"])) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  if (!session!.companyId) {
    return NextResponse.json({ error: "Platform admins can't onboard employees directly — use /companies to create a company" }, { status: 400 });
  }
  const {
    name,
    email,
    password,
    role,
    department,
    title,
    startDate,
    employmentType,
    baseSalary,
    managerId,
    passportNumber,
    nicNumber,
    phone,
    employeeCode,
    biometricRegistered,
    biometricId,
    biometricDevice,
    branchName,
  } = await req.json();

  if (!name || !email) {
    return NextResponse.json({ error: "Name and email are required" }, { status: 400 });
  }

  const finalEmployeeCode = employeeCode && String(employeeCode).trim()
    ? String(employeeCode).trim()
    : await generateUniqueEmployeeCode(session!.companyId);

  // Use provided password or generate a cryptographically unique strong temporary password
  const finalPassword = password && String(password).trim() ? String(password).trim() : generateStrongPassword();
  const strength = checkPasswordStrength(finalPassword);
  if (!strength.ok) {
    return NextResponse.json({ error: strength.message || "Password does not meet security requirements" }, { status: 400 });
  }

  const targetRole = role || "employee";
  if (!canAssignRole(session, targetRole)) {
    return NextResponse.json({ error: "You're not allowed to create an account with that role" }, { status: 403 });
  }

  const normalizedEmail = String(email).toLowerCase();
  const { data: existing } = await supabaseAdmin.from("users").select("id").eq("email", normalizedEmail).maybeSingle();
  if (existing) return NextResponse.json({ error: "Email already in use" }, { status: 409 });

  const passwordHash = await hashPassword(finalPassword);
  const bioId = biometricId ? String(biometricId).trim() : extractBiometricId(finalEmployeeCode);
  const bioOverrides = {
    add: [],
    remove: [],
    biometric_registered: Boolean(biometricRegistered),
    biometric_id: bioId,
    biometric_device: biometricDevice || "Hikvision DS-K1A8503MF",
    biometric_registered_at: biometricRegistered ? new Date().toISOString() : null,
  };

  const { data: user, error } = await supabaseAdmin
    .from("users")
    .insert({
      name,
      email: normalizedEmail,
      employee_code: finalEmployeeCode,
      password_hash: passwordHash,
      role: targetRole,
      company_id: session!.companyId,
      department: department || "General",
      title: title || "Employee",
      branch_name: branchName || "Headquarters",
      phone: phone ? String(phone).trim() : "",
      passport_number: passportNumber ? String(passportNumber).trim() : null,
      nic_number: nicNumber ? String(nicNumber).trim() : null,
      account_status: "active",
      email_verified: true,
      approved_by: session!.sub,
      approved_at: new Date().toISOString(),
      start_date: startDate || null,
      employment_type: employmentType || "full_time",
      base_salary: baseSalary === "" || baseSalary === undefined ? null : Number(baseSalary),
      manager_id: managerId || null,
      permission_overrides: bioOverrides,
    })
    .select("id, employee_code, name, email, role, department, title, phone, passport_number, nic_number, account_status, branch_name")
    .single();

  if (error || !user) return NextResponse.json({ error: "Could not create employee" }, { status: 500 });

  // Clear any temporary enrollment buffer for this code
  clearScansForCode(finalEmployeeCode);

  const authUserId = await createAuthUser({
    email: normalizedEmail,
    password: finalPassword,
    name,
    role: targetRole,
    department: department || "General",
    title: title || "Employee",
    emailConfirmed: true, // admin-onboarded accounts are active immediately, no verification step
  });
  if (authUserId) {
    await supabaseAdmin.from("users").update({ auth_user_id: authUserId }).eq("id", user.id);
  }

  await supabaseAdmin
    .from("audit_log")
    .insert({ actor_id: session!.sub, actor_name: session!.name, action: "employee.create", target: user.id, meta: { name, email, role } });

  // Auto-kick-off the onboarding checklist — a fresh hire shouldn't need HR
  // to remember a separate manual step right after creating the account.
  await supabaseAdmin.from("onboarding").insert({ user_id: user.id, initiated_by: session!.sub });

  return NextResponse.json({ employee: user, temporaryPassword: finalPassword }, { status: 201 });
}
