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
    const { searchParams } = new URL(req.url);
    const status = searchParams.get("status");

    let query = supabaseAdmin.from("vendors").select("*").order("created_at", { ascending: false });
    if (!session.isPlatformAdmin && session.companyId) query = query.eq("company_id", session.companyId);
    if (status && status !== "ALL") query = query.eq("status", status);

    let { data: vendors } = await query;

    return NextResponse.json({ vendors: vendors || [] });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || "Internal server error" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const allowedRoles = ["accountant", "super_admin", "hr_director"];
  if (!session.isPlatformAdmin && !allowedRoles.includes(session.role)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  try {
    const body = await req.json();
    const {
      vendor_code, legal_name, display_name, vendor_type, reg_number, vat_tax_number,
      contact_person, email, phone, address, country, bank_name, bank_branch, account_number,
      payment_terms, currency, default_expense_account, default_payable_account, cost_center, notes
    } = body;

    if (!legal_name) {
      return NextResponse.json({ error: "Vendor Legal Name is required" }, { status: 400 });
    }

    const companyId = session.companyId;
    const generatedCode = vendor_code || `VEND-${Math.floor(1000 + Math.random() * 9000)}`;

    const newVendor = {
      company_id: companyId,
      vendor_code: generatedCode,
      legal_name: String(legal_name).trim(),
      display_name: display_name ? String(display_name).trim() : String(legal_name).trim(),
      vendor_type: vendor_type || "Supplier",
      reg_number: reg_number || null,
      vat_tax_number: vat_tax_number || null,
      contact_person: contact_person || null,
      email: email || null,
      phone: phone || null,
      address: address || null,
      country: country || "Sri Lanka",
      bank_name: bank_name || null,
      bank_branch: bank_branch || null,
      account_number: account_number || null,
      payment_terms: payment_terms || "Net 30",
      currency: currency || "LKR",
      default_expense_account: default_expense_account || "6000",
      default_payable_account: default_payable_account || "2000",
      cost_center: cost_center || "Operations",
      status: "Under Review", // Default onboarding state
      documents: [],
      notes: notes || "Submitted via Enterprise Vendor Onboarding Workflow",
    };

    const { data: created, error } = await supabaseAdmin.from("vendors").insert(newVendor).select().single();
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });

    // Log Onboarding Audit Step
    await supabaseAdmin.from("vendor_onboarding_audits").insert({
      company_id: companyId,
      vendor_id: created.id,
      action: "SUBMITTED",
      performed_by_id: session.sub,
      notes: `Vendor Onboarding submitted by ${session.name} (${session.role}).`,
    });

    return NextResponse.json({ message: "Vendor created in Under Review status for verification", vendor: created });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || "Internal server error" }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const allowedRoles = ["accountant", "super_admin", "hr_director"];
  if (!session.isPlatformAdmin && !allowedRoles.includes(session.role)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  try {
    const body = await req.json();
    const { vendor_id, action, notes, admin_override } = body;

    if (!vendor_id || !action) {
      return NextResponse.json({ error: "Vendor ID and Action are required" }, { status: 400 });
    }

    let targetStatus = "Under Review";
    if (action === "APPROVE") targetStatus = "Active";
    else if (action === "BLOCK") targetStatus = "Blocked";
    else if (action === "DEACTIVATE") targetStatus = "Inactive";
    else if (action === "OVERRIDE" && (session.role === "super_admin" || session.role === "hr_director" || session.isPlatformAdmin)) {
      targetStatus = "Active";
    }

    const { data: updated, error } = await supabaseAdmin
      .from("vendors")
      .update({ status: targetStatus, updated_at: new Date().toISOString() })
      .eq("id", vendor_id)
      .select()
      .single();

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });

    // Log Onboarding Audit
    await supabaseAdmin.from("vendor_onboarding_audits").insert({
      company_id: session.companyId,
      vendor_id,
      action: admin_override ? "OVERRIDDEN" : action,
      performed_by_id: session.sub,
      notes: notes || `Vendor status updated to ${targetStatus} by ${session.name}.`,
    });

    return NextResponse.json({ message: `Vendor updated to ${targetStatus}`, vendor: updated });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || "Internal server error" }, { status: 500 });
  }
}
