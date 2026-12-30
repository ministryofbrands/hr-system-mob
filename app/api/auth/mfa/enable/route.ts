import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase";
import { verifyCode } from "@/lib/totp";
import { generateRecoveryCodes } from "@/lib/mfa-recovery";

// Step 2: confirm the user's authenticator app produces valid codes before
// actually turning 2FA on. Also used with { disable: true } to turn it off,
// and with { regenerateRecoveryCodes: true } to issue a fresh set of
// backup codes without touching the TOTP secret.
export async function POST(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { code, disable, regenerateRecoveryCodes } = await req.json().catch(() => ({}));

  if (disable) {
    await supabaseAdmin.from("users").update({ mfa_enabled: false, mfa_secret: null }).eq("id", session.sub);
    await supabaseAdmin.from("mfa_recovery_codes").delete().eq("user_id", session.sub);
    return NextResponse.json({ ok: true, mfaEnabled: false });
  }

  if (regenerateRecoveryCodes) {
    const { data: user } = await supabaseAdmin.from("users").select("mfa_enabled").eq("id", session.sub).single();
    if (!user?.mfa_enabled) return NextResponse.json({ error: "2FA isn't enabled" }, { status: 400 });
    const recoveryCodes = await generateRecoveryCodes(session.sub);
    return NextResponse.json({ ok: true, recoveryCodes });
  }

  const { data: user } = await supabaseAdmin.from("users").select("mfa_secret").eq("id", session.sub).single();
  if (!user?.mfa_secret) return NextResponse.json({ error: "Start setup first" }, { status: 400 });
  if (!verifyCode(user.mfa_secret, String(code || ""))) {
    return NextResponse.json({ error: "Invalid code" }, { status: 400 });
  }

  await supabaseAdmin.from("users").update({ mfa_enabled: true }).eq("id", session.sub);
  // Issued once, on first enable — the user must save these now, we never
  // show them again (only hashes are persisted).
  const recoveryCodes = await generateRecoveryCodes(session.sub);
  return NextResponse.json({ ok: true, mfaEnabled: true, recoveryCodes });
}
