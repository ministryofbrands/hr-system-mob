import { NextRequest, NextResponse } from "next/server";
import { getSession, requirePlatformAdmin } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase";
import { logInfo } from "@/lib/dev-logger";

export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!requirePlatformAdmin(session)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const { id } = await params;

  const { data, error } = await supabaseAdmin
    .from("api_keys")
    .update({ revoked_at: new Date().toISOString() })
    .eq("id", id)
    .select("name")
    .single();
  if (error) return NextResponse.json({ error: "Could not revoke key" }, { status: 500 });

  await logInfo("api-keys", `Revoked API key "${data.name}"`, { actor: session!.name });
  return NextResponse.json({ ok: true });
}
