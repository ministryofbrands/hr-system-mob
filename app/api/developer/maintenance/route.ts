import { NextRequest, NextResponse } from "next/server";
import { getSession, requirePlatformAdmin } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase";
import { logInfo } from "@/lib/dev-logger";

// Readable by any signed-in role — AppShell checks this on every page
// load to decide whether to show the maintenance blocker. Only
// super_admin can change it.
export async function GET() {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });

  const { data, error } = await supabaseAdmin.from("app_settings").select("value").eq("key", "maintenance").single();
  if (error) return NextResponse.json({ error: "Could not load maintenance state" }, { status: 500 });
  return NextResponse.json({ maintenance: data.value });
}

export async function PUT(req: NextRequest) {
  const session = await getSession();
  if (!requirePlatformAdmin(session)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const body = await req.json();
  const value = {
    enabled: !!body.enabled,
    message: String(body.message || "NexaHR is undergoing scheduled maintenance. Please check back shortly."),
    allowedRoles: ["super_admin"], // super_admin can never lock themselves out
  };

  const { error } = await supabaseAdmin
    .from("app_settings")
    .update({ value, updated_by: session!.sub, updated_at: new Date().toISOString() })
    .eq("key", "maintenance");
  if (error) return NextResponse.json({ error: "Could not update maintenance mode" }, { status: 500 });

  await logInfo("maintenance", `Maintenance mode ${value.enabled ? "enabled" : "disabled"}`, { actor: session!.name });
  return NextResponse.json({ maintenance: value });
}
