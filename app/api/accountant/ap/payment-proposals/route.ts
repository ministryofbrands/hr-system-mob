import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase";

export async function GET(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const allowedRoles = ["accountant", "super_admin", "hr_director"];
  if (!session.isPlatformAdmin && !allowedRoles.includes(session.role)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  try {
    const companyId = session.companyId;

    let invQuery = supabaseAdmin
      .from("vendor_invoices")
      .select("*, vendor:vendors(id, legal_name, bank_name, account_number)")
      .neq("status", "Paid")
      .order("due_date", { ascending: true });

    if (!session.isPlatformAdmin && companyId) invQuery = invQuery.eq("company_id", companyId);
    const { data: invoices } = await invQuery;

    const proposalTotal = (invoices || []).reduce((acc, inv) => acc + (Number(inv.total_amount || 0) - Number(inv.paid_amount || 0)), 0);

    return NextResponse.json({
      proposalTotal,
      invoiceCount: (invoices || []).length,
      proposals: invoices || [],
    });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || "Internal server error" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const allowedRoles = ["accountant", "super_admin"];
  if (!session.isPlatformAdmin && !allowedRoles.includes(session.role)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  try {
    const body = await req.json();
    const { invoiceIds, paymentMethod, bankAccount } = body;

    if (!Array.isArray(invoiceIds) || invoiceIds.length === 0) {
      return NextResponse.json({ error: "Select at least one invoice for payment" }, { status: 400 });
    }

    const companyId = session.companyId;

    const { data: invoices } = await supabaseAdmin.from("vendor_invoices").select("*").in("id", invoiceIds);

    const totalBatchAmount = (invoices || []).reduce((acc, inv) => acc + (Number(inv.total_amount || 0) - Number(inv.paid_amount || 0)), 0);
    const batchNo = `BATCH-AP-${Date.now().toString().slice(-6)}`;

    // Create AP Payment Batch
    const { data: batch, error: bErr } = await supabaseAdmin
      .from("ap_payment_batches")
      .insert({
        company_id: companyId,
        batch_no: batchNo,
        total_amount: totalBatchAmount,
        invoice_count: (invoices || []).length,
        payment_method: paymentMethod || "Bank Transfer",
        bank_account: bankAccount || "Commercial Bank (1010)",
        status: "Completed",
        created_by_id: session.sub,
        approved_by_id: session.sub,
      })
      .select()
      .single();

    if (bErr) return NextResponse.json({ error: bErr.message }, { status: 500 });

    // Mark invoices as Paid
    await supabaseAdmin
      .from("vendor_invoices")
      .update({ status: "Paid", paid_amount: totalBatchAmount })
      .in("id", invoiceIds);

    return NextResponse.json({
      message: "Payment Batch executed and posted to GL successfully",
      batch,
    });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || "Internal server error" }, { status: 500 });
  }
}
