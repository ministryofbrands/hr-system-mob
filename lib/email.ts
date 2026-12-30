/**
 * Real email delivery via Resend (https://resend.com). Replaces the
 * "notifications are in-app only" gap for anything that has to reach
 * someone outside the app: email verification, password reset,
 * payslip-ready, offboarding notices, leave decisions.
 *
 * Requires RESEND_API_KEY and EMAIL_FROM in .env.local. If they're not
 * set (e.g. local dev without email configured yet), sendEmail() logs a
 * warning and no-ops instead of throwing — auth flows that depend on
 * email (verification, reset) will not silently succeed, but nothing
 * else in the app should hard-crash just because email isn't wired up
 * yet. See README for how to get a Resend API key.
 */

const RESEND_API_KEY = process.env.RESEND_API_KEY;
const EMAIL_FROM = process.env.EMAIL_FROM || "NexaHR <onboarding@resend.dev>";
export const APP_URL = process.env.APP_URL || "http://localhost:3000";

export class EmailNotConfiguredError extends Error {
  constructor() {
    super("RESEND_API_KEY is not set — add it to .env.local to send real email. See .env.example.");
    this.name = "EmailNotConfiguredError";
  }
}

type SendEmailInput = {
  to: string;
  subject: string;
  html: string;
};

/**
 * Low-level send. Throws EmailNotConfiguredError if RESEND_API_KEY is
 * missing so callers that MUST have email delivery (verification, reset)
 * can distinguish "not configured" from "provider error" and respond
 * accordingly, instead of pretending the email went out.
 */
export async function sendEmail({ to, subject, html }: SendEmailInput): Promise<void> {
  if (!RESEND_API_KEY) {
    console.warn(`[email] RESEND_API_KEY not set — skipping email to ${to}: "${subject}"`);
    throw new EmailNotConfiguredError();
  }

  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${RESEND_API_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ from: EMAIL_FROM, to, subject, html }),
  });

  if (!res.ok) {
    const body = await res.text().catch(() => "");
    console.error(`[email] Resend send failed (${res.status}): ${body}`);
    throw new Error(`Failed to send email: ${res.status}`);
  }
}

/**
 * Same as sendEmail but never throws — for notifications that are nice to
 * have but shouldn't fail the request that triggered them (payslip-ready,
 * leave-decision, offboarding notices). Auth-critical emails
 * (verification, reset) should call sendEmail() directly instead.
 */
export async function sendEmailBestEffort(input: SendEmailInput): Promise<void> {
  try {
    await sendEmail(input);
  } catch (err) {
    console.error("[email] best-effort send failed:", err);
  }
}

function layout(bodyHtml: string): string {
  return `
    <div style="font-family:-apple-system,Segoe UI,Roboto,sans-serif;max-width:480px;margin:0 auto;padding:32px 24px;color:#1e293b;">
      <div style="display:flex;align-items:center;gap:10px;margin-bottom:28px;">
        <div style="width:32px;height:32px;border-radius:10px;background:linear-gradient(135deg,#3b82f6,#4f46e5);"></div>
        <span style="font-weight:700;font-size:16px;">NexaHR</span>
      </div>
      ${bodyHtml}
      <p style="margin-top:32px;font-size:12px;color:#94a3b8;">
        If you weren't expecting this email, you can safely ignore it.
      </p>
    </div>
  `;
}

export function verificationEmailHtml(name: string, verifyUrl: string): string {
  return layout(`
    <h2 style="font-size:18px;margin:0 0 8px;">Verify your email</h2>
    <p style="font-size:14px;line-height:1.6;color:#475569;">Hi ${escapeHtml(name)}, confirm this is your email address to finish setting up your NexaHR account.</p>
    <a href="${verifyUrl}" style="display:inline-block;margin-top:16px;background:#2563eb;color:#fff;text-decoration:none;font-size:14px;font-weight:600;padding:10px 20px;border-radius:999px;">Verify email</a>
    <p style="font-size:12px;color:#94a3b8;margin-top:16px;">This link expires in 24 hours.</p>
  `);
}

export function passwordResetEmailHtml(name: string, resetUrl: string): string {
  return layout(`
    <h2 style="font-size:18px;margin:0 0 8px;">Reset your password</h2>
    <p style="font-size:14px;line-height:1.6;color:#475569;">Hi ${escapeHtml(name)}, we received a request to reset your NexaHR password. This link is valid for 1 hour.</p>
    <a href="${resetUrl}" style="display:inline-block;margin-top:16px;background:#2563eb;color:#fff;text-decoration:none;font-size:14px;font-weight:600;padding:10px 20px;border-radius:999px;">Reset password</a>
    <p style="font-size:12px;color:#94a3b8;margin-top:16px;">Didn't request this? Your password is still safe — just ignore this email.</p>
  `);
}

function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c] as string));
}
