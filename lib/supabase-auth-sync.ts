import { createClient } from "@supabase/supabase-js";
import { supabaseAdmin } from "@/lib/supabase";

/**
 * NexaHR keeps its own session cookie + bcrypt hash in public.users — that
 * remains the source of truth for who's logged in (see lib/auth.ts). The
 * functions below are a best-effort *mirror* into Supabase's built-in
 * Authentication system (auth.users), purely so that:
 *   1. every NexaHR account is visible under Authentication -> Users in
 *      the Supabase dashboard, and
 *   2. "Last sign in" there reflects real NexaHR logins.
 *
 * Every function here swallows its own errors and never throws — a hiccup
 * syncing to Supabase Auth (e.g. env vars not set yet, or a rate limit)
 * must never block registration or login, which work off public.users
 * regardless.
 */

let anonClient: ReturnType<typeof createClient> | null = null;
function getAnonClient() {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) return null;
  if (!anonClient) {
    anonClient = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  }
  return anonClient;
}

/** Create the mirrored auth.users record for a brand-new NexaHR account.
 *  Returns the new auth.users id (to store as users.auth_user_id), or
 *  null if the sync couldn't complete. */
export async function createAuthUser(opts: {
  email: string;
  password: string;
  name: string;
  role: string;
  department: string;
  title: string;
  emailConfirmed: boolean;
}): Promise<string | null> {
  try {
    const { data, error } = await supabaseAdmin.auth.admin.createUser({
      email: opts.email,
      password: opts.password,
      email_confirm: opts.emailConfirmed,
      user_metadata: { name: opts.name, role: opts.role, department: opts.department, title: opts.title },
    });
    if (error || !data.user) {
      console.error("[supabase-auth-sync] createUser failed:", error?.message);
      return null;
    }
    return data.user.id;
  } catch (err) {
    console.error("[supabase-auth-sync] createUser threw:", err);
    return null;
  }
}

/** Mark the mirrored auth.users record's email as confirmed — call
 *  alongside NexaHR's own email_verified flag. */
export async function confirmAuthUserEmail(authUserId: string): Promise<void> {
  try {
    const { error } = await supabaseAdmin.auth.admin.updateUserById(authUserId, { email_confirm: true });
    if (error) console.error("[supabase-auth-sync] confirmEmail failed:", error.message);
  } catch (err) {
    console.error("[supabase-auth-sync] confirmEmail threw:", err);
  }
}

/** Keep the mirrored auth.users password in step with a NexaHR password
 *  change/reset, so future sign-ins stay recordable via recordAuthLogin. */
export async function updateAuthUserPassword(authUserId: string, password: string): Promise<void> {
  try {
    const { error } = await supabaseAdmin.auth.admin.updateUserById(authUserId, { password });
    if (error) console.error("[supabase-auth-sync] updatePassword failed:", error.message);
  } catch (err) {
    console.error("[supabase-auth-sync] updatePassword threw:", err);
  }
}

/** Fire on every successful NexaHR login so the account's "Last sign in"
 *  timestamp in the Supabase Authentication dashboard reflects real
 *  activity. Uses the publishable key, same as a normal client sign-in —
 *  the resulting Supabase session is discarded; NexaHR's own cookie
 *  (set by the caller) is what actually authenticates the browser. */
export async function recordAuthLogin(email: string, password: string): Promise<void> {
  const client = getAnonClient();
  if (!client) return;
  try {
    const { error } = await client.auth.signInWithPassword({ email, password });
    if (error) console.error("[supabase-auth-sync] recordLogin failed:", error.message);
  } catch (err) {
    console.error("[supabase-auth-sync] recordLogin threw:", err);
  }
}
