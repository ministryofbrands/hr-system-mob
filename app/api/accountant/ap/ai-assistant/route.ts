import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase";
import { queryApAiAssistant } from "@/lib/ap-ai-engine";

export async function POST(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    const body = await req.json();
    const { question } = body;

    if (!question) {
      return NextResponse.json({ error: "Question prompt is required" }, { status: 400 });
    }

    const companyId = session.companyId;

    // Fetch DB context
    let invQuery = supabaseAdmin.from("vendor_invoices").select("*, vendor:vendors(legal_name, display_name)");
    let vendorQuery = supabaseAdmin.from("vendors").select("*");
    let poQuery = supabaseAdmin.from("purchase_orders").select("*");

    if (!session.isPlatformAdmin && companyId) {
      invQuery = invQuery.eq("company_id", companyId);
      vendorQuery = vendorQuery.eq("company_id", companyId);
      poQuery = poQuery.eq("company_id", companyId);
    }

    const [{ data: invoices }, { data: vendors }, { data: pos }] = await Promise.all([invQuery, vendorQuery, poQuery]);

    const response = await queryApAiAssistant(question, {
      invoices: invoices || [],
      vendors: vendors || [],
      pos: pos || [],
      payments: [],
    });

    return NextResponse.json({ aiResult: response });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || "Internal server error" }, { status: 500 });
  }
}
