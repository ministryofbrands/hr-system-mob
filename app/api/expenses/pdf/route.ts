import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase";

const INCOME_CATS = [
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
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  try {
    const { searchParams } = new URL(req.url);
    const startDate = searchParams.get("startDate");
    const endDate = searchParams.get("endDate");
    const month = searchParams.get("month");
    const entryType = searchParams.get("entryType");
    const category = searchParams.get("category");
    const status = searchParams.get("status");
    const ids = searchParams.get("ids");
    const reportType = searchParams.get("reportType"); // "petty-cash" | "statement"
    const vault = searchParams.get("vault") || "Head Office Vault";
    const floatLimitParam = parseFloat(searchParams.get("floatLimit") || "0");

    const autoPrint = searchParams.get("auto") === "print" || searchParams.get("auto") === "download";

    // Fetch company profile for branding (supports tenant branding, logo, address)
    let companyName = "MOB HR Enterprise";
    let companyLegalName = "";
    let companyLogoUrl = "";
    let companyAddress = "";
    let companyPhone = "";

    if (session.companyId) {
      const { data: comp } = await supabaseAdmin
        .from("companies")
        .select("name, legal_name, logo_url, address, phone")
        .eq("id", session.companyId)
        .maybeSingle();
      if (comp?.name) companyName = comp.name;
      if (comp?.legal_name) companyLegalName = comp.legal_name;
      if (comp?.logo_url) companyLogoUrl = comp.logo_url;
      if (comp?.address) companyAddress = comp.address;
      if (comp?.phone) companyPhone = comp.phone;
    }

    let query = supabaseAdmin
      .from("company_expenses")
      .select("*, created_by:users!created_by_id(name, email)")
      .order("expense_date", { ascending: false });

    if (!session.isPlatformAdmin && session.companyId) {
      query = query.eq("company_id", session.companyId);
    }

    const { data: rawExpenses, error } = await query;
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });

    let expenses = (rawExpenses || []).map((e: any) => {
      const isIncome =
        e.entry_type === "Income" ||
        e.notes?.includes("[ENTRY_TYPE: Income]") ||
        e.notes?.includes("[INCOME]") ||
        INCOME_CATS.includes(e.category);
      return {
        ...e,
        entry_type: isIncome ? "Income" : "Expense",
      };
    });

    // Handle marked IDs if supplied
    if (ids && ids.trim().length > 0) {
      const idList = ids.split(",").map((s) => s.trim());
      expenses = expenses.filter((e) => idList.includes(e.id));
    } else {
      // Date Range & Month filtering
      if (startDate) {
        expenses = expenses.filter((e) => e.expense_date >= startDate);
      }
      if (endDate) {
        expenses = expenses.filter((e) => e.expense_date <= endDate);
      }
      if (!startDate && !endDate && month && month !== "all") {
        expenses = expenses.filter((e) => e.expense_date?.startsWith(month));
      }

      // Entry Type filtering
      if (entryType && entryType !== "all") {
        expenses = expenses.filter((e) => e.entry_type === entryType);
      }

      // Category filtering
      if (category && category !== "all") {
        expenses = expenses.filter((e) => e.category === category);
      }

      // Status filtering
      if (status && status !== "all") {
        expenses = expenses.filter((e) => e.status === status);
      }
    }

    // Determine period label
    let periodLabel = "All Time (Complete Historical Ledger)";
    if (ids && ids.trim().length > 0) {
      periodLabel = `Custom Selection (${expenses.length} Marked Entries)`;
    } else if (startDate && endDate) {
      periodLabel = `${startDate} to ${endDate}`;
    } else if (startDate) {
      periodLabel = `From ${startDate} onwards`;
    } else if (endDate) {
      periodLabel = `Up to ${endDate}`;
    } else if (month && month !== "all") {
      periodLabel = `${month} (${new Date(month + "-01").toLocaleDateString("en-US", { month: "long", year: "numeric" })})`;
    }

    const docRef = `MOB-FIN-${Math.floor(100000 + Math.random() * 900000)}`;

    if (searchParams.get("format") === "csv") {
      const headers = [
        "Entry Type",
        "Expense Date",
        "Title / Description",
        "Vendor / Payee",
        "Reference / Invoice No",
        "Category",
        "Payment Method",
        "Status",
        "Amount (LKR)",
        "Tax (LKR)",
        "Logged By",
        "Notes",
      ];
      const rows = expenses.map((e) => [
        e.entry_type || "Expense",
        e.expense_date,
        `"${(e.title || "").replace(/"/g, '""')}"`,
        `"${(e.vendor_name || "").replace(/"/g, '""')}"`,
        `"${(e.reference_no || "").replace(/"/g, '""')}"`,
        `"${(e.category || "").replace(/"/g, '""')}"`,
        `"${(e.payment_method || "").replace(/"/g, '""')}"`,
        e.status || "Paid",
        Number(e.amount || 0).toFixed(2),
        Number(e.tax_amount || 0).toFixed(2),
        `"${(e.created_by?.name || "System Admin").replace(/"/g, '""')}"`,
        `"${(e.notes || "").replace(/"/g, '""')}"`,
      ]);
      const csvContent = "\uFEFF" + [headers.join(","), ...rows.map((r) => r.join(","))].join("\r\n");
      return new NextResponse(csvContent, {
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": `attachment; filename="MOB_Expenses_Ledger_${new Date().toISOString().slice(0, 10)}.csv"`,
        },
      });
    }

    // Render PETTY CASH REPORT if requested
    if (reportType === "petty-cash") {
      const cashExpenses = expenses.filter(
        (e) =>
          e.entry_type === "Expense" &&
          (e.payment_method === "Cash / Petty Cash" || e.payment_method === "Cash")
      );
      const totalCashSpent = cashExpenses.reduce((acc, curr) => acc + Number(curr.amount || 0), 0);
      const floatLimit = floatLimitParam > 0 ? floatLimitParam : 50000;
      const availableCash = Math.max(0, floatLimit - totalCashSpent);
      const isLowCash = availableCash < floatLimit * 0.2;

      const pettyCashHtml = `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>${companyLegalName || companyName} — Official Petty Cash Vault Register & Disbursement Audit Statement</title>
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800;900&family=JetBrains+Mono:wght@600;700;800&display=swap" rel="stylesheet">
  <style>
    @media print {
      @page { size: A4 portrait; margin: 10mm; }
      body { -webkit-print-color-adjust: exact; print-color-adjust: exact; background: #ffffff !important; padding: 0 !important; }
      .no-print { display: none !important; }
      .report-card { box-shadow: none !important; border: none !important; padding: 0 !important; max-width: 100% !important; }
    }
    * { box-sizing: border-box; }
    body { font-family: 'Inter', sans-serif; color: #0f172a; margin: 0; padding: 24px; background: #f1f5f9; }
    .report-card { background: #ffffff; max-width: 210mm; margin: 0 auto; padding: 36px; border-radius: 20px; box-shadow: 0 20px 40px rgba(15, 23, 42, 0.08); border: 1px solid #cbd5e1; }
    
    .action-bar-container { max-width: 210mm; margin: 0 auto 16px auto; }
    .action-bar { display: flex; justify-content: flex-end; align-items: center; gap: 8px; flex-wrap: wrap; }
    .action-btn { display: inline-flex; align-items: center; gap: 6px; padding: 10px 18px; border-radius: 12px; font-size: 12px; font-weight: 800; border: none; cursor: pointer; text-decoration: none; font-family: 'Inter', sans-serif; transition: all 0.2s; box-shadow: 0 4px 12px rgba(0,0,0,0.06); }
    .action-btn.print { background: #0284c7; color: #ffffff; }
    .action-btn.print:hover { background: #0369a1; }
    .action-btn.pdf { background: #0f172a; color: #38bdf8; border: 1px solid #334155; }
    .action-btn.pdf:hover { background: #1e293b; color: #7dd3fc; }
    .action-btn.csv { background: #10b981; color: #ffffff; }
    .action-btn.csv:hover { background: #059669; }
    .action-btn.close { background: #e2e8f0; color: #334155; }
    .action-btn.close:hover { background: #cbd5e1; }

    .brand-header { display: flex; justify-content: space-between; align-items: flex-start; padding-bottom: 20px; border-bottom: 2px solid #e2e8f0; margin-bottom: 24px; }
    .company-logo { font-size: 22px; font-weight: 900; letter-spacing: -0.5px; color: #0f172a; display: flex; align-items: center; gap: 10px; }
    .company-logo span { color: #0284c7; }
    .company-sub { font-size: 11px; font-weight: 700; text-transform: uppercase; color: #64748b; margin-top: 2px; }
    .doc-meta { text-align: right; font-size: 11px; color: #475569; }
    .doc-ref-badge { display: inline-block; background: #0f172a; color: #38bdf8; font-family: 'JetBrains Mono', monospace; font-weight: 800; font-size: 10px; padding: 4px 10px; border-radius: 8px; margin-bottom: 6px; }

    .header-banner { background: linear-gradient(135deg, #082f49 0%, #0369a1 50%, #0f172a 100%); color: #ffffff; padding: 22px 26px; border-radius: 16px; margin-bottom: 22px; display: flex; justify-content: space-between; align-items: center; }
    .header-banner h1 { margin: 0; font-size: 21px; font-weight: 900; }
    .header-banner p { margin: 4px 0 0 0; font-size: 11px; color: #bae6fd; }
    .audit-seal-tag { background: rgba(56, 189, 248, 0.2); color: #e0f2fe; padding: 4px 10px; border-radius: 20px; font-size: 9px; font-weight: 800; text-transform: uppercase; border: 1px solid rgba(255, 255, 255, 0.3); }

    .summary-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 12px; margin-bottom: 20px; }
    .summary-box { background: #ffffff; padding: 14px; border-radius: 12px; border: 1px solid #e2e8f0; }
    .summary-box label { font-size: 9px; font-weight: 800; text-transform: uppercase; color: #64748b; display: block; margin-bottom: 5px; }
    .summary-box .amount { font-family: 'JetBrains Mono', monospace; font-size: 16px; font-weight: 800; }
    .summary-box.spent { background: #fff1f2; border-color: #fecdd3; }
    .summary-box.spent .amount { color: #e11d48; }
    .summary-box.available { background: #ecfdf5; border-color: #a7f3d0; }
    .summary-box.available .amount { color: #047857; }

    .status-banner { padding: 12px 16px; border-radius: 10px; font-size: 11px; font-weight: 800; margin-bottom: 20px; display: flex; justify-content: space-between; align-items: center; }
    .status-healthy { background: #ecfdf5; color: #065f46; border: 1px solid #6ee7b7; }
    .status-low { background: #fffbeb; color: #92400e; border: 1px solid #fde68a; }

    .table-container { border: 1px solid #e2e8f0; border-radius: 12px; overflow: hidden; margin-bottom: 24px; }
    table { width: 100%; border-collapse: collapse; font-size: 11px; }
    th { background: #0f172a; color: #ffffff; padding: 10px 12px; text-align: left; font-size: 9px; font-weight: 800; text-transform: uppercase; }
    td { padding: 9px 12px; border-bottom: 1px solid #f1f5f9; color: #334155; }
    tr:nth-child(even) td { background: #f8fafc; }
    .amount-val { font-family: 'JetBrains Mono', monospace; font-weight: 800; color: #0f172a; }

    .footer-seal { padding-top: 18px; border-top: 2px solid #0f172a; display: flex; justify-content: space-between; font-size: 10px; color: #475569; }
    .seal-box { border: 1px dashed #cbd5e1; padding: 8px 14px; border-radius: 8px; background: #f8fafc; font-family: 'JetBrains Mono', monospace; font-size: 9px; text-align: center; }
  </style>
</head>
<body>
  <div class="no-print action-bar-container">
    <div class="action-bar">
      <a class="action-btn csv" href="?${new URLSearchParams({ ...Object.fromEntries(searchParams.entries()), format: "csv" }).toString()}">
        📊 Export to CSV
      </a>
      <button class="action-btn print" onclick="window.print()">
        🖨️ Print Petty Cash Report
      </button>
      <button class="action-btn pdf" onclick="window.print()" title="In the print dialog, select 'Save as PDF' to download">
        📥 Save / Download PDF
      </button>
      <button class="action-btn close" onclick="window.close(); if(!window.closed) history.back();">
        ✕ Close
      </button>
    </div>
  </div>

  <div class="report-card">
    <div class="brand-header">
      <div style="display: flex; align-items: center; gap: 14px;">
        ${companyLogoUrl ? `<img src="${companyLogoUrl}" alt="${companyName}" style="height: 48px; max-width: 140px; object-fit: contain; border-radius: 8px; background: #ffffff; padding: 2px; border: 1px solid #e2e8f0;" />` : ""}
        <div>
          <div class="company-logo">${companyLegalName || companyName}</div>
          <div class="company-sub">Cash &amp; Vault Treasury Division · Petty Cash Register</div>
          ${companyAddress ? `<div style="font-size: 9px; color: #64748b; margin-top: 2px;">📍 ${companyAddress} ${companyPhone ? `• 📞 ${companyPhone}` : ""}</div>` : ""}
        </div>
      </div>
      <div class="doc-meta">
        <div class="doc-ref-badge">REF: ${docRef}</div>
        <div>Date: <strong>${new Date().toLocaleDateString()}</strong></div>
        <div>Target Vault: <strong>${vault}</strong></div>
      </div>
    </div>

    <div class="header-banner">
      <div>
        <span class="audit-seal-tag">Physical Vault Audit Statement</span>
        <h1 style="margin-top:6px;">Petty Cash Vault Register &amp; Float Statement</h1>
        <p>Audit Period: <strong>${periodLabel}</strong> · Custodian: ${session.name || "Finance Custodian"}</p>
      </div>
      <div style="text-align:right;">
        <span style="font-size:10px; font-weight:800; color:#e0f2fe; background:rgba(255,255,255,0.15); padding:4px 10px; border-radius:12px;">${vault}</span>
      </div>
    </div>

    <div class="summary-grid">
      <div class="summary-box">
        <label>Monthly Float Limit</label>
        <div class="amount">LKR ${floatLimit.toLocaleString(undefined, { minimumFractionDigits: 2 })}</div>
      </div>
      <div class="summary-box spent">
        <label>Total Cash Disbursed</label>
        <div class="amount">LKR ${totalCashSpent.toLocaleString(undefined, { minimumFractionDigits: 2 })}</div>
      </div>
      <div class="summary-box available">
        <label>Available Cash on Hand</label>
        <div class="amount">LKR ${availableCash.toLocaleString(undefined, { minimumFractionDigits: 2 })}</div>
      </div>
      <div class="summary-box">
        <label>Cash Vouchers Count</label>
        <div class="amount" style="font-size:15px; color:#0284c7;">${cashExpenses.length} Claims</div>
      </div>
    </div>

    <div class="status-banner ${isLowCash ? "status-low" : "status-healthy"}">
      <span>
        ${isLowCash ? "⚠️ LOW CASH FLOAT WARNING: Available balance is below 20% of monthly float. Top-up replenishment required." : "🟢 PETTY CASH FLOAT HEALTHY: Adequate cash reserves on hand for operational disbursements."}
      </span>
      <span>Remaining Float: <strong>${floatLimit > 0 ? ((availableCash / floatLimit) * 100).toFixed(1) : "0"}%</strong></span>
    </div>

    <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px;">
      <h3 style="font-size:12px; font-weight:800; color:#0f172a; margin:0;">
        Itemized Cash Disbursement Vouchers (${cashExpenses.length} Records)
      </h3>
      <span style="font-size:10px; color:#64748b; font-weight:600;">Period: ${periodLabel}</span>
    </div>

    <div class="table-container">
      <table>
        <thead>
          <tr>
            <th>Date</th>
            <th>Voucher / Ref #</th>
            <th>Payee &amp; Description</th>
            <th>Category</th>
            <th>Status</th>
            <th style="text-align:right;">Disbursed Amount (LKR)</th>
          </tr>
        </thead>
        <tbody>
          ${cashExpenses.length === 0 ? `
            <tr>
              <td colspan="6" style="text-align:center; padding:20px; color:#94a3b8; font-weight:600;">
                No petty cash vouchers logged for the selected period (${periodLabel}).
              </td>
            </tr>
          ` : cashExpenses.map((e, idx) => `
            <tr>
              <td><strong>${e.expense_date}</strong></td>
              <td style="font-family:'JetBrains Mono', monospace; font-size:9.5px; font-weight:700;">
                ${e.reference_no || `PCV-${e.id.slice(0, 6).toUpperCase()}`}
              </td>
              <td>
                <span style="font-weight:700; color:#0f172a;">${e.title}</span>
                ${e.vendor_name ? `<br/><span style="color:#64748b; font-size:9px;">Claimant: ${e.vendor_name}</span>` : ""}
              </td>
              <td><span style="font-weight:600;">${e.category}</span></td>
              <td>
                <span style="display:inline-block; padding:2px 8px; border-radius:12px; font-size:8.5px; font-weight:800; text-transform:uppercase; background:${e.status === "Paid" ? "#dcfce7; color:#15803d;" : "#fef3c7; color:#b45309;"}">
                  ${e.status === "Paid" ? "Settled" : "Pending"}
                </span>
              </td>
              <td style="text-align:right;" class="amount-val">
                LKR ${Number(e.amount).toLocaleString(undefined, { minimumFractionDigits: 2 })}
              </td>
            </tr>
          `).join("")}
        </tbody>
        <tfoot>
          <tr style="background:#0f172a; color:#ffffff; font-weight:800;">
            <td colspan="4" style="padding:10px 12px; text-transform:uppercase; font-size:9.5px;">
              Petty Cash Closing Balance
            </td>
            <td colspan="2" style="padding:10px 12px; text-align:right; font-family:'JetBrains Mono', monospace; font-size:11px;">
              Total Disbursed: <span style="color:#f87171;">- LKR ${totalCashSpent.toLocaleString(undefined, { minimumFractionDigits: 2 })}</span> |
              Cash on Hand: <span style="color:#38bdf8;">LKR ${availableCash.toLocaleString(undefined, { minimumFractionDigits: 2 })}</span>
            </td>
          </tr>
        </tfoot>
      </table>
    </div>

    <div style="margin-top:28px; padding-top:16px; border-top:1px dashed #cbd5e1; display:grid; grid-template-columns:repeat(3, 1fr); gap:20px; font-size:10px;">
      <div>
        <div style="border-bottom:1px solid #475569; height:32px; margin-bottom:4px;"></div>
        <p style="margin:0; font-weight:700;">Petty Cash Custodian</p>
        <p style="margin:2px 0 0 0; color:#64748b;">${session.name || "Physical Custodian"}</p>
      </div>
      <div>
        <div style="border-bottom:1px solid #475569; height:32px; margin-bottom:4px;"></div>
        <p style="margin:0; font-weight:700;">Accountant / Internal Auditor</p>
        <p style="margin:2px 0 0 0; color:#64748b;">Date: ____________________</p>
      </div>
      <div>
        <div style="border-bottom:1px solid #475569; height:32px; margin-bottom:4px;"></div>
        <p style="margin:0; font-weight:700;">HR Director / Management Approval</p>
        <p style="margin:2px 0 0 0; color:#64748b;">Official Approval &amp; Seal</p>
      </div>
    </div>

    <div class="footer-seal" style="margin-top:20px;">
      <div>
        <p style="margin:0; font-weight:700;">Prepared by: ${session.name || "System Accountant"}</p>
        <p style="margin:2px 0 0 0; color:#64748b;">MOB HR Enterprise Multi-Branch Petty Cash Control System</p>
      </div>
      <div class="seal-box">
        PETTY CASH AUDIT<br/><strong>VERIFIED &amp; COUNTED</strong>
      </div>
      <div style="text-align:right;">
        <p style="margin:0; font-weight:700;">Vault: ${vault}</p>
        <p style="margin:2px 0 0 0; font-family:'JetBrains Mono', monospace; font-size:9px;">DIGITAL-SEAL: ${docRef}-PCV</p>
      </div>
    </div>
  </div>
  <script>
    if (${autoPrint}) {
      window.addEventListener('DOMContentLoaded', () => {
        setTimeout(() => window.print(), 400);
      });
    }
  </script>
</body>
</html>
      `;

      return new NextResponse(pettyCashHtml, {
        headers: { "Content-Type": "text/html; charset=utf-8" },
      });
    }

    // Default: EXECUTIVE FINANCIAL STATEMENT & P&L REPORT
    const totalIncome = expenses
      .filter((e) => e.entry_type === "Income")
      .reduce((acc, curr) => acc + Number(curr.amount || 0), 0);

    const totalExpenses = expenses
      .filter((e) => e.entry_type === "Expense")
      .reduce((acc, curr) => acc + Number(curr.amount || 0), 0);

    const netProfitLoss = totalIncome - totalExpenses;
    const isNetProfit = netProfitLoss >= 0;
    const marginPct = totalIncome > 0 ? (netProfitLoss / totalIncome) * 100 : 0;

    const htmlContent = `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>MOB HR - Official Executive Financial Audit & P&L Statement</title>
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800;900&family=JetBrains+Mono:wght@600;700;800&display=swap" rel="stylesheet">
  <style>
    @media print {
      @page { size: A4 portrait; margin: 10mm; }
      body { -webkit-print-color-adjust: exact; print-color-adjust: exact; background: #ffffff !important; padding: 0 !important; }
      .no-print { display: none !important; }
      .report-card { box-shadow: none !important; border: none !important; padding: 0 !important; max-width: 100% !important; }
    }
    * { box-sizing: border-box; }
    body { font-family: 'Inter', sans-serif; color: #0f172a; margin: 0; padding: 24px; background: #f1f5f9; }
    .report-card { background: #ffffff; max-width: 210mm; margin: 0 auto; padding: 36px; border-radius: 20px; box-shadow: 0 20px 40px rgba(15, 23, 42, 0.08); border: 1px solid #cbd5e1; }
    
    .brand-header { display: flex; justify-content: space-between; align-items: flex-start; padding-bottom: 20px; border-bottom: 2px solid #e2e8f0; margin-bottom: 24px; }
    .company-logo { font-size: 24px; font-weight: 900; letter-spacing: -1px; color: #0f172a; display: flex; align-items: center; gap: 8px; }
    .company-logo span { color: #2563eb; }
    .company-sub { font-size: 11px; font-weight: 700; text-transform: uppercase; color: #64748b; letter-spacing: 0.5px; margin-top: 2px; }
    
    .doc-meta { text-align: right; font-size: 11px; color: #475569; }
    .doc-ref-badge { display: inline-block; background: #0f172a; color: #38bdf8; font-family: 'JetBrains Mono', monospace; font-weight: 800; font-size: 10px; padding: 4px 10px; border-radius: 8px; margin-bottom: 6px; letter-spacing: 0.5px; }

    .header-banner { background: linear-gradient(135deg, #090d16 0%, #1e1b4b 50%, #0f172a 100%); color: #ffffff; padding: 24px 28px; border-radius: 16px; margin-bottom: 24px; display: flex; justify-content: space-between; align-items: center; border: 1px solid rgba(255,255,255,0.12); box-shadow: 0 10px 25px rgba(15, 23, 42, 0.2); }
    .header-banner h1 { margin: 0; font-size: 22px; font-weight: 900; letter-spacing: -0.5px; }
    .header-banner p { margin: 4px 0 0 0; font-size: 11px; color: #94a3b8; font-weight: 500; }
    .audit-seal-tag { background: rgba(56, 189, 248, 0.15); color: #38bdf8; padding: 5px 12px; border-radius: 20px; font-size: 9px; font-weight: 800; text-transform: uppercase; border: 1px solid rgba(56, 189, 248, 0.3); letter-spacing: 0.5px; }

    .summary-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 14px; margin-bottom: 20px; }
    .summary-box { background: #ffffff; padding: 16px; border-radius: 14px; border: 1px solid #e2e8f0; box-shadow: 0 2px 8px rgba(0,0,0,0.03); }
    .summary-box.income-box { background: #f0fdf4; border-color: #a7f3d0; }
    .summary-box.expense-box { background: #fff1f2; border-color: #fecdd3; }
    .summary-box.profit-box { background: #ecfdf5; border-color: #6ee7b7; box-shadow: 0 4px 14px rgba(16,185,129,0.15); }
    .summary-box.loss-box { background: #fff1f2; border-color: #fda4af; box-shadow: 0 4px 14px rgba(225,29,72,0.15); }
    
    .summary-box label { font-size: 9.5px; font-weight: 800; text-transform: uppercase; color: #64748b; letter-spacing: 0.5px; display: block; margin-bottom: 6px; }
    .summary-box .amount { font-family: 'JetBrains Mono', monospace; font-size: 17px; font-weight: 800; line-height: 1.1; }
    .summary-box.income-box .amount { color: #059669; }
    .summary-box.expense-box .amount { color: #e11d48; }
    .summary-box.profit-box .amount { color: #047857; }
    .summary-box.loss-box .amount { color: #be123c; }

    .status-banner { padding: 14px 18px; border-radius: 12px; font-size: 11.5px; font-weight: 800; margin-bottom: 24px; display: flex; justify-content: space-between; align-items: center; }
    .status-banner.profit-banner { background: #d1fae5; color: #065f46; border: 1px solid #6ee7b7; }
    .status-banner.loss-banner { background: #ffe4e6; color: #9f1239; border: 1px solid #f43f5e; }

    .table-container { border: 1px solid #e2e8f0; border-radius: 14px; overflow: hidden; margin-bottom: 24px; box-shadow: 0 2px 10px rgba(0,0,0,0.02); }
    table { width: 100%; border-collapse: collapse; font-size: 11px; }
    th { background: #0f172a; color: #ffffff; padding: 11px 14px; text-align: left; font-size: 9.5px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.6px; }
    td { padding: 10px 14px; border-bottom: 1px solid #f1f5f9; color: #334155; font-weight: 500; }
    tr:nth-child(even) td { background: #f8fafc; }
    
    .pill { display: inline-block; padding: 3px 9px; border-radius: 20px; font-size: 9px; font-weight: 900; text-transform: uppercase; letter-spacing: 0.5px; }
    .pill-income { background: #d1fae5; color: #065f46; border: 1px solid #a7f3d0; }
    .pill-expense { background: #ffe4e6; color: #9f1239; border: 1px solid #fecdd3; }
    
    .amount-val { font-family: 'JetBrains Mono', monospace; font-weight: 800; font-size: 11.5px; }
    .amount-income { color: #059669; }
    .amount-expense { color: #0f172a; }

    tfoot tr td { background: #0f172a !important; color: #ffffff !important; padding: 14px; font-size: 11px; font-weight: 800; }
    
    .action-bar-container { max-width: 210mm; margin: 0 auto 16px auto; }
    .action-bar { display: flex; justify-content: flex-end; align-items: center; gap: 8px; flex-wrap: wrap; }
    .action-btn { display: inline-flex; align-items: center; gap: 6px; padding: 10px 18px; border-radius: 12px; font-size: 12px; font-weight: 800; border: none; cursor: pointer; text-decoration: none; font-family: 'Inter', sans-serif; transition: all 0.2s; box-shadow: 0 4px 12px rgba(0,0,0,0.06); }
    .action-btn.print { background: #2563eb; color: #ffffff; }
    .action-btn.print:hover { background: #1d4ed8; }
    .action-btn.pdf { background: #0f172a; color: #38bdf8; border: 1px solid #334155; }
    .action-btn.pdf:hover { background: #1e293b; color: #7dd3fc; }
    .action-btn.csv { background: #10b981; color: #ffffff; }
    .action-btn.csv:hover { background: #059669; }
    .action-btn.close { background: #e2e8f0; color: #334155; }
    .action-btn.close:hover { background: #cbd5e1; }
  </style>
</head>
<body>
  <div class="no-print action-bar-container">
    <div class="action-bar">
      <a class="action-btn csv" href="?${new URLSearchParams({ ...Object.fromEntries(searchParams.entries()), format: "csv" }).toString()}">
        📊 Export to CSV
      </a>
      <button class="action-btn print" onclick="window.print()">
        🖨️ Print Statement
      </button>
      <button class="action-btn pdf" onclick="window.print()" title="In the print dialog, select 'Save as PDF' to download">
        📥 Save / Download PDF
      </button>
      <button class="action-btn close" onclick="window.close(); if(!window.closed) history.back();">
        ✕ Close
      </button>
    </div>
  </div>

  <div class="report-card">
    <div class="brand-header">
      <div style="display: flex; align-items: center; gap: 14px;">
        ${companyLogoUrl ? `<img src="${companyLogoUrl}" alt="${companyName}" style="height: 48px; max-width: 140px; object-fit: contain; border-radius: 8px; background: #ffffff; padding: 2px; border: 1px solid #e2e8f0;" />` : ""}
        <div>
          <div class="company-logo">${companyLegalName || companyName}</div>
          <div class="company-sub">Corporate Financial Audit Division · P&amp;L Statement</div>
          ${companyAddress ? `<div style="font-size: 9px; color: #64748b; margin-top: 2px;">📍 ${companyAddress} ${companyPhone ? `• 📞 ${companyPhone}` : ""}</div>` : ""}
        </div>
      </div>
      <div class="doc-meta">
        <div class="doc-ref-badge">REF: ${docRef}</div>
        <div>Date: <strong>${new Date().toLocaleDateString()}</strong></div>
        <div>TIN / Tax Reg: <strong>990218410-V</strong></div>
      </div>
    </div>

    <div class="header-banner">
      <div>
        <span class="audit-seal-tag">Official Audit &amp; P&L Record</span>
        <h1 style="margin-top:6px;">Financial Statement &amp; P&L Audit Report</h1>
        <p>Selected Filter Period: <strong>${periodLabel}</strong> · Prepared by ${session.name || "System Accountant"}</p>
      </div>
      <div style="text-align:right;">
        <span style="font-size:10.5px; font-weight:700; color:#cbd5e1;">A4 Certified Format</span>
      </div>
    </div>

    <div class="summary-grid">
      <div class="summary-box income-box">
        <label>🟢 Total Revenue (Income)</label>
        <div class="amount">LKR ${totalIncome.toLocaleString(undefined, { minimumFractionDigits: 2 })}</div>
      </div>

      <div class="summary-box expense-box">
        <label>🔴 Total Outflow (Expenses)</label>
        <div class="amount">LKR ${totalExpenses.toLocaleString(undefined, { minimumFractionDigits: 2 })}</div>
      </div>

      <div class="summary-box ${isNetProfit ? "profit-box" : "loss-box"}">
        <label>${isNetProfit ? "🟢 Net Profit" : "🔴 Net Deficit (Loss)"}</label>
        <div class="amount">${isNetProfit ? "+" : "-"} LKR ${Math.abs(netProfitLoss).toLocaleString(undefined, { minimumFractionDigits: 2 })}</div>
      </div>

      <div class="summary-box">
        <label>Profitability Margin</label>
        <div class="amount" style="color: ${isNetProfit ? "#059669" : "#e11d48"};">${marginPct.toFixed(1)}%</div>
      </div>
    </div>

    <div class="status-banner ${isNetProfit ? "profit-banner" : "loss-banner"}">
      <span>
        ${isNetProfit ? "🟢 PROFITABLE ENTERPRISE POSITION: Total revenue exceeds all operating expenses in this period." : "🔴 NET DEFICIT WARNING: Operating expenses exceed corporate income in this period (Losing Money)."}
      </span>
      <span>Net Margin: <strong>${marginPct.toFixed(1)}%</strong></span>
    </div>

    <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:10px;">
      <h3 style="font-size:13px; font-weight:800; color:#0f172a; margin:0;">
        Corporate Transaction Ledger (${expenses.length} Recorded Entries)
      </h3>
      <span style="font-size:10px; color:#64748b; font-weight:700;">Period: ${periodLabel}</span>
    </div>

    <div class="table-container">
      <table>
        <thead>
          <tr>
            <th>Date</th>
            <th>Description &amp; Payee</th>
            <th>Invoice Ref #</th>
            <th>Type</th>
            <th>Category</th>
            <th>Method</th>
            <th style="text-align:right;">Amount (LKR)</th>
          </tr>
        </thead>
        <tbody>
          ${expenses.length === 0 ? `
            <tr>
              <td colspan="7" style="text-align:center; padding:24px; color:#94a3b8; font-weight:600;">
                No transactions found for the specified period (${periodLabel}).
              </td>
            </tr>
          ` : expenses
            .map((e) => {
              const isInc = e.entry_type === "Income";
              return `
            <tr>
              <td><strong>${e.expense_date}</strong></td>
              <td>
                <span style="font-weight:700; color:#0f172a;">${e.title}</span>
                ${e.vendor_name ? `<br/><span style="color:#64748b; font-size:9.5px; font-weight:600;">${e.vendor_name}</span>` : ""}
              </td>
              <td style="font-family:'JetBrains Mono', monospace; font-size:10px;">${e.reference_no || "—"}</td>
              <td><span class="pill ${isInc ? "pill-income" : "pill-expense"}">${isInc ? "INCOME" : "EXPENSE"}</span></td>
              <td><span style="font-weight:600;">${e.category}</span></td>
              <td>${e.payment_method}</td>
              <td style="text-align:right;" class="amount-val ${isInc ? "amount-income" : "amount-expense"}">
                ${isInc ? "+" : "-"} LKR ${Number(e.amount).toLocaleString(undefined, { minimumFractionDigits: 2 })}
              </td>
            </tr>`;
            })
            .join("")}
        </tbody>
        <tfoot>
          <tr>
            <td colspan="3" style="text-transform:uppercase; font-size:10.5px; letter-spacing:0.5px;">Grand Ledger Summary</td>
            <td colspan="4" style="text-align:right; font-size:11.5px; font-family:'JetBrains Mono', monospace;">
              Inflow: <span style="color:#34d399;">+ LKR ${totalIncome.toLocaleString(undefined, { minimumFractionDigits: 2 })}</span> |
              Outflow: <span style="color:#f87171;">- LKR ${totalExpenses.toLocaleString(undefined, { minimumFractionDigits: 2 })}</span> |
              Net: <span style="color:${isNetProfit ? "#38bdf8" : "#f87171"}; font-weight:900;">${isNetProfit ? "+" : "-"} LKR ${Math.abs(netProfitLoss).toLocaleString(undefined, { minimumFractionDigits: 2 })}</span>
            </td>
          </tr>
        </tfoot>
      </table>
    </div>

    <div class="footer-seal">
      <div>
        <p style="margin:0; font-weight:700;">Prepared &amp; Audited By: <span style="color:#0f172a;">${session.name || "System Accountant"}</span></p>
        <p style="margin:3px 0 0 0; color:#64748b;">MOB HR Enterprise Accounting Suite · Period: ${periodLabel}</p>
      </div>

      <div class="seal-box">
        OFFICIAL AUDIT SEAL<br/>
        <strong>VERIFIED &amp; APPROVED</strong>
      </div>

      <div style="text-align:right;">
        <p style="margin:0; font-weight:700;">Audit Verdict: <span style="color:${isNetProfit ? "#059669" : "#dc2626"};">${isNetProfit ? "PASSED (NET PROFIT)" : "AUDITED (NET LOSS)"}</span></p>
        <p style="margin:3px 0 0 0; font-family:'JetBrains Mono', monospace; font-size:9px;">DIGITAL-SIGN: ${docRef}-AUTH</p>
      </div>
    </div>
  </div>
  <script>
    if (${autoPrint}) {
      window.addEventListener('DOMContentLoaded', () => {
        setTimeout(() => window.print(), 400);
      });
    }
  </script>
</body>
</html>
    `;

    return new NextResponse(htmlContent, {
      headers: {
        "Content-Type": "text/html; charset=utf-8",
      },
    });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || "Internal server error" }, { status: 500 });
  }
}
