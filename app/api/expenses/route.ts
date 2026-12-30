import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase";
import { analyzeExpenseWithGemini } from "@/lib/gemini-ai";

const INCOME_CATEGORIES = [
  "Client Retainer & Services",
  "Product Sales & Subscriptions",
  "Consulting & Advisory",
  "Investment & Grant Inflow",
  "Commission & Royalties",
  "Other Income",
];

export async function GET(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const allowedRoles = ["super_admin", "system_admin", "hr_director", "hr_admin", "accountant"];
  if (!session.isPlatformAdmin && !allowedRoles.includes(session.role)) {
    return NextResponse.json({ error: "Forbidden - Expenses Tracker access is restricted" }, { status: 403 });
  }

  try {
    let query = supabaseAdmin
      .from("company_expenses")
      .select("*, created_by:users!created_by_id(id, name, email)")
      .order("expense_date", { ascending: false });

    if (!session.isPlatformAdmin && session.companyId) {
      query = query.eq("company_id", session.companyId);
    }

    const { data: expenses, error } = await query;
    if (error) {
      console.error("Error fetching company expenses:", error);
      return NextResponse.json({ error: "Could not load company expenses" }, { status: 500 });
    }

    const normalizedExpenses = (expenses || []).map((e: any) => {
      const isIncome =
        e.entry_type === "Income" ||
        e.notes?.includes("[ENTRY_TYPE: Income]") ||
        e.notes?.includes("[INCOME]") ||
        INCOME_CATEGORIES.includes(e.category);
      return {
        ...e,
        entry_type: isIncome ? "Income" : "Expense",
      };
    });

    return NextResponse.json({ expenses: normalizedExpenses });
  } catch (err) {
    console.error("Expenses GET error:", err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const allowedRoles = ["super_admin", "system_admin", "hr_director", "hr_admin", "accountant"];
  if (!session.isPlatformAdmin && !allowedRoles.includes(session.role)) {
    return NextResponse.json({ error: "Forbidden - Expenses creation is restricted" }, { status: 403 });
  }

  try {
    const body = await req.json();
    const {
      entryType,
      title,
      category,
      amount,
      expenseDate,
      paymentMethod,
      status,
      notes,
      receiptUrl,
      vendorName,
      referenceNo,
      taxAmount,
    } = body;

    if (!title || amount === undefined || amount === null || amount === "" || isNaN(Number(amount))) {
      return NextResponse.json({ error: "Title and Amount are required fields" }, { status: 400 });
    }

    let targetCompanyId = session.companyId;
    if (!targetCompanyId) {
      const { data: userData } = await supabaseAdmin
        .from("users")
        .select("company_id")
        .eq("id", session.sub)
        .single();
      targetCompanyId = userData?.company_id || null;
    }

    if (!targetCompanyId) {
      const { data: firstCompany } = await supabaseAdmin
        .from("companies")
        .select("id")
        .limit(1)
        .single();
      targetCompanyId = firstCompany?.id || null;
    }

    let aiAudit = {
      anomaly_flagged: false,
      risk_score: 10,
      risk_level: "LOW",
      reason: "Standard operational entry",
    };

    try {
      aiAudit = await analyzeExpenseWithGemini({
        title: String(title).trim(),
        category: category || "Other",
        amount: Number(amount),
        vendor_name: vendorName ? String(vendorName).trim() : undefined,
        payment_method: paymentMethod || "Bank Transfer",
        notes: notes ? String(notes).trim() : undefined,
      });
    } catch (aiErr) {
      console.warn("Expense AI analysis warning:", aiErr);
    }

    const entryTypeVal = entryType === "Income" ? "Income" : "Expense";
    const rawNotes = notes ? String(notes).trim() : "";
    const finalNotes = entryTypeVal === "Income"
      ? (rawNotes.includes("[ENTRY_TYPE: Income]") ? rawNotes : (rawNotes ? `${rawNotes} [ENTRY_TYPE: Income]` : "[ENTRY_TYPE: Income]"))
      : (rawNotes || null);

    const newExpense = {
      company_id: targetCompanyId,
      entry_type: entryTypeVal,
      title: String(title).trim(),
      category: category || (entryTypeVal === "Income" ? "Client Retainer & Services" : "Other"),
      amount: Number(amount),
      expense_date: expenseDate || new Date().toISOString().slice(0, 10),
      payment_method: paymentMethod || "Bank Transfer",
      status: status || "Paid",
      notes: finalNotes,
      receipt_url: receiptUrl || null,
      vendor_name: vendorName ? String(vendorName).trim() : null,
      reference_no: referenceNo ? String(referenceNo).trim() : null,
      tax_amount: taxAmount ? Number(taxAmount) : 0,
      created_by_id: session.sub,
      ai_anomaly_flagged: aiAudit.anomaly_flagged,
      ai_anomaly_reason: `${aiAudit.risk_level} RISK (${aiAudit.risk_score}%): ${aiAudit.reason}`,
    };

    let { data, error } = await supabaseAdmin
      .from("company_expenses")
      .insert(newExpense)
      .select()
      .single();

    // Fallback: If inserting fails due to missing columns on DB (entry_type or ai_anomaly), strip and retry
    if (error && (error.message?.includes("entry_type") || error.message?.includes("ai_anomaly") || error.code === "42703")) {
      const { entry_type, ai_anomaly_flagged, ai_anomaly_reason, ...fallbackExpense } = newExpense;
      const retry = await supabaseAdmin
        .from("company_expenses")
        .insert(fallbackExpense)
        .select()
        .single();
      data = retry.data;
      error = retry.error;
    }

    if (error) {
      console.error("Error inserting expense:", error);
      return NextResponse.json({ error: error.message || "Could not record expense" }, { status: 500 });
    }

    return NextResponse.json({
      expense: {
        ...(data || newExpense),
        entry_type: entryTypeVal,
      },
    });
  } catch (err: any) {
    console.error("Expenses POST error:", err);
    return NextResponse.json({ error: err?.message || "Internal server error" }, { status: 500 });
  }
}

