import { NextRequest, NextResponse } from "next/server";
import { getSession, requireRole, hashPassword } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase";
import { generateStrongPassword } from "@/lib/password-policy";

type ImportRow = {
  name?: string;
  email?: string;
  password?: string;
  role?: string;
  department?: string;
  title?: string;
  startDate?: string;
  employmentType?: string;
  baseSalary?: string | number;
};

type RowCheck = {
  row: number;
  email: string;
  ok: boolean;
  error?: string;
  warnings?: string[];
  normalized?: Record<string, unknown>;
};

const VALID_ROLES = ["super_admin", "system_admin", "hr_director", "hr_admin", "stock_manager", "accountant", "head_of_sales", "employee"];
const VALID_EMPLOYMENT_TYPES = ["full_time", "part_time", "contract", "intern"];
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// Shared row validation used by both dry-run (preview) and the real
// import, so what the admin previews is exactly what gets checked at
// insert time — no surprises after they click "Confirm import".
function validateRow(r: ImportRow, i: number, seenEmails: Set<string>): RowCheck {
  const email = String(r.email || "").trim().toLowerCase();
  const name = String(r.name || "").trim();
  let password = String(r.password || "").trim();
  const warnings: string[] = [];

  if (!name) return { row: i + 1, email, ok: false, error: "Missing name" };
  if (!email) return { row: i + 1, email, ok: false, error: "Missing email" };
  if (!EMAIL_RE.test(email)) return { row: i + 1, email, ok: false, error: "Malformed email address" };
  if (!password) {
    password = generateStrongPassword();
    warnings.push("No password provided — strong password will be generated automatically");
  } else if (password.length < 8) {
    warnings.push("Password is under 8 characters");
  }
  if (seenEmails.has(email)) return { row: i + 1, email, ok: false, error: "Duplicate email within this file" };

  let role = String(r.role || "employee").trim().toLowerCase();
  if (!VALID_ROLES.includes(role)) {
    warnings.push(`Unknown role "${r.role}" — will default to "employee"`);
    role = "employee";
  }

  let employmentType = String(r.employmentType || "full_time").trim().toLowerCase();
  if (!VALID_EMPLOYMENT_TYPES.includes(employmentType)) {
    warnings.push(`Unknown employment type "${r.employmentType}" — will default to "full_time"`);
    employmentType = "full_time";
  }

  let baseSalary: number | null = null;
  if (r.baseSalary !== undefined && r.baseSalary !== "") {
    const n = Number(r.baseSalary);
    if (Number.isNaN(n) || n < 0) {
      warnings.push(`Invalid salary "${r.baseSalary}" — will be left blank`);
    } else {
      baseSalary = n;
    }
  }

  if (r.startDate && Number.isNaN(Date.parse(String(r.startDate)))) {
    warnings.push(`Unrecognized start date "${r.startDate}" — will be left blank`);
  }

  return {
    row: i + 1,
    email,
    ok: true,
    warnings: warnings.length ? warnings : undefined,
    normalized: {
      name,
      email,
      password,
      role,
      department: r.department || "General",
      title: r.title || "Employee",
      startDate: r.startDate && !Number.isNaN(Date.parse(String(r.startDate))) ? r.startDate : null,
      employmentType,
      baseSalary,
    },
  };
}

// POST /api/employees/import — admin only, CSV import.
// body: { rows: ImportRow[], dryRun?: boolean }
// Parsing the CSV into rows happens client-side (app/employees/page.tsx).
// dryRun=true runs full validation (format, duplicate emails within the
// file, unknown roles/employment types, bad salary/date values) WITHOUT
// writing anything, so the admin can review a preview before committing.
// The real import re-runs the same checks, then also checks for emails
// that already exist in the database, and reports per-row success so a
// partially-bad file doesn't block the good rows.
export async function POST(req: NextRequest) {
  const session = await getSession();
  if (!requireRole(session, ["super_admin"])) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  if (!session!.companyId) {
    return NextResponse.json({ error: "Platform admins can't import employees directly — create a company first" }, { status: 400 });
  }

  const { rows, dryRun } = await req.json();
  if (!Array.isArray(rows) || rows.length === 0) {
    return NextResponse.json({ error: "No rows provided" }, { status: 400 });
  }
  if (rows.length > 500) {
    return NextResponse.json({ error: "Max 500 rows per import" }, { status: 400 });
  }

  const seenEmails = new Set<string>();
  const checked: RowCheck[] = rows.map((r: ImportRow, i: number) => {
    const result = validateRow(r || {}, i, seenEmails);
    if (result.ok) seenEmails.add(result.email);
    return result;
  });

  if (dryRun) {
    // Also check for database email collisions so the preview can warn
    // about rows that will fail when committed.
    const validEmails = checked.filter((c) => c.ok).map((c) => c.email);
    if (validEmails.length > 0) {
      const { data: existing } = await supabaseAdmin
        .from("users")
        .select("email")
        .in("email", validEmails);
      const existingSet = new Set((existing || []).map((u) => u.email.toLowerCase()));
      for (const c of checked) {
        if (c.ok && existingSet.has(c.email)) {
          c.ok = false;
          c.error = "Email already in use";
        }
      }
    }
    const validCount = checked.filter((c) => c.ok).length;
    return NextResponse.json({ dryRun: true, total: rows.length, valid: validCount, invalid: rows.length - validCount, results: checked });
  }

  const results: { row: number; email: string; ok: boolean; error?: string }[] = [];

  for (const check of checked) {
    if (!check.ok || !check.normalized) {
      results.push({ row: check.row, email: check.email, ok: false, error: check.error });
      continue;
    }
    const n = check.normalized as { name: string; email: string; password?: string; role: string; department: string; title: string; startDate: string | null; employmentType: string; baseSalary: number | null };
    const password = n.password || generateStrongPassword();

    const { data: existing } = await supabaseAdmin.from("users").select("id").eq("email", n.email).maybeSingle();
    if (existing) {
      results.push({ row: check.row, email: n.email, ok: false, error: "Email already in use" });
      continue;
    }

    const passwordHash = await hashPassword(password);
    const { data: user, error } = await supabaseAdmin
      .from("users")
      .insert({
        name: n.name,
        email: n.email,
        password_hash: passwordHash,
        role: n.role,
        company_id: session!.companyId,
        department: n.department,
        title: n.title,
        account_status: "active",
        approved_by: session!.sub,
        approved_at: new Date().toISOString(),
        start_date: n.startDate,
        employment_type: n.employmentType,
        base_salary: n.baseSalary,
      })
      .select("id")
      .single();

    if (error || !user) {
      results.push({ row: check.row, email: n.email, ok: false, error: "Could not create account" });
      continue;
    }
    await supabaseAdmin.from("onboarding").insert({ user_id: user.id, initiated_by: session!.sub });
    results.push({ row: check.row, email: n.email, ok: true });
  }

  const created = results.filter((r) => r.ok).length;
  await supabaseAdmin.from("audit_log").insert({
    actor_id: session!.sub,
    actor_name: session!.name,
    action: "employee.bulk_import",
    target: `${created} of ${rows.length} rows`,
    meta: { created, total: rows.length },
  });

  return NextResponse.json({ created, total: rows.length, results });
}
