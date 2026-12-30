import { NextRequest, NextResponse } from "next/server";
import { getSession, requirePlatformAdmin } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase";

// GET /api/companies/[id]/branches — List all branches for a tenant
export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!requirePlatformAdmin(session)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const { id } = await params;

  const { data: company } = await supabaseAdmin.from("companies").select("id, name").eq("id", id).single();
  if (!company) return NextResponse.json({ error: "Company not found" }, { status: 404 });

  const { data: rawBranches, error } = await supabaseAdmin
    .from("company_branches")
    .select("*")
    .eq("company_id", id)
    .order("is_headquarters", { ascending: false })
    .order("name", { ascending: true });

  let branches = rawBranches || [];

  // Auto-seed default Headquarters branch if empty
  if (!error && branches.length === 0) {
    const { data: seeded } = await supabaseAdmin
      .from("company_branches")
      .insert({
        company_id: id,
        name: "Headquarters",
        code: "HQ-001",
        is_headquarters: true,
      })
      .select("*");
    if (seeded) branches = seeded;
  }

  // Get headcount per branch from users table
  const { data: userCounts } = await supabaseAdmin
    .from("users")
    .select("branch_name")
    .eq("company_id", id);

  const countsMap: Record<string, number> = {};
  (userCounts || []).forEach((u) => {
    const bName = u.branch_name || "Headquarters";
    countsMap[bName] = (countsMap[bName] || 0) + 1;
  });

  const enriched = branches.map((b) => ({
    ...b,
    employee_count: countsMap[b.name] || 0,
  }));

  return NextResponse.json({ branches: enriched });
}

// POST /api/companies/[id]/branches — Add new branch to company
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!requirePlatformAdmin(session)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const { id } = await params;

  const body = await req.json().catch(() => null);
  const name = String(body?.name || "").trim();
  const code = String(body?.code || "").trim();
  const address = String(body?.address || "").trim();
  const city = String(body?.city || "").trim();
  const phone = String(body?.phone || "").trim();
  const is_headquarters = Boolean(body?.is_headquarters);

  if (!name) return NextResponse.json({ error: "Branch name is required" }, { status: 400 });

  const { data: existing } = await supabaseAdmin
    .from("company_branches")
    .select("id")
    .eq("company_id", id)
    .ilike("name", name)
    .maybeSingle();

  if (existing) return NextResponse.json({ error: `Branch "${name}" already exists` }, { status: 409 });

  if (is_headquarters) {
    await supabaseAdmin.from("company_branches").update({ is_headquarters: false }).eq("company_id", id);
  }

  const { data: branch, error } = await supabaseAdmin
    .from("company_branches")
    .insert({
      company_id: id,
      name,
      code: code || undefined,
      address: address || undefined,
      city: city || undefined,
      phone: phone || undefined,
      is_headquarters,
    })
    .select("*")
    .single();

  if (error) return NextResponse.json({ error: "Could not create branch" }, { status: 500 });

  await supabaseAdmin.from("audit_log").insert({
    actor_id: session!.sub,
    actor_name: session!.name,
    action: "companies.branch_created",
    target: id,
    meta: { branch_name: name, code },
  });

  return NextResponse.json({ branch });
}

// DELETE /api/companies/[id]/branches — Remove branch
export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!requirePlatformAdmin(session)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const { id } = await params;
  const { searchParams } = new URL(req.url);
  const branchId = searchParams.get("branchId");

  if (!branchId) return NextResponse.json({ error: "branchId is required" }, { status: 400 });

  const { data: branch } = await supabaseAdmin
    .from("company_branches")
    .select("id, name, is_headquarters")
    .eq("id", branchId)
    .eq("company_id", id)
    .single();

  if (!branch) return NextResponse.json({ error: "Branch not found" }, { status: 404 });
  if (branch.is_headquarters) return NextResponse.json({ error: "Cannot delete Headquarters branch" }, { status: 400 });

  const { error } = await supabaseAdmin.from("company_branches").delete().eq("id", branchId);
  if (error) return NextResponse.json({ error: "Could not delete branch" }, { status: 500 });

  return NextResponse.json({ message: `Branch "${branch.name}" removed successfully.` });
}
