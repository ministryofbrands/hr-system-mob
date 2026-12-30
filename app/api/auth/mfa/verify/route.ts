import { NextRequest, NextResponse } from "next/server";
import jwt from "jsonwebtoken";
import { supabaseAdmin } from "@/lib/supabase";
import { signSession, SESSION_COOKIE } from "@/lib/auth";
import { verifyCode } from "@/lib/totp";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";

const JWT_SECRET = process.env.JWT_SECRET || "dev-secret-change-me";
const MFA_PENDING_COOKIE = "nexahr_mfa_pending";

// Second step of login when the account has 2FA enabled: exchange the
// short-lived pending cookie + a 6-digit TOTP code for a real session.
export async function POST(req: NextRequest) {
  const ip = getClientIp(req);
  const { allowed } = await checkRateLimit("mfa-verify", ip, 15, 60);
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
  const { data: user } = await supabaseAdmin
    .from("users")
    .select("id, name, email, role, department, title, mfa_secret, account_status, company_id")
    .eq("id", sub)
    .maybeSingle();

  if (!user || user.account_status !== "active" || !user.mfa_secret) {
    return NextResponse.json({ error: "Invalid code" }, { status: 401 });
  }
  if (!verifyCode(user.mfa_secret, String(code || ""))) {
    return NextResponse.json({ error: "Invalid code" }, { status: 401 });
  }

  const token = signSession({
    sub: user.id,
    role: user.role,
    name: user.name,
    email: user.email,
    companyId: user.company_id,
  });
  await supabaseAdmin
    .from("audit_log")
    .insert({ actor_id: user.id, actor_name: user.name, action: "login", target: "auth" });

  const res = NextResponse.json({
    user: { id: user.id, name: user.name, email: user.email, role: user.role, department: user.department, title: user.title },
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
