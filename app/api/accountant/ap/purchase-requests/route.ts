import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase";

export async function GET(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    let query = supabaseAdmin
      .from("purchase_requests")
      .select("*, vendor:vendors(id, legal_name, display_name), requester:users!requester_id(id, name, email)")
      .order("created_at", { ascending: false });

    if (!session.isPlatformAdmin && session.companyId) {
      query = query.eq("company_id", session.companyId);
    }

    const { data: requests } = await query;
    return NextResponse.json({ requests: requests || [] });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || "Internal server error" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    const body = await req.json();
    const { department, cost_center, project, vendor_id, item_description, quantity, estimated_amount, currency, required_date, reason, notes } = body;

    if (!item_description || !estimated_amount) {
      return NextResponse.json({ error: "Item description and estimated amount are required" }, { status: 400 });
    }

    const companyId = session.companyId;
    const request_no = `PR-2026-${Math.floor(100 + Math.random() * 900)}`;

    const newPR = {
      company_id: companyId,
      request_no,
      requester_id: session.sub,
      department: department || "Operations",
      cost_center: cost_center || "OPS-01",
      project: project || "General",
      vendor_id: vendor_id || null,
      item_description: String(item_description).trim(),
      quantity: Number(quantity || 1),
      estimated_amount: Number(estimated_amount),
      currency: currency || "LKR",
      required_date: required_date || new Date(Date.now() + 14 * 24 * 3600 * 1000).toISOString().slice(0, 10),
      reason: reason || "Operational Procurement Request",
      status: "Submitted",
      notes: notes || "Submitted for approval",
    };

    const { data: created, error } = await supabaseAdmin.from("purchase_requests").insert(newPR).select().single();
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });

    return NextResponse.json({ message: "Purchase Request submitted successfully", request: created });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || "Internal server error" }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    const body = await req.json();
    const { id, action, notes } = body;

    if (!id || !action) {
      return NextResponse.json({ error: "Request ID and Action are required" }, { status: 400 });
    }

    let status = "Approved";
    if (action === "REJECT") status = "Rejected";

    const { data: updated, error } = await supabaseAdmin
      .from("purchase_requests")
      .update({ status, notes: notes || `Actioned (${action}) by ${session.name}` })
      .eq("id", id)
      .select()
      .single();

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });

    return NextResponse.json({ message: `Purchase Request ${status}`, request: updated });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || "Internal server error" }, { status: 500 });
  }
}
