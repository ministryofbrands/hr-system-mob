import { NextRequest, NextResponse } from "next/server";
import { getSession, requireRole } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase";

// DELETE /api/announcements/[id] — retract a banner early.
export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!requireRole(session, ["hr_director", "super_admin"])) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  const { id } = await params;
  const { data: existing } = await supabaseAdmin.from("announcements").select("id, company_id").eq("id", id).single();
  if (!existing) return NextResponse.json({ error: "Not found" }, { status: 404 });
  if (!session!.isPlatformAdmin && existing.company_id !== session!.companyId) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const { error } = await supabaseAdmin.from("announcements").delete().eq("id", id);
  if (error) return NextResponse.json({ error: "Could not remove announcement" }, { status: 500 });

  await supabaseAdmin
    .from("audit_log")
    .insert({ actor_id: session!.sub, actor_name: session!.name, action: "announcement.delete", target: id, meta: {} });

  return NextResponse.json({ ok: true });
}
