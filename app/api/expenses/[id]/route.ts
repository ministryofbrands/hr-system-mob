import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase";

export async function PATCH(req: NextRequest, context: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const allowedRoles = ["super_admin", "system_admin", "hr_director", "hr_admin", "accountant"];
  if (!session.isPlatformAdmin && !allowedRoles.includes(session.role)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  try {
    const { id: expenseId } = await context.params;
    const body = await req.json();

    // Fetch existing expense to check for amount modifications
    const { data: existing } = await supabaseAdmin
      .from("company_expenses")
      .select("amount, title")
      .eq("id", expenseId)
      .single();

    const updateData: Record<string, any> = {
      updated_at: new Date().toISOString(),
    };
    if ("status" in body) updateData.status = body.status;
    if ("title" in body) updateData.title = body.title;
    if ("amount" in body) updateData.amount = Number(body.amount);
    if ("category" in body) updateData.category = body.category;
    if ("paymentMethod" in body) updateData.payment_method = body.paymentMethod;
    if ("notes" in body) updateData.notes = body.notes;
    if ("vendorName" in body) updateData.vendor_name = body.vendorName;
    if ("referenceNo" in body) updateData.reference_no = body.referenceNo;
    if ("taxAmount" in body) updateData.tax_amount = Number(body.taxAmount);

    const { data, error } = await supabaseAdmin
      .from("company_expenses")
      .update(updateData)
      .eq("id", expenseId)
      .select()
      .single();

    if (error) return NextResponse.json({ error: "Could not update expense" }, { status: 500 });

    // If spending amount was modified, create an audit record
    if (existing && "amount" in body && Number(body.amount) !== Number(existing.amount)) {
      await supabaseAdmin.from("petty_cash_expense_audits").insert({
        expense_id: expenseId,
        modified_by: session.sub,
        previous_amount: Number(existing.amount),
        new_amount: Number(body.amount),
        reason: body.reason || `Spending amount modified from LKR ${Number(existing.amount).toLocaleString()} to LKR ${Number(body.amount).toLocaleString()} by ${session.name} (${session.role})`,
      });

      await supabaseAdmin.from("audit_log").insert({
        actor_id: session.sub,
        actor_name: session.name,
        action: "expense.amount_update",
        target: expenseId,
        meta: {
          previous_amount: Number(existing.amount),
          new_amount: Number(body.amount),
          reason: body.reason || "Expense spending amount updated",
        },
      });
    }

    return NextResponse.json({ expense: data });
  } catch (err) {
    return NextResponse.json({ error: "Server error" }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest, context: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const allowedRoles = ["super_admin", "system_admin", "hr_director", "hr_admin", "accountant"];
  if (!session.isPlatformAdmin && !allowedRoles.includes(session.role)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  try {
    const { id: expenseId } = await context.params;
    const { error } = await supabaseAdmin
      .from("company_expenses")
      .delete()
      .eq("id", expenseId);

    if (error) return NextResponse.json({ error: "Could not delete expense" }, { status: 500 });
    return NextResponse.json({ success: true });
  } catch (err) {
    return NextResponse.json({ error: "Server error" }, { status: 500 });
  }
}
