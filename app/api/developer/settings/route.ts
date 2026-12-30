import { NextRequest, NextResponse } from "next/server";
import { getSession, requirePlatformAdmin } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase";
import { logInfo } from "@/lib/dev-logger";

// GET/PUT the "general" application-settings row.
export async function GET() {
  const session = await getSession();
  if (!requirePlatformAdmin(session)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const { data, error } = await supabaseAdmin.from("app_settings").select("value, updated_at").eq("key", "general").single();
  if (error) return NextResponse.json({ error: "Could not load settings" }, { status: 500 });
  return NextResponse.json({ settings: data.value, updatedAt: data.updated_at });
}

export async function PUT(req: NextRequest) {
  const session = await getSession();
  if (!requirePlatformAdmin(session)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const body = await req.json();
  const value = {
    appName: String(body.appName ?? "NexaHR"),
    supportEmail: String(body.supportEmail ?? ""),
    sessionTimeoutMinutes: Math.max(5, Number(body.sessionTimeoutMinutes) || 60),
    allowSelfRegistration: !!body.allowSelfRegistration,
  };

  const { error } = await supabaseAdmin
    .from("app_settings")
    .update({ value, updated_by: session!.sub, updated_at: new Date().toISOString() })
    .eq("key", "general");
  if (error) return NextResponse.json({ error: "Could not save settings" }, { status: 500 });

  await logInfo("app-settings", "Updated application settings", { actor: session!.name });
  return NextResponse.json({ settings: value });
}
