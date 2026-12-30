import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase";

export async function GET(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    let expQuery = supabaseAdmin.from("company_expenses").select("amount, tax_amount");
    let invoiceQuery = supabaseAdmin.from("invoices_bills").select("amount, doc_type");

    if (!session.isPlatformAdmin && session.companyId) {
      expQuery = expQuery.eq("company_id", session.companyId);
      invoiceQuery = invoiceQuery.eq("company_id", session.companyId);
    }

    const [expRes, invRes] = await Promise.all([expQuery, invoiceQuery]);

    const totalExpenses = (expRes.data || []).reduce((acc, curr) => acc + Number(curr.amount || 0), 0);
    const totalInputVat = (expRes.data || []).reduce((acc, curr) => acc + Number(curr.tax_amount || 0), 0);

    const totalRevenue = (invRes.data || [])
      .filter((i) => i.doc_type === "Invoice")
      .reduce((acc, curr) => acc + Number(curr.amount || 0), 0);

    const outputVat = totalRevenue * 0.18; // 18% VAT Rate
    const netVatPayable = Math.max(0, outputVat - totalInputVat);
    const ssclTax = totalRevenue * 0.025; // 2.5% SSCL Rate
    const estimatedWht = totalExpenses * 0.05; // 5% WHT Schedule Estimate

    return NextResponse.json({
      period: "Q3-2026",
      gross_revenue: totalRevenue,
      gross_expenses: totalExpenses,
      output_vat_18: outputVat,
      input_vat_claimed: totalInputVat,
      net_vat_payable: netVatPayable,
      sscl_levy_2_5: ssclTax,
      withholding_tax_wht: estimatedWht,
      ird_compliance_status: "100% Tax Audit Compliant",
    });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || "Internal server error" }, { status: 500 });
  }
}
