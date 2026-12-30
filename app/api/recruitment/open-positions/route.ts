import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase";

// GET: read-only internal job board. Any authenticated user (including
// plain employees) can see currently-open postings so they can refer
// candidates or apply internally — the full pipeline/candidate data
// stays HR-only via /api/recruitment/postings and /candidates.
export async function GET() {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!session.companyId) return NextResponse.json({ error: "Platform admins don't have open positions" }, { status: 400 });

  const { data: postings, error } = await supabaseAdmin
    .from("job_postings")
    .select("id, title, department, location, employment_type, headcount_needed, description, salary_min, salary_max, created_at")
    .eq("company_id", session.companyId)
    .eq("status", "open")
    .order("created_at", { ascending: false });
  if (error) return NextResponse.json({ error: "Could not load open positions" }, { status: 500 });

  return NextResponse.json({ postings: postings || [] });
}
