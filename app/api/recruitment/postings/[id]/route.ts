import { NextRequest, NextResponse } from "next/server";
import { getSession, requireRole } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase";
import { hasPermission } from "@/lib/permissions";

// GET: one posting plus every candidate attached to it, ordered so the
// pipeline reads left-to-right (applied -> ... -> hired/rejected).
const STAGE_ORDER = ["applied", "screening", "interview", "offer", "hired", "rejected"];

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!requireRole(session, ["system_admin", "hr_director", "hr_admin", "super_admin"])) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  const { id } = await params;

  const [{ data: posting }, { data: candidates }] = await Promise.all([
    supabaseAdmin.from("job_postings").select("*, poster:users!job_postings_posted_by_fkey(name)").eq("id", id).single(),
    supabaseAdmin.from("candidates").select("*").eq("job_posting_id", id).order("created_at", { ascending: false }),
  ]);
  if (!posting) return NextResponse.json({ error: "Not found" }, { status: 404 });
  if (!session!.isPlatformAdmin && posting.company_id !== session!.companyId) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const sorted = (candidates || []).slice().sort((a, b) => STAGE_ORDER.indexOf(a.stage) - STAGE_ORDER.indexOf(b.stage));
  return NextResponse.json({ posting, candidates: sorted });
}

// PATCH: edit posting fields, or close it (status: "closed").
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!requireRole(session, ["system_admin", "hr_director", "hr_admin", "super_admin"]) && !(await hasPermission(session, "recruitment.manage"))) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  const { id } = await params;
  const { data: existingPosting } = await supabaseAdmin.from("job_postings").select("id, company_id").eq("id", id).single();
  if (!existingPosting) return NextResponse.json({ error: "Not found" }, { status: 404 });
  if (!session!.isPlatformAdmin && existingPosting.company_id !== session!.companyId) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  const body = await req.json();

  const update: Record<string, unknown> = {};
  if (typeof body.title === "string") update.title = body.title;
  if (typeof body.department === "string") update.department = body.department;
  if (typeof body.location === "string") update.location = body.location;
  if (typeof body.description === "string") update.description = body.description;
  if (typeof body.headcountNeeded === "number") update.headcount_needed = Math.max(1, body.headcountNeeded);
  if ("salaryMin" in body) {
    if (body.salaryMin != null && (typeof body.salaryMin !== "number" || body.salaryMin < 0)) {
      return NextResponse.json({ error: "Minimum salary must be a non-negative number" }, { status: 400 });
    }
    update.salary_min = body.salaryMin ?? null;
  }
  if ("salaryMax" in body) {
    if (body.salaryMax != null && (typeof body.salaryMax !== "number" || body.salaryMax < 0)) {
      return NextResponse.json({ error: "Maximum salary must be a non-negative number" }, { status: 400 });
    }
    update.salary_max = body.salaryMax ?? null;
  }
  if (
    typeof update.salary_min === "number" &&
    typeof update.salary_max === "number" &&
    update.salary_max < update.salary_min
  ) {
    return NextResponse.json({ error: "Maximum salary can't be less than minimum salary" }, { status: 400 });
  }
  if (body.status === "closed") {
    update.status = "closed";
    update.closed_at = new Date().toISOString();
  } else if (body.status === "open") {
    update.status = "open";
    update.closed_at = null;
  }

  const { data: posting, error } = await supabaseAdmin.from("job_postings").update(update).eq("id", id).select().single();
  if (error) return NextResponse.json({ error: "Could not update job posting" }, { status: 500 });
  return NextResponse.json({ posting });
}

// DELETE: remove a posting entirely (cascades to its candidates).
export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!requireRole(session, ["system_admin", "hr_director", "hr_admin", "super_admin"]) && !(await hasPermission(session, "recruitment.manage"))) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  const { id } = await params;
  const { data: existingPosting } = await supabaseAdmin.from("job_postings").select("id, company_id").eq("id", id).single();
  if (!existingPosting) return NextResponse.json({ error: "Not found" }, { status: 404 });
  if (!session!.isPlatformAdmin && existingPosting.company_id !== session!.companyId) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  const { error } = await supabaseAdmin.from("job_postings").delete().eq("id", id);
  if (error) return NextResponse.json({ error: "Could not delete job posting" }, { status: 500 });
  return NextResponse.json({ ok: true });
}
