import { NextRequest, NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase";
import { getSession } from "@/lib/auth";

// Initial demo GRNs (empty for clean production use)
const INITIAL_DEMO_GRNS: any[] = [];

// Memory store for fast instant UI responsiveness
let memoryGrns = [...INITIAL_DEMO_GRNS];

export async function GET(req: NextRequest) {
  try {
    const session = await getSession();
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const isSuperAdmin = ["system_admin", "super_admin"].includes(session.role);

    // Stock Managers and non-super-admin users CANNOT view GRN records
    if (!isSuperAdmin) {
      return NextResponse.json({
        success: true,
        grns: [],
        metrics: {
          totalGrns: 0,
          totalPieces: 0,
          totalValuation: 0,
          potentialRetailRevenue: 0,
          grossMarginLkr: 0,
          averageGrossMargin: 0,
          pendingInspectionCount: 0,
          damagedCount: 0,
          expiringSoonCount: 0,
        },
        restricted: true,
        message: "Restricted View: GRN inventory records are only visible to Super Administrator.",
      });
    }

    const { searchParams } = new URL(req.url);
    const search = searchParams.get("search")?.toLowerCase() || "";
    const category = searchParams.get("category") || "";
    const status = searchParams.get("status") || "";

    let grns = [...memoryGrns];

    // Attempt Supabase fetch
    try {
      let query = supabaseAdmin
        .from("cosmetic_grn_records")
        .select("*")
        .order("created_at", { ascending: false });

      if (session.companyId) {
        query = query.eq("company_id", session.companyId);
      }

      const { data: dbData, error } = await query;
      if (!error && dbData && dbData.length > 0) {
        grns = dbData;
      }
    } catch {
      // Fallback to memory
    }

    // Apply filtering
    if (search) {
      grns = grns.filter(
        (g) =>
          g.grn_number.toLowerCase().includes(search) ||
          g.product_name.toLowerCase().includes(search) ||
          g.product_id.toLowerCase().includes(search) ||
          g.supplier_name.toLowerCase().includes(search) ||
          g.invoice_number.toLowerCase().includes(search) ||
          (g.batch_number && g.batch_number.toLowerCase().includes(search))
      );
    }

    if (category && category !== "All") {
      grns = grns.filter((g) => g.category === category);
    }

    if (status && status !== "All") {
      grns = grns.filter((g) => g.status === status);
    }

    // Compute summary metrics
    const totalGrns = grns.length;
    const totalPieces = grns.reduce((acc, g) => acc + (Number(g.total_pieces) || 0), 0);
    const totalValuation = grns.reduce((acc, g) => acc + (Number(g.total_amount) || 0), 0);
    const potentialRetailRevenue = grns.reduce(
      (acc, g) => acc + (Number(g.total_pieces) || 0) * (Number(g.retail_selling_price) || 0),
      0
    );
    const pendingInspectionCount = grns.filter((g) => g.status === "Pending Inspection").length;
    const damagedCount = grns.filter((g) => g.status === "Damaged / Return").length;

    const today = new Date();
    const ninetyDaysMs = 90 * 24 * 60 * 60 * 1000;
    const expiringSoonCount = grns.filter((g) => {
      if (!g.expiry_date) return false;
      const exp = new Date(g.expiry_date);
      const diff = exp.getTime() - today.getTime();
      return diff > 0 && diff <= ninetyDaysMs;
    }).length;

    const grossMarginLkr = potentialRetailRevenue - totalValuation;
    const averageGrossMargin = totalValuation > 0 ? (grossMarginLkr / totalValuation) * 100 : 0;

    return NextResponse.json({
      success: true,
      grns,
      metrics: {
        totalGrns,
        totalPieces,
        totalValuation,
        potentialRetailRevenue,
        grossMarginLkr,
        averageGrossMargin: Number(averageGrossMargin.toFixed(1)),
        pendingInspectionCount,
        damagedCount,
        expiringSoonCount,
      },
    });
  } catch (err: any) {
    console.error("Cosmetic GRN GET Error:", err);
    return NextResponse.json({ error: "Failed to fetch cosmetic GRN records" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const session = await getSession();
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await req.json();

    const supplier_name = String(body.supplier_name || "").trim();
    const invoice_number = String(body.invoice_number || "").trim();
    const product_id = String(body.product_id || "").trim();
    const product_name = String(body.product_name || "").trim();
    const category = String(body.category || "Cosmetics").trim();
    const boxes_count = Math.max(1, parseInt(body.boxes_count) || 1);
    const pieces_per_box = Math.max(1, parseInt(body.pieces_per_box) || 1);
    const box_purchase_cost = Math.max(0, parseFloat(body.box_purchase_cost) || 0);
    const retail_selling_price = Math.max(0, parseFloat(body.retail_selling_price) || 0);
    const batch_number = String(body.batch_number || "").trim();
    const expiry_date = body.expiry_date || null;
    const status = body.status || "Accepted";
    const condition_notes = String(body.condition_notes || "").trim();

    if (!supplier_name || !invoice_number || !product_id || !product_name) {
      return NextResponse.json(
        { error: "Supplier Name, Invoice #, Product ID, and Product Name are required." },
        { status: 400 }
      );
    }

    const total_pieces = boxes_count * pieces_per_box;
    const unit_cost = pieces_per_box > 0 ? box_purchase_cost / pieces_per_box : 0;
    const total_amount = boxes_count * box_purchase_cost;
    const grn_number = body.grn_number || `GRN-COS-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`;

    const newRecord = {
      id: `grn-cos-${Date.now()}`,
      grn_number,
      supplier_name,
      order_number: body.order_number || `PO-${new Date().getFullYear()}-${Math.floor(100 + Math.random() * 900)}`,
      invoice_number,
      product_id,
      product_name,
      category,
      boxes_count,
      pieces_per_box,
      total_pieces,
      box_purchase_cost,
      unit_cost,
      retail_selling_price,
      total_amount,
      batch_number,
      expiry_date,
      status,
      condition_notes: condition_notes || "Inspected and accepted into stock.",
      received_by_name: session.name || "Stock Manager",
      created_at: new Date().toISOString(),
    };

    // Try Supabase insert
    try {
      const { data: dbInserted, error } = await supabaseAdmin
        .from("cosmetic_grn_records")
        .insert({
          company_id: session.companyId || null,
          grn_number,
          supplier_name,
          order_number: newRecord.order_number,
          invoice_number,
          product_id,
          product_name,
          category,
          boxes_count,
          pieces_per_box,
          total_pieces,
          box_purchase_cost,
          unit_cost,
          retail_selling_price,
          total_amount,
          batch_number,
          expiry_date,
          status,
          condition_notes: newRecord.condition_notes,
          received_by_name: newRecord.received_by_name,
        })
        .select()
        .single();

      if (!error && dbInserted) {
        memoryGrns.unshift(dbInserted);
        return NextResponse.json({ success: true, record: dbInserted });
      }
    } catch {
      // Fallback to memory
    }

    memoryGrns.unshift(newRecord);
    return NextResponse.json({ success: true, record: newRecord });
  } catch (err: any) {
    console.error("Cosmetic GRN POST Error:", err);
    return NextResponse.json({ error: "Failed to save cosmetic GRN record" }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const session = await getSession();
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const isSuperAdmin = ["system_admin", "super_admin"].includes(session.role);
    if (!isSuperAdmin) {
      return NextResponse.json(
        { error: "Access Denied: Only Super Administrator can edit or modify GRN records." },
        { status: 403 }
      );
    }

    const body = await req.json();
    const { id } = body;
    if (!id) {
      return NextResponse.json({ error: "GRN ID required" }, { status: 400 });
    }

    // Full editable payload
    const updatePayload: any = {};
    if (body.supplier_name !== undefined) updatePayload.supplier_name = String(body.supplier_name).trim();
    if (body.invoice_number !== undefined) updatePayload.invoice_number = String(body.invoice_number).trim();
    if (body.order_number !== undefined) updatePayload.order_number = String(body.order_number).trim();
    if (body.product_id !== undefined) updatePayload.product_id = String(body.product_id).trim();
    if (body.product_name !== undefined) updatePayload.product_name = String(body.product_name).trim();
    if (body.category !== undefined) updatePayload.category = String(body.category).trim();
    if (body.boxes_count !== undefined) updatePayload.boxes_count = Math.max(1, parseInt(body.boxes_count) || 1);
    if (body.pieces_per_box !== undefined) updatePayload.pieces_per_box = Math.max(1, parseInt(body.pieces_per_box) || 1);
    if (body.box_purchase_cost !== undefined) updatePayload.box_purchase_cost = Math.max(0, parseFloat(body.box_purchase_cost) || 0);
    if (body.retail_selling_price !== undefined) updatePayload.retail_selling_price = Math.max(0, parseFloat(body.retail_selling_price) || 0);
    if (body.batch_number !== undefined) updatePayload.batch_number = String(body.batch_number).trim();
    if (body.expiry_date !== undefined) updatePayload.expiry_date = body.expiry_date;
    if (body.status !== undefined) updatePayload.status = body.status;
    if (body.condition_notes !== undefined) updatePayload.condition_notes = String(body.condition_notes).trim();

    // Recalculate derived totals if quantities or pricing updated
    if (updatePayload.boxes_count || updatePayload.pieces_per_box || updatePayload.box_purchase_cost) {
      const item = memoryGrns.find((g) => g.id === id) || {};
      const boxes = updatePayload.boxes_count ?? item.boxes_count ?? 1;
      const pcs = updatePayload.pieces_per_box ?? item.pieces_per_box ?? 1;
      const boxCost = updatePayload.box_purchase_cost ?? item.box_purchase_cost ?? 0;
      updatePayload.total_pieces = boxes * pcs;
      updatePayload.unit_cost = pcs > 0 ? boxCost / pcs : 0;
      updatePayload.total_amount = boxes * boxCost;
    }

    updatePayload.updated_at = new Date().toISOString();

    const memoryIndex = memoryGrns.findIndex((g) => g.id === id);
    if (memoryIndex !== -1) {
      memoryGrns[memoryIndex] = { ...memoryGrns[memoryIndex], ...updatePayload };
    }

    try {
      await supabaseAdmin
        .from("cosmetic_grn_records")
        .update(updatePayload)
        .eq("id", id);
    } catch {
      // Memory fallback
    }

    return NextResponse.json({ success: true, item: memoryGrns[memoryIndex] || updatePayload });
  } catch (err: any) {
    console.error("Cosmetic GRN PATCH Error:", err);
    return NextResponse.json({ error: "Failed to update record" }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const session = await getSession();
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const isSuperAdmin = ["system_admin", "super_admin"].includes(session.role);
    if (!isSuperAdmin) {
      return NextResponse.json(
        { error: "Access Denied: Only Super Administrator can delete GRN records." },
        { status: 403 }
      );
    }

    const { searchParams } = new URL(req.url);
    const id = searchParams.get("id");

    if (!id) {
      return NextResponse.json({ error: "GRN ID is required for deletion" }, { status: 400 });
    }

    // Delete from memory store
    memoryGrns = memoryGrns.filter((g) => g.id !== id);

    // Delete from Supabase
    try {
      await supabaseAdmin
        .from("cosmetic_grn_records")
        .delete()
        .eq("id", id);
    } catch {
      // Memory fallback
    }

    return NextResponse.json({ success: true, message: "GRN record deleted successfully." });
  } catch (err: any) {
    console.error("Cosmetic GRN DELETE Error:", err);
    return NextResponse.json({ error: "Failed to delete GRN record" }, { status: 500 });
  }
}
