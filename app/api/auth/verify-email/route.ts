import { NextRequest, NextResponse } from "next/server";
import crypto from "crypto";
import { supabaseAdmin } from "@/lib/supabase";
import { confirmAuthUserEmail } from "@/lib/supabase-auth-sync";

function hashToken(token: string) {
  return crypto.createHash("sha256").update(token).digest("hex");
}

export async function POST(req: NextRequest) {
  const { token } = await req.json().catch(() => ({ token: "" }));
  if (!token || typeof token !== "string") {
    return NextResponse.json({ error: "Missing verification token" }, { status: 400 });
  }

  const tokenHash = hashToken(token);
  const { data: user } = await supabaseAdmin
    .from("users")
    .select("id, email_verify_expires, email_verified, auth_user_id")
    .eq("email_verify_token_hash", tokenHash)
    .maybeSingle();

  if (!user) {
    return NextResponse.json({ error: "This verification link is invalid." }, { status: 400 });
  }
  if (user.email_verified) {
    return NextResponse.json({ message: "Email already verified — you can sign in." });
  }
  if (!user.email_verify_expires || new Date(user.email_verify_expires) < new Date()) {
    return NextResponse.json({ error: "This verification link has expired. Please register again or contact HR." }, { status: 400 });
  }

  await supabaseAdmin
    .from("users")
    .update({ email_verified: true, email_verify_token_hash: null, email_verify_expires: null })
    .eq("id", user.id);
  if (user.auth_user_id) await confirmAuthUserEmail(user.auth_user_id);

  return NextResponse.json({ message: "Email verified. You can sign in once HR approves your account." });
}
