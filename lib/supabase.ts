import { createClient, type SupabaseClient } from "@supabase/supabase-js";

function env(name: string): string {
  const value = process.env[name];
  if (!value) {
    // Thrown lazily (on first real use), not at module load — so `next
    // build` can still statically analyze routes without a live .env.local,
    // and the error message is clear at runtime instead of a cryptic
    // "supabaseUrl is required" from inside the SDK.
    throw new Error(
      `[nexahr] ${name} is not set. Add it to .env.local — see .env.example for where to find it in your Supabase project.`
    );
  }
  return value;
}

type GlobalWithSupabase = typeof global & { _nexahrSupabaseAdmin?: SupabaseClient };
const g = global as GlobalWithSupabase;

function createAdminClient(): SupabaseClient {
  return createClient(env("SUPABASE_URL"), env("SUPABASE_SECRET_KEY"), {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

/**
 * Full-access client using the secret key. Bypasses Row-Level Security
 * entirely — only ever use this after an explicit role check in
 * application code (see lib/auth.ts `requireRole`). Used for admin-only
 * operations (onboarding, approvals, org-wide analytics, audit log) where
 * a single query legitimately needs to see/touch rows across all users.
 *
 * Lazily constructed on first use (a Proxy, not a real client, until you
 * actually call a method on it) so importing this module never throws —
 * only actually querying it without SUPABASE_* env vars set does.
 */
export const supabaseAdmin: SupabaseClient = new Proxy({} as SupabaseClient, {
  get(_target, prop, receiver) {
    const client = g._nexahrSupabaseAdmin ?? (g._nexahrSupabaseAdmin = createAdminClient());
    return Reflect.get(client as object, prop, receiver);
  },
});

/**
 * Per-request client scoped to the signed-in user's own JWT. Uses the
 * publishable key on the `apikey` header + the user's own signed session
 * JWT as the `Authorization: Bearer` token, so every query goes through
 * Postgres Row-Level Security as that specific user — this is the real
 * enforcement layer, not just a convenience wrapper.
 *
 * Requires the Supabase project's (Legacy) JWT Secret to match JWT_SECRET
 * in .env.local — see README.md for the exact dashboard steps.
 */
export function supabaseForToken(token: string): SupabaseClient {
  return createClient(env("SUPABASE_URL"), env("SUPABASE_PUBLISHABLE_KEY"), {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${token}` } },
  });
}
