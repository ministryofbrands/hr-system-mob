import { NextRequest, NextResponse } from "next/server";
import { getSession, requireRole } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase";

// GET /api/audit?action=&actor=&target=&from=&to=&page=1&pageSize=50&format=csv
// Admin-only. Supports filtering by action, actor name (partial match),
// target (partial match), and a created_at date range, plus CSV export of
// the filtered result set (capped at 5000 rows to keep the export sane).
export async function GET(req: NextRequest) {
  const session = await getSession();
  if (!requireRole(session, ["super_admin"])) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  const params = req.nextUrl.searchParams;
  const action = params.get("action") || "";
  const actor = params.get("actor")?.trim() || "";
  const target = params.get("target")?.trim() || "";
  const from = params.get("from") || "";
  const to = params.get("to") || "";
  const format = params.get("format") || "json";
  const page = Math.max(1, Number(params.get("page")) || 1);
  const pageSize = Math.min(200, Math.max(1, Number(params.get("pageSize")) || 50));

  let q = supabaseAdmin.from("audit_log").select("*", { count: "exact" }).order("created_at", { ascending: false });
  if (session!.companyId) {
    q = q.eq("company_id", session!.companyId);
  }

  if (action) q = q.eq("action", action);
  if (actor) q = q.ilike("actor_name", `%${actor}%`);
  if (target) q = q.ilike("target", `%${target}%`);
  if (from) q = q.gte("created_at", from);
  if (to) q = q.lte("created_at", `${to}T23:59:59.999Z`);

  if (format === "csv") {
    q = q.limit(5000);
    const { data: logs, error } = await q;
    if (error) return NextResponse.json({ error: "Could not load audit log" }, { status: 500 });

    const header = ["timestamp", "actor", "action", "target", "details"];
    const rows = (logs || []).map((l) => [l.created_at, l.actor_name, l.action, l.target, JSON.stringify(l.meta || {})]);
    const csv = [header, ...rows]
      .map((row) => row.map((cell) => `"${String(cell ?? "").replace(/"/g, '""')}"`).join(","))
      .join("\n");

    await supabaseAdmin.from("audit_log").insert({
      actor_id: session!.sub,
      actor_name: session!.name,
      action: "audit.export",
      target: `${logs?.length ?? 0} rows`,
      meta: { action, actor, target, from, to },
    });

    return new NextResponse(csv, {
      headers: {
        "Content-Type": "text/csv",
        "Content-Disposition": `attachment; filename="audit-log-${new Date().toISOString().slice(0, 10)}.csv"`,
      },
    });
  }

  const from_ = (page - 1) * pageSize;
  q = q.range(from_, from_ + pageSize - 1);
  const { data: logs, error, count } = await q;
  if (error) return NextResponse.json({ error: "Could not load audit log" }, { status: 500 });

  // Distinct action list for the filter dropdown — cheap enough at this
  // table size, and keeps the UI's filter options in sync with reality
  // instead of a hardcoded list that drifts.
  const { data: actionRows } = await supabaseAdmin.from("audit_log").select("action").eq("company_id", session!.companyId);
  const actions = Array.from(new Set((actionRows || []).map((r) => r.action))).sort();

  return NextResponse.json({ logs, total: count ?? logs?.length ?? 0, actions });
}
