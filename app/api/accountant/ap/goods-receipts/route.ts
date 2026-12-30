import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase";

export async function GET(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    let query = supabaseAdmin
      .from("goods_receipts")
      .select("*, purchase_order:purchase_orders(po_number, quantity_total), vendor:vendors(legal_name, display_name)")
      .order("created_at", { ascending: false });

    if (!session.isPlatformAdmin && session.companyId) {
      query = query.eq("company_id", session.companyId);
    }

    let { data: receipts } = await query;

    return NextResponse.json({ goodsReceipts: receipts || [] });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || "Internal server error" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    const body = await req.json();
    const { po_id, vendor_id, quantity_received, receipt_type, condition_notes } = body;

    if (!po_id || quantity_received === undefined) {
      return NextResponse.json({ error: "PO selection and received quantity are required" }, { status: 400 });
    }

    // Fetch PO
    const { data: po } = await supabaseAdmin.from("purchase_orders").select("*").eq("id", po_id).single();
    if (!po) return NextResponse.json({ error: "Purchase Order not found" }, { status: 404 });

    const totalPoQty = Number(po.quantity_total || 1);
    const newQtyReceived = Number(quantity_received);

    // Fetch existing receipts for this PO
    const { data: existingReceipts } = await supabaseAdmin.from("goods_receipts").select("quantity_received").eq("po_id", po_id);
    const previousReceivedTotal = (existingReceipts || []).reduce((acc, r) => acc + Number(r.quantity_received || 0), 0);
    const cumulativeReceived = previousReceivedTotal + newQtyReceived;
    const remainingQty = Math.max(0, totalPoQty - cumulativeReceived);

    const receipt_no = `GRN-2026-${Math.floor(1000 + Math.random() * 9000)}`;

    const newReceipt = {
      company_id: session.companyId,
      receipt_no,
      po_id,
      vendor_id: vendor_id || po.vendor_id,
      receipt_date: new Date().toISOString().slice(0, 10),
      received_by_id: session.sub,
      quantity_received: newQtyReceived,
      quantity_remaining: remainingQty,
      receipt_type: receipt_type || "Physical Goods",
      condition_notes: condition_notes || "Confirmed in good condition.",
    };

    const { data: created, error } = await supabaseAdmin.from("goods_receipts").insert(newReceipt).select().single();
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });

    // Update PO Status automatically
    let updatedPoStatus = cumulativeReceived >= totalPoQty ? "Fully Received" : "Partially Received";
    await supabaseAdmin.from("purchase_orders").update({ status: updatedPoStatus }).eq("id", po_id);

    return NextResponse.json({
      message: `Receipt logged successfully. PO Status updated to ${updatedPoStatus}. Remaining: ${remainingQty} units.`,
      goodsReceipt: created,
      poStatus: updatedPoStatus,
      remainingQty,
    });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || "Internal server error" }, { status: 500 });
  }
}
