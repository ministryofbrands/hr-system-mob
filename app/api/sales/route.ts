import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase";

export async function GET(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    const companyId = session.companyId;

    let query = supabaseAdmin
      .from("sales_deals")
      .select("*, sales_rep:users!sales_deals_sales_rep_id_fkey(id, name, email, department, title)")
      .order("deal_date", { ascending: false });

    if (!session.isPlatformAdmin && companyId) {
      query = query.eq("company_id", companyId);
    }

    const { data: deals, error } = await query;
    if (error) {
      console.error("Error fetching sales deals:", error);
      return NextResponse.json({ error: "Could not fetch sales deals" }, { status: 500 });
    }

    const salesList = (deals || []).map((d: any) => ({
      id: d.id,
      company_id: d.company_id,
      sales_rep_id: d.sales_rep_id,
      sales_rep_name: d.sales_rep?.name || "Unknown Representative",
      sales_rep_email: d.sales_rep?.email || "",
      client_name: d.client_name,
      deal_title: d.deal_title,
      deal_value: Number(d.deal_value || 0),
      commission_percentage: Number(d.commission_percentage || 5),
      commission_amount: Number(d.commission_amount || 0),
      deal_date: d.deal_date,
      status: d.status,
      notes: d.notes,
      created_at: d.created_at,
    }));

    // Calculate Sales Leaderboard ranking
    const repMap: Record<string, { name: string; totalRevenue: number; totalCommissions: number; dealCount: number }> = {};
    salesList.forEach((deal) => {
      if (!repMap[deal.sales_rep_name]) {
        repMap[deal.sales_rep_name] = { name: deal.sales_rep_name, totalRevenue: 0, totalCommissions: 0, dealCount: 0 };
      }
      repMap[deal.sales_rep_name].totalRevenue += deal.deal_value;
      repMap[deal.sales_rep_name].totalCommissions += deal.commission_amount;
      repMap[deal.sales_rep_name].dealCount += 1;
    });

    const leaderboard = Object.values(repMap).sort((a, b) => b.totalRevenue - a.totalRevenue);

    return NextResponse.json({
      total_deals: salesList.length,
      total_revenue: salesList.reduce((a, c) => a + c.deal_value, 0),
      total_commissions: salesList.reduce((a, c) => a + c.commission_amount, 0),
      leaderboard,
      deals: salesList,
    });
  } catch (err: any) {
    console.error("Sales deals GET exception:", err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const allowedRoles = ["super_admin", "system_admin", "hr_director", "hr_admin", "head_of_sales"];
  if (!session.isPlatformAdmin && !allowedRoles.includes(session.role)) {
    return NextResponse.json({ error: "Forbidden - Only HR and Head of Sales can log deals" }, { status: 403 });
  }

  try {
    const body = await req.json();
    const { salesRepId, clientName, dealTitle, dealValue, commissionPercentage, dealDate, notes } = body;

    if (!salesRepId || !clientName || !dealTitle || !dealValue) {
      return NextResponse.json({ error: "salesRepId, clientName, dealTitle, and dealValue are required" }, { status: 400 });
    }

    const valueNum = Number(dealValue);
    // Tiered commission calculation matrix:
    // Basic tier: 5% up to LKR 1,000,000. Premium tier: 8% on amount above LKR 1,000,000.
    let commPct = Number(commissionPercentage) || 5;
    let commAmount = (valueNum * commPct) / 100;

    if (valueNum > 1000000 && !commissionPercentage) {
      commPct = 8; // Auto upgrade to 8% tier for deals over 1M
      commAmount = (valueNum * commPct) / 100;
    }

    const companyId = session.companyId;

    const payload = {
      company_id: companyId,
      sales_rep_id: salesRepId,
      client_name: clientName.trim(),
      deal_title: dealTitle.trim(),
      deal_value: valueNum,
      commission_percentage: commPct,
      commission_amount: commAmount,
      deal_date: dealDate || new Date().toISOString().slice(0, 10),
      status: "Approved",
      notes: notes?.trim() || null,
      logged_by_id: session.sub,
    };

    const { data: deal, error } = await supabaseAdmin
      .from("sales_deals")
      .insert(payload)
      .select()
      .single();

    if (error) {
      console.error("Error creating sales deal:", error);
      return NextResponse.json({ error: error.message || "Could not log sales deal" }, { status: 500 });
    }

    return NextResponse.json({
      success: true,
      message: `Sales deal successfully recorded with ${commPct}% commission (LKR ${commAmount.toLocaleString()})!`,
      deal,
    });
  } catch (err: any) {
    console.error("Sales deal POST error:", err);
    return NextResponse.json({ error: err?.message || "Internal server error" }, { status: 500 });
  }
}
