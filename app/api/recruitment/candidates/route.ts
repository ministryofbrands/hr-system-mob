import { NextRequest, NextResponse } from "next/server";
import { getSession, requireRole } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase";
import { hasPermission } from "@/lib/permissions";

// POST: add a candidate to a posting's pipeline.
export async function POST(req: NextRequest) {
  const session = await getSession();
  if (!requireRole(session, ["system_admin", "hr_director", "hr_admin", "super_admin"]) && !(await hasPermission(session, "recruitment.manage"))) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { jobPostingId, name, email, phone, resumeUrl, notes } = await req.json();
  if (!jobPostingId || !name || !email) {
    return NextResponse.json({ error: "jobPostingId, name, and email are required" }, { status: 400 });
  }

  const { data: posting } = await supabaseAdmin.from("job_postings").select("id, status, company_id").eq("id", jobPostingId).single();
  if (!posting || posting.company_id !== session!.companyId) return NextResponse.json({ error: "Job posting not found" }, { status: 404 });
  if (posting.status !== "open") return NextResponse.json({ error: "This posting is closed" }, { status: 400 });

  const { data: candidate, error } = await supabaseAdmin
    .from("candidates")
    .insert({ job_posting_id: jobPostingId, name, email, phone: phone || "", resume_url: resumeUrl || null, notes: notes || "", company_id: posting.company_id })
    .select()
    .single();
  if (error) return NextResponse.json({ error: "Could not add candidate" }, { status: 500 });

  return NextResponse.json({ candidate }, { status: 201 });
}
