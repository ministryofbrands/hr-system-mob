import { NextRequest, NextResponse } from "next/server";
import crypto from "crypto";
import { supabaseAdmin } from "@/lib/supabase";
import { hashPassword } from "@/lib/auth";
import { checkPasswordStrength } from "@/lib/password-policy";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { updateAuthUserPassword } from "@/lib/supabase-auth-sync";

function hashToken(token: string) {
  return crypto.createHash("sha256").update(token).digest("hex");
}

export async function POST(req: NextRequest) {
  const ip = getClientIp(req);
  const { allowed } = await checkRateLimit("reset-password", ip, 10, 60 * 10);
  if (!allowed) {
    return NextResponse.json({ error: "Too many attempts. Please try again later." }, { status: 429 });
  }

  const { token, password } = await req.json().catch(() => ({ token: "", password: "" }));
  if (!token || typeof token !== "string") {
    return NextResponse.json({ error: "Missing reset token" }, { status: 400 });
  }
  if (!password || typeof password !== "string") {
    return NextResponse.json({ error: "Password is required" }, { status: 400 });
  }

  const strength = checkPasswordStrength(password);
  if (!strength.ok) {
    return NextResponse.json({ error: strength.message }, { status: 400 });
  }

  const tokenHash = hashToken(token);
  const { data: user } = await supabaseAdmin
    .from("users")
    .select("id, name, password_reset_expires, auth_user_id")
    .eq("password_reset_token_hash", tokenHash)
    .maybeSingle();

  if (!user || !user.password_reset_expires || new Date(user.password_reset_expires) < new Date()) {
    return NextResponse.json({ error: "This reset link is invalid or has expired." }, { status: 400 });
  }

  const passwordHash = await hashPassword(password);
  await supabaseAdmin
    .from("users")
    .update({
      password_hash: passwordHash,
      password_reset_token_hash: null,
      password_reset_expires: null,
      failed_login_attempts: 0,
      locked_until: null,
    })
    .eq("id", user.id);
  if (user.auth_user_id) await updateAuthUserPassword(user.auth_user_id, password);

  await supabaseAdmin.from("audit_log").insert({ actor_id: user.id, actor_name: user.name, action: "password_reset", target: "auth" });

  return NextResponse.json({ message: "Password updated. You can sign in now." });
}
