import { NextRequest, NextResponse } from "next/server";
import { getSession, requireRole } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase";
import { PERMISSIONS, getAllRoleDefaults, getUserPermissions, setUserOverrides } from "@/lib/permissions";

// GET /api/permissions — admin only. Returns the full permission catalog,
// each role's configured defaults, and every user's effective permissions
// + raw overrides (so the settings UI can show "custom" badges).
//
// ?companyId=<id> lets a Platform Admin open a SPECIFIC tenant's role
// editor from the platform console (gap 4.2 — this route used to 400 for
// them since they have no company_id of their own). Non-platform-admin
// callers may only ever see their own company; the query param is ignored
// for them rather than trusted.
export async function GET(req: NextRequest) {
  const session = await getSession();
  if (!requireRole(session, ["super_admin"]) && !session?.isPlatformAdmin) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const requestedCompanyId = new URL(req.url).searchParams.get("companyId");
  const companyId = session!.isPlatformAdmin ? requestedCompanyId : session!.companyId;
  if (!companyId) {
    return NextResponse.json(
      { error: session!.isPlatformAdmin ? "companyId is required, e.g. /api/permissions?companyId=..." : "No company on this account" },
      { status: 400 }
    );
  }

  const roleDefaults = await getAllRoleDefaults(companyId);
  const { data: users } = await supabaseAdmin
    .from("users")
    .select("id, name, email, role, permission_overrides, locked_until, account_status")
    .eq("company_id", companyId)
    .is("deleted_at", null)
    .order("name");

  const usersWithPerms = await Promise.all(
    (users || []).map(async (u) => ({
      id: u.id,
      name: u.name,
      email: u.email,
      role: u.role,
      overrides: u.permission_overrides,
      effective: await getUserPermissions(u.id),
      locked: !!u.locked_until && new Date(u.locked_until) > new Date(),
      accountStatus: u.account_status,
    }))
  );

  return NextResponse.json({ companyId, permissions: PERMISSIONS, roleDefaults, users: usersWithPerms });
}

// PUT /api/permissions — admin only.
// body: { role, permission, enabled, companyId? }      → toggle a role default
// body: { userId, add?: string[], remove?: string[] }  → set a user's overrides
//
// companyId on the role-default branch is REQUIRED for platform admins
// (no company of their own) and IGNORED for everyone else — a company's
// own Super Admin can only ever write their own tenant's role_permissions
// row, closing the cross-tenant leak this table used to have when it was
// unscoped (see 0033_tenant_provisioning_defaults.sql).
export async function PUT(req: NextRequest) {
  const session = await getSession();
  if (!requireRole(session, ["super_admin"]) && !session?.isPlatformAdmin) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const body = await req.json();

  if (body.role && body.permission) {
    const companyId = session!.isPlatformAdmin ? String(body.companyId || "") : session!.companyId;
    if (!companyId) {
      return NextResponse.json(
        { error: session!.isPlatformAdmin ? "companyId is required" : "No company on this account" },
        { status: 400 }
      );
    }
    if (body.role === "super_admin") {
      return NextResponse.json({ error: "Super Admin always has every permission" }, { status: 400 });
    }
    if (!["hr_director", "hr_admin", "employee"].includes(body.role) || !PERMISSIONS.includes(body.permission)) {
      return NextResponse.json({ error: "Unknown role or permission" }, { status: 400 });
    }

    if (body.enabled) {
      await supabaseAdmin.from("role_permissions").upsert({ company_id: companyId, role: body.role, permission: body.permission });
    } else {
      await supabaseAdmin
        .from("role_permissions")
        .delete()
        .eq("company_id", companyId)
        .eq("role", body.role)
        .eq("permission", body.permission);
    }

    await supabaseAdmin.from("audit_log").insert({
      actor_id: session!.sub,
      actor_name: session!.name,
      action: "permissions.role_update",
      target: body.role,
      meta: { permission: body.permission, enabled: !!body.enabled, company_id: companyId },
      scope: session!.isPlatformAdmin ? "platform" : undefined,
    });
    return NextResponse.json({ ok: true });
  }

  if (body.userId) {
    if (!session!.isPlatformAdmin) {
      const { data: targetUser } = await supabaseAdmin.from("users").select("id, company_id").eq("id", body.userId).single();
      if (!targetUser || targetUser.company_id !== session!.companyId) {
        return NextResponse.json({ error: "User not found" }, { status: 404 });
      }
    }
    const { error } = await setUserOverrides(body.userId, { add: body.add, remove: body.remove });
    if (error) return NextResponse.json({ error: "Could not update permissions" }, { status: 500 });

    await supabaseAdmin.from("audit_log").insert({
      actor_id: session!.sub,
      actor_name: session!.name,
      action: "permissions.user_override",
      target: body.userId,
      meta: { add: body.add || [], remove: body.remove || [] },
    });
    return NextResponse.json({ ok: true });
  }

  return NextResponse.json({ error: "Nothing to update" }, { status: 400 });
}
