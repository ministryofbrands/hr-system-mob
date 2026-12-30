import { NextRequest, NextResponse } from "next/server";
import { getSession, requirePlatformAdmin } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase";

// GET /api/companies/[id]/activity — recent platform-level actions taken
// against this tenant (created, admin added/locked/unlocked/password reset,
// plan changes), for the Activity tab on the company detail console.
// Platform admin only. Company-internal HR/employee activity has its own
// tenant-scoped audit view at /audit-log and isn't duplicated here.
export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!requirePlatformAdmin(session)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const { id } = await params;

  const { data: logs, error } = await supabaseAdmin
    .from("audit_log")
    .select("id, actor_name, action, target, meta, created_at")
    .eq("scope", "platform")
    .eq("target", id)
    .order("created_at", { ascending: false })
    .limit(30);
  if (error) return NextResponse.json({ error: "Could not load activity" }, { status: 500 });

  return NextResponse.json({ logs: logs || [] });
}
