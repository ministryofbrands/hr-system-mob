"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  Landmark,
  Wallet,
  TrendingUp,
  TrendingDown,
  ShieldCheck,
  AlertTriangle,
  CheckCircle2,
  FileText,
  Printer,
  BarChart3,
  RefreshCw,
  ScrollText,
  Copy,
  Check,
} from "lucide-react";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Cell,
} from "recharts";
import MetricCard from "@/components/MetricCard";
import GreetingLeaveBalanceCard from "@/components/dashboards/GreetingLeaveBalanceCard";
import { useStore } from "@/lib/store";
import clsx from "clsx";

type TabKey = "kpi" | "gl" | "statutory" | "anomalies";

export default function AccountantDashboard() {
  const { profile } = useStore();
  const [data, setData] = useState<any>(null);
  const [taxAudit, setTaxAudit] = useState<any>(null);

  const [loading, setLoading] = useState(true);
  const [copiedGl, setCopiedGl] = useState(false);
  const [activeTab, setActiveTab] = useState<TabKey>("kpi");

  const isAuthorized =
    (profile as any)?.isPlatformAdmin ||
    ["super_admin", "system_admin", "hr_director", "accountant"].includes(profile.role);

  const fetchSummary = async () => {
    setLoading(true);
    try {
      const [sumRes, auditRes] = await Promise.all([
        fetch("/api/accountant/summary", { credentials: "include" }),
        fetch("/api/accountant/tax-audit-risk", { credentials: "include" }),
      ]);

      if (sumRes.ok) setData(await sumRes.json());
      if (auditRes.ok) setTaxAudit(await auditRes.json());
    } catch {
      // silent
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!isAuthorized) return;
    fetchSummary();
    const interval = setInterval(fetchSummary, 10000);
    window.addEventListener("focus", fetchSummary);
    return () => {
      clearInterval(interval);
      window.removeEventListener("focus", fetchSummary);
    };
  }, [isAuthorized]);

  if (!isAuthorized) {
    return (
      <div className="p-8 text-center bg-rose-50 border border-rose-200 rounded-xl max-w-lg mx-auto my-12 text-rose-900">
        <ShieldCheck className="w-10 h-10 text-rose-600 mx-auto mb-3" />
        <h2 className="text-base font-semibold">Restricted Access</h2>
        <p className="text-xs text-rose-700 mt-1">
          The Accountant Portal is restricted to Accountants, HR Directors, and System Administrators.
        </p>
      </div>
    );
  }

  const summary = data?.summary || {};
  const glVoucher = data?.glJournalVoucher || [];
  const flaggedExpenses = data?.flaggedExpenses || [];

  const chartData = [
    { name: "Revenue", value: summary.totalSalesRevenue ?? 0 },
    { name: "Payroll", value: summary.grossPayroll ?? 0 },
    { name: "EPF/ETF", value: (summary.totalEpfEmployer ?? 0) + (summary.totalEtfEmployer ?? 0) },
    { name: "Expenses", value: summary.totalExpensesAmount ?? 0 },
    { name: "Net Profit", value: summary.netProfitMargin ?? 0 },
  ];

  const exportFinancialCsv = () => {
    const csvContent =
      "ACCOUNT_CODE_AND_NAME,DEBIT_LKR,CREDIT_LKR\n" +
      glVoucher.map((g: any) => `"${g.account}",${g.debit},${g.credit}`).join("\n");
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.setAttribute("download", `Financial_Package_GL_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const copyGlToClipboard = () => {
    const text = glVoucher
      .map((g: any) => `${g.account}\tDebit: LKR ${g.debit.toLocaleString()}\tCredit: LKR ${g.credit.toLocaleString()}`)
      .join("\n");
    navigator.clipboard.writeText(text);
    setCopiedGl(true);
    setTimeout(() => setCopiedGl(false), 2500);
  };

  const TABS: { key: TabKey; label: string; icon: any }[] = [
    { key: "kpi", label: "Financial Overview", icon: BarChart3 },
    { key: "gl", label: "GL Journal", icon: Landmark },
    { key: "statutory", label: "Tax & Statutory", icon: ShieldCheck },
    { key: "anomalies", label: "Expense Alerts", icon: AlertTriangle },
  ];

  return (
    <div className="space-y-5 pb-10">
      {/* Executive Header */}
      <div className="bg-gradient-to-r from-[#1e3a5f] to-[#274c77] text-white rounded-xl p-5 shadow-xs">
        <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
          <div className="space-y-0.5">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-blue-200">
              Finance &amp; Accounting
            </span>
            <h1 className="text-lg sm:text-xl font-bold tracking-tight text-white">
              Accountant Financial Console
            </h1>
            <p className="text-xs text-blue-100/80">
              Payroll outflow, statutory contributions, GL journal, and net profit
            </p>
          </div>

          <div className="flex items-center gap-2 flex-wrap shrink-0">
            <button
              onClick={exportFinancialCsv}
              className="px-3.5 py-2 bg-white/15 hover:bg-white/25 text-white font-medium text-xs rounded-lg border border-white/20 flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <FileText className="w-3.5 h-3.5" />
              <span>Export CSV</span>
            </button>
            <Link
              href="/accountant/bank-payroll-advice"
              className="px-3.5 py-2 bg-white hover:bg-blue-50 text-[#1e3a5f] font-semibold text-xs rounded-lg flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <ScrollText className="w-3.5 h-3.5" />
              <span>Bank Advice</span>
            </Link>
            <button
              onClick={fetchSummary}
              className="p-2 bg-white/15 hover:bg-white/25 rounded-lg border border-white/20 text-white transition-colors cursor-pointer"
              title="Refresh financial data"
            >
              <RefreshCw className={clsx("w-4 h-4", loading && "animate-spin")} />
            </button>
          </div>
        </div>
      </div>

      {/* Leave Balance Card */}
      <GreetingLeaveBalanceCard />

      {/* Executive Metric Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <MetricCard
          label="Net Payroll Outflow"
          value={`LKR ${(summary.netPayrollOutflow || 0).toLocaleString()}`}
          sub={`${summary.activeStaffCount || 0} active employees`}
          delta="Monthly cycle"
          progress={75}
          gradient="bg-slate-700"
          tint="bg-slate-100"
          icon={Wallet}
        />
        <MetricCard
          label="Statutory EPF & ETF"
          value={`LKR ${((summary.totalEpfEmployer || 0) + (summary.totalEpfEmployee || 0) + (summary.totalEtfEmployer || 0)).toLocaleString()}`}
          sub={summary.enableEpf ? "EPF 12%+8% & ETF 3%" : "EPF/ETF Disabled"}
          delta="Statutory"
          progress={100}
          gradient="bg-blue-600"
          tint="bg-blue-50"
          icon={Landmark}
        />
        <MetricCard
          label="IRD Tax Audit Health"
          value={`${taxAudit?.audit_risk_score || 95}%`}
          sub={taxAudit?.audit_risk_grade || "Low Audit Risk"}
          delta="Compliant"
          progress={taxAudit?.audit_risk_score || 95}
          gradient="bg-emerald-600"
          tint="bg-emerald-50"
          icon={ShieldCheck}
        />
        <MetricCard
          label="Net Operating Profit"
          value={`LKR ${(summary.netProfitMargin || 0).toLocaleString()}`}
          sub={`Net margin: ${summary.profitMarginPercentage || 0}%`}
          delta={`${summary.profitMarginPercentage || 0}% margin`}
          progress={80}
          gradient={summary.netProfitMargin >= 0 ? "bg-emerald-600" : "bg-rose-600"}
          tint={summary.netProfitMargin >= 0 ? "bg-emerald-50" : "bg-rose-50"}
          icon={summary.netProfitMargin >= 0 ? TrendingUp : TrendingDown}
        />
      </div>

      {/* Clean Tab Navigation */}
      <div className="bg-white rounded-xl p-1.5 shadow-xs border border-slate-200 flex items-center gap-1 flex-wrap">
        {TABS.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.key;
          return (
            <button
              key={tab.key}
              onClick={() => setActiveTab(tab.key)}
              className={clsx(
                "px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors flex items-center gap-1.5 cursor-pointer",
                active
                  ? "bg-[#1e3a5f] text-white"
                  : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
              )}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* Tab 1: Financial Overview & P&L */}
      {activeTab === "kpi" && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            <div className="lg:col-span-2 bg-white rounded-xl p-5 shadow-xs border border-slate-200 space-y-4">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">P&amp;L Net Profit Summary</h3>
                  <p className="text-xs text-slate-500">Revenue vs. payroll outflow and operating expenses</p>
                </div>
                <span className="px-2.5 py-1 bg-slate-100 text-slate-700 text-xs font-medium rounded-md border border-slate-200">
                  Net Margin: {summary.profitMarginPercentage || 0}%
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div className="p-3.5 bg-slate-50 rounded-lg border border-slate-200 space-y-1">
                  <span className="text-[11px] font-medium text-slate-500">Total Sales Revenue</span>
                  <p className="text-lg font-bold text-slate-900">LKR {(summary.totalSalesRevenue || 0).toLocaleString()}</p>
                  <p className="text-[11px] text-slate-500">Closed contracts</p>
                </div>
                <div className="p-3.5 bg-slate-50 rounded-lg border border-slate-200 space-y-1">
                  <span className="text-[11px] font-medium text-slate-500">Gross Base Payroll</span>
                  <p className="text-lg font-bold text-slate-900">LKR {(summary.grossPayroll || 0).toLocaleString()}</p>
                  <p className="text-[11px] text-slate-500">{summary.activeStaffCount || 0} active employees</p>
                </div>
                <div className="p-3.5 bg-slate-50 rounded-lg border border-slate-200 space-y-1">
                  <span className="text-[11px] font-medium text-slate-500">Employer EPF (12%) &amp; ETF (3%)</span>
                  <p className="text-lg font-bold text-slate-900">
                    LKR {((summary.totalEpfEmployer || 0) + (summary.totalEtfEmployer || 0)).toLocaleString()}
                  </p>
                  <p className="text-[11px] text-slate-500">Company statutory contribution</p>
                </div>
                <div className="p-3.5 bg-slate-50 rounded-lg border border-slate-200 space-y-1">
                  <span className="text-[11px] font-medium text-slate-500">Operating Expenses</span>
                  <p className="text-lg font-bold text-slate-900">LKR {(summary.totalExpensesAmount || 0).toLocaleString()}</p>
                  <p className="text-[11px] text-slate-500">Verified corporate spend</p>
                </div>
              </div>

              <div className="p-4 bg-[#1e3a5f]/5 border border-[#1e3a5f]/20 rounded-lg flex items-center justify-between">
                <div>
                  <p className="text-[11px] text-slate-600 font-semibold uppercase tracking-wider">Estimated Net Profit</p>
                  <p className="text-xl font-bold text-[#1e3a5f] mt-0.5">
                    LKR {(summary.netProfitMargin || 0).toLocaleString()}
                  </p>
                </div>
                <span className="px-3 py-1 bg-[#1e3a5f] text-white font-semibold text-xs rounded-md">
                  {summary.profitMarginPercentage || 0}% Margin
                </span>
              </div>
            </div>

            {/* Statutory Tax Component Ledger */}
            <div className="bg-white rounded-xl p-5 shadow-xs border border-slate-200 space-y-3">
              <h3 className="text-sm font-semibold text-slate-900 border-b border-slate-100 pb-3 flex items-center gap-2">
                <Landmark className="w-4 h-4 text-slate-500" /> Statutory Tax Ledger
              </h3>
              <div className="space-y-2.5 text-xs">
                <div className="p-3 bg-slate-50 rounded-lg border border-slate-200 flex justify-between items-center">
                  <div>
                    <p className="font-semibold text-slate-900">EPF Employee (8%)</p>
                    <p className="text-[11px] text-slate-500">Withheld from salary</p>
                  </div>
                  <span className="font-bold text-slate-900">LKR {(summary.totalEpfEmployee || 0).toLocaleString()}</span>
                </div>
                <div className="p-3 bg-slate-50 rounded-lg border border-slate-200 flex justify-between items-center">
                  <div>
                    <p className="font-semibold text-slate-900">EPF Employer (12%)</p>
                    <p className="text-[11px] text-slate-500">Company contribution</p>
                  </div>
                  <span className="font-bold text-slate-900">LKR {(summary.totalEpfEmployer || 0).toLocaleString()}</span>
                </div>
                <div className="p-3 bg-slate-50 rounded-lg border border-slate-200 flex justify-between items-center">
                  <div>
                    <p className="font-semibold text-slate-900">ETF Employer (3%)</p>
                    <p className="text-[11px] text-slate-500">Remitted to ETF Board</p>
                  </div>
                  <span className="font-bold text-slate-900">LKR {(summary.totalEtfEmployer || 0).toLocaleString()}</span>
                </div>
                <div className="p-3 bg-slate-50 rounded-lg border border-slate-200 flex justify-between items-center">
                  <div>
                    <p className="font-semibold text-slate-900">APIT Withholding Tax</p>
                    <p className="text-[11px] text-slate-500">Inland Revenue Dept</p>
                  </div>
                  <span className="font-bold text-slate-900">LKR {(summary.totalApitTax || 0).toLocaleString()}</span>
                </div>
              </div>
            </div>
          </div>

          {/* Fiscal Breakdown Chart */}
          <div className="bg-white p-5 rounded-xl shadow-xs border border-slate-200 space-y-3">
            <h3 className="font-semibold text-slate-900 text-sm flex items-center gap-2">
              <BarChart3 className="w-4 h-4 text-slate-500" /> Financial Breakdown (LKR)
            </h3>
            <div className="h-60 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                  <XAxis dataKey="name" tick={{ fontSize: 11, fill: "#64748b" }} />
                  <YAxis tick={{ fontSize: 11, fill: "#64748b" }} />
                  <Tooltip formatter={(value: any) => [`LKR ${Number(value).toLocaleString()}`, "Amount"]} />
                  <Bar dataKey="value" radius={[6, 6, 0, 0]}>
                    {chartData.map((_, index) => (
                      <Cell
                        key={`cell-${index}`}
                        fill={index === 0 ? "#059669" : index === 4 ? "#1e3a5f" : "#475569"}
                      />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      )}

      {/* Tab 2: GL Double-Entry Journal */}
      {activeTab === "gl" && (
        <div className="bg-white text-slate-900 rounded-xl p-5 shadow-xs border border-slate-200 space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3 flex-wrap gap-3">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">General Ledger (GL) Double-Entry Journal</h3>
              <p className="text-xs text-slate-500">Ready for export to QuickBooks, Xero, Tally, or Zoho Books</p>
            </div>
            <button
              onClick={copyGlToClipboard}
              className="px-3.5 py-2 bg-[#1e3a5f] hover:bg-[#274c77] text-white font-semibold text-xs rounded-lg flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              {copiedGl ? <Check className="w-3.5 h-3.5 text-emerald-300" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copiedGl ? "Copied" : "Copy GL Entry"}</span>
            </button>
          </div>

          <div className="border border-slate-200 rounded-lg overflow-hidden">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="bg-slate-100 text-slate-600 uppercase text-[11px] font-semibold border-b border-slate-200">
                  <th className="py-2.5 px-4">Account Name &amp; Code</th>
                  <th className="py-2.5 px-4 text-right">Debit (LKR)</th>
                  <th className="py-2.5 px-4 text-right">Credit (LKR)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {glVoucher.map((g: any, idx: number) => (
                  <tr key={idx} className="hover:bg-slate-50">
                    <td className="py-2.5 px-4 font-medium text-slate-900">{g.account}</td>
                    <td className="py-2.5 px-4 text-right font-mono font-semibold text-slate-800">
                      {g.debit > 0 ? `LKR ${g.debit.toLocaleString()}` : "—"}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono font-semibold text-slate-800">
                      {g.credit > 0 ? `LKR ${g.credit.toLocaleString()}` : "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Tab 3: Tax & Statutory (IRD + Form T-10) */}
      {activeTab === "statutory" && (
        <div className="space-y-5">
          <div className="bg-white rounded-xl p-5 shadow-xs border border-slate-200 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3 flex-wrap gap-3">
              <div>
                <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-emerald-600" /> IRD Tax Audit Readiness
                </h3>
                <p className="text-xs text-slate-500">Automated statutory compliance checks</p>
              </div>
              <button
                onClick={() => window.print()}
                className="px-3.5 py-2 bg-[#1e3a5f] hover:bg-[#274c77] text-white font-semibold text-xs rounded-lg flex items-center gap-1.5 cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" /> Print Form T-10
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {(taxAudit?.auditChecks || []).map((check: any, idx: number) => (
                <div
                  key={idx}
                  className={clsx(
                    "p-4 rounded-lg border flex items-start gap-3 text-xs",
                    check.passed
                      ? "bg-slate-50 border-slate-200 text-slate-900"
                      : "bg-rose-50 border-rose-200 text-rose-950"
                  )}
                >
                  <CheckCircle2 className={clsx("w-4 h-4 shrink-0 mt-0.5", check.passed ? "text-emerald-600" : "text-rose-600")} />
                  <div className="space-y-0.5">
                    <p className="font-semibold">{check.rule}</p>
                    <p className="text-slate-600 leading-relaxed">{check.details}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Tab 4: Expense Alerts */}
      {activeTab === "anomalies" && (
        <div className="bg-white rounded-xl p-5 shadow-xs border border-slate-200 space-y-4">
          <h3 className="text-sm font-semibold text-slate-900 border-b border-slate-100 pb-3 flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-600" /> Expense Audit Flags
          </h3>
          <div className="space-y-2.5 text-xs">
            {flaggedExpenses.length === 0 ? (
              <p className="text-xs text-slate-500 p-6 text-center">No expense anomalies or audit flags detected.</p>
            ) : (
              flaggedExpenses.map((exp: any) => (
                <div
                  key={exp.id}
                  className={clsx(
                    "p-3.5 rounded-lg border flex items-start gap-3",
                    exp.ai_anomaly_flagged ? "bg-amber-50/70 border-amber-200 text-slate-900" : "bg-slate-50 border-slate-200 text-slate-900"
                  )}
                >
                  <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                  <div className="flex-1 space-y-0.5">
                    <div className="flex items-center justify-between">
                      <p className="font-semibold">{exp.title} ({exp.category})</p>
                      <span className="font-bold">LKR {Number(exp.amount).toLocaleString()}</span>
                    </div>
                    <p className="text-[11px] text-slate-600">{exp.ai_anomaly_reason || "Logged for audit review."}</p>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
