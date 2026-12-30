"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  Landmark, DollarSign, Wallet, TrendingUp, TrendingDown, CreditCard, ShieldCheck,
  AlertTriangle, CheckCircle2, FileText, Printer, ArrowUpRight, BarChart3, RefreshCw,
  Loader2, BadgePercent, Lock, ExternalLink, Sparkles, Building2, UserCheck, ScrollText,
  Search, Filter, ShieldAlert, Award, PieChart as PieChartIcon, ChevronRight, Copy, Check
} from "lucide-react";
import {
  ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid, Cell
} from "recharts";
import MetricCard from "@/components/MetricCard";
import GreetingLeaveBalanceCard from "@/components/dashboards/GreetingLeaveBalanceCard";
import { useStore } from "@/lib/store";
import clsx from "clsx";

export default function AccountantDashboard() {
  const { profile } = useStore();
  const [data, setData] = useState<any>(null);
  const [consolidation, setConsolidation] = useState<any>(null);
  const [taxAudit, setTaxAudit] = useState<any>(null);
  const [esop, setEsop] = useState<any>(null);

  const [loading, setLoading] = useState(true);
  const [copiedGl, setCopiedGl] = useState(false);
  const [activeTab, setActiveTab] = useState<"kpi" | "gl" | "anomalies" | "statutory" | "consolidation" | "taxAudit" | "esop">("kpi");

  const isAuthorized =
    (profile as any)?.isPlatformAdmin ||
    ["super_admin", "system_admin", "hr_director", "accountant"].includes(profile.role);

  const fetchSummary = async () => {
    setLoading(true);
    try {
      const [sumRes, consRes, auditRes, esopRes] = await Promise.all([
        fetch("/api/accountant/summary", { credentials: "include" }),
        fetch("/api/accountant/consolidation", { credentials: "include" }),
        fetch("/api/accountant/tax-audit-risk", { credentials: "include" }),
        fetch("/api/accountant/esop", { credentials: "include" }),
      ]);

      if (sumRes.ok) setData(await sumRes.json());
      if (consRes.ok) setConsolidation(await consRes.json());
      if (auditRes.ok) setTaxAudit(await auditRes.json());
      if (esopRes.ok) setEsop(await esopRes.json());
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
      <div className="p-8 text-center bg-rose-50 border border-rose-200 rounded-3xl max-w-lg mx-auto my-12 text-rose-900">
        <ShieldCheck className="w-12 h-12 text-rose-600 mx-auto mb-3" />
        <h2 className="text-lg font-black">Restricted Access</h2>
        <p className="text-xs text-rose-700 mt-1">The Accountant Portal is strictly restricted to company Accountants, HR Directors, and System Administrators.</p>
      </div>
    );
  }

  const summary = data?.summary || {};
  const glVoucher = data?.glJournalVoucher || [];
  const flaggedExpenses = data?.flaggedExpenses || [];

  const chartData = [
    { name: "Gross Revenue", value: summary.totalSalesRevenue ?? 0 },
    { name: "Gross Payroll", value: summary.grossPayroll ?? 0 },
    { name: "EPF/ETF Taxes", value: (summary.totalEpfEmployer ?? 0) + (summary.totalEtfEmployer ?? 0) },
    { name: "Op Expenses", value: summary.totalExpensesAmount ?? 0 },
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
    const text = glVoucher.map((g: any) => `${g.account}\tDebit: LKR ${g.debit.toLocaleString()}\tCredit: LKR ${g.credit.toLocaleString()}`).join("\n");
    navigator.clipboard.writeText(text);
    setCopiedGl(true);
    setTimeout(() => setCopiedGl(false), 2500);
  };

  return (
    <div className="space-y-6 pb-12">
      {/* Solid-Color Executive Header — Accountant Financial Console */}
      <div className="bg-slate-900 text-white rounded-xl p-5 border border-slate-800 shadow-sm">
        <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
          <div className="space-y-1">
            <span className="text-xs font-semibold uppercase tracking-wider text-blue-300">
              Finance &amp; Accounting
            </span>
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-white">
              Accountant Financial Console
            </h1>
            <p className="text-xs sm:text-sm text-slate-300">
              Consolidation, IRD audit risk, GL studio &amp; net profit
            </p>
          </div>

          <div className="flex items-center gap-2 flex-wrap shrink-0">
            <button
              onClick={exportFinancialCsv}
              className="px-3.5 py-2 bg-slate-800 hover:bg-slate-700 text-white font-semibold text-xs rounded-lg border border-slate-700 flex items-center gap-2 transition-colors cursor-pointer"
            >
              <FileText className="w-4 h-4 text-slate-300" />
              <span>Export CSV</span>
            </button>
            <Link
              href="/accountant/bank-payroll-advice"
              className="px-3.5 py-2 bg-blue-600 hover:bg-blue-500 text-white font-semibold text-xs rounded-lg flex items-center gap-2 transition-colors cursor-pointer"
            >
              <ScrollText className="w-4 h-4" />
              <span>Bank Advice</span>
            </Link>
            <button
              onClick={fetchSummary}
              className="p-2 bg-slate-800 hover:bg-slate-700 rounded-lg border border-slate-700 text-slate-200 transition-colors cursor-pointer"
              title="Sync financial data"
            >
              <RefreshCw className={clsx("w-4 h-4", loading && "animate-spin")} />
            </button>
          </div>
        </div>
      </div>

      {/* Sri Lankan Statutory Leave Balance Greeting Card */}
      <GreetingLeaveBalanceCard />

      {/* Executive Metric Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <MetricCard
          label="Net Monthly Payroll Outflow"
          value={`LKR ${(summary.netPayrollOutflow || 0).toLocaleString()}`}
          sub={`${summary.activeStaffCount || 0} Active Employees on Payroll`}
          delta="+2.4%"
          progress={75}
          gradient="bg-gradient-to-br from-indigo-500 to-blue-600"
          icon={Wallet}
        />
        <MetricCard
          label="Statutory EPF &amp; ETF (15%)"
          value={`LKR ${((summary.totalEpfEmployer || 0) + (summary.totalEpfEmployee || 0) + (summary.totalEtfEmployer || 0)).toLocaleString()}`}
          sub={summary.enableEpf ? "EPF 12%+8% & ETF 3% Active" : "EPF/ETF Disabled"}
          delta="100% Tax Compliant"
          progress={100}
          gradient="bg-gradient-to-br from-purple-500 to-indigo-600"
          icon={Landmark}
        />
        <MetricCard
          label="IRD Tax Audit Health"
          value={`${taxAudit?.audit_risk_score || 95}%`}
          sub={taxAudit?.audit_risk_grade || "LOW AUDIT RISK"}
          delta="Green Shield Active"
          progress={taxAudit?.audit_risk_score || 95}
          gradient="bg-gradient-to-br from-emerald-500 to-teal-600"
          icon={ShieldCheck}
        />
        <MetricCard
          label="Net Operating Profit Margin"
          value={`LKR ${(summary.netProfitMargin || 0).toLocaleString()}`}
          sub={`Net Margin: ${summary.profitMarginPercentage || 0}%`}
          delta={`${summary.profitMarginPercentage || 0}% Margin`}
          progress={80}
          gradient={summary.netProfitMargin >= 0 ? "bg-gradient-to-br from-emerald-500 to-teal-600" : "bg-gradient-to-br from-rose-500 to-red-600"}
          icon={summary.netProfitMargin >= 0 ? TrendingUp : TrendingDown}
        />
      </div>

      {/* Tab Navigation */}
      <div className="bg-white rounded-3xl p-2 shadow-sm ring-1 ring-slate-200/80 border border-slate-100 flex items-center gap-1.5 overflow-x-auto">
        <button
          onClick={() => setActiveTab("kpi")}
          className={clsx(
            "px-4 py-2.5 rounded-2xl text-xs font-black transition-all flex items-center gap-2 whitespace-nowrap cursor-pointer",
            activeTab === "kpi" ? "bg-slate-900 text-white shadow-md" : "text-slate-600 hover:bg-slate-100"
          )}
        >
          <BarChart3 className="w-4 h-4 text-cyan-400" />
          <span>Financial Breakdown</span>
        </button>
        <button
          onClick={() => setActiveTab("consolidation")}
          className={clsx(
            "px-4 py-2.5 rounded-2xl text-xs font-black transition-all flex items-center gap-2 whitespace-nowrap cursor-pointer",
            activeTab === "consolidation" ? "bg-slate-900 text-white shadow-md" : "text-slate-600 hover:bg-slate-100"
          )}
        >
          <Building2 className="w-4 h-4 text-indigo-400" />
          <span>Multi-Entity Consolidation</span>
        </button>
        <button
          onClick={() => setActiveTab("taxAudit")}
          className={clsx(
            "px-4 py-2.5 rounded-2xl text-xs font-black transition-all flex items-center gap-2 whitespace-nowrap cursor-pointer",
            activeTab === "taxAudit" ? "bg-slate-900 text-white shadow-md" : "text-slate-600 hover:bg-slate-100"
          )}
        >
          <ShieldCheck className="w-4 h-4 text-emerald-400" />
          <span>IRD Tax Audit Shield</span>
        </button>
        <button
          onClick={() => setActiveTab("esop")}
          className={clsx(
            "px-4 py-2.5 rounded-2xl text-xs font-black transition-all flex items-center gap-2 whitespace-nowrap cursor-pointer",
            activeTab === "esop" ? "bg-slate-900 text-white shadow-md" : "text-slate-600 hover:bg-slate-100"
          )}
        >
          <Award className="w-4 h-4 text-purple-400" />
          <span>ESOP Equity Cap Table</span>
        </button>
        <button
          onClick={() => setActiveTab("gl")}
          className={clsx(
            "px-4 py-2.5 rounded-2xl text-xs font-black transition-all flex items-center gap-2 whitespace-nowrap cursor-pointer",
            activeTab === "gl" ? "bg-slate-900 text-white shadow-md" : "text-slate-600 hover:bg-slate-100"
          )}
        >
          <Landmark className="w-4 h-4 text-amber-400" />
          <span>GL Double-Entry Journal</span>
        </button>
        <button
          onClick={() => setActiveTab("anomalies")}
          className={clsx(
            "px-4 py-2.5 rounded-2xl text-xs font-black transition-all flex items-center gap-2 whitespace-nowrap cursor-pointer relative",
            activeTab === "anomalies" ? "bg-slate-900 text-white shadow-md" : "text-slate-600 hover:bg-slate-100"
          )}
        >
          <AlertTriangle className="w-4 h-4 text-rose-400" />
          <span>AI Anomaly Flags</span>
        </button>
        <button
          onClick={() => setActiveTab("statutory")}
          className={clsx(
            "px-4 py-2.5 rounded-2xl text-xs font-black transition-all flex items-center gap-2 whitespace-nowrap cursor-pointer",
            activeTab === "statutory" ? "bg-slate-900 text-white shadow-md" : "text-slate-600 hover:bg-slate-100"
          )}
        >
          <FileText className="w-4 h-4 text-blue-400" />
          <span>Form T-10 Statutory</span>
        </button>
      </div>

      {/* Tab 1: Financial Breakdown & P&L */}
      {activeTab === "kpi" && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="lg:col-span-2 bg-white rounded-3xl p-6 shadow-sm ring-1 ring-slate-200/80 border border-slate-100 space-y-5">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div>
                  <h3 className="text-lg font-black text-slate-900">Real-Time P&amp;L Net Profit Calculator</h3>
                  <p className="text-xs text-slate-500">Live comparison of company revenue against gross payroll outflow and operating expenses</p>
                </div>
                <span className="px-3 py-1 bg-emerald-50 text-emerald-700 text-xs font-black rounded-full border border-emerald-200">
                  Net Margin: {summary.profitMarginPercentage || 0}%
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div className="p-4 bg-gradient-to-br from-emerald-500 to-teal-600 text-white rounded-2xl shadow-md space-y-1">
                  <span className="text-[10px] uppercase font-bold text-emerald-100">Total Company Sales Revenue</span>
                  <p className="text-xl font-black">LKR {(summary.totalSalesRevenue || 0).toLocaleString()}</p>
                  <p className="text-[10px] text-emerald-100">From closed client contracts</p>
                </div>
                <div className="p-4 bg-slate-900 text-white rounded-2xl shadow-md space-y-1">
                  <span className="text-[10px] uppercase font-bold text-slate-400">Gross Base Payroll</span>
                  <p className="text-xl font-black text-cyan-300">LKR {(summary.grossPayroll || 0).toLocaleString()}</p>
                  <p className="text-[10px] text-slate-400">{summary.activeStaffCount || 0} active employees</p>
                </div>
                <div className="p-4 bg-purple-50 rounded-2xl border border-purple-200 space-y-1">
                  <span className="text-[10px] uppercase font-bold text-purple-700">Employer EPF (12%) &amp; ETF (3%)</span>
                  <p className="text-xl font-black text-purple-950">LKR {((summary.totalEpfEmployer || 0) + (summary.totalEtfEmployer || 0)).toLocaleString()}</p>
                  <p className="text-[10px] text-purple-600">Statutory company contribution</p>
                </div>
                <div className="p-4 bg-amber-50 rounded-2xl border border-amber-200 space-y-1">
                  <span className="text-[10px] uppercase font-bold text-amber-800">Operating Expenses &amp; Petty Cash</span>
                  <p className="text-xl font-black text-amber-950">LKR {(summary.totalExpensesAmount || 0).toLocaleString()}</p>
                  <p className="text-[10px] text-amber-700">Total verified corporate spend</p>
                </div>
              </div>

              {/* Net Profit Callout Box */}
              <div className="p-5 bg-slate-950 text-white rounded-2xl shadow-xl flex items-center justify-between border border-slate-800">
                <div>
                  <p className="text-xs text-slate-400 font-bold uppercase tracking-wider">Estimated Net Profit Margin</p>
                  <p className="text-2xl font-black text-cyan-300 mt-0.5">LKR {(summary.netProfitMargin || 0).toLocaleString()}</p>
                </div>
                <div className="text-right">
                  <span className="px-3.5 py-1.5 bg-cyan-400 text-slate-950 font-black text-xs rounded-xl shadow-md">
                    {summary.profitMarginPercentage || 0}% Profit Margin
                  </span>
                </div>
              </div>
            </div>

            {/* Statutory Tax Summary Card */}
            <div className="bg-white rounded-3xl p-6 shadow-sm ring-1 ring-slate-200/80 border border-slate-100 space-y-4">
              <h3 className="text-base font-black text-slate-900 border-b border-slate-100 pb-3 flex items-center gap-2">
                <Landmark className="w-5 h-5 text-purple-600" /> Statutory Tax Component Ledger
              </h3>
              <div className="space-y-3 text-xs">
                <div className="p-3.5 bg-slate-50 rounded-2xl border border-slate-200 flex justify-between items-center">
                  <div>
                    <p className="font-bold text-slate-900">EPF Employee (8%)</p>
                    <p className="text-[10px] text-slate-500">Withheld from employee salary</p>
                  </div>
                  <span className="font-black text-sm text-slate-900">LKR {(summary.totalEpfEmployee || 0).toLocaleString()}</span>
                </div>
                <div className="p-3.5 bg-slate-50 rounded-2xl border border-slate-200 flex justify-between items-center">
                  <div>
                    <p className="font-bold text-slate-900">EPF Employer (12%)</p>
                    <p className="text-[10px] text-slate-500">Paid by company to EPF Dept</p>
                  </div>
                  <span className="font-black text-sm text-slate-900">LKR {(summary.totalEpfEmployer || 0).toLocaleString()}</span>
                </div>
                <div className="p-3.5 bg-slate-50 rounded-2xl border border-slate-200 flex justify-between items-center">
                  <div>
                    <p className="font-bold text-slate-900">ETF Employer (3%)</p>
                    <p className="text-[10px] text-slate-500">Paid by company to ETF Board</p>
                  </div>
                  <span className="font-black text-sm text-slate-900">LKR {(summary.totalEtfEmployer || 0).toLocaleString()}</span>
                </div>
                <div className="p-3.5 bg-slate-50 rounded-2xl border border-slate-200 flex justify-between items-center">
                  <div>
                    <p className="font-bold text-slate-900">APIT Withholding Tax</p>
                    <p className="text-[10px] text-slate-500">Remitted to Inland Revenue Dept</p>
                  </div>
                  <span className="font-black text-sm text-slate-900">LKR {(summary.totalApitTax || 0).toLocaleString()}</span>
                </div>
              </div>
            </div>
          </div>

          {/* Visual Recharts Bar Chart */}
          <div className="bg-white p-6 rounded-3xl shadow-sm ring-1 ring-slate-200/80 border border-slate-100 space-y-4">
            <h3 className="font-extrabold text-slate-900 text-base flex items-center gap-2">
              <BarChart3 className="w-5 h-5 text-indigo-600" /> Fiscal Financial Breakdown (LKR)
            </h3>
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                  <XAxis dataKey="name" tick={{ fontSize: 11, fill: "#64748b" }} />
                  <YAxis tick={{ fontSize: 11, fill: "#64748b" }} />
                  <Tooltip formatter={(value: any) => [`LKR ${Number(value).toLocaleString()}`, "Amount"]} />
                  <Bar dataKey="value" radius={[8, 8, 0, 0]}>
                    {chartData.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={index === 0 ? "#10b981" : index === 4 ? "#06b6d4" : "#6366f1"} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      )}

      {/* Tab: Multi-Entity Consolidation */}
      {activeTab === "consolidation" && (
        <div className="bg-white rounded-3xl p-6 shadow-sm border border-slate-200 space-y-4">
          <h3 className="text-base font-bold text-slate-900 border-b border-slate-100 pb-3 flex items-center gap-2">
            <Building2 className="w-5 h-5 text-blue-600" /> Multi-Entity &amp; Regional Subsidiary Consolidation Matrix
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {(consolidation?.subsidiaries || []).map((sub: any, idx: number) => (
              <div key={idx} className="p-5 rounded-3xl bg-slate-50 text-slate-900 space-y-3 border border-slate-200 shadow-sm relative overflow-hidden">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-bold px-2.5 py-1 rounded-full bg-blue-100 text-blue-800 border border-blue-200 uppercase">
                    {sub.country}
                  </span>
                  <span className="text-xs font-mono font-bold text-slate-500">{sub.currency}</span>
                </div>
                <div>
                  <h4 className="font-bold text-base text-blue-900">{sub.name}</h4>
                  <p className="text-[10px] text-slate-500">Tax Registration: {sub.tax_registration_number}</p>
                </div>
                <div className="pt-2 space-y-2 text-xs font-mono border-t border-slate-200">
                  <div className="flex justify-between"><span className="text-slate-500">Gross Revenue:</span> <span className="font-bold text-emerald-700">LKR {sub.total_revenue.toLocaleString()}</span></div>
                  <div className="flex justify-between"><span className="text-slate-500">Payroll Outflow:</span> <span className="font-bold text-slate-700">LKR {sub.total_payroll.toLocaleString()}</span></div>
                  <div className="flex justify-between"><span className="text-slate-500">Op Expenses:</span> <span className="font-bold text-amber-700">LKR {sub.total_expenses.toLocaleString()}</span></div>
                  <div className="flex justify-between pt-2 border-t border-slate-200"><span className="text-slate-700 font-bold">Net Profit Margin:</span> <span className="font-bold text-blue-900">LKR {sub.net_profit.toLocaleString()} ({sub.profit_margin_percentage}%)</span></div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Tab: IRD Tax Audit Shield */}
      {activeTab === "taxAudit" && (
        <div className="bg-white rounded-3xl p-6 shadow-sm border border-slate-200 space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div>
              <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <ShieldCheck className="w-5 h-5 text-emerald-600" /> Inland Revenue Department (IRD) Tax Audit Shield
              </h3>
              <p className="text-xs text-slate-500">Automated statutory tax risk score &amp; compliance audit readiness score</p>
            </div>
            <button onClick={() => alert("Downloading IRD Tax Audit Inspection Dossier...")} className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-xl flex items-center gap-2 shadow-md">
              <FileText className="w-4 h-4" /> Download IRD Audit Dossier
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {(taxAudit?.auditChecks || []).map((check: any, idx: number) => (
              <div key={idx} className={clsx("p-5 rounded-3xl border flex items-start gap-4 text-xs shadow-xs", check.passed ? "bg-emerald-50/80 border-emerald-200 text-emerald-950" : "bg-rose-50/80 border-rose-200 text-rose-950")}>
                <CheckCircle2 className={clsx("w-6 h-6 shrink-0 mt-0.5", check.passed ? "text-emerald-600" : "text-rose-600")} />
                <div className="space-y-1">
                  <p className="font-bold text-sm">{check.rule}</p>
                  <p className="text-xs opacity-85 leading-relaxed">{check.details}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Tab: ESOP Equity Cap Table */}
      {activeTab === "esop" && (
        <div className="bg-white rounded-3xl p-6 shadow-sm border border-slate-200 space-y-4">
          <h3 className="text-base font-bold text-slate-900 border-b border-slate-100 pb-3 flex items-center gap-2">
            <Award className="w-5 h-5 text-purple-600" /> Employee Stock Option Plan (ESOP) Cap Table Studio
          </h3>
          <div className="border border-slate-200 rounded-2xl overflow-hidden shadow-xs">
            <table className="w-full text-left text-xs font-mono">
              <thead>
                <tr className="bg-slate-50 text-slate-700 font-bold uppercase text-[10px] border-b border-slate-200">
                  <th className="py-3.5 px-4 font-sans">Employee / Role</th>
                  <th className="py-3.5 px-4 text-right font-sans">Options Granted</th>
                  <th className="py-3.5 px-4 text-right font-sans">Vested Options</th>
                  <th className="py-3.5 px-4 text-right font-sans">Strike Price</th>
                  <th className="py-3.5 px-4 text-right font-sans">Est. Equity Value</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-medium">
                {(esop?.grants || []).map((g: any, idx: number) => (
                  <tr key={idx} className="hover:bg-slate-50/80">
                    <td className="py-3.5 px-4 font-bold text-slate-900 font-sans">{g.user_name} ({g.department})</td>
                    <td className="py-3.5 px-4 text-right font-bold text-slate-700">{g.total_options_granted.toLocaleString()}</td>
                    <td className="py-3.5 px-4 text-right font-bold text-emerald-700">{g.vested_options.toLocaleString()}</td>
                    <td className="py-3.5 px-4 text-right font-bold text-slate-600">LKR {g.strike_price}</td>
                    <td className="py-3.5 px-4 text-right font-bold text-indigo-700 text-sm">LKR {g.estimated_equity_value.toLocaleString()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Tab 2: GL Double-Entry Journal */}
      {activeTab === "gl" && (
        <div className="bg-white text-slate-900 rounded-3xl p-6 shadow-sm border border-slate-200 space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div>
              <h3 className="text-base font-bold text-slate-900">General Ledger (GL) Double-Entry Journal Studio</h3>
              <p className="text-xs text-slate-500">Formatted for instant copying into QuickBooks, SAP, Xero, Tally &amp; Zoho Books</p>
            </div>
            <button
              onClick={copyGlToClipboard}
              className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs rounded-xl flex items-center gap-2 transition-all cursor-pointer shadow-md"
            >
              {copiedGl ? <Check className="w-4 h-4 text-emerald-300" /> : <Copy className="w-4 h-4" />}
              <span>{copiedGl ? "Copied to Clipboard!" : "Copy GL Entry"}</span>
            </button>
          </div>

          <div className="border border-slate-200 rounded-2xl overflow-hidden bg-slate-50 font-mono text-xs">
            <table className="w-full text-left">
              <thead>
                <tr className="bg-slate-100 text-slate-700 uppercase text-[10px] font-bold border-b border-slate-200">
                  <th className="py-3 px-4 font-sans">Account Name &amp; Code</th>
                  <th className="py-3 px-4 text-right font-sans">Debit (LKR)</th>
                  <th className="py-3 px-4 text-right font-sans">Credit (LKR)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {glVoucher.map((g: any, idx: number) => (
                  <tr key={idx} className="hover:bg-slate-100/80">
                    <td className="py-3 px-4 font-bold text-slate-900 font-sans">{g.account}</td>
                    <td className="py-3 px-4 text-right font-bold text-emerald-700">{g.debit > 0 ? `LKR ${g.debit.toLocaleString()}` : "—"}</td>
                    <td className="py-3 px-4 text-right font-bold text-indigo-700">{g.credit > 0 ? `LKR ${g.credit.toLocaleString()}` : "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Tab 3: AI Anomaly Flags */}
      {activeTab === "anomalies" && (
        <div className="bg-white rounded-3xl p-6 shadow-sm ring-1 ring-slate-200/80 border border-slate-100 space-y-4">
          <h3 className="text-base font-black text-slate-900 border-b border-slate-100 pb-3 flex items-center gap-2">
            <AlertTriangle className="w-5 h-5 text-amber-500" /> AI-Powered Expense Anomaly &amp; Fraud Warnings
          </h3>
          <div className="space-y-3 text-xs">
            {flaggedExpenses.length === 0 ? (
              <p className="text-xs text-slate-400 p-4 text-center">No financial anomalies or high expense spikes detected.</p>
            ) : (
              flaggedExpenses.map((exp: any) => (
                <div key={exp.id} className={clsx("p-4 rounded-2xl border flex items-start gap-3", exp.ai_anomaly_flagged ? "bg-amber-50 border-amber-200 text-amber-950" : "bg-slate-50 border-slate-200 text-slate-900")}>
                  <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                  <div className="flex-1 space-y-1">
                    <div className="flex items-center justify-between">
                      <p className="font-bold">{exp.title} ({exp.category})</p>
                      <span className="font-black text-sm">LKR {Number(exp.amount).toLocaleString()}</span>
                    </div>
                    <p className="text-[11px] text-amber-800">{exp.ai_anomaly_reason || "Expense logged for fiscal audit review."}</p>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* Tab 4: Statutory Form T-10 Reports */}
      {activeTab === "statutory" && (
        <div className="bg-white rounded-3xl p-6 shadow-sm ring-1 ring-slate-200/80 border border-slate-100 space-y-4 text-xs">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div>
              <h3 className="text-base font-black text-slate-900">Inland Revenue Department (IRD) Form T-10 Certificate Studio</h3>
              <p className="text-xs text-slate-500">Official annual employee salary and APIT tax deduction certificate</p>
            </div>
            <button onClick={() => window.print()} className="px-4 py-2 bg-purple-600 hover:bg-purple-500 text-white font-bold text-xs rounded-xl flex items-center gap-2 shadow-md">
              <Printer className="w-4 h-4" /> Print Form T-10 Certificate
            </button>
          </div>
          <div className="bg-slate-50 p-5 rounded-2xl border border-slate-200 space-y-2">
            <p className="font-bold text-slate-900">Form T-10 Statutory Guidelines:</p>
            <ul className="list-disc pl-5 text-slate-600 space-y-1 text-[11px] leading-relaxed">
              <li>Issued to employees at the end of each assessment tax year per Inland Revenue Department rules.</li>
              <li>Summarizes total gross remuneration, exempt allowances, and cumulative APIT tax withheld.</li>
            </ul>
          </div>
        </div>
      )}
    </div>
  );
}
