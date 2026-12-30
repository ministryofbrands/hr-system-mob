/**
 * Prints every field that /api/auth/login checks, for one account —
 * so you can see exactly why a login is being rejected without guessing.
 *
 * Usage:
 *   npx tsx scripts/diag-account.ts --email mmunshif94@gmail.com
 */
import { config } from "dotenv"; config({ path: ".env.local" });
import { createClient } from "@supabase/supabase-js";

function arg(name: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  return i !== -1 ? process.argv[i + 1] : undefined;
}

async function main() {
  const email = (arg("email") || "mmunshif94@gmail.com").toLowerCase().trim();

  if (!process.env.SUPABASE_URL || !process.env.SUPABASE_SECRET_KEY) {
    throw new Error("SUPABASE_URL / SUPABASE_SECRET_KEY not set in .env.local");
  }

  const db = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SECRET_KEY, {
    auth: { persistSession: false },
  });

  const { data: rows, error } = await db
    .from("users")
    .select(
      "id, email, name, role, account_status, email_verified, mfa_enabled, deleted_at, locked_until, failed_login_attempts, created_at, updated_at"
    )
    .ilike("email", email);

  if (error) {
    console.log("Query error:", error.message);
    return;
  }

  if (!rows || rows.length === 0) {
    console.log(`No account found with email "${email}".`);
    console.log("-> This is why login says 'Invalid email or password': the row doesn't exist.");
    console.log("   Re-run create-super-admin.ts and check it prints 'Creating new...' not 'already exists'.");
    return;
  }

  if (rows.length > 1) {
    console.log(`⚠️  ${rows.length} accounts share this email (case-insensitive match) — that alone can break login:`);
  }

  for (const u of rows) {
    console.log("----------------------------------------");
    console.log("id:                   ", u.id);
    console.log("email (exact stored): ", JSON.stringify(u.email));
    console.log("name:                 ", u.name);
    console.log("role:                 ", u.role);
    console.log("account_status:       ", u.account_status, u.account_status !== "active" ? "  <-- must be 'active'" : "");
    console.log("email_verified:       ", u.email_verified, u.email_verified !== true ? "  <-- must be true" : "");
    console.log("mfa_enabled:          ", u.mfa_enabled);
    console.log("deleted_at:           ", u.deleted_at, u.deleted_at ? "  <-- must be null" : "");
    console.log("locked_until:         ", u.locked_until, u.locked_until && new Date(u.locked_until) > new Date() ? "  <-- ACCOUNT IS CURRENTLY LOCKED" : "");
    console.log("failed_login_attempts:", u.failed_login_attempts);
  }
  console.log("----------------------------------------");
  console.log("Note: this script cannot tell you if the PASSWORD itself is right —");
  console.log("only that the account is in a state where a correct password would work.");
  console.log("If everything above looks fine, the password you're typing just doesn't match.");
}

main().catch((err) => {
  console.error("Failed:", err instanceof Error ? err.message : err);
  process.exit(1);
});
