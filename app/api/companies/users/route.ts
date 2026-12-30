import { NextRequest, NextResponse } from "next/server";
import { getSession, requirePlatformAdmin } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase";

const PAGE_SIZE = 25;

// GET /api/companies/users — cross-tenant user directory, Platform Super
// Admin only. /api/permissions (the tenant-scoped equivalent) deliberately
// 400s for a platform admin since it has no company_id to scope by — this
// route is that missing "manage everyone, everywhere" surface instead.
// Paginated: this is a global admin tool, not a per-tenant list, so an
// unbounded `select *` across every tenant isn't acceptable at scale.
export async function GET(req: NextRequest) {
  const session = await getSession();
  if (!requirePlatformAdmin(session)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const { searchParams } = new URL(req.url);
  const q = (searchParams.get("q") || "").trim();
  const page = Math.max(1, parseInt(searchParams.get("page") || "1", 10) || 1);
  const from = (page - 1) * PAGE_SIZE;
  const to = from + PAGE_SIZE - 1;

  let query = supabaseAdmin
    .from("users")
    .select("id, name, email, role, account_status, locked_until, company_id, created_at", { count: "exact" })
    .is("deleted_at", null)
    .order("created_at", { ascending: false })
    .range(from, to);

  if (q) {
    // ilike across name/email — good enough for an admin search box at
    // this scale; a dedicated search index isn't warranted here.
    query = query.or(`name.ilike.%${q}%,email.ilike.%${q}%`);
  }

  const { data: users, error, count } = await query;
  if (error) return NextResponse.json({ error: "Could not load users" }, { status: 500 });

  const companyIds = [...new Set((users || []).map((u) => u.company_id).filter(Boolean))];
  const { data: companies } = companyIds.length
    ? await supabaseAdmin.from("companies").select("id, name, plan").in("id", companyIds)
    : { data: [] };
  const companyById = new Map((companies || []).map((c) => [c.id, c]));

  return NextResponse.json({
    users: (users || []).map((u) => ({
      ...u,
      locked: !!u.locked_until && new Date(u.locked_until) > new Date(),
      company: u.company_id ? companyById.get(u.company_id) || null : null, // null company_id = a platform admin
    })),
    page,
    pageSize: PAGE_SIZE,
    total: count || 0,
  });
}
