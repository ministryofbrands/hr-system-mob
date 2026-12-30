import { NextResponse } from "next/server";
import jwt from "jsonwebtoken";
import { supabaseAdmin, supabaseForToken } from "@/lib/supabase";

/**
 * Backend/database connectivity check. Public, read-only, no secrets in
 * the response — safe to hit from a browser, a uptime monitor, or just
 * curl while debugging a fresh Supabase connection.
 *
 * Also closes the gap flagged in the original audit: "JWT_SECRET /
 * Supabase RLS coupling is fragile — if the two secrets ever drift, RLS
 * can fail silently; needs a startup/health check that verifies they
 * match, not just a comment in .env.example." That's the `rls` check
 * below — it signs a real JWT with your app's JWT_SECRET and asks
 * PostgREST to accept it. If Supabase's Legacy JWT Secret doesn't match,
 * this is what catches it (rather than every RLS-scoped query silently
 * returning zero rows).
 */
export async function GET() {
  const checks: Record<string, { ok: boolean; detail: string }> = {};

  // 1. Are the required env vars present at all?
  const requiredEnv = ["SUPABASE_URL", "SUPABASE_SECRET_KEY", "SUPABASE_PUBLISHABLE_KEY", "JWT_SECRET"];
  const missing = requiredEnv.filter((k) => !process.env[k]);
  checks.env = missing.length
    ? { ok: false, detail: `Missing from .env.local: ${missing.join(", ")}` }
    : { ok: true, detail: "All required Supabase/JWT env vars are set." };

  if (missing.length) {
    return NextResponse.json({ ok: false, checks }, { status: 503 });
  }

  // 2. Can the service-role client actually reach the database and see
  //    the expected schema? (Catches: wrong project URL, wrong secret
  //    key, or migrations not run yet.)
  try {
    const { error, count } = await supabaseAdmin.from("users").select("id", { count: "exact", head: true });
    if (error) throw error;
    checks.database = { ok: true, detail: `Connected. ${count ?? 0} user row(s) found.` };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    const looksLikeMissingTable = /relation .* does not exist/i.test(message);
    checks.database = {
      ok: false,
      detail: looksLikeMissingTable
        ? "Connected to Supabase, but the 'users' table doesn't exist — have you run all 6 files in supabase/migrations/ yet?"
        : `Could not query the database: ${message}`,
    };
    return NextResponse.json({ ok: false, checks }, { status: 503 });
  }

  // 3. Does JWT_SECRET actually match Supabase's Legacy JWT Secret? Sign
  //    a throwaway token the same way lib/auth.ts does, then make an
  //    RLS-scoped request with it. A signature mismatch comes back as a
  //    401/"JWSError" from PostgREST; a match returns normally (possibly
  //    with 0 rows, which is still success — RLS is allowed to filter
  //    everything out for a nonexistent user).
  try {
    const probeToken = jwt.sign(
      { sub: "00000000-0000-0000-0000-000000000000", role: "authenticated", app_role: "employee", name: "health-check", email: "health-check@nexahr.local" },
      process.env.JWT_SECRET as string,
      { expiresIn: "30s" }
    );
    const { error } = await supabaseForToken(probeToken).from("users").select("id").limit(1);
    if (error) throw error;
    checks.jwtRlsMatch = { ok: true, detail: "JWT_SECRET matches Supabase's Legacy JWT Secret — RLS-scoped queries will work." };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    checks.jwtRlsMatch = {
      ok: false,
      detail: `RLS-scoped request was rejected (${message}). JWT_SECRET in .env.local likely does NOT match Supabase's Legacy JWT Secret — recheck Project Settings > API Keys > JWT Settings.`,
    };
    return NextResponse.json({ ok: false, checks }, { status: 503 });
  }

  return NextResponse.json({ ok: true, checks });
}