import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase";
import { calculateDueDate, detectDuplicateInvoice, perform3WayMatch } from "@/lib/ap-engine";

export async function GET(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    let query = supabaseAdmin
      .from("vendor_invoices")
      .select("*, vendor:vendors(id, legal_name, display_name, bank_name, account_number), po:purchase_orders(po_number, quantity_total, unit_price)")
      .order("created_at", { ascending: false });

    if (!session.isPlatformAdmin && session.companyId) {
      query = query.eq("company_id", session.companyId);
    }

    let { data: invoices } = await query;

    return NextResponse.json({ invoices: invoices || [] });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || "Internal server error" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    const body = await req.json();
    const {
      vendor_id, invoice_number, invoice_date, due_date, payment_terms, subtotal, tax_amount, discount_amount, total_amount,
      po_id, receipt_id, expense_account, cost_center, project, items_quantity
    } = body;

    if (!invoice_number || !total_amount) {
      return NextResponse.json({ error: "Invoice Number and Total Amount are required" }, { status: 400 });
    }

    const companyId = session.companyId;

    // Fetch existing invoices for duplicate detection
    const { data: existingInvoices } = await supabaseAdmin
      .from("vendor_invoices")
      .select("id, vendor_id, invoice_number, total_amount, invoice_date")
      .eq("company_id", companyId);

    const dupCheck = detectDuplicateInvoice(existingInvoices || [], {
      vendor_id,
      invoice_number: String(invoice_number).trim(),
      total_amount: Number(total_amount),
      invoice_date,
    });

    // Fetch PO & Goods Receipt for 3-Way Matching
    let poRecord = null;
    let receiptRecord = null;
    if (po_id) {
      const { data: p } = await supabaseAdmin.from("purchase_orders").select("*").eq("id", po_id).maybeSingle();
      poRecord = p;
    }
    if (receipt_id) {
      const { data: r } = await supabaseAdmin.from("goods_receipts").select("*").eq("id", receipt_id).maybeSingle();
      receiptRecord = r;
    }

    const matchCheck = perform3WayMatch(poRecord, receiptRecord, {
      items_quantity: Number(items_quantity || 1),
      total_amount: Number(total_amount),
      subtotal: Number(subtotal || total_amount),
    });

    const calculatedDueDate = due_date || calculateDueDate(invoice_date || new Date().toISOString().slice(0, 10), payment_terms || "Net 30");

    let initialStatus = "Approved";
    if (dupCheck.isDuplicate) initialStatus = "Disputed";
    else if (matchCheck.status === "MATCH_FAILED") initialStatus = "Mismatch";

    const newInvoice = {
      company_id: companyId,
      vendor_id: vendor_id || null,
      po_id: po_id || null,
      receipt_id: receipt_id || null,
      invoice_number: String(invoice_number).trim(),
      invoice_date: invoice_date || new Date().toISOString().slice(0, 10),
      due_date: calculatedDueDate,
      payment_terms: payment_terms || "Net 30",
      subtotal: Number(subtotal || total_amount),
      tax_amount: Number(tax_amount || 0),
      discount_amount: Number(discount_amount || 0),
      total_amount: Number(total_amount),
      paid_amount: 0,
      status: initialStatus,
      matching_status: matchCheck.status,
      matching_reason: matchCheck.reason,
      duplicate_flag: dupCheck.isDuplicate,
      ocr_confidence: body.ocr_confidence || 97.50,
      expense_account: expense_account || "6000",
      cost_center: cost_center || "Operations",
      project: project || "General",
    };

    const { data: created, error } = await supabaseAdmin.from("vendor_invoices").insert(newInvoice).select().single();
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });

    // Generate GL Journal Entry if Approved
    if (initialStatus === "Approved") {
      await generateApJournalEntry(companyId || "", created);
    }

    return NextResponse.json({
      message: dupCheck.isDuplicate
        ? "⚠ POSSIBLE DUPLICATE INVOICE DETECTED"
        : matchCheck.status === "MATCH_FAILED"
        ? "⚠ 3-WAY MATCH FAILED: Invoice logged in Mismatch status for human review."
        : "Vendor Invoice registered and posted to GL successfully.",
      invoice: created,
      duplicateWarning: dupCheck,
      matchStatus: matchCheck,
    });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || "Internal server error" }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    const body = await req.json();
    const { invoice_id, action, notes } = body;

    if (!invoice_id || !action) {
      return NextResponse.json({ error: "Invoice ID and Action are required" }, { status: 400 });
    }

    const { data: inv } = await supabaseAdmin.from("vendor_invoices").select("*").eq("id", invoice_id).single();
    if (!inv) return NextResponse.json({ error: "Invoice not found" }, { status: 404 });

    let newStatus = inv.status;
    let matchingStatus = inv.matching_status;

    if (action === "CONFIRM_DUPLICATE") {
      newStatus = "Cancelled";
    } else if (action === "MARK_VALID") {
      newStatus = "Approved";
      inv.duplicate_flag = false;
    } else if (action === "RESOLVE_MATCH_VARIANCE") {
      newStatus = "Approved";
      matchingStatus = "MATCH_PASSED";
    } else if (action === "APPROVE") {
      newStatus = "Approved";
    } else if (action === "DISPUTE") {
      newStatus = "Disputed";
    }

    const { data: updated, error } = await supabaseAdmin
      .from("vendor_invoices")
      .update({
        status: newStatus,
        matching_status: matchingStatus,
        duplicate_flag: inv.duplicate_flag,
        matching_reason: notes || inv.matching_reason,
      })
      .eq("id", invoice_id)
      .select()
      .single();

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });

    if (newStatus === "Approved" && !inv.journal_id) {
      await generateApJournalEntry(session.companyId || "", updated);
    }

    return NextResponse.json({ message: `Vendor Invoice updated to ${newStatus}`, invoice: updated });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || "Internal server error" }, { status: 500 });
  }
}

