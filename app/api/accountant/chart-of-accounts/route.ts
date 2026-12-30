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
    let { data: accounts, error } = await supabaseAdmin
      .from("chart_of_accounts")
      .select("*")
      .eq("company_id", session.companyId)
      .order("account_code", { ascending: true });

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });

    if (!accounts || accounts.length === 0) {
      const defaultAccounts = [
        { company_id: session.companyId, account_code: "1010", account_name: "Operating Cash & Bank Account", account_type: "Current Asset", category: "Cash & Bank" },
        { company_id: session.companyId, account_code: "1020", account_name: "Petty Cash Vault Float", account_type: "Current Asset", category: "Cash & Bank" },
        { company_id: session.companyId, account_code: "1200", account_name: "Accounts Receivable (Clients)", account_type: "Current Asset", category: "Receivables" },
        { company_id: session.companyId, account_code: "2010", account_name: "Accounts Payable (Vendors)", account_type: "Current Liability", category: "Payables" },
        { company_id: session.companyId, account_code: "2100", account_name: "EPF Statutory Payable (20%)", account_type: "Current Liability", category: "Tax Payables" },
        { company_id: session.companyId, account_code: "2110", account_name: "ETF Statutory Payable (3%)", account_type: "Current Liability", category: "Tax Payables" },
        { company_id: session.companyId, account_code: "2120", account_name: "APIT Tax Payable (IRD)", account_type: "Current Liability", category: "Tax Payables" },
        { company_id: session.companyId, account_code: "2200", account_name: "Net Salaries Payable", account_type: "Current Liability", category: "Payroll Payables" },
        { company_id: session.companyId, account_code: "3010", account_name: "Shareholder Capital & Equity", account_type: "Equity", category: "Capital" },
        { company_id: session.companyId, account_code: "3020", account_name: "Retained Earnings", account_type: "Equity", category: "Capital" },
        { company_id: session.companyId, account_code: "4010", account_name: "Client Contract Revenue", account_type: "Revenue", category: "Sales" },
        { company_id: session.companyId, account_code: "6010", account_name: "Gross Salaries & Remuneration Expense", account_type: "Operating Expense", category: "Payroll" },
        { company_id: session.companyId, account_code: "6020", account_name: "Employer EPF Statutory Expense (12%)", account_type: "Operating Expense", category: "Payroll" },
        { company_id: session.companyId, account_code: "6030", account_name: "Employer ETF Statutory Expense (3%)", account_type: "Operating Expense", category: "Payroll" },
        { company_id: session.companyId, account_code: "6100", account_name: "General Operating & Office Expense", account_type: "Operating Expense", category: "General & Admin" },
        { company_id: session.companyId, account_code: "6200", account_name: "Petty Cash Spent Expense", account_type: "Operating Expense", category: "General & Admin" },
      ];

      await supabaseAdmin.from("chart_of_accounts").insert(defaultAccounts);
      const { data: seeded } = await supabaseAdmin
        .from("chart_of_accounts")
        .select("*")
        .eq("company_id", session.companyId)
        .order("account_code", { ascending: true });
      accounts = seeded || [];
    }

    return NextResponse.json({ accounts: accounts || [] });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || "Internal server error" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const allowedRoles = ["accountant", "super_admin"];
  if (!session.isPlatformAdmin && !allowedRoles.includes(session.role)) {
    return NextResponse.json({ error: "Only Senior Accountant or System Admin can manage Chart of Accounts" }, { status: 403 });
  }

  try {
    const body = await req.json();
    const { account_code, account_name, account_type, category, description, is_active } = body;

    if (!account_code || !account_name || !account_type) {
      return NextResponse.json({ error: "Account code, name, and type are required" }, { status: 400 });
    }

    const { data: created, error } = await supabaseAdmin
      .from("chart_of_accounts")
      .insert({
        company_id: session.companyId,
        account_code: String(account_code).trim(),
        account_name: String(account_name).trim(),
        account_type,
        category: category || "General",
        description: description || "",
        is_active: is_active ?? true,
      })
      .select("*")
      .single();

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });

    return NextResponse.json({ account: created });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || "Internal server error" }, { status: 500 });
  }
}
