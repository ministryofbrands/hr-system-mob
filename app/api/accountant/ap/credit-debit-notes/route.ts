import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase";

export async function GET(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    let query = supabaseAdmin
      .from("vendor_credit_debit_notes")
      .select("*, vendor:vendors(legal_name, display_name), invoice:vendor_invoices(invoice_number)")
      .order("created_at", { ascending: false });

    if (!session.isPlatformAdmin && session.companyId) {
      query = query.eq("company_id", session.companyId);
    }

    const { data: notes } = await query;
    return NextResponse.json({ creditDebitNotes: notes || [] });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || "Internal server error" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    const body = await req.json();
    const { note_type, vendor_id, invoice_id, reason, amount, tax_amount } = body;

    if (!vendor_id || !amount || !reason) {
      return NextResponse.json({ error: "Vendor, Amount, and Reason are required" }, { status: 400 });
    }

    const note_no = `${note_type === "CREDIT_NOTE" ? "CN" : "DN"}-2026-${Math.floor(1000 + Math.random() * 9000)}`;

    const { data: created, error } = await supabaseAdmin
      .from("vendor_credit_debit_notes")
      .insert({
        company_id: session.companyId,
        note_no,
        note_type: note_type || "CREDIT_NOTE",
        vendor_id,
        invoice_id: invoice_id || null,
        reason,
        amount: Number(amount),
        tax_amount: Number(tax_amount || 0),
      })
      .select()
      .single();

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });

    // If attached to an invoice, adjust invoice balance
    if (invoice_id) {
      const { data: inv } = await supabaseAdmin.from("vendor_invoices").select("total_amount, paid_amount").eq("id", invoice_id).single();
      if (inv) {
        if (note_type === "CREDIT_NOTE") {
          // Credit Note reduces total payable
          const newTotal = Math.max(0, Number(inv.total_amount) - Number(amount));
          await supabaseAdmin.from("vendor_invoices").update({ total_amount: newTotal }).eq("id", invoice_id);
        } else {
          // Debit Note increases payable
          const newTotal = Number(inv.total_amount) + Number(amount);
          await supabaseAdmin.from("vendor_invoices").update({ total_amount: newTotal }).eq("id", invoice_id);
        }
      }
    }

    return NextResponse.json({ message: `${note_type === "CREDIT_NOTE" ? "Credit Note" : "Debit Note"} issued successfully`, note: created });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || "Internal server error" }, { status: 500 });
  }
}
