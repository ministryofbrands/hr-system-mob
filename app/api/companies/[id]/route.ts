import { NextRequest, NextResponse } from "next/server";
import { getSession, requirePlatformAdmin } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase";

const EDITABLE_FIELDS = [
  "name",
  "legal_name",
  "registration_number",
  "industry",
  "website",
  "support_email",
  "phone",
  "address",
  "logo_url",
  "brand_color",
  "active_modules",
  "office_lat",
  "office_lng",
  "office_name",
  "geofence_radius_meters",
] as const;

const PLAN_VALUES = ["trial", "active", "suspended", "cancelled"] as const;

// GET /api/companies/[id] — full detail for platform console
export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!requirePlatformAdmin(session)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const { id } = await params;

  const { data: company, error } = await supabaseAdmin.from("companies").select("*").eq("id", id).single();
  if (error || !company) return NextResponse.json({ error: "Company not found" }, { status: 404 });

  const { data: users } = await supabaseAdmin
    .from("users")
    .select("id, name, email, role, branch_name, account_status, created_at, locked_until")
    .eq("company_id", id)
    .order("created_at", { ascending: true });

  const { data: branches } = await supabaseAdmin
    .from("company_branches")
    .select("*")
    .eq("company_id", id)
    .order("is_headquarters", { ascending: false })
    .order("name", { ascending: true });

  return NextResponse.json({
    company,
    admins: users || [],
    branches: branches || [{ name: "Headquarters", is_headquarters: true }],
    employeeCount: (users || []).length,
  });
}

// PATCH /api/companies/[id] — edit branding details and/or plan status
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!requirePlatformAdmin(session)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const { id } = await params;

  const body = await req.json().catch(() => null);
  if (!body) return NextResponse.json({ error: "Invalid request body" }, { status: 400 });

  const { data: existing } = await supabaseAdmin.from("companies").select("id, name").eq("id", id).single();
  if (!existing) return NextResponse.json({ error: "Company not found" }, { status: 404 });

  const update: Record<string, unknown> = {};
  for (const field of EDITABLE_FIELDS) {
    if (field in body) {
      const value = typeof body[field] === "string" ? body[field].trim() : body[field];
      if (field === "name" && !value) return NextResponse.json({ error: "Company name can't be empty" }, { status: 400 });
      update[field] = value;
    }
  }

  if ("plan" in body) {
    if (!PLAN_VALUES.includes(body.plan)) {
      return NextResponse.json({ error: `plan must be one of: ${PLAN_VALUES.join(", ")}` }, { status: 400 });
    }
    update.plan = body.plan;
    if (body.plan === "suspended") {
      update.suspended_at = new Date().toISOString();
      update.suspended_reason = typeof body.suspendedReason === "string" ? body.suspendedReason.trim() : null;
    } else {
      update.suspended_at = null;
      update.suspended_reason = null;
    }
  }

  if (Object.keys(update).length === 0) {
    return NextResponse.json({ error: "Nothing to update" }, { status: 400 });
  }

  if (update.name && String(update.name).toLowerCase() !== existing.name.toLowerCase()) {
    const { data: nameClash } = await supabaseAdmin
      .from("companies")
      .select("id")
      .ilike("name", String(update.name))
      .neq("id", id)
      .maybeSingle();
    if (nameClash) return NextResponse.json({ error: `A company named "${update.name}" already exists` }, { status: 409 });
  }

  update.updated_at = new Date().toISOString();

  const { data: company, error } = await supabaseAdmin
    .from("companies")
    .update(update)
    .eq("id", id)
    .select("*")
    .single();
  if (error) return NextResponse.json({ error: "Could not save company" }, { status: 500 });

  await supabaseAdmin.from("audit_log").insert({
    actor_id: session!.sub,
    actor_name: session!.name,
    action: "companies.company_updated",
    target: id,
    meta: update,
    scope: "platform",
  });

  return NextResponse.json({ company });
}

// DELETE /api/companies/[id] — permanently delete a tenant and all its users
export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!requirePlatformAdmin(session)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const { id } = await params;

  const { data: company } = await supabaseAdmin.from("companies").select("id, name").eq("id", id).single();
  if (!company) return NextResponse.json({ error: "Company not found" }, { status: 404 });

  const body = await req.json().catch(() => null);
  if (!body?.confirm || body.confirm.trim().toLowerCase() !== company.name.trim().toLowerCase()) {
    return NextResponse.json(
      { error: "Confirmation name does not match. Please type the company name exactly." },
      { status: 400 }
    );
  }

  await supabaseAdmin.from("users").delete().eq("company_id", id);
  const { error: deleteError } = await supabaseAdmin.from("companies").delete().eq("id", id);
  if (deleteError) return NextResponse.json({ error: "Could not delete company" }, { status: 500 });

  await supabaseAdmin.from("audit_log").insert({
    actor_id: session!.sub,
    actor_name: session!.name,
    action: "companies.company_deleted",
    target: id,
    meta: { name: company.name },
    scope: "platform",
  });

  return NextResponse.json({ message: `Company "${company.name}" permanently deleted.` });
}
