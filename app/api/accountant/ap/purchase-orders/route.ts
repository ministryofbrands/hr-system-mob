import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase";

export async function GET(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    let query = supabaseAdmin
      .from("purchase_orders")
      .select("*, vendor:vendors(id, legal_name, display_name, bank_name), purchase_request:purchase_requests(request_no)")
      .order("created_at", { ascending: false });

    if (!session.isPlatformAdmin && session.companyId) {
      query = query.eq("company_id", session.companyId);
    }

    const { data: pos } = await query;
    return NextResponse.json({ purchaseOrders: pos || [] });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || "Internal server error" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    const body = await req.json();
    const { vendor_id, purchase_request_id, department, cost_center, project, items_detail, payment_terms, delivery_date, delivery_location, notes } = body;

    if (!vendor_id) {
      return NextResponse.json({ error: "Vendor selection is required for Purchase Order" }, { status: 400 });
    }

    const items = items_detail || [{ description: "Standard Supplies", quantity: 1, unit_price: 100000, total: 100000 }];
    const quantity_total = items.reduce((acc: number, it: any) => acc + Number(it.quantity || 1), 0);
    const subtotal = items.reduce((acc: number, it: any) => acc + Number(it.total || (it.quantity * it.unit_price) || 0), 0);
    const unit_price = quantity_total > 0 ? subtotal / quantity_total : subtotal;
    const tax_amount = subtotal * 0.18; // 18% VAT standard
    const total_amount = subtotal + tax_amount;

    const companyId = session.companyId;
    const po_number = `PO-2026-${Math.floor(100 + Math.random() * 900)}`;

    const newPO = {
      company_id: companyId,
      po_number,
      purchase_request_id: purchase_request_id || null,
      vendor_id,
      department: department || "Operations",
      cost_center: cost_center || "OPS-01",
      project: project || "General",
      items_detail: items,
      quantity_total,
      unit_price,
      tax_amount,
      discount_amount: 0,
      total_amount,
      currency: "LKR",
      payment_terms: payment_terms || "Net 30",
      delivery_date: delivery_date || new Date(Date.now() + 14 * 24 * 3600 * 1000).toISOString().slice(0, 10),
      delivery_location: delivery_location || "Headquarters Store",
      status: "Approved",
      notes: notes || "Created by Finance Department",
    };

    const { data: created, error } = await supabaseAdmin.from("purchase_orders").insert(newPO).select().single();
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });

    return NextResponse.json({ message: "Purchase Order generated successfully", purchaseOrder: created });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || "Internal server error" }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    const body = await req.json();
    const { po_id, action, new_total_amount, amendment_reason } = body;

    if (!po_id) return NextResponse.json({ error: "PO ID is required" }, { status: 400 });

    const { data: po } = await supabaseAdmin.from("purchase_orders").select("*").eq("id", po_id).single();
    if (!po) return NextResponse.json({ error: "Purchase order not found" }, { status: 404 });

    // PO Amendment Workflow
    if (action === "AMEND") {
      if (!amendment_reason || !new_total_amount) {
        return NextResponse.json({ error: "Amendment reason and new total amount are required for approved PO modifications" }, { status: 400 });
      }

      const previousTotal = Number(po.total_amount);
      const newTotal = Number(new_total_amount);

      const { data: updated, error } = await supabaseAdmin
        .from("purchase_orders")
        .update({
          total_amount: newTotal,
          notes: `${po.notes || ""}\n[AMENDMENT ${new Date().toISOString().slice(0, 10)}]: ${amendment_reason}`
        })
        .eq("id", po_id)
        .select()
        .single();

      if (error) return NextResponse.json({ error: error.message }, { status: 500 });

      // Log PO Amendment Audit
      await supabaseAdmin.from("po_amendment_audits").insert({
        company_id: session.companyId,
        po_id,
        amended_by_id: session.sub,
        previous_total: previousTotal,
        new_total: newTotal,
        reason: amendment_reason,
      });

      return NextResponse.json({ message: "Purchase Order amended successfully with complete audit trail", purchaseOrder: updated });
    }

    // Status change
    let status = po.status;
    if (action === "CANCEL") status = "Cancelled";
    if (action === "CLOSE") status = "Closed";

    const { data: updated, error } = await supabaseAdmin.from("purchase_orders").update({ status }).eq("id", po_id).select().single();
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });

    return NextResponse.json({ message: `Purchase Order ${status}`, purchaseOrder: updated });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || "Internal server error" }, { status: 500 });
  }
}
