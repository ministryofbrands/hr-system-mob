import { NextRequest, NextResponse } from "next/server";
import { getSession, requirePlatformAdmin } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase";

// PATCH /api/companies/[id]/admins/[adminId] — lock or unlock one of a
// tenant's super_admin accounts from the platform Companies console. Uses
// the same far-future locked_until convention as the admin "lock" action on
// /api/employees/[id] (indefinite, until explicitly unlocked) so the login
// route's existing check enforces it with no extra plumbing. This is
// account-level (this one person's login), distinct from the company-level
// plan status handled by /api/companies/[id]. Platform admin only.
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string; adminId: string }> }) {
  const session = await getSession();
  if (!requirePlatformAdmin(session)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const { id, adminId } = await params;

  const body = await req.json().catch(() => null);
  const action = body?.action;
  if (action !== "lock" && action !== "unlock") {
    return NextResponse.json({ error: "action must be 'lock' or 'unlock'" }, { status: 400 });
  }

  const { data: admin } = await supabaseAdmin
    .from("users")
    .select("id, name, email, role, account_status, locked_until, company_id")
    .eq("id", adminId)
    .eq("company_id", id)
    .single();
  if (!admin) return NextResponse.json({ error: "Admin not found on this company" }, { status: 404 });

  const isLocked = !!admin.locked_until && new Date(admin.locked_until).getFullYear() >= 2099;

  if (action === "lock") {
    if (!isLocked) {
      // Never allow a tenant to be left with zero usable super_admins —
      // that would lock the client out of their own account entirely.
      const { data: peers } = await supabaseAdmin
        .from("users")
        .select("id, locked_until, account_status")
        .eq("company_id", id)
        .eq("role", "super_admin")
        .eq("account_status", "active");
      const activeUnlockedCount = (peers || []).filter(
        (p) => !(p.locked_until && new Date(p.locked_until).getFullYear() >= 2099)
      ).length;
      if (activeUnlockedCount <= 1) {
        return NextResponse.json(
          { error: "Can't lock the only active admin on this company. Add another admin first." },
          { status: 409 }
        );
      }
    }
    const { error } = await supabaseAdmin.from("users").update({ locked_until: "2099-12-31T23:59:59.000Z" }).eq("id", adminId);
    if (error) return NextResponse.json({ error: "Could not lock admin" }, { status: 500 });
  } else {
    const { error } = await supabaseAdmin
      .from("users")
      .update({ locked_until: null, failed_login_attempts: 0 })
      .eq("id", adminId);
    if (error) return NextResponse.json({ error: "Could not unlock admin" }, { status: 500 });
  }

  const { data: updated } = await supabaseAdmin
    .from("users")
    .select("id, name, email, account_status, locked_until, created_at")
    .eq("id", adminId)
    .single();

  await supabaseAdmin.from("audit_log").insert({
    actor_id: session!.sub,
    actor_name: session!.name,
    action: action === "lock" ? "companies.admin_locked" : "companies.admin_unlocked",
    target: id,
    meta: { admin_email: admin.email, admin_id: adminId },
    scope: "platform",
  });

  return NextResponse.json({ admin: updated });
}
