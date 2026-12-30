import { NextRequest, NextResponse } from "next/server";
import { getSession, requireRole } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase";
import { notify } from "@/lib/notify";

const HR_TIER = ["hr_admin", "hr_director", "super_admin"] as const;

// POST /api/teams/[id]/members — assign one or more employees into this
// team ("group/team allocation"). team_members has one-team-per-user
// enforced by a unique index, so an employee moving teams is handled by
// clearing any existing membership row first rather than erroring out.
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!requireRole(session, [...HR_TIER])) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const { id } = await params;

  const body = await req.json().catch(() => ({}));
  const userIds: string[] = Array.isArray(body.userIds) ? body.userIds : body.userId ? [body.userId] : [];
  if (userIds.length === 0) return NextResponse.json({ error: "No employees selected" }, { status: 400 });

  const { data: team } = await supabaseAdmin.from("teams").select("id, name, company_id").eq("id", id).single();
  if (!team) return NextResponse.json({ error: "Team not found" }, { status: 404 });
  if (!session!.isPlatformAdmin && team.company_id !== session!.companyId) {
    return NextResponse.json({ error: "Team not found" }, { status: 404 });
  }

  const { data: validUsers } = await supabaseAdmin.from("users").select("id").in("id", userIds).eq("company_id", team.company_id);
  const validUserIds = (validUsers || []).map((u) => u.id);
  if (validUserIds.length === 0) return NextResponse.json({ error: "No valid employees selected" }, { status: 400 });

  await supabaseAdmin.from("team_members").delete().in("user_id", validUserIds);

  const { data: rows, error } = await supabaseAdmin
    .from("team_members")
    .insert(validUserIds.map((userId) => ({ team_id: id, user_id: userId, added_by: session!.sub, company_id: team.company_id })))
    .select("user_id");
  if (error) return NextResponse.json({ error: "Could not add member(s)" }, { status: 500 });

  for (const userId of validUserIds) {
    await notify(userId, "Added to a team", `${session!.name} added you to "${team.name}".`);
  }

  return NextResponse.json({ ok: true, added: rows?.length ?? 0 });
}

// DELETE /api/teams/[id]/members?userId=... — remove one employee from the team.
export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!requireRole(session, [...HR_TIER])) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const { id } = await params;
  const userId = req.nextUrl.searchParams.get("userId");
  if (!userId) return NextResponse.json({ error: "userId is required" }, { status: 400 });

  const { data: team } = await supabaseAdmin.from("teams").select("id, company_id").eq("id", id).single();
  if (!team) return NextResponse.json({ error: "Team not found" }, { status: 404 });
  if (!session!.isPlatformAdmin && team.company_id !== session!.companyId) {
    return NextResponse.json({ error: "Team not found" }, { status: 404 });
  }

  const { error } = await supabaseAdmin.from("team_members").delete().eq("team_id", id).eq("user_id", userId);
  if (error) return NextResponse.json({ error: "Could not remove member" }, { status: 500 });

  return NextResponse.json({ ok: true });
}
