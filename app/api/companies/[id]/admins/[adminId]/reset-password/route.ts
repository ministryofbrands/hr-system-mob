import { NextRequest, NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import crypto from "crypto";
import { getSession, requirePlatformAdmin } from "@/lib/auth";
import { checkPasswordStrength } from "@/lib/password-policy";
import { supabaseAdmin } from "@/lib/supabase";

function generatePassword(): string {
  const random = crypto.randomBytes(16).toString("base64").replace(/[+/=]/g, "x");
  const candidate = `Nx${random}9!`;
  return checkPasswordStrength(candidate).ok ? candidate : `Nx${random}Aa9!`;
}

// POST /api/companies/[id]/admins/[adminId]/reset-password — platform admin
// issues a fresh temporary password for one of a tenant's super_admin
// accounts (e.g. the client lost theirs and can't self-serve reset).
// Mirrors the password generated on company/admin creation. Returned once,
// same convention as those routes — never stored or re-shown.
export async function POST(_req: NextRequest, { params }: { params: Promise<{ id: string; adminId: string }> }) {
  const session = await getSession();
  if (!requirePlatformAdmin(session)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const { id, adminId } = await params;

  const { data: admin } = await supabaseAdmin
    .from("users")
    .select("id, name, email, auth_user_id, company_id")
    .eq("id", adminId)
    .eq("company_id", id)
    .single();
  if (!admin) return NextResponse.json({ error: "Admin not found on this company" }, { status: 404 });

  const password = generatePassword();
  const passwordHash = await bcrypt.hash(password, 10);

  const { error } = await supabaseAdmin
    .from("users")
    .update({ password_hash: passwordHash, failed_login_attempts: 0, locked_until: null })
    .eq("id", adminId);
  if (error) return NextResponse.json({ error: "Could not reset password" }, { status: 500 });

  // Best-effort Supabase Auth mirror, same non-fatal pattern used elsewhere.
  if (admin.auth_user_id) {
    try {
      await supabaseAdmin.auth.admin.updateUserById(admin.auth_user_id, { password });
    } catch {
      // non-fatal — the app's own password_hash is the source of truth
    }
  }

  await supabaseAdmin.from("audit_log").insert({
    actor_id: session!.sub,
    actor_name: session!.name,
    action: "companies.admin_password_reset",
    target: id,
    meta: { admin_email: admin.email, admin_id: adminId },
    scope: "platform",
  });

  return NextResponse.json({ temporaryPassword: password });
}