// Helper: Post AP Invoice Journal Entry to GL
async function generateApJournalEntry(companyId: string, invoice: any) {
  try {
    const entry_number = `JE-AP-${Math.floor(10000 + Math.random() * 90000)}`;

    const { data: je, error: jeErr } = await supabaseAdmin
      .from("journal_entries")
      .insert({
        company_id: companyId,
        entry_number,
        entry_date: invoice.invoice_date,
        reference: `Vendor Invoice #${invoice.invoice_number}`,
        description: `AP Posting: Expense/Asset Dr & AP Cr for Invoice ${invoice.invoice_number}`,
        status: "Posted",
        total_debit: invoice.total_amount,
        total_credit: invoice.total_amount,
      })
      .select()
      .single();

    if (jeErr || !je) return;

    // Fetch Accounts Payable and Expense Account IDs
    const { data: apAccount } = await supabaseAdmin
      .from("chart_of_accounts")
      .select("id")
      .eq("company_id", companyId)
      .eq("account_code", "2000")
      .maybeSingle();

    const { data: expAccount } = await supabaseAdmin
      .from("chart_of_accounts")
      .select("id")
      .eq("company_id", companyId)
      .eq("account_code", invoice.expense_account || "6000")
      .maybeSingle();

    if (expAccount) {
      await supabaseAdmin.from("journal_entry_lines").insert({
        journal_entry_id: je.id,
        account_id: expAccount.id,
        debit: invoice.subtotal || invoice.total_amount,
        credit: 0,
        description: `Expense Account ${invoice.expense_account}`,
      });
    }

    if (apAccount) {
      await supabaseAdmin.from("journal_entry_lines").insert({
        journal_entry_id: je.id,
        account_id: apAccount.id,
        debit: 0,
        credit: invoice.total_amount,
        description: `Accounts Payable 2000`,
      });
    }

    // Link journal_id back to invoice
    await supabaseAdmin.from("vendor_invoices").update({ journal_id: je.id }).eq("id", invoice.id);
  } catch (err) {
    console.error("Failed to generate AP GL Journal Entry:", err);
  }
}
