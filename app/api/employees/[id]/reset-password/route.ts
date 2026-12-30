import { NextRequest, NextResponse } from "next/server";
import { getSession, requireRole, hashPassword } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase";
import { checkPasswordStrength } from "@/lib/password-policy";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { updateAuthUserPassword } from "@/lib/supabase-auth-sync";

// POST /api/employees/[id]/reset-password
// Allows a Company Super Admin or HR Director to force-reset an employee's password.
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const ip = getClientIp(req);
  const { allowed } = await checkRateLimit("employee-reset-password", ip, 10, 60 * 10);
  if (!allowed) {
    return NextResponse.json({ error: "Too many password reset requests. Please try again later." }, { status: 429 });
  }

  const session = await getSession();
  
  // Platform Super Admins can reset anyone, but Company Admins can only reset within their tenant.
  if (!requireRole(session, ["super_admin", "hr_director", "hr_admin"]) && !session?.isPlatformAdmin) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { id } = await params;
  const { password } = await req.json().catch(() => ({ password: "" }));

  if (!password || typeof password !== "string") {
    return NextResponse.json({ error: "Password is required" }, { status: 400 });
  }

  const strength = checkPasswordStrength(password);
  if (!strength.ok) {
    return NextResponse.json({ error: strength.message }, { status: 400 });
  }

  // Fetch the user to ensure they exist and belong to the same company (unless platform admin)
  const { data: user } = await supabaseAdmin
    .from("users")
    .select("id, name, company_id, auth_user_id, role")
    .eq("id", id)
    .single();

  if (!user) {
    return NextResponse.json({ error: "Employee not found" }, { status: 404 });
  }

  if (!session!.isPlatformAdmin) {
    // Cross-tenant check
    if (user.company_id !== session!.companyId) {
      return NextResponse.json({ error: "Forbidden: Employee belongs to another company" }, { status: 403 });
    }
    // HR Admin / Director cannot reset a Super Admin's password
    if (user.role === "super_admin" && session!.role !== "super_admin") {
      return NextResponse.json({ error: "Only another Super Admin can reset a Super Admin's password" }, { status: 403 });
    }
  }

  const passwordHash = await hashPassword(password);
  
  await supabaseAdmin
    .from("users")
    .update({
      password_hash: passwordHash,
      failed_login_attempts: 0,
      locked_until: null,
      password_reset_token_hash: null,
      password_reset_expires: null,
    })
    .eq("id", user.id);

  if (user.auth_user_id) {
    await updateAuthUserPassword(user.auth_user_id, password);
  }

  await supabaseAdmin.from("audit_log").insert({
    actor_id: session!.sub,
    actor_name: session!.name,
    action: "password_reset.admin",
    target: user.id,
    meta: { targetName: user.name }
  });

  return NextResponse.json({ message: "Password updated successfully." });
}
