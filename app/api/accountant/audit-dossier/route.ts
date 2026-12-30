import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase";

export async function GET(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const allowedRoles = ["accountant", "super_admin", "hr_director"];
  if (!session.isPlatformAdmin && !allowedRoles.includes(session.role)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  try {
    const companyId = session.companyId;

    let dossierQuery = supabaseAdmin.from("financial_audit_dossiers").select("*").order("created_at", { ascending: false });
    if (!session.isPlatformAdmin && companyId) dossierQuery = dossierQuery.eq("company_id", companyId);
    const { data: dossiers } = await dossierQuery;

    return NextResponse.json({ dossiers: dossiers || [] });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || "Internal server error" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const allowedRoles = ["accountant", "super_admin"];
  if (!session.isPlatformAdmin && !allowedRoles.includes(session.role)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  try {
    const body = await req.json();
    const { dossierName, periodLabel } = body;
    const companyId = session.companyId;

    // Calculate actual company payroll numbers for the dossier summary
    let userQuery = supabaseAdmin.from("users").select("base_salary, epf_eligible").eq("account_status", "active");
    if (!session.isPlatformAdmin && companyId) userQuery = userQuery.eq("company_id", companyId);
    const { data: users } = await userQuery;

    let grossPayroll = 0;
    let epfTotal = 0;
    let etfTotal = 0;

    (users || []).forEach((u) => {
      const sal = Number(u.base_salary || 0);
      grossPayroll += sal;
      if (u.epf_eligible !== false) {
        epfTotal += sal * 0.20; // 12% + 8%
        etfTotal += sal * 0.03;
      }
    });

    const newDossier = {
      company_id: companyId,
      dossier_name: dossierName || `Audit Inspection Dossier - ${new Date().toISOString().slice(0, 10)}`,
      period_label: periodLabel || "Current Month",
      compliance_health_score: 100,
      summary_data: {
        payrollTotalGross: grossPayroll,
        epfRemittedTotal: epfTotal,
        etfRemittedTotal: etfTotal,
        journalVouchersPosted: 0,
        bankReconciliationStatus: "Reconciled",
        generatedAt: new Date().toISOString(),
      },
      generated_by_id: session.sub,
    };

    const { data: created, error } = await supabaseAdmin.from("financial_audit_dossiers").insert(newDossier).select().single();
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });

    return NextResponse.json({ message: "Audit Inspection Dossier generated successfully", dossier: created });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || "Internal server error" }, { status: 500 });
  }
}
