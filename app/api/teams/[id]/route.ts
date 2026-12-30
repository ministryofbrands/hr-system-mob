import { NextRequest, NextResponse } from "next/server";
import { getSession, requireRole } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase";
import { notify } from "@/lib/notify";

const HR_TIER = ["hr_admin", "hr_director", "super_admin"] as const;

// GET /api/teams/[id] — team detail with full member roster.
export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { id } = await params;

  const { data: team, error } = await supabaseAdmin
    .from("teams")
    .select("*, lead:users!teams_lead_id_fkey(id, name, title, avatar_color, avatar_url, role)")
    .eq("id", id)
    .single();
  if (error || !team) return NextResponse.json({ error: "Team not found" }, { status: 404 });
  if (!session.isPlatformAdmin && team.company_id !== session.companyId) {
    return NextResponse.json({ error: "Team not found" }, { status: 404 });
  }

  const { data: members } = await supabaseAdmin
    .from("team_members")
    .select("added_at, employee:users!team_members_user_id_fkey(id, name, email, title, department, avatar_color, avatar_url, role)")
    .eq("team_id", id)
    .order("added_at", { ascending: true });

  // A super_admin lead/member is invisible to anyone but another
  // super_admin — same rule as the employees directory.
  const hideSuperAdmin = session.role !== "super_admin";
  const visibleTeam = hideSuperAdmin && (team as any).lead?.role === "super_admin" ? { ...team, lead: null } : team;
  const visibleMembers = hideSuperAdmin
    ? (members || []).filter((m: any) => m.employee?.role !== "super_admin")
    : members || [];

  return NextResponse.json({ team: visibleTeam, members: visibleMembers });
}

// PATCH /api/teams/[id] — rename, re-describe, or reassign the lead.
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!requireRole(session, [...HR_TIER])) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const { id } = await params;

  const { name, department, description, leadId } = await req.json().catch(() => ({}));
  const { data: existing } = await supabaseAdmin.from("teams").select("id, name, lead_id, company_id").eq("id", id).single();
  if (!existing) return NextResponse.json({ error: "Team not found" }, { status: 404 });
  if (!session!.isPlatformAdmin && existing.company_id !== session!.companyId) {
    return NextResponse.json({ error: "Team not found" }, { status: 404 });
  }

  const patch: Record<string, unknown> = {};
  if (name !== undefined) patch.name = name.trim();
  if (department !== undefined) patch.department = department.trim();
  if (description !== undefined) patch.description = description.trim();
  if (leadId !== undefined) patch.lead_id = leadId || null;

  const { data: team, error } = await supabaseAdmin
    .from("teams")
    .update(patch)
    .eq("id", id)
    .select("*, lead:users!teams_lead_id_fkey(id, name, title, avatar_color, avatar_url)")
    .single();
  if (error || !team) return NextResponse.json({ error: "Could not update team" }, { status: 500 });

  if (leadId !== undefined && leadId && leadId !== existing.lead_id) {
    await notify(leadId, "You're now a team lead", `${session!.name} made you the lead of "${team.name}".`);
  }

  return NextResponse.json({ team });
}

// DELETE /api/teams/[id] — disbands the team; memberships cascade-delete.
export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!requireRole(session, [...HR_TIER])) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const { id } = await params;
  const { data: existing } = await supabaseAdmin.from("teams").select("id, company_id").eq("id", id).single();
  if (!existing) return NextResponse.json({ error: "Team not found" }, { status: 404 });
  if (!session!.isPlatformAdmin && existing.company_id !== session!.companyId) {
    return NextResponse.json({ error: "Team not found" }, { status: 404 });
  }

  const { error } = await supabaseAdmin.from("teams").delete().eq("id", id);
  if (error) return NextResponse.json({ error: "Could not delete team" }, { status: 500 });

  await supabaseAdmin
    .from("audit_log")
    .insert({ actor_id: session!.sub, actor_name: session!.name, action: "team.delete", target: id, meta: {} });

  return NextResponse.json({ ok: true });
}
