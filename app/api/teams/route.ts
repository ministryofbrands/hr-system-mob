import { NextRequest, NextResponse } from "next/server";
import { getSession, requireRole } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase";
import { notify } from "@/lib/notify";

const HR_TIER = ["hr_admin", "hr_director", "super_admin"] as const;

// GET /api/teams — every team with its lead and member count. Readable by
// anyone signed in (matches the teams_select RLS policy) so an employee's
// own "which team am I on" lookups work without needing HR access.
export async function GET() {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!session.companyId) return NextResponse.json({ error: "Platform admins don't have teams" }, { status: 400 });

  const { data: teams, error } = await supabaseAdmin
    .from("teams")
    .select("*, lead:users!teams_lead_id_fkey(id, name, title, avatar_color, avatar_url, role), members:team_members(user_id)")
    .eq("company_id", session.companyId)
    .order("created_at", { ascending: false });
  if (error) return NextResponse.json({ error: "Could not load teams" }, { status: 500 });

  const hideSuperAdmin = session.role !== "super_admin";
  const shaped = (teams || []).map((t: any) => ({
    ...t,
    lead: hideSuperAdmin && t.lead?.role === "super_admin" ? null : t.lead,
    memberCount: t.members?.length ?? 0,
    members: undefined,
  }));
  return NextResponse.json({ teams: shaped });
}

// POST /api/teams — HR Admin/Director/Super Admin create a new team with an
// optional lead. The lead (if set) gets notified they've been put in charge.
export async function POST(req: NextRequest) {
  const session = await getSession();
  if (!requireRole(session, [...HR_TIER])) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  if (!session!.companyId) return NextResponse.json({ error: "Platform admins can't create teams directly" }, { status: 400 });

  const { name, department, description, leadId } = await req.json().catch(() => ({}));
  if (!name?.trim()) return NextResponse.json({ error: "Team name is required" }, { status: 400 });

  const { data: team, error } = await supabaseAdmin
    .from("teams")
    .insert({
      name: name.trim(),
      department: department?.trim() || "General",
      description: description?.trim() || "",
      lead_id: leadId || null,
      created_by: session!.sub,
      company_id: session!.companyId,
    })
    .select("*, lead:users!teams_lead_id_fkey(id, name, title, avatar_color, avatar_url)")
    .single();
  if (error || !team) return NextResponse.json({ error: "Could not create team" }, { status: 500 });

  if (leadId) {
    await notify(leadId, "You're now a team lead", `${session!.name} made you the lead of "${team.name}".`);
  }
  await supabaseAdmin
    .from("audit_log")
    .insert({ actor_id: session!.sub, actor_name: session!.name, action: "team.create", target: team.id, meta: { name: team.name } });

  return NextResponse.json({ team: { ...team, memberCount: 0 } }, { status: 201 });
}
