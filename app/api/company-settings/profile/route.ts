import { NextRequest, NextResponse } from "next/server";
import { getSession, requireRole } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase";

// Was reading/writing the old single-tenant `company_profile` singleton —
// harmless before multi-tenancy, but after 0026 that table is no longer
// what any other part of the app reads (companies console, JWTs, etc. all use
// `companies`), so edits made here were silently going nowhere visible.
// Now targets `companies`, scoped to the caller's own row.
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

export async function GET() {
  const session = await getSession();
  if (!requireRole(session, ["hr_director", "super_admin"])) {
    return NextResponse.json({ error: "Only HR Director or Super Admin can view company settings" }, { status: 403 });
  }
  if (!session!.companyId) return NextResponse.json({ error: "Platform admins don't have a single company profile" }, { status: 400 });

  const { data, error } = await supabaseAdmin.from("companies").select("*").eq("id", session!.companyId).single();
  if (error) return NextResponse.json({ error: "Could not load company profile" }, { status: 500 });

  return NextResponse.json({ profile: data });
}

export async function PUT(req: NextRequest) {
  const session = await getSession();
  if (!requireRole(session, ["hr_director", "super_admin"])) {
    return NextResponse.json({ error: "Only HR Director or Super Admin (System Administrator) can edit the company profile" }, { status: 403 });
  }
  if (!session!.companyId) {
    return NextResponse.json({ error: "Platform admins should edit a company from /companies instead" }, { status: 400 });
  }

  const body = await req.json().catch(() => ({}));
  const isSystemAdmin = session!.role === "super_admin" || session!.isPlatformAdmin;
  const gpsFields = ["office_lat", "office_lng", "office_name", "geofence_radius_meters"];
  const hasGpsUpdate = gpsFields.some((f) => f in body);

  if (hasGpsUpdate && !isSystemAdmin) {
    return NextResponse.json(
      { error: "Forbidden: Only the System Administrator (Super Admin) is authorized to configure or modify the permanent office GPS location and geofence perimeter." },
      { status: 403 }
    );
  }

  const update: Record<string, unknown> = {};
  for (const field of EDITABLE_FIELDS) {
    if (field in body) {
      if (gpsFields.includes(field) && !isSystemAdmin) continue;
      update[field] = typeof body[field] === "string" ? body[field].trim() : body[field];
    }
  }
  if (Object.keys(update).length === 0) {
    return NextResponse.json({ error: "Nothing to update" }, { status: 400 });
  }
  update.updated_by = session!.sub;
  update.updated_at = new Date().toISOString();

  const { data, error } = await supabaseAdmin
    .from("companies")
    .update(update)
    .eq("id", session!.companyId)
    .select("*")
    .single();
  if (error) return NextResponse.json({ error: "Could not save company profile" }, { status: 500 });

  await supabaseAdmin.from("audit_log").insert({
    actor_id: session!.sub,
    actor_name: session!.name,
    action: "company_settings.profile.update",
    target: session!.companyId,
    meta: update,
  });

  return NextResponse.json({ profile: data });
}
