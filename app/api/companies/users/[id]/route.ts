import { NextRequest, NextResponse } from "next/server";
import { getSession, requirePlatformAdmin } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase";

// PATCH /api/companies/users/[id] — lock/unlock any user in any tenant.
// Platform Super Admin only. Mirrors the exact lock/unlock mechanism
// already used in app/api/employees/[id]/route.ts (a far-future
// locked_until, independent of the login route's own 15-minute auto
// lockout) so behavior is identical whether a company's own HR Director
// locks someone or the platform admin does it cross-tenant.
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!requirePlatformAdmin(session)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const { id } = await params;

  const body = await req.json().catch(() => null);
  const action = body?.action;
  if (!["lock", "unlock"].includes(action)) {
    return NextResponse.json({ error: "action must be 'lock' or 'unlock'" }, { status: 400 });
  }

  const { data: targetUser } = await supabaseAdmin.from("users").select("id, role, company_id").eq("id", id).maybeSingle();
  if (!targetUser) return NextResponse.json({ error: "User not found" }, { status: 404 });
  if (id === session!.sub) return NextResponse.json({ error: "You can't lock your own account" }, { status: 400 });

  const update =
    action === "lock"
      ? { locked_until: "2099-12-31T23:59:59.000Z" }
      : { locked_until: null, failed_login_attempts: 0 };

  const { error } = await supabaseAdmin.from("users").update(update).eq("id", id);
  if (error) return NextResponse.json({ error: `Could not ${action} account` }, { status: 500 });

  await supabaseAdmin.from("audit_log").insert({
    actor_id: session!.sub,
    actor_name: session!.name,
    action: `platform.user_${action}`,
    target: id,
    meta: { reason: typeof body?.reason === "string" ? body.reason.trim() : null, company_id: targetUser.company_id },
    scope: "platform",
  });

  return NextResponse.json({ ok: true });
}
