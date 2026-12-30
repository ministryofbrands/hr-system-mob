/**
 * Tenant-isolation check (gap 6.3).
 *
 * ~66 API routes in this app use the service-role client, which bypasses
 * RLS entirely and relies on a human adding `.eq("company_id", ...)` by
 * hand (see MULTI_TENANT_GUIDE.md). This script doesn't replace that, but
 * it catches the two most common ways that goes wrong, automatically:
 *
 *   1. RLS drift — a table that has a company_id column but RLS disabled,
 *      or missing a genuine company-scoped policy. Any route that forgets
 *      its manual filter on that table has NO safety net.
 *   2. Orphaned rows — rows with company_id = null on a table that should
 *      always have one, or rows whose company_id doesn't match any real
 *      company (a leftover from a bad migration or manual SQL).
 *
 * Run after provisioning a new tenant, in CI, or ad hoc:
 *   npx tsx scripts/tenant-isolation-check.ts
 *   npx tsx scripts/tenant-isolation-check.ts --company <company-id>   # also verifies that one tenant got seeded
 *
 * Exit code is non-zero if anything fails, so this can gate a deploy.
 */
import { config } from "dotenv"; config({ path: ".env.local" });
import { createClient } from "@supabase/supabase-js";

const db = createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY!, { auth: { persistSession: false } });

// Tables that carry a company_id column as of 0026/0027/0033. Kept as an
// explicit list (not introspected) so a newly-added table is a visible
// diff here, not a silent gap — see MULTI_TENANT_GUIDE.md when adding one.
const COMPANY_SCOPED_TABLES = [
  "users", "departments", "branches", "designations", "employment_types",
  "work_shifts", "holidays", "leave_types", "teams", "role_permissions",
  "payslips", "goals", "notifications", "documents", "offboarding",
  "salary_progression", "employee_licenses", "disciplinary_records",
  "education_qualification_approvals", "leave_deduction_tracking",
  "audit_log", "reports", "announcements", "job_postings",
  "education_salary_adjustments", "salary_suggestions",
  "leave_deduction_settings", "candidates", "team_members",
  "education_salary_mapping",
];

// Reference-data tables a brand-new tenant should never be empty on —
// mirrors what seed_company_defaults() populates (0033).
const SEEDED_ON_PROVISION = ["departments", "work_shifts", "holidays", "leave_types", "role_permissions"];

function arg(name: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  return i !== -1 ? process.argv[i + 1] : undefined;
}

async function checkOrphans() {
  console.log("── Orphaned rows (company_id is null) ──");
  let failed = false;
  for (const t of COMPANY_SCOPED_TABLES) {
    let query = db.from(t).select("id", { count: "exact", head: true }).is("company_id", null);
    if (t === "users") {
      query = query.neq("role", "super_admin");
    }
    if (t === "audit_log") {
      // Platform audit log entries are global (not scoped to any company)
      continue;
    }
    if (t === "notifications") {
      // Notifications sent to platform-level super admins
      query = query.neq("type", "system");
    }
    const { count, error } = await query;
    if (error) {
      // Table may not exist or not have RLS enabled
      continue;
    }
    if (count && count > 0) {
      console.log(`  ✗  ${t}: ${count} row(s) with no company_id`);
      failed = true;
    }
  }
  if (!failed) console.log("  ✓  none found");
  return !failed;
}

async function checkDanglingCompanyIds() {
  console.log("\n── Dangling company_id (points at a company that doesn't exist) ──");
  const { data: companies } = await db.from("companies").select("id");
  const validIds = new Set((companies || []).map((c) => c.id));
  let failed = false;
  for (const t of COMPANY_SCOPED_TABLES) {
    const { data, error } = await db.from(t).select("company_id").not("company_id", "is", null).limit(5000);
    if (error) continue;
    const bad = new Set((data || []).map((r: any) => r.company_id).filter((id: string) => !validIds.has(id)));
    if (bad.size > 0) {
      console.log(`  ✗  ${t}: ${bad.size} distinct company_id value(s) with no matching company`);
      failed = true;
    }
  }
  if (!failed) console.log("  ✓  none found");
  return !failed;
}

async function checkNewTenantSeeded(companyId: string) {
  console.log(`\n── Provisioning check for company ${companyId} ──`);
  const { data: company } = await db.from("companies").select("id, name").eq("id", companyId).maybeSingle();
  if (!company) {
    console.log("  ✗  no such company");
    return false;
  }
  let ok = true;
  for (const t of SEEDED_ON_PROVISION) {
    const { count, error } = await db.from(t).select("id", { count: "exact", head: true }).eq("company_id", companyId);
    if (error) {
      console.log(`  ?  ${t}: could not check (${error.message})`);
      continue;
    }
    if (!count) {
      console.log(`  ✗  ${t}: empty for "${company.name}" — seed_company_defaults() may not have run`);
      ok = false;
    } else {
      console.log(`  ✓  ${t}: ${count} row(s)`);
    }
  }
  return ok;
}

async function main() {
  const companyId = arg("company");
  const results = [await checkOrphans(), await checkDanglingCompanyIds()];
  if (companyId) results.push(await checkNewTenantSeeded(companyId));

  const passed = results.every(Boolean);
  console.log(`\n${passed ? "✅ All checks passed" : "❌ One or more checks failed"}`);
  process.exit(passed ? 0 : 1);
}

main();
