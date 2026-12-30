import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase";

export async function GET(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    const { searchParams } = new URL(req.url);
    const vendor_id = searchParams.get("vendor_id");
    const startDate = searchParams.get("startDate") || "2026-01-01";
    const endDate = searchParams.get("endDate") || new Date().toISOString().slice(0, 10);

    if (!vendor_id) {
      return NextResponse.json({ error: "Vendor ID is required for Statement" }, { status: 400 });
    }

    // Fetch vendor detail
    const { data: vendor } = await supabaseAdmin.from("vendors").select("*").eq("id", vendor_id).single();
    if (!vendor) return NextResponse.json({ error: "Vendor not found" }, { status: 404 });

    // Fetch Invoices
    const { data: invoices } = await supabaseAdmin
      .from("vendor_invoices")
      .select("*")
      .eq("vendor_id", vendor_id)
      .gte("invoice_date", startDate)
      .lte("invoice_date", endDate)
      .order("invoice_date", { ascending: true });

    // Fetch Payments
    const { data: payments } = await supabaseAdmin
      .from("ap_payments")
      .select("*")
      .eq("vendor_id", vendor_id)
      .gte("payment_date", startDate)
      .lte("payment_date", endDate)
      .order("payment_date", { ascending: true });

    // Fetch Credit/Debit Notes
    const { data: notes } = await supabaseAdmin
      .from("vendor_credit_debit_notes")
      .select("*")
      .eq("vendor_id", vendor_id)
      .order("created_at", { ascending: true });

    const totalInvoiced = (invoices || []).reduce((acc, i) => acc + Number(i.total_amount || 0), 0);
    const totalPaid = (payments || []).reduce((acc, p) => acc + Number(p.amount || 0), 0);
    const totalCreditNotes = (notes || []).filter((n) => n.note_type === "CREDIT_NOTE").reduce((acc, n) => acc + Number(n.amount || 0), 0);
    const totalDebitNotes = (notes || []).filter((n) => n.note_type === "DEBIT_NOTE").reduce((acc, n) => acc + Number(n.amount || 0), 0);

    const openingBalance = 0.0;
    const closingBalance = openingBalance + totalInvoiced + totalDebitNotes - totalPaid - totalCreditNotes;

    // Timeline entries sorted chronologically
    const ledgerEntries: any[] = [];

    (invoices || []).forEach((inv) => {
      ledgerEntries.push({
        date: inv.invoice_date,
        type: "INVOICE",
        reference: `Inv #${inv.invoice_number}`,
        description: inv.matching_reason || "Vendor Invoice Entry",
        debit: 0,
        credit: Number(inv.total_amount),
      });
    });

    (payments || []).forEach((pay) => {
      ledgerEntries.push({
        date: pay.payment_date,
        type: "PAYMENT",
        reference: `Pay #${pay.payment_no}`,
        description: `Payment via ${pay.payment_method}`,
        debit: Number(pay.amount),
        credit: 0,
      });
    });

    (notes || []).forEach((n) => {
      ledgerEntries.push({
        date: n.created_at?.slice(0, 10) || startDate,
        type: n.note_type,
        reference: `Note #${n.note_no}`,
        description: n.reason,
        debit: n.note_type === "CREDIT_NOTE" ? Number(n.amount) : 0,
        credit: n.note_type === "DEBIT_NOTE" ? Number(n.amount) : 0,
      });
    });

    ledgerEntries.sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());

    let runningBal = openingBalance;
    const statementLines = ledgerEntries.map((e) => {
      runningBal = runningBal + e.credit - e.debit;
      return {
        ...e,
        runningBalance: runningBal,
      };
    });

    return NextResponse.json({
      vendor,
      statementPeriod: { startDate, endDate },
      summary: {
        openingBalance,
        totalInvoiced,
        totalPaid,
        totalCreditNotes,
        totalDebitNotes,
        closingBalance,
      },
      statementLines,
    });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || "Internal server error" }, { status: 500 });
  }
}
