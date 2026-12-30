import { NextRequest, NextResponse } from "next/server";
import { getSession, requirePlatformAdmin, signSession } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase";

// POST /api/companies/[id]/impersonate
// Allows the platform Super Admin to log in as any company's Super Admin
// for debugging and support purposes. Writes an audit log entry.
export async function POST(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await getSession();
  if (!requirePlatformAdmin(session)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { id } = await params;

  // Find the first active super_admin for this company
  const { data: admin } = await supabaseAdmin
    .from("users")
    .select("id, name, email, role, company_id, account_status")
    .eq("company_id", id)
    .eq("role", "super_admin")
    .eq("account_status", "active")
    .order("created_at", { ascending: true })
    .limit(1)
    .single();

  if (!admin) {
    return NextResponse.json(
      { error: "No active super_admin found for this company." },
      { status: 404 }
    );
  }

  const { data: company } = await supabaseAdmin
    .from("companies")
    .select("id, name, plan")
    .eq("id", id)
    .single();

  if (company?.plan === "suspended") {
    return NextResponse.json(
      { error: "Cannot impersonate a suspended company." },
      { status: 403 }
    );
  }

  await supabaseAdmin.from("audit_log").insert({
    actor_id: session!.sub,
    actor_name: session!.name,
    action: "companies.impersonate",
    target: admin.id,
    meta: {
      companyId: id,
      companyName: company?.name,
      targetAdminEmail: admin.email,
      impersonatedBy: session!.email,
    },
    scope: "platform",
  });

  // Sign a session token for the target admin
  const token = signSession({
    sub: admin.id,
    name: admin.name,
    email: admin.email,
    role: admin.role,
    companyId: admin.company_id,
  });

  const response = NextResponse.json({
    message: `Impersonating ${admin.name} at ${company?.name}`,
    redirectTo: "/",
  });

  // Set session cookie — same settings as the normal login route
  response.cookies.set("session", token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 8, // 8 hours
  });

  return response;
}
