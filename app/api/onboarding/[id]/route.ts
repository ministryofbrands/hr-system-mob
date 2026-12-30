import { NextRequest, NextResponse } from "next/server";
import { getSession, requireRole } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase";
import { notify } from "@/lib/notify";

// PATCH: HR/Admin ticks checklist items, or marks the case complete.
// Unlike offboarding, completion doesn't change the employee's
// account_status — they're already active — it's purely a "we're done
// setting them up" marker.
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id } = await params;
  const { checklist, complete } = await req.json();

  const { data: existing } = await supabaseAdmin.from("onboarding").select("*").eq("id", id).single();
  if (!existing) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const isAdmin = requireRole(session, ["hr_admin", "hr_director", "super_admin"]);
  const isOwner = session.sub === existing.user_id;

  if (!isAdmin && !isOwner) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  if (!session.isPlatformAdmin && existing.company_id && session.companyId && existing.company_id !== session.companyId) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const update: Record<string, unknown> = {};
  if (Array.isArray(checklist)) update.checklist = checklist;
  if (complete) {
    update.status = "completed";
    update.completed_at = new Date().toISOString();
  }
  if (Object.keys(update).length === 0) return NextResponse.json({ error: "Nothing to update" }, { status: 400 });

  const { data: updated, error } = await supabaseAdmin.from("onboarding").update(update).eq("id", id).select().single();
  if (error) return NextResponse.json({ error: "Could not update onboarding case" }, { status: 500 });

  if (complete) {
    await notify(existing.user_id, "Onboarding complete", "Your onboarding checklist is all done — welcome aboard!");
    await supabaseAdmin
      .from("audit_log")
      .insert({ actor_id: session!.sub, actor_name: session!.name, action: "employee.onboard.complete", target: existing.user_id });
  }

  return NextResponse.json({ case: updated });
}
