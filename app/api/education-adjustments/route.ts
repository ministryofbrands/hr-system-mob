import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase";

// GET /api/education-adjustments — everyone signed in can see the current
// qualification -> % table (it's informational, like salary_suggestions).
export async function GET() {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!session.companyId) return NextResponse.json({ error: "Platform admins don't have education adjustments" }, { status: 400 });

  const { data, error } = await supabaseAdmin
    .from("education_salary_adjustments")
    .select("*")
    .eq("company_id", session.companyId)
    .order("adjustment_percentage", { ascending: false });
  if (error) return NextResponse.json({ error: "Could not load education adjustments" }, { status: 500 });
  return NextResponse.json({ adjustments: data });
}

// PATCH /api/education-adjustments — HR Director/Super Admin updates the
// percentage for one qualification (or adds a new one). Takes effect on
// the next payroll sync for anyone with that qualification set.
export async function PATCH(req: NextRequest) {
  const session = await getSession();
  if (!session || (session.role !== "hr_director" && session.role !== "super_admin")) {
    return NextResponse.json({ error: "Only an HR Director or Super Admin can change these" }, { status: 403 });
  }

  const { qualification, adjustmentPercentage, description } = await req.json().catch(() => ({}));
  if (!qualification || typeof adjustmentPercentage !== "number") {
    return NextResponse.json({ error: "qualification and adjustmentPercentage are required" }, { status: 400 });
  }
  if (!session.companyId) return NextResponse.json({ error: "Platform admins can't set education adjustments" }, { status: 400 });

  const { data, error } = await supabaseAdmin
    .from("education_salary_adjustments")
    .upsert(
      {
        qualification,
        company_id: session.companyId,
        adjustment_percentage: adjustmentPercentage,
        description: description ?? null,
        updated_by: session.sub,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "company_id,qualification" }
    )
    .select("*")
    .single();
  if (error || !data) return NextResponse.json({ error: "Could not save adjustment" }, { status: 500 });

  await supabaseAdmin.from("audit_log").insert({
    actor_id: session.sub,
    actor_name: session.name,
    action: "education_adjustment.update",
    target: qualification,
    meta: { adjustmentPercentage },
  });

  return NextResponse.json({ adjustment: data });
}
