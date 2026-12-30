/**
 * Creates (or promotes) a single super_admin account for local development
 * / admin access — WITHOUT touching any other data. Unlike `npm run seed`,
 * this never wipes existing users.
 *
 * A super_admin with NO company (company_id null) is the platform-level
 * Super Admin — the only account that can create new tenant companies from
 * /companies. A super_admin WITH a company is just that company's own
 * top-tier admin. See supabase/migrations/0030_merge_platform_admin_into_super_admin.sql.
 *
 * Usage:
 *   npx tsx scripts/create-super-admin.ts
 *   npx tsx scripts/create-super-admin.ts --email you@example.com --name "Your Name" --password "YourOwnPassw0rd!"
 *   npx tsx scripts/create-super-admin.ts --email you@example.com --global   # detach from any company -> platform-level
 *
 * Flags (all optional):
 *   --email       defaults to mmunshif94@gmail.com
 *   --name        defaults to "Mohammed Munshif"
 *   --password    if omitted, a strong random one is generated and printed
 *                 ONCE at the end — save it, it isn't stored anywhere else.
 *   --global      clears company_id on an existing account, making it the
 *                 platform-level Super Admin. Brand-new accounts created by
 *                 this script are already global by default (no company_id
 *                 is set on insert), so --global only matters when
 *                 promoting an account that already belongs to a company.
 *
 * If an account with that email already exists, this promotes it to
 * super_admin / active instead of creating a duplicate (its password is
 * left untouched unless you explicitly pass --password, and its company_id
 * is left untouched unless you pass --global).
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

function flag(name: string): boolean {
  return process.argv.includes(`--${name}`);
}

function generatePassword(): string {
  // 16 random bytes -> base64, then guarantee at least one of each required
  // class so it always passes checkPasswordStrength regardless of what the
  // random draw happened to produce.
  const random = crypto.randomBytes(16).toString("base64").replace(/[+/=]/g, "x");
  const candidate = `Nx${random}9!`;
  return checkPasswordStrength(candidate).ok ? candidate : `Nx${random}Aa9!`;
}

async function main() {
  if (!SUPABASE_URL || !SUPABASE_SECRET_KEY) {
    throw new Error(
      "Set SUPABASE_URL and SUPABASE_SECRET_KEY in .env.local first (see .env.example) — this script needs the service-role key to bypass RLS."
    );
  }

  const email = (arg("email") || "mmunshif94@gmail.com").toLowerCase().trim();
  const name = arg("name") || "Mohammed Munshif";
  const passwordArg = arg("password");
  const generated = !passwordArg;
  const password = passwordArg || generatePassword();

  const strength = checkPasswordStrength(password);
  if (!strength.ok) {
    throw new Error(`--password rejected: ${strength.message}`);
  }

  const db = createClient(SUPABASE_URL, SUPABASE_SECRET_KEY, { auth: { persistSession: false } });
  const passwordHash = await bcrypt.hash(password, 10);

  const { data: existing } = await db.from("users").select("id, role, auth_user_id").eq("email", email).maybeSingle();

  let userId: string;
  let authUserId: string | null = existing?.auth_user_id ?? null;

  if (existing) {
    console.log(`Account for ${email} already exists (current role: ${existing.role}). Promoting to super_admin...`);
    const update: Record<string, unknown> = {
      role: "super_admin",
      account_status: "active",
      email_verified: true,
      deleted_at: null,
      archived_by: null,
      archive_reason: null,
      failed_login_attempts: 0,
      locked_until: null,
    };
    if (passwordArg) update.password_hash = passwordHash; // only touch password if explicitly given
    if (flag("global")) update.company_id = null; // detach -> platform-level Super Admin
    const { error } = await db.from("users").update(update).eq("id", existing.id);
    if (error) throw error;
    userId = existing.id;
  } else {
    console.log(`Creating new super_admin account for ${email}...`);
    const { data: created, error } = await db
      .from("users")
      .insert({
        name,
        email,
        password_hash: passwordHash,
        role: "super_admin",
        department: "Engineering",
        title: "Developer / System Administrator",
        account_status: "active",
        email_verified: true,
      })
      .select("id")
      .single();
    if (error || !created) throw error;
    userId = created.id;
  }

  // Best-effort mirror into Supabase Auth (Authentication -> Users tab),
  // same as the app itself does — see lib/supabase-auth-sync.ts.
  try {
    if (authUserId) {
      if (passwordArg) {
        await db.auth.admin.updateUserById(authUserId, { password, email_confirm: true });
      }
    } else {
      const { data: authUser, error: authErr } = await db.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
        user_metadata: { name, role: "super_admin", department: "Engineering", title: "Developer / System Administrator" },
      });
      if (!authErr && authUser.user) {
        authUserId = authUser.user.id;
        await db.from("users").update({ auth_user_id: authUserId }).eq("id", userId);
      } else if (authErr && !authErr.message.includes("already been registered")) {
        console.warn("Supabase Auth mirror skipped:", authErr.message);
      }
    }
  } catch (err) {
    console.warn("Supabase Auth mirror skipped (non-fatal):", err instanceof Error ? err.message : err);
  }

  console.log("\n✅ Done.");
  console.log(`   Email:    ${email}`);
  console.log(`   Role:     super_admin`);
  console.log(`   User ID:  ${userId}`);
  if (generated) {
    console.log(`   Password: ${password}`);
    console.log("\n   ^ Save this now — it is not stored anywhere and won't be shown again.");
  } else {
    console.log("   Password: (the one you passed in --password)");
  }
  console.log("\nLog in at /login with the email/password above.");
  console.log("If this account has no company, it's the platform-level Super Admin — you'll land on /companies to create tenant companies.");
}

main().catch((err) => {
  console.error("\n❌ Failed:", err instanceof Error ? err.message : err);
  process.exit(1);
});
