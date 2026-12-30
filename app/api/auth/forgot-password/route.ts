import { NextRequest, NextResponse } from "next/server";
import crypto from "crypto";
import { supabaseAdmin } from "@/lib/supabase";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { sendEmail, passwordResetEmailHtml, APP_URL, EmailNotConfiguredError } from "@/lib/email";

const RESET_TOKEN_TTL_MINUTES = 60;

function hashToken(token: string) {
  return crypto.createHash("sha256").update(token).digest("hex");
}

// Always returns the same generic response whether or not the email
// exists — otherwise this endpoint becomes a way to enumerate registered
// accounts one guess at a time.
const GENERIC_RESPONSE = NextResponse.json({
  message: "If an account exists for that email, a password reset link is on its way.",
});

export async function POST(req: NextRequest) {
  const ip = getClientIp(req);
  const { allowed } = await checkRateLimit("forgot-password", ip, 5, 60 * 10);
  if (!allowed) {
    // Still generic — don't confirm/deny anything via rate-limit responses either.
    return GENERIC_RESPONSE;
  }

  const { email } = await req.json().catch(() => ({ email: "" }));
  if (!email || typeof email !== "string") {
    return NextResponse.json({ error: "Email is required" }, { status: 400 });
  }

  const normalizedEmail = email.toLowerCase().trim();
  const { data: user } = await supabaseAdmin
    .from("users")
    .select("id, name, email, deleted_at")
    .eq("email", normalizedEmail)
    .maybeSingle();

  if (!user || user.deleted_at) {
    return GENERIC_RESPONSE;
  }

  const resetToken = crypto.randomBytes(32).toString("hex");
  const resetExpires = new Date(Date.now() + RESET_TOKEN_TTL_MINUTES * 60 * 1000).toISOString();

  await supabaseAdmin
    .from("users")
    .update({ password_reset_token_hash: hashToken(resetToken), password_reset_expires: resetExpires })
    .eq("id", user.id);

  const resetUrl = `${APP_URL}/reset-password?token=${resetToken}`;
  try {
    await sendEmail({
      to: user.email,
      subject: "Reset your NexaHR password",
      html: passwordResetEmailHtml(user.name, resetUrl),
    });
  } catch (err) {
    if (!(err instanceof EmailNotConfiguredError)) {
      console.error("[forgot-password] failed to send email:", err);
    } else {
      console.warn("[forgot-password] RESEND_API_KEY not set — reset link was generated but not emailed:", resetUrl);
    }
  }

  return GENERIC_RESPONSE;
}
