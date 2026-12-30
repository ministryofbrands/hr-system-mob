import { NextRequest, NextResponse } from "next/server";
import { getSession, requireRole } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase";
import { hasPermission } from "@/lib/permissions";

const STAGES = ["applied", "screening", "interview", "offer", "hired", "rejected"];

// PATCH: move a candidate to a different pipeline stage, or edit their notes.
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!requireRole(session, ["system_admin", "hr_director", "hr_admin", "super_admin"]) && !(await hasPermission(session, "recruitment.manage"))) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  const { id } = await params;
  const { data: existingCandidate } = await supabaseAdmin.from("candidates").select("id, company_id").eq("id", id).single();
  if (!existingCandidate) return NextResponse.json({ error: "Candidate not found" }, { status: 404 });
  if (!session!.isPlatformAdmin && existingCandidate.company_id !== session!.companyId) {
    return NextResponse.json({ error: "Candidate not found" }, { status: 404 });
  }
  const body = await req.json().catch(() => ({}));

  const update: Record<string, unknown> = {};
  if (typeof body.stage === "string") {
    if (!STAGES.includes(body.stage)) return NextResponse.json({ error: "Invalid stage" }, { status: 400 });
    update.stage = body.stage;
  }
  if (typeof body.notes === "string") update.notes = body.notes;
  if (Object.keys(update).length === 0) {
    return NextResponse.json({ error: "Nothing to update" }, { status: 400 });
  }

  const { data: candidate, error } = await supabaseAdmin.from("candidates").update(update).eq("id", id).select().single();
  if (error || !candidate) return NextResponse.json({ error: "Could not update candidate" }, { status: 500 });

  if (update.stage) {
    await supabaseAdmin.from("audit_log").insert({
      actor_id: session!.sub,
      actor_name: session!.name,
      action: "recruitment.candidate.stage",
      target: id,
      meta: { stage: update.stage },
    });
  }

  return NextResponse.json({ candidate });
}

// DELETE: remove a candidate from the pipeline.
export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!requireRole(session, ["system_admin", "hr_director", "hr_admin", "super_admin"]) && !(await hasPermission(session, "recruitment.manage"))) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  const { id } = await params;
  const { data: existingCandidate } = await supabaseAdmin.from("candidates").select("id, company_id").eq("id", id).single();
  if (!existingCandidate) return NextResponse.json({ error: "Candidate not found" }, { status: 404 });
  if (!session!.isPlatformAdmin && existingCandidate.company_id !== session!.companyId) {
    return NextResponse.json({ error: "Candidate not found" }, { status: 404 });
  }
  const { error } = await supabaseAdmin.from("candidates").delete().eq("id", id);
  if (error) return NextResponse.json({ error: "Could not remove candidate" }, { status: 500 });
  return NextResponse.json({ ok: true });
}
