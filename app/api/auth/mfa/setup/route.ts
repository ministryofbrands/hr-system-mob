import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase";
import { generateSecret, buildEnrollmentQrCode } from "@/lib/totp";

// Step 1 of enabling 2FA: generate a secret (not yet active) and return a
// QR code the user scans. The secret only becomes `mfa_enabled` after they
// prove they can generate a valid code, in /api/auth/mfa/enable.
export async function POST() {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const secret = generateSecret();
  await supabaseAdmin.from("users").update({ mfa_secret: secret, mfa_enabled: false }).eq("id", session.sub);

  const qrCode = await buildEnrollmentQrCode(secret, session.email);
  return NextResponse.json({ secret, qrCode });
}
