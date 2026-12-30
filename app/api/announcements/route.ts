import { NextRequest, NextResponse } from "next/server";
import { getSession, requireRole, type AppRole } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase";
import { notifyRoles, notify } from "@/lib/notify";

const ALL_ROLES: AppRole[] = ["super_admin", "hr_director", "hr_admin", "employee"];

// GET /api/announcements — active (non-expired) announcements targeted at
// the signed-in user's role OR addressed to them specifically by user ID.
export async function GET() {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!session.companyId) return NextResponse.json({ announcements: [] });

  const now = new Date().toISOString();

  // Fetch both: role-targeted and user-targeted announcements for this company
  const { data, error } = await supabaseAdmin
    .from("announcements")
    .select("*, author:users!announcements_created_by_fkey(id, name)")
    .eq("company_id", session.companyId)
    .or(`expires_at.is.null,expires_at.gt.${now}`)
    .order("created_at", { ascending: false })
    .limit(20);

  if (error) return NextResponse.json({ error: "Could not load announcements" }, { status: 500 });

  // Filter: show if role is targeted OR if this user is the specific target
  const visible = (data || []).filter((a: any) => {
    const roleMatch = Array.isArray(a.roles) && a.roles.includes(session.role);
    const userMatch = a.target_user_id === session.sub;
    return roleMatch || userMatch;
  });

  return NextResponse.json({ announcements: visible });
}

// POST /api/announcements — HR Director / Super Admin post a role-targeted
// banner (keeps the sidebar channel trustworthy) and everyone targeted
// gets a notification too, so it isn't easy to miss.
// Optionally accepts targetUserId to address a specific employee directly.
export async function POST(req: NextRequest) {
  const session = await getSession();
  if (!requireRole(session, ["hr_director", "super_admin"])) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  if (!session!.companyId) {
    return NextResponse.json({ error: "Platform admins can't post company announcements" }, { status: 400 });
  }

  const { title, body, roles, expiresAt, targetUserId } = await req.json().catch(() => ({}));
  if (!title?.trim() || !body?.trim()) {
    return NextResponse.json({ error: "Title and message are required" }, { status: 400 });
  }

  // If a specific user is targeted, roles can be empty (announcement is personal)
  const targetRoles: AppRole[] = Array.isArray(roles) && roles.length
    ? roles.filter((r: string): r is AppRole => ALL_ROLES.includes(r as AppRole))
    : (targetUserId ? [] : ALL_ROLES);

  // Validate target user belongs to same company
  let resolvedTargetUserId: string | null = null;
  if (targetUserId) {
    const { data: empUser } = await supabaseAdmin
      .from("users")
      .select("id, name, company_id")
      .eq("id", targetUserId)
      .eq("company_id", session!.companyId)
      .single();
    if (!empUser) {
      return NextResponse.json({ error: "Employee not found in your company" }, { status: 404 });
    }
    resolvedTargetUserId = empUser.id;
  }

  const { data: announcement, error } = await supabaseAdmin
    .from("announcements")
    .insert({
      title: title.trim(),
      body: body.trim(),
      roles: targetRoles.length > 0 ? targetRoles : ["employee"], // needs at least one role in the array for schema
      target_user_id: resolvedTargetUserId,
      created_by: session!.sub,
      company_id: session!.companyId,
      expires_at: expiresAt || null,
    })
    .select("*, author:users!announcements_created_by_fkey(id, name)")
    .single();
  if (error || !announcement) return NextResponse.json({ error: "Could not post announcement" }, { status: 500 });

  // Notify by role (if roles were selected)
  if (targetRoles.length > 0) {
    await notifyRoles(targetRoles, `Announcement: ${announcement.title}`, announcement.body, session!.sub, session!.companyId);
  }

  // Notify the specific employee directly
  if (resolvedTargetUserId) {
    await notify(
      resolvedTargetUserId,
      `Announcement for you: ${announcement.title}`,
      announcement.body,
      session!.companyId,
    );
  }

  await supabaseAdmin.from("audit_log").insert({
    actor_id: session!.sub,
    actor_name: session!.name,
    action: "announcement.create",
    target: announcement.id,
    meta: { title: announcement.title, roles: targetRoles, targetUserId: resolvedTargetUserId },
  });

  return NextResponse.json({ announcement }, { status: 201 });
}
