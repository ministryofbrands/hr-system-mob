import { NextResponse } from "next/server";
import { getSession, requireRole } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase";

// GET: aggregated recruitment funnel (candidate count per pipeline stage,
// across every open posting) + the summary card numbers. Backed by
// recruitment_funnel()/recruitment_summary() in
// supabase/migrations/0011_recruitment.sql + 0013_recruitment_salary.sql.
export async function GET() {
  const session = await getSession();
  if (!requireRole(session, ["system_admin", "hr_director", "hr_admin", "super_admin"])) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  if (!session!.companyId) return NextResponse.json({ error: "Platform admins don't have a recruitment funnel" }, { status: 400 });

  const [funnel, summary] = await Promise.all([
    supabaseAdmin.rpc("recruitment_funnel", { p_company_id: session!.companyId }),
    supabaseAdmin.rpc("recruitment_summary", { p_company_id: session!.companyId }),
  ]);

  return NextResponse.json({
    funnel: funnel.data || [],
    summary: summary.data?.[0] ?? { open_postings: 0, active_candidates: 0, avg_salary_min: null, avg_salary_max: null },
  });
}
