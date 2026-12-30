import { NextRequest, NextResponse } from "next/server";
import { getSession, requirePlatformAdmin } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase";
import { uploadCompanyLogo } from "@/lib/company-logo";

// POST /api/companies/[id]/logo — platform Super Admin uploads/replaces the
// logo for any tenant company (multipart form, field name "file"). A
// company's own super_admin uploading their own logo uses the separate
// /api/company-settings/logo route instead (different auth shape, same
// upload helper) — see 0031_company_logos_storage.sql for why these are two
// routes rather than one.
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!requirePlatformAdmin(session)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const { id } = await params;

  const { data: company } = await supabaseAdmin.from("companies").select("id").eq("id", id).single();
  if (!company) return NextResponse.json({ error: "Company not found" }, { status: 404 });

  const form = await req.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File)) return NextResponse.json({ error: "No file provided" }, { status: 400 });

  const result = await uploadCompanyLogo(id, file);
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: result.status });

  await supabaseAdmin.from("audit_log").insert({
    actor_id: session!.sub,
    actor_name: session!.name,
    action: "companies.logo_updated",
    target: id,
    meta: {},
  });

  return NextResponse.json({ logoUrl: result.logoUrl });
}
