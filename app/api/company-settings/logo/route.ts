import { NextRequest, NextResponse } from "next/server";
import { getSession, requireRole } from "@/lib/auth";
import { uploadCompanyLogo } from "@/lib/company-logo";
import { supabaseAdmin } from "@/lib/supabase";

// POST /api/company-settings/logo — a company's own super_admin uploads
// their own company's logo (multipart form, field name "file"). Scoped to
// session.companyId — never takes a company id from the request body, so
// there's no way for one tenant's admin to overwrite another's logo. The
// platform-level Super Admin uploading a logo for ANY tenant uses the
// separate /api/companies/[id]/logo route instead.
export async function POST(req: NextRequest) {
  const session = await getSession();
  if (!requireRole(session, ["super_admin", "hr_director", "hr_admin"])) {
    return NextResponse.json({ error: "Only Company Admin can update the company logo" }, { status: 403 });
  }
  if (!session!.companyId) {
    return NextResponse.json({ error: "Platform admins should update a company's logo from /companies instead" }, { status: 400 });
  }

  const form = await req.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File)) return NextResponse.json({ error: "No file provided" }, { status: 400 });

  const result = await uploadCompanyLogo(session!.companyId, file);
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: result.status });

  await supabaseAdmin.from("audit_log").insert({
    actor_id: session!.sub,
    actor_name: session!.name,
    action: "company_settings.logo_updated",
    target: session!.companyId,
    meta: {},
  });

  return NextResponse.json({ logoUrl: result.logoUrl });
}
