import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase";
import { calculateApAging } from "@/lib/ap-engine";

export async function GET(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    const { searchParams } = new URL(req.url);
    const vendor_id = searchParams.get("vendor_id");
    const cost_center = searchParams.get("cost_center");

    let query = supabaseAdmin
      .from("vendor_invoices")
      .select("*, vendor:vendors(id, legal_name, display_name)")
      .order("due_date", { ascending: true });

    if (!session.isPlatformAdmin && session.companyId) {
      query = query.eq("company_id", session.companyId);
    }
    if (vendor_id && vendor_id !== "ALL") query = query.eq("vendor_id", vendor_id);
    if (cost_center && cost_center !== "ALL") query = query.eq("cost_center", cost_center);

    const { data: invoices } = await query;
    const agingBuckets = calculateApAging(invoices || []);

    const detailedRows = (invoices || []).map((inv) => {
      const balance = Number(inv.total_amount || 0) - Number(inv.paid_amount || 0);
      const diffDays = Math.floor((Date.now() - new Date(inv.due_date).getTime()) / (1000 * 3600 * 24));
      
      let bucket = "Current";
      if (diffDays > 120) bucket = "120+ Days";
      else if (diffDays > 90) bucket = "91–120 Days";
      else if (diffDays > 60) bucket = "61–90 Days";
      else if (diffDays > 30) bucket = "31–60 Days";
      else if (diffDays > 0) bucket = "1–30 Days";

      return {
        ...inv,
        outstanding_balance: balance,
        days_overdue: Math.max(0, diffDays),
        aging_bucket: bucket,
      };
    });

    return NextResponse.json({ agingBuckets, invoices: detailedRows });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || "Internal server error" }, { status: 500 });
  }
}
