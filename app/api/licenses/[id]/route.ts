import { NextRequest, NextResponse } from "next/server";
import { getSession, requireRole } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase";

// PATCH /api/licenses/[id] — HR edits or revokes a license record.
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!requireRole(session, ["hr_admin", "hr_director", "super_admin"])) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  const { id } = await params;
  const body = await req.json().catch(() => ({}));

  const allowed = ["license_type", "license_name", "license_number", "issuing_authority", "issue_date", "expiry_date", "status", "notes"];
  const update: Record<string, unknown> = { updated_at: new Date().toISOString() };
  for (const key of allowed) {
    if (key in body) update[key] = body[key];
  }

  const { data: license, error } = await supabaseAdmin
    .from("employee_licenses")
    .update(update)
    .eq("id", id)
    .eq("company_id", session!.companyId!)
    .select("*")
    .single();
  if (error || !license) return NextResponse.json({ error: "Could not update license" }, { status: 500 });
  return NextResponse.json({ license });
}

// DELETE /api/licenses/[id] — HR removes a license record entirely.
export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!requireRole(session, ["hr_admin", "hr_director", "super_admin"])) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  const { id } = await params;
  const { error } = await supabaseAdmin.from("employee_licenses").delete().eq("id", id).eq("company_id", session!.companyId!);
  if (error) return NextResponse.json({ error: "Could not delete license" }, { status: 500 });
  return NextResponse.json({ ok: true });
}
