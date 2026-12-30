import { NextRequest, NextResponse } from "next/server";
import { getSession, requireRole } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase";

// PATCH /api/disciplinary/[id] — HR resolves an issue (clears its salary
// impact from future payroll cycles) or edits its details while active.
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!requireRole(session, ["hr_admin", "hr_director", "super_admin"])) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  const { id } = await params;
  const body = await req.json().catch(() => ({}));

  const update: Record<string, unknown> = {};
  if (body.action === "resolve") {
    update.status = "resolved";
    update.resolved_by = session!.sub;
    update.resolved_at = new Date().toISOString();
  } else {
    const allowed = ["issue_type", "severity", "description", "salary_impact_percentage", "effective_until"];
    for (const key of allowed) {
      if (key in body) update[key] = body[key];
    }
  }
  if (Object.keys(update).length === 0) {
    return NextResponse.json({ error: "Nothing to update" }, { status: 400 });
  }

  const { data: record, error } = await supabaseAdmin
    .from("disciplinary_records")
    .update(update)
    .eq("id", id)
    .eq("company_id", session!.companyId!)
    .select("*")
    .single();
  if (error || !record) return NextResponse.json({ error: "Could not update disciplinary record" }, { status: 500 });

  await supabaseAdmin.from("audit_log").insert({
    actor_id: session!.sub,
    actor_name: session!.name,
    action: body.action === "resolve" ? "disciplinary.resolve" : "disciplinary.update",
    target: record.user_id,
    meta: { recordId: id },
  });

  return NextResponse.json({ record });
}
