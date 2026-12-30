import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase";
import { evaluatePaymentApprovalLevel, generateCommercialBankBulkFile } from "@/lib/ap-engine";

export async function GET(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    const { searchParams } = new URL(req.url);
    const export_bank = searchParams.get("export_bank");

    // Fetch approved & ready invoices for proposal
    let query = supabaseAdmin
      .from("vendor_invoices")
      .select("*, vendor:vendors(id, legal_name, display_name, bank_name, bank_branch, account_number, status)")
      .in("status", ["Approved", "Partially Paid", "Overdue", "Scheduled"])
      .order("due_date", { ascending: true });

    if (!session.isPlatformAdmin && session.companyId) {
      query = query.eq("company_id", session.companyId);
    }

    const { data: invoices } = await query;

    // Filter out blocked vendors
    const proposalInvoices = (invoices || []).filter((inv) => inv.vendor?.status !== "Blocked" && inv.duplicate_flag !== true);

    const totalProposalAmount = proposalInvoices.reduce((acc, inv) => acc + (Number(inv.total_amount) - Number(inv.paid_amount || 0)), 0);

    // Fetch batches
    let batchQuery = supabaseAdmin.from("ap_payment_batches").select("*").order("created_at", { ascending: false });
    if (!session.isPlatformAdmin && session.companyId) batchQuery = batchQuery.eq("company_id", session.companyId);
    const { data: batches } = await batchQuery;

    // Bank Export requested
    if (export_bank === "commercial_bank") {
      const exportList = proposalInvoices.map((inv) => ({
        payment_no: `PAY-${inv.invoice_number}`,
        vendor_name: inv.vendor?.legal_name || "Vendor",
        bank_account: inv.vendor?.account_number || "1010000000",
        bank_name: inv.vendor?.bank_name || "Commercial Bank PLC",
        bank_branch: "Main Branch",
        amount: Number(inv.total_amount) - Number(inv.paid_amount || 0),
        reference_no: `Invoice ${inv.invoice_number}`,
      }));

      const csvContent = generateCommercialBankBulkFile(exportList);
      return new NextResponse(csvContent, {
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": `attachment; filename="commercial_bank_ap_bulk_payment_${new Date().toISOString().slice(0, 10)}.csv"`,
        },
      });
    }

    return NextResponse.json({
      proposalInvoices: proposalInvoices || [],
      totalProposalAmount,
      batches: batches || [],
    });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || "Internal server error" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    const body = await req.json();
    const { invoice_id, payment_amount, payment_method, bank_account, reference_no, partial_payment } = body;

    if (!invoice_id || !payment_amount) {
      return NextResponse.json({ error: "Invoice ID and Payment Amount are required" }, { status: 400 });
    }

    const { data: invoice } = await supabaseAdmin.from("vendor_invoices").select("*, vendor:vendors(legal_name)").eq("id", invoice_id).single();
    if (!invoice) return NextResponse.json({ error: "Invoice not found" }, { status: 404 });

    const payAmt = Number(payment_amount);
    const existingPaid = Number(invoice.paid_amount || 0);
    const newTotalPaid = existingPaid + payAmt;
    const invoiceTotal = Number(invoice.total_amount);

    if (payAmt <= 0) return NextResponse.json({ error: "Payment amount must be greater than zero" }, { status: 400 });
    if (newTotalPaid > invoiceTotal + 0.01) {
      return NextResponse.json({ error: `Payment amount (LKR ${payAmt.toLocaleString()}) exceeds remaining balance (LKR ${(invoiceTotal - existingPaid).toLocaleString()})` }, { status: 400 });
    }

    // Evaluate Approval Threshold
    const approvalCheck = evaluatePaymentApprovalLevel(payAmt);
    if (approvalCheck.requiredRole === "cfo" && session.role !== "super_admin" && session.role !== "hr_director") {
      return NextResponse.json({ error: `High Value Payment (> LKR 1M) requires ${approvalCheck.tierName} sign-off.` }, { status: 403 });
    }

    const companyId = session.companyId;

    // Create Payment Record
    const payment_no = `PAY-2026-${Math.floor(1000 + Math.random() * 9000)}`;

    const { data: paymentRecord, error: payErr } = await supabaseAdmin
      .from("ap_payments")
      .insert({
        company_id: companyId,
        payment_no,
        vendor_id: invoice.vendor_id,
        invoice_id: invoice.id,
        payment_date: new Date().toISOString().slice(0, 10),
        payment_method: payment_method || "Bank Transfer",
        bank_account: bank_account || "Commercial Bank (1010)",
        amount: payAmt,
        reference_no: reference_no || `Settlement for Invoice ${invoice.invoice_number}`,
        created_by_id: session.sub,
      })
      .select()
      .single();

    if (payErr) return NextResponse.json({ error: payErr.message }, { status: 500 });

    // Update Invoice Status (Paid vs Partially Paid)
    const isFullyPaid = Math.abs(newTotalPaid - invoiceTotal) < 0.01;
    const newStatus = isFullyPaid ? "Paid" : "Partially Paid";

    await supabaseAdmin
      .from("vendor_invoices")
      .update({
        paid_amount: newTotalPaid,
        status: newStatus,
      })
      .eq("id", invoice_id);

    // Generate Payment Journal Entry (Dr Accounts Payable 2000, Cr Bank Account 1020)
    await generatePaymentJournalEntry(companyId || "", payment_no, invoice.invoice_number, payAmt, bank_account);

    return NextResponse.json({
      message: isFullyPaid
        ? `Payment of LKR ${payAmt.toLocaleString()} recorded. Invoice #${invoice.invoice_number} is now FULLY PAID.`
        : `Partial Payment of LKR ${payAmt.toLocaleString()} recorded. Remaining balance: LKR ${(invoiceTotal - newTotalPaid).toLocaleString()}. Status: PARTIALLY PAID.`,
      payment: paymentRecord,
      invoiceStatus: newStatus,
      remainingBalance: Math.max(0, invoiceTotal - newTotalPaid),
    });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || "Internal server error" }, { status: 500 });
  }
}

