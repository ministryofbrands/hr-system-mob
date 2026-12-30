import { NextRequest, NextResponse } from "next/server";
import jwt from "jsonwebtoken";
import { supabaseAdmin } from "@/lib/supabase";
import { signSession, SESSION_COOKIE } from "@/lib/auth";
import { redeemRecoveryCode, countRemainingRecoveryCodes } from "@/lib/mfa-recovery";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";

const JWT_SECRET = process.env.JWT_SECRET || "dev-secret-change-me";
const MFA_PENDING_COOKIE = "nexahr_mfa_pending";

// Fallback for the login MFA step when the user has lost their
// authenticator app: exchange the same short-lived pending cookie from
// /api/auth/login for a session, using a single-use backup code instead
// of a TOTP code.
export async function POST(req: NextRequest) {
  const ip = getClientIp(req);
  const { allowed } = await checkRateLimit("mfa-recovery", ip, 10, 60);
  if (!allowed) {
    return NextResponse.json({ error: "Too many attempts. Please wait a minute." }, { status: 429 });
  }

  const pending = req.cookies.get(MFA_PENDING_COOKIE)?.value;
  if (!pending) return NextResponse.json({ error: "Login session expired, sign in again" }, { status: 401 });

  let sub: string;
  try {
    const decoded = jwt.verify(pending, JWT_SECRET) as { sub: string; stage: string };
    if (decoded.stage !== "mfa") throw new Error("wrong stage");
    sub = decoded.sub;
  } catch {
    return NextResponse.json({ error: "Login session expired, sign in again" }, { status: 401 });
  }

  const { code } = await req.json().catch(() => ({ code: "" }));
  if (!code || typeof code !== "string") {
    return NextResponse.json({ error: "Recovery code is required" }, { status: 400 });
  }

  const { data: user } = await supabaseAdmin
    .from("users")
    .select("id, name, email, role, department, title, account_status, company_id")
    .eq("id", sub)
    .maybeSingle();

  if (!user || user.account_status !== "active") {
    return NextResponse.json({ error: "Invalid code" }, { status: 401 });
  }

  const valid = await redeemRecoveryCode(user.id, code);
  if (!valid) {
    return NextResponse.json({ error: "Invalid or already-used recovery code" }, { status: 401 });
  }

  const token = signSession({
    sub: user.id,
    role: user.role,
    name: user.name,
    email: user.email,
    companyId: user.company_id,
  });
  const remaining = await countRemainingRecoveryCodes(user.id);

  await supabaseAdmin
    .from("audit_log")
    .insert({ actor_id: user.id, actor_name: user.name, action: "login_via_recovery_code", target: "auth" });

  // Nudge the user to regenerate codes once they're running low — this is
  // informational only, not a hard requirement.
  if (remaining <= 2) {
    await supabaseAdmin.from("notifications").insert({
      user_id: user.id,
      title: "Running low on 2FA recovery codes",
      body: `You have ${remaining} backup code${remaining === 1 ? "" : "s"} left. Generate a new set from Settings.`,
    });
  }

  const res = NextResponse.json({
    user: { id: user.id, name: user.name, email: user.email, role: user.role, department: user.department, title: user.title },
    recoveryCodesRemaining: remaining,
  });
  res.cookies.set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 7,
  });
  res.cookies.set(MFA_PENDING_COOKIE, "", { path: "/", maxAge: 0 });
  return res;
}
