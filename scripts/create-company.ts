/**
 * Creates a new tenant company AND its first super_admin account in one
 * step. This is the platform-level-Super-Admin-side equivalent of
 * create-super-admin.ts, for onboarding a brand new customer.
 *
 * Usage:
 *   npx tsx scripts/create-company.ts --company "Acme Pvt Ltd" --email admin@acme.com --name "Acme Admin"
 *   npx tsx scripts/create-company.ts --company "Acme Pvt Ltd" --email admin@acme.com --name "Acme Admin" --password "SomePassw0rd!"
 *
 * Flags:
 *   --company     required. Company display name (must be unique).
 *   --email       required. Email for the company's first super_admin.
 *   --name        required. Full name for that account.
 *   --password    optional. If omitted, a strong random one is generated
 *                 and printed ONCE at the end — save it.
 */
import { config } from "dotenv"; config({ path: ".env.local" });
import crypto from "crypto";
import bcrypt from "bcryptjs";
import { createClient } from "@supabase/supabase-js";
import { checkPasswordStrength } from "../lib/password-policy";

const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_SECRET_KEY = process.env.SUPABASE_SECRET_KEY;

function arg(name: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  return i !== -1 ? process.argv[i + 1] : undefined;
}

function generatePassword(): string {
  const random = crypto.randomBytes(16).toString("base64").replace(/[+/=]/g, "x");
  const candidate = `Nx${random}9!`;
  return checkPasswordStrength(candidate).ok ? candidate : `Nx${random}Aa9!`;
}

async function main() {
  if (!SUPABASE_URL || !SUPABASE_SECRET_KEY) {
    throw new Error("Set SUPABASE_URL and SUPABASE_SECRET_KEY in .env.local first (see .env.example).");
  }

  const companyName = arg("company");
  const email = arg("email")?.toLowerCase().trim();
  const name = arg("name");
  const passwordArg = arg("password");

  if (!companyName || !email || !name) {
    throw new Error("Usage: npx tsx scripts/create-company.ts --company \"Acme Pvt Ltd\" --email admin@acme.com --name \"Acme Admin\"");
  }

  const generated = !passwordArg;
  const password = passwordArg || generatePassword();
  const strength = checkPasswordStrength(password);
  if (!strength.ok) throw new Error(`--password rejected: ${strength.message}`);

  const db = createClient(SUPABASE_URL, SUPABASE_SECRET_KEY, { auth: { persistSession: false } });

  const { data: existingCompany } = await db
    .from("companies")
    .select("id")
    .ilike("name", companyName)
    .maybeSingle();
  if (existingCompany) {
    throw new Error(`A company named "${companyName}" already exists (id: ${existingCompany.id}). Pick a different name.`);
  }

  const { data: existingUser } = await db.from("users").select("id").eq("email", email).maybeSingle();
  if (existingUser) {
    throw new Error(`An account already exists for ${email}. Use a different email for this company's admin.`);
  }

  console.log(`Creating company "${companyName}"...`);
  const { data: company, error: companyErr } = await db
    .from("companies")
    .insert({ name: companyName, plan: "trial" })
    .select("id")
    .single();
  if (companyErr || !company) throw companyErr;

  console.log(`Creating super_admin account for ${email}...`);
  const passwordHash = await bcrypt.hash(password, 10);
  const { data: user, error: userErr } = await db
    .from("users")
    .insert({
      name,
      email,
      password_hash: passwordHash,
      role: "super_admin",
      company_id: company.id,
      department: "Administration",
      title: "Super Admin",
      account_status: "active",
      email_verified: true,
    })
    .select("id")
    .single();
  if (userErr || !user) {
    // Roll back the company row so a failed run doesn't leave an orphaned tenant.
    await db.from("companies").delete().eq("id", company.id);
    throw userErr;
  }

  // Best-effort mirror into Supabase Auth, same as create-super-admin.ts.
  try {
    const { data: authUser, error: authErr } = await db.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { name, role: "super_admin", company_id: company.id },
    });
    if (!authErr && authUser.user) {
      await db.from("users").update({ auth_user_id: authUser.user.id }).eq("id", user.id);
    } else if (authErr && !authErr.message.includes("already been registered")) {
      console.warn("Supabase Auth mirror skipped:", authErr.message);
    }
  } catch (err) {
    console.warn("Supabase Auth mirror skipped (non-fatal):", err instanceof Error ? err.message : err);
  }

  // Same starter data the /api/companies route seeds — see
  // supabase/migrations/0033_tenant_provisioning_defaults.sql. Best-effort:
  // doesn't roll back the tenant if this fails, but is reported clearly.
  const { error: seedErr } = await db.rpc("seed_company_defaults", { p_company_id: company.id, p_actor: user.id });
  if (seedErr) {
    console.warn(`⚠️  Default departments/leave types/holidays/shifts/permissions were NOT seeded: ${seedErr.message}`);
    console.warn("   You can retry with: select seed_company_defaults('" + company.id + "');");
  }

  console.log("\n✅ Done.");
  console.log(`   Company:  ${companyName} (id: ${company.id})`);
  console.log(`   Admin:    ${name} <${email}>`);
  console.log(`   Role:     super_admin`);
  if (generated) {
    console.log(`   Password: ${password}`);
    console.log("\n   ^ Save this now — it is not stored anywhere and won't be shown again.");
  } else {
    console.log("   Password: (the one you passed in --password)");
  }
  console.log("\nThey can log in at /login with the email/password above.");
}

main().catch((err) => {
  console.error("\n❌ Failed:", err instanceof Error ? err.message : err);
  process.exit(1);
});
