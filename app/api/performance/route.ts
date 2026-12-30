import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase";

export async function GET(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    let okrQuery = supabaseAdmin.from("okr_goals").select("*");
    let reviewQuery = supabaseAdmin.from("performance_reviews").select("*, employee:users!employee_id(id, name, email, department, title)");

    if (!session.isPlatformAdmin && session.companyId) {
      okrQuery = okrQuery.eq("company_id", session.companyId);
      reviewQuery = reviewQuery.eq("company_id", session.companyId);
    }

    const [okrRes, reviewRes] = await Promise.all([okrQuery, reviewQuery]);

    return NextResponse.json({
      okrs: okrRes.data || [],
      reviews: reviewRes.data || [],
    });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || "Internal server error" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    const body = await req.json();
    const { type, title, targetMetric, currentMetric, quarter, employeeId, performanceScore, potentialScore, nineBoxCategory, feedback } = body;

    let targetCompanyId = session.companyId;
    if (!targetCompanyId) {
      const { data: firstCompany } = await supabaseAdmin.from("companies").select("id").limit(1).single();
      targetCompanyId = firstCompany?.id || null;
    }

    if (type === "okr") {
      const { data, error } = await supabaseAdmin.from("okr_goals").insert({
        company_id: targetCompanyId,
        user_id: session.sub,
        title: title || "Quarterly Performance Objective",
        quarter: quarter || "Q3-2026",
        target_metric: Number(targetMetric || 100),
        current_metric: Number(currentMetric || 0),
        status: "In Progress",
      }).select().single();

      if (error) return NextResponse.json({ error: error.message }, { status: 500 });
      return NextResponse.json({ okr: data });
    } else {
      const { data, error } = await supabaseAdmin.from("performance_reviews").insert({
        company_id: targetCompanyId,
        employee_id: employeeId || session.sub,
        reviewer_id: session.sub,
        review_period: quarter || "2026-Q3",
        performance_score: Number(performanceScore || 4.0),
        potential_score: Number(potentialScore || 4.0),
        nine_box_category: nineBoxCategory || "Star Performer",
        feedback: feedback || "Exceeds performance benchmarks.",
        status: "Submitted",
      }).select().single();

      if (error) return NextResponse.json({ error: error.message }, { status: 500 });
      return NextResponse.json({ review: data });
    }
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || "Internal server error" }, { status: 500 });
  }
}
