import { NextRequest, NextResponse } from "next/server";
import { getSession, requirePlatformAdmin } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase";

// GET /api/developer/logs?level=error&source=&page=1&pageSize=50
// Backs both "System Logs" (no level filter, or level=info/warn) and
// "Error Logs" (level=error) tabs in the Developer Console.
export async function GET(req: NextRequest) {
  const session = await getSession();
  if (!requirePlatformAdmin(session)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const params = req.nextUrl.searchParams;
  const level = params.get("level") || "";
  const source = params.get("source")?.trim() || "";
  const page = Math.max(1, Number(params.get("page")) || 1);
  const pageSize = Math.min(200, Math.max(1, Number(params.get("pageSize")) || 50));

  let q = supabaseAdmin.from("system_logs").select("*", { count: "exact" }).order("created_at", { ascending: false });
  if (level) q = q.eq("level", level);
  if (source) q = q.ilike("source", `%${source}%`);

  const from = (page - 1) * pageSize;
  q = q.range(from, from + pageSize - 1);
  const { data, error, count } = await q;
  if (error) return NextResponse.json({ error: "Could not load logs" }, { status: 500 });

  return NextResponse.json({ logs: data, total: count ?? data?.length ?? 0 });
}
