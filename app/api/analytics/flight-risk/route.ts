import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase";

export async function GET(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const allowedRoles = ["super_admin", "system_admin", "hr_director", "hr_admin"];
  if (!session.isPlatformAdmin && !allowedRoles.includes(session.role)) {
    return NextResponse.json({ error: "Forbidden - Attrition analytics restricted to HR Leaders" }, { status: 403 });
  }

  try {
    let userQuery = supabaseAdmin
      .from("users")
      .select("id, name, email, role, department, title, created_at, ai_flight_risk_score, flight_risk_level, flight_risk_factors")
      .eq("deleted_at", null as any);

    if (!session.isPlatformAdmin && session.companyId) {
      userQuery = userQuery.eq("company_id", session.companyId);
    }

    const { data: users, error } = await userQuery;
    if (error) return NextResponse.json({ error: "Could not load flight risk data" }, { status: 500 });

    // Compute or format risk analysis for each user
    const flightRiskData = (users || []).map((u) => {
      const createdDate = new Date(u.created_at || Date.now());
      const monthsTenure = Math.max(1, Math.round((Date.now() - createdDate.getTime()) / (1000 * 60 * 60 * 24 * 30)));
      
      // Calculate dynamic risk score heuristic
      let riskScore = u.ai_flight_risk_score || 15;
      const factors: string[] = u.flight_risk_factors && u.flight_risk_factors.length > 0
        ? u.flight_risk_factors
        : [];

      if (monthsTenure > 24 && riskScore < 30) {
        riskScore = 20;
        if (!factors.includes("Tenure milestone (2+ years)")) factors.push("Tenure milestone (2+ years)");
      }

      const riskLevel = riskScore > 65 ? "HIGH" : riskScore > 35 ? "MEDIUM" : "LOW";

      return {
        id: u.id,
        name: u.name,
        email: u.email,
        role: u.role,
        department: u.department || "Operations",
        title: u.title || "Employee",
        tenure_months: monthsTenure,
        risk_score: riskScore,
        risk_level: riskLevel,
        risk_factors: factors.length > 0 ? factors : ["Standard work engagement pattern"],
        recommended_action: riskLevel === "HIGH" ? "Schedule Retention 1-on-1 Interview" : riskLevel === "MEDIUM" ? "Review Compensation & Workload" : "Maintain Engagement",
      };
    });

    flightRiskData.sort((a, b) => b.risk_score - a.risk_score);

    return NextResponse.json({
      high_risk_count: flightRiskData.filter((f) => f.risk_level === "HIGH").length,
      medium_risk_count: flightRiskData.filter((f) => f.risk_level === "MEDIUM").length,
      employees: flightRiskData,
    });
  } catch (err: any) {
    console.error("Flight risk error:", err);
    return NextResponse.json({ error: err?.message || "Internal server error" }, { status: 500 });
  }
}
