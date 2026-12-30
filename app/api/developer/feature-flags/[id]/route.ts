import { NextRequest, NextResponse } from "next/server";
import { getSession, requirePlatformAdmin } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase";
import { logInfo } from "@/lib/dev-logger";

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!requirePlatformAdmin(session)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const { id } = await params;

  const body = await req.json();
  const patch: Record<string, unknown> = { updated_by: session!.sub, updated_at: new Date().toISOString() };
  if (typeof body.enabled === "boolean") patch.enabled = body.enabled;
  if (typeof body.name === "string") patch.name = body.name;
  if (typeof body.description === "string") patch.description = body.description;

  const { data, error } = await supabaseAdmin.from("feature_flags").update(patch).eq("id", id).select().single();
  if (error) return NextResponse.json({ error: "Could not update flag" }, { status: 500 });

  if (typeof body.enabled === "boolean") {
    await logInfo("feature-flags", `${body.enabled ? "Enabled" : "Disabled"} flag "${data.key}"`, { actor: session!.name });
  }
  return NextResponse.json({ flag: data });
}

export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!requirePlatformAdmin(session)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const { id } = await params;

  const { data } = await supabaseAdmin.from("feature_flags").select("key").eq("id", id).single();
  const { error } = await supabaseAdmin.from("feature_flags").delete().eq("id", id);
  if (error) return NextResponse.json({ error: "Could not delete flag" }, { status: 500 });

  await logInfo("feature-flags", `Deleted flag "${data?.key ?? id}"`, { actor: session!.name });
  return NextResponse.json({ ok: true });
}