async function generatePaymentJournalEntry(companyId: string, payment_no: string, invoice_number: string, amount: number, bank_account?: string) {
  try {
    const entry_number = `JE-PAY-${Math.floor(10000 + Math.random() * 90000)}`;

    const { data: je } = await supabaseAdmin
      .from("journal_entries")
      .insert({
        company_id: companyId,
        entry_number,
        entry_date: new Date().toISOString().slice(0, 10),
        reference: `AP Payment #${payment_no}`,
        description: `Settlement of Vendor Invoice #${invoice_number}`,
        status: "Posted",
        total_debit: amount,
        total_credit: amount,
      })
      .select()
      .single();

    if (!je) return;

    const { data: apAcc } = await supabaseAdmin.from("chart_of_accounts").select("id").eq("company_id", companyId).eq("account_code", "2000").maybeSingle();
    const { data: bankAcc } = await supabaseAdmin.from("chart_of_accounts").select("id").eq("company_id", companyId).eq("account_code", "1020").maybeSingle();

    if (apAcc) {
      await supabaseAdmin.from("journal_entry_lines").insert({
        journal_entry_id: je.id,
        account_id: apAcc.id,
        debit: amount,
        credit: 0,
        description: `Clear Accounts Payable 2000 for Invoice ${invoice_number}`,
      });
    }

    if (bankAcc) {
      await supabaseAdmin.from("journal_entry_lines").insert({
        journal_entry_id: je.id,
        account_id: bankAcc.id,
        debit: 0,
        credit: amount,
        description: `Outflow Commercial Bank Operating Account 1020`,
      });
    }
  } catch (err) {
    console.error("Failed to post payment journal entry:", err);
  }
}
