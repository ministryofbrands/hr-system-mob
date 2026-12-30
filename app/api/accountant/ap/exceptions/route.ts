import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase";

export async function GET(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    const companyId = session.companyId;

    // Fetch Invoices
    let invQuery = supabaseAdmin
      .from("vendor_invoices")
      .select("*, vendor:vendors(legal_name, display_name)")
      .order("due_date", { ascending: true });

    if (!session.isPlatformAdmin && companyId) invQuery = invQuery.eq("company_id", companyId);
    const { data: invoices } = await invQuery;

    // Fetch Vendors under review or blocked
    let vendorQuery = supabaseAdmin.from("vendors").select("*").in("status", ["Under Review", "Blocked"]);
    if (!session.isPlatformAdmin && companyId) vendorQuery = vendorQuery.eq("company_id", companyId);
    const { data: exceptionVendors } = await vendorQuery;

    const duplicates = (invoices || []).filter((i) => i.duplicate_flag === true || i.status === "Disputed");
    const mismatched3Way = (invoices || []).filter((i) => i.matching_status === "MATCH_FAILED" || i.status === "Mismatch");
    const overdueInvoices = (invoices || []).filter((i) => i.due_date < new Date().toISOString().slice(0, 10) && i.status !== "Paid" && i.status !== "Cancelled");
    const unapprovedVendors = exceptionVendors || [];

    return NextResponse.json({
      exceptions: {
        duplicates,
        mismatched3Way,
        overdueInvoices,
        unapprovedVendors,
        totalExceptionCount: duplicates.length + mismatched3Way.length + overdueInvoices.length + unapprovedVendors.length,
      },
    });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || "Internal server error" }, { status: 500 });
  }
}
