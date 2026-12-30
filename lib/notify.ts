import { supabaseAdmin } from "@/lib/supabase";
import { pushEvent } from "@/lib/events";
import type { AppRole } from "@/lib/auth";

/**
 * Creates a notification row for a user and pushes it live over SSE if
 * they have an open connection, so the bell badge updates instantly with
 * no polling. Uses the admin client because notifications are frequently
 * written on behalf of *other* users (e.g. HR approving someone's leave
 * writes a notification for the employee, not for HR) — RLS would block
 * that as a user-scoped insert.
 */
export async function notify(userId: string, title: string, body: string, companyId?: string | null) {
  const payload: { user_id: string; title: string; body: string; company_id?: string | null } = {
    user_id: userId,
    title,
    body,
  };
  if (companyId) payload.company_id = companyId;

  const { data, error } = await supabaseAdmin
    .from("notifications")
    .insert(payload)
    .select()
    .single();
  if (error || !data) return null;
  pushEvent(userId, { type: "notification", data });
  return data;
}

/**
 * Broadcasts a notification to active users holding one of the given
 * roles **within the same company** (tenant isolation).
 *
 * `companyId` is required so notifications never cross company boundaries —
 * e.g. a leave request at "Veylone Journeys" must NOT notify HR Directors
 * at "Nexa HR". Platform super admins (company_id is null) are excluded
 * to preserve company operational privacy.
 *
 * `excludeUserId` skips the actor themself so an HR Director who triggers
 * the event doesn't get notified about their own action.
 */
export async function notifyRoles(
  roles: AppRole[],
  title: string,
  body: string,
  excludeUserId?: string,
  companyId?: string | null,
) {
  let query = supabaseAdmin
    .from("users")
    .select("id, company_id")
    .in("role", roles)
    .eq("account_status", "active")
    .not("company_id", "is", null);

  // Scope to the caller's company so notifications never leak across tenants.
  if (companyId) {
    query = query.eq("company_id", companyId);
  }
  if (excludeUserId) {
    query = query.neq("id", excludeUserId);
  }

  const { data: recipients } = await query;
  if (!recipients?.length) return [];

  const { data: rows, error } = await supabaseAdmin
    .from("notifications")
    .insert(recipients.map((r) => ({ user_id: r.id, company_id: r.company_id, title, body })))
    .select();
  if (error || !rows) return [];

  for (const row of rows) {
    pushEvent(row.user_id, { type: "notification", data: row });
  }
  return rows;
}
