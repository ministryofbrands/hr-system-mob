import { NextRequest, NextResponse } from "next/server";
import { getSession, requireRole } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase";

// POST /api/employees/bulk
// body: { ids: string[], action: "set_department" | "set_role" | "set_manager", value: string | null }
// Applies one change across many selected employees at once. Role changes
// are admin-only; department/manager reassignment is HR+admin. Offboarding
// stays a dedicated per-employee flow (app/api/offboarding) since it kicks
// off a checklist, so it's intentionally not one of the bulk actions here.
export async function POST(req: NextRequest) {
  const session = await getSession();
  if (!requireRole(session, ["hr_admin", "hr_director", "super_admin"])) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { ids, action, value } = await req.json();
  if (!Array.isArray(ids) || ids.length === 0) {
    return NextResponse.json({ error: "No employees selected" }, { status: 400 });
  }
  if (ids.length > 200) {
    return NextResponse.json({ error: "Too many employees selected at once (max 200)" }, { status: 400 });
  }

  let column: string;
  let update: Record<string, unknown>;

  switch (action) {
    case "set_department":
      if (typeof value !== "string" || !value.trim()) {
        return NextResponse.json({ error: "A department is required" }, { status: 400 });
      }
      column = "department";
      update = { department: value.trim() };
      break;
    case "set_role":
      if (!requireRole(session, ["super_admin"])) {
        return NextResponse.json({ error: "Only admins can bulk-change roles" }, { status: 403 });
      }
      if (!["super_admin", "hr_director", "hr_admin", "employee"].includes(value)) {
        return NextResponse.json({ error: "Invalid role" }, { status: 400 });
      }
      column = "role";
      update = { role: value };
      break;
    case "set_manager":
      column = "manager_id";
      update = { manager_id: value || null };
      break;
    default:
      return NextResponse.json({ error: "Unknown bulk action" }, { status: 400 });
  }

  // Don't let someone bulk-demote themselves out of admin by accident.
  const targetIds = action === "set_role" ? ids.filter((id: string) => id !== session!.sub) : ids;
  if (targetIds.length === 0) {
    return NextResponse.json({ error: "Nothing to update" }, { status: 400 });
  }
  if (!session!.companyId) {
    return NextResponse.json({ error: "Platform admins can't bulk-edit a company's employees" }, { status: 400 });
  }

  let updateQuery = supabaseAdmin
    .from("users")
    .update(update)
    .in("id", targetIds)
    .eq("company_id", session!.companyId); // silently drops any id from another company rather than touching it
  // Same invisibility rule as the single-employee routes — a non-super-admin
  // can never touch a super_admin row, even by id, through a bulk action.
  if (session!.role !== "super_admin") updateQuery = updateQuery.neq("role", "super_admin");

  const { data: updated, error } = await updateQuery.select("id");
  if (error) return NextResponse.json({ error: "Bulk update failed" }, { status: 500 });

  await supabaseAdmin.from("audit_log").insert({
    actor_id: session!.sub,
    actor_name: session!.name,
    action: "employee.bulk_update",
    target: `${targetIds.length} employees`,
    meta: { column, value, count: updated?.length ?? 0, ids: targetIds },
  });

  return NextResponse.json({ ok: true, updated: updated?.length ?? 0 });
}
