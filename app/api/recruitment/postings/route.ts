import { NextRequest, NextResponse } from "next/server";
import { getSession, requireRole } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase";
import { hasPermission } from "@/lib/permissions";

// GET: HR Admin/Director/Super Admin — every posting, with a per-stage
// candidate breakdown so the list page doesn't need a second round trip.
export async function GET() {
  const session = await getSession();
  if (!requireRole(session, ["system_admin", "hr_director", "hr_admin", "super_admin"])) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  if (!session!.companyId) return NextResponse.json({ error: "Platform admins don't have job postings" }, { status: 400 });

  const { data: postings, error } = await supabaseAdmin
    .from("job_postings")
    .select("*, poster:users!job_postings_posted_by_fkey(name)")
    .eq("company_id", session!.companyId)
    .order("created_at", { ascending: false });
  if (error) return NextResponse.json({ error: "Could not load job postings" }, { status: 500 });

  const { data: candidates } = await supabaseAdmin.from("candidates").select("job_posting_id, stage").eq("company_id", session!.companyId);
  const byPosting = new Map<string, Record<string, number>>();
  for (const c of candidates || []) {
    const bucket = byPosting.get(c.job_posting_id) || {};
    bucket[c.stage] = (bucket[c.stage] || 0) + 1;
    byPosting.set(c.job_posting_id, bucket);
  }

  return NextResponse.json({
    postings: (postings || []).map((p) => ({ ...p, stageBreakdown: byPosting.get(p.id) || {} })),
  });
}

export async function POST(req: NextRequest) {
  const session = await getSession();
  if (!requireRole(session, ["system_admin", "hr_director", "hr_admin", "super_admin"]) && !(await hasPermission(session, "recruitment.manage"))) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  if (!session!.companyId) return NextResponse.json({ error: "Platform admins can't create job postings directly" }, { status: 400 });

  const { title, department, location, employmentType, headcountNeeded, description, salaryMin, salaryMax } = await req.json();
  if (!title || !department) {
    return NextResponse.json({ error: "Title and department are required" }, { status: 400 });
  }
  if (salaryMin != null && (typeof salaryMin !== "number" || salaryMin < 0)) {
    return NextResponse.json({ error: "Minimum salary must be a non-negative number" }, { status: 400 });
  }
  if (salaryMax != null && (typeof salaryMax !== "number" || salaryMax < 0)) {
    return NextResponse.json({ error: "Maximum salary must be a non-negative number" }, { status: 400 });
  }
  if (salaryMin != null && salaryMax != null && salaryMax < salaryMin) {
    return NextResponse.json({ error: "Maximum salary can't be less than minimum salary" }, { status: 400 });
  }

  const { data: posting, error } = await supabaseAdmin
    .from("job_postings")
    .insert({
      title,
      department,
      location: location || "",
      employment_type: employmentType || "full_time",
      headcount_needed: Math.max(1, Number(headcountNeeded) || 1),
      description: description || "",
      salary_min: salaryMin ?? null,
      salary_max: salaryMax ?? null,
      posted_by: session!.sub,
      company_id: session!.companyId,
    })
    .select()
    .single();
  if (error) return NextResponse.json({ error: "Could not create job posting" }, { status: 500 });

  await supabaseAdmin
    .from("audit_log")
    .insert({ actor_id: session!.sub, actor_name: session!.name, action: "recruitment.posting.create", target: posting.id, meta: { title, department } });

  return NextResponse.json({ posting: { ...posting, stageBreakdown: {} } }, { status: 201 });
}
