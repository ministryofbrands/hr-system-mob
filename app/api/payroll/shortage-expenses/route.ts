import { NextRequest, NextResponse } from "next/server";
import { getSession, requireRole } from "@/lib/auth";
import { supabaseAdmin, supabaseForToken } from "@/lib/supabase";

// GET /api/payroll/shortage-expenses — list logged shortage & damage expenses
export async function GET(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  if (!session.companyId) {
    return NextResponse.json({ error: "Platform admins must be in a company context" }, { status: 400 });
  }

  const { searchParams } = new URL(req.url);
  const userId = searchParams.get("user_id");
  const month = searchParams.get("month");
  const year = searchParams.get("year") ? Number(searchParams.get("year")) : null;
  const status = searchParams.get("status");

  let query = supabaseAdmin
    .from("shortage_expenses")
    .select("*, employee:users!user_id(id, name, department, title, email)")
    .eq("company_id", session.companyId)
    .order("incident_date", { ascending: false });

  // Employees can only view their own shortage records
  if (session.role === "employee") {
    query = query.eq("user_id", session.sub);
  } else if (userId) {
    query = query.eq("user_id", userId);
  }

  if (month) query = query.eq("month", month);
  if (year) query = query.eq("year", year);
  if (status && status !== "all") query = query.eq("status", status);

  const { data: expenses, error } = await query;
  if (error) {
    console.error("Error fetching shortage expenses:", error);
    return NextResponse.json({ error: "Could not fetch shortage expenses" }, { status: 500 });
  }

  return NextResponse.json({ expenses: expenses || [] });
}

// POST /api/payroll/shortage-expenses — HR or Accountant adds a new damage/shortage expense
export async function POST(req: NextRequest) {
  const session = await getSession();
  if (!requireRole(session, ["hr_admin", "hr_director", "super_admin", "accountant"])) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  if (!session!.companyId) {
    return NextResponse.json({ error: "Company context required" }, { status: 400 });
  }

  const body = await req.json().catch(() => ({}));
  const { user_id, item_description, category, incident_date, amount, month, year, notes } = body;

  if (!user_id || !item_description || !amount || Number(amount) <= 0) {
    return NextResponse.json(
      { error: "Employee, valid damage item description, and positive amount are required." },
      { status: 400 }
    );
  }

  const numericAmount = Math.round(Number(amount) * 100) / 100;
  const incDate = incident_date || new Date().toISOString().slice(0, 10);

  const { data: newRecord, error } = await supabaseAdmin
    .from("shortage_expenses")
    .insert({
      company_id: session!.companyId,
      user_id,
      item_description: item_description.trim(),
      category: category || "Equipment Damage",
      incident_date: incDate,
      amount: numericAmount,
      status: "Pending",
      month: month || null,
      year: year ? Number(year) : null,
      notes: notes ? notes.trim() : null,
      created_by: session!.sub,
    })
    .select("*, employee:users!user_id(name, department, title)")
    .single();

  if (error || !newRecord) {
    console.error("Error inserting shortage expense:", error);
    return NextResponse.json({ error: "Failed to record shortage expense" }, { status: 500 });
  }

  // Audit Log
  await supabaseAdmin.from("audit_log").insert({
    actor_id: session!.sub,
    actor_name: session!.name,
    action: "shortage_expense.create",
    target: user_id,
    meta: { amount: numericAmount, item: item_description, category },
  });

  return NextResponse.json({ ok: true, expense: newRecord });
}

// PATCH /api/payroll/shortage-expenses — update status (e.g. Waive or Cancel)
export async function PATCH(req: NextRequest) {
  const session = await getSession();
  if (!requireRole(session, ["hr_admin", "hr_director", "super_admin", "accountant"])) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const body = await req.json().catch(() => ({}));
  const { id, status, notes } = body;

  if (!id || !status) {
    return NextResponse.json({ error: "Record ID and status are required." }, { status: 400 });
  }

  const { data: updated, error } = await supabaseAdmin
    .from("shortage_expenses")
    .update({
      status,
      notes: notes !== undefined ? notes : undefined,
      updated_at: new Date().toISOString(),
    })
    .eq("id", id)
    .eq("company_id", session!.companyId)
    .select("*")
    .single();

  if (error || !updated) {
    return NextResponse.json({ error: "Could not update shortage record" }, { status: 500 });
  }

  return NextResponse.json({ ok: true, expense: updated });
}

// DELETE /api/payroll/shortage-expenses — delete a record
export async function DELETE(req: NextRequest) {
  const session = await getSession();
  if (!requireRole(session, ["hr_admin", "hr_director", "super_admin", "accountant"])) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { searchParams } = new URL(req.url);
  const id = searchParams.get("id");

  if (!id) {
    return NextResponse.json({ error: "Record ID required" }, { status: 400 });
  }

  const { error } = await supabaseAdmin
    .from("shortage_expenses")
    .delete()
    .eq("id", id)
    .eq("company_id", session!.companyId);

  if (error) {
    return NextResponse.json({ error: "Failed to delete record" }, { status: 500 });
  }

  return NextResponse.json({ ok: true });
}
