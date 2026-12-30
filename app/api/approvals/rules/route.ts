import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase";
import { verifyCsrf } from "@/lib/csrf";

export async function GET(req: NextRequest) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let query = supabaseAdmin.from("approval_rules").select("*").order("step_order", { ascending: true });

  if (session.companyId) {
    query = query.eq("company_id", session.companyId);
  }

  const { data: rules, error } = await query;
  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ rules: rules || [] });
}

export async function POST(req: NextRequest) {
  if (!verifyCsrf(req)) {
    return NextResponse.json({ error: "Invalid CSRF origin" }, { status: 403 });
  }

  const session = await getSession();
  if (!session || (session.role !== "super_admin" && session.role !== "hr_director")) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  try {
    const body = await req.json();
    const { name, requestType, minAmount, maxAmount, departmentId, approverRole, stepOrder } = body;

    if (!name || !requestType || !approverRole) {
      return NextResponse.json({ error: "Missing required fields: name, requestType, approverRole" }, { status: 400 });
    }

    const { data: rule, error } = await supabaseAdmin
      .from("approval_rules")
      .insert({
        name,
        request_type: requestType,
        min_amount: minAmount ? Number(minAmount) : 0,
        max_amount: maxAmount ? Number(maxAmount) : null,
        department_id: departmentId || null,
        approver_role: approverRole,
        step_order: stepOrder ? Number(stepOrder) : 1,
        company_id: session.companyId,
      })
      .select()
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ success: true, rule });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || "Failed to create approval rule" }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  if (!verifyCsrf(req)) {
    return NextResponse.json({ error: "Invalid CSRF origin" }, { status: 403 });
  }

  const session = await getSession();
  if (!session || (session.role !== "super_admin" && session.role !== "hr_director")) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { searchParams } = new URL(req.url);
  const id = searchParams.get("id");

  if (!id) {
    return NextResponse.json({ error: "Rule ID required" }, { status: 400 });
  }

  const { error } = await supabaseAdmin.from("approval_rules").delete().eq("id", id);
  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ success: true });
}
