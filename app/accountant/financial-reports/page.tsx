"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, RefreshCw, Loader2, FileText, Printer } from "lucide-react";
import AppShell from "@/components/AppShell";
import clsx from "clsx";
import { useStore } from "@/lib/store";

export default function FinancialReportsPage() {
  const { profile } = useStore();
  const company = profile?.company;
  const [reportType, setReportType] = useState<"p_and_l" | "balance_sheet" | "trial_balance">("p_and_l");
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  const fetchReports = async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/accountant/financial-reports?type=${reportType}`, { credentials: "include" });
      if (res.ok) {
        const d = await res.json();
        setData(d);
      }
    } catch {
      // silent
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchReports();
  }, [reportType]);

  const handlePrint = () => {
    window.print();
  };

  const revenueAmount = typeof data?.revenue === "number"
    ? data.revenue
    : typeof data?.revenue === "object" && data?.revenue?.totalRevenue
    ? data.revenue.totalRevenue
    : 0;

  return (
    <AppShell>
      <div className="space-y-6 pb-12 font-sans">
        {/* Header (Hidden on Print) */}
        <div className="no-print rounded-3xl p-6 text-white shadow-xl bg-gradient-to-r from-blue-700 via-indigo-800 to-slate-900 border border-white/20 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <Link href="/accountant" className="inline-flex items-center gap-1.5 text-xs text-cyan-200 hover:underline font-semibold mb-1">
              <ArrowLeft className="w-3.5 h-3.5" /> Back to Accountant Portal
            </Link>
            <h1 className="text-2xl font-bold tracking-tight text-white flex items-center gap-2">
              <FileText className="w-7 h-7 text-cyan-300" /> Statutory Financial Statements Studio
            </h1>
            <p className="text-xs text-blue-100 font-normal">Real-time Profit &amp; Loss, Balance Sheet, and Double-Entry Trial Balance statements</p>
          </div>

          <div className="flex items-center gap-2">
            <button onClick={handlePrint} className="px-4 py-2.5 bg-white hover:bg-slate-100 text-blue-900 font-bold text-xs rounded-2xl shadow-md flex items-center gap-2 cursor-pointer">
              <Printer className="w-4 h-4 text-blue-600" /> Print Statement
            </button>
            <button onClick={fetchReports} className="p-2.5 bg-white/10 hover:bg-white/20 rounded-2xl border border-white/20 text-white transition-all cursor-pointer">
              <RefreshCw className={clsx("w-4 h-4", loading && "animate-spin")} />
            </button>
          </div>
        </div>

        {/* Statement Selector Tabs (Hidden on Print) */}
        <div className="no-print bg-white rounded-3xl p-2 shadow-sm border border-slate-200 flex items-center gap-2 overflow-x-auto">
          <button
            onClick={() => setReportType("p_and_l")}
            className={clsx(
              "px-5 py-2.5 rounded-2xl text-xs font-bold transition-all cursor-pointer whitespace-nowrap",
              reportType === "p_and_l" ? "bg-blue-600 text-white shadow-md" : "text-slate-600 hover:bg-slate-100"
            )}
          >
            Profit &amp; Loss Statement (P&amp;L)
          </button>
          <button
            onClick={() => setReportType("balance_sheet")}
            className={clsx(
              "px-5 py-2.5 rounded-2xl text-xs font-bold transition-all cursor-pointer whitespace-nowrap",
              reportType === "balance_sheet" ? "bg-blue-600 text-white shadow-md" : "text-slate-600 hover:bg-slate-100"
            )}
          >
            Balance Sheet
          </button>
          <button
            onClick={() => setReportType("trial_balance")}
            className={clsx(
              "px-5 py-2.5 rounded-2xl text-xs font-bold transition-all cursor-pointer whitespace-nowrap",
              reportType === "trial_balance" ? "bg-blue-600 text-white shadow-md" : "text-slate-600 hover:bg-slate-100"
            )}
          >
            Trial Balance
          </button>
        </div>

        {/* PRINTABLE OFFICIAL STATEMENT DOCUMENT TEMPLATE */}
        <div className="bg-white border border-slate-200 rounded-3xl p-6 sm:p-10 shadow-sm space-y-6 print:border-0 print:p-0 print:shadow-none">
          {/* Executive Company Letterhead Header for Print/View */}
          <div className="border-b-2 border-slate-900 pb-5 flex items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2.5">
                {company?.logoUrl ? (
                  <img src={company.logoUrl} alt={company.name} className="h-9 max-w-[150px] object-contain" />
                ) : (
                  <div className="w-8 h-8 rounded-xl bg-slate-900 text-white font-extrabold flex items-center justify-center text-xs">
                    {(company?.name || "E")[0]}
                  </div>
                )}
                <h2 className="text-xl font-black text-slate-900 uppercase tracking-tight">
                  {company?.name || "Enterprise Corporation"}
                </h2>
              </div>
              <p className="text-xs text-slate-500 font-semibold">Statutory Accounting &amp; Financial Reporting Division</p>
            </div>

            <div className="text-right space-y-0.5 text-xs text-slate-600 font-medium">
              <p className="font-bold text-slate-900">Fiscal Period: 2026 Year-to-Date</p>
              <p>Generated: {new Date().toLocaleDateString()} {new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</p>
              <p className="text-[10px] text-slate-400 uppercase tracking-wider font-mono">Ref: STAT-FIN-2026-991</p>
            </div>
          </div>

          {loading ? (
            <div className="p-12 text-center text-xs text-slate-400 space-y-2">
              <Loader2 className="w-6 h-6 animate-spin mx-auto text-blue-600" />
              <p className="font-semibold">Generating financial statement...</p>
            </div>
          ) : reportType === "p_and_l" ? (
            <div className="space-y-6">
              <div className="border-b border-slate-200 pb-3 flex justify-between items-center">
                <div>
                  <h3 className="text-base font-extrabold text-slate-900 uppercase tracking-wider">Statement of Profit &amp; Loss</h3>
                  <p className="text-xs text-slate-500">Comprehensive Operating Income &amp; Expense Summary</p>
                </div>
                <span className="px-3.5 py-1.5 bg-emerald-50 text-emerald-800 text-xs font-extrabold rounded-full border border-emerald-200">
                  Net Margin: {data?.profit_margin_percentage || 0}%
                </span>
              </div>

              <div className="space-y-4 text-xs font-mono">
                {/* Revenue */}
                <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-2">
                  <span className="font-sans font-extrabold uppercase text-slate-700 tracking-wider">1. Operating Revenue &amp; Sales</span>
                  <div className="flex justify-between items-center text-sm font-bold text-slate-900">
                    <span className="font-sans">Client Sales Revenue &amp; Deal Receipts</span>
                    <span className="text-emerald-700 font-extrabold">LKR {revenueAmount.toLocaleString()}</span>
                  </div>
                </div>

                {/* Expenses */}
                <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
                  <span className="font-sans font-extrabold uppercase text-slate-700 tracking-wider">2. Direct Operating Expenses &amp; Outflows</span>
                  <div className="space-y-2 text-xs">
                    <div className="flex justify-between"><span className="font-sans text-slate-600">Gross Payroll Salaries &amp; Wages</span> <span className="font-bold text-slate-900">LKR {(data?.payroll_expense || 0).toLocaleString()}</span></div>
                    <div className="flex justify-between"><span className="font-sans text-slate-600">Employer EPF (12%) &amp; ETF (3%) Contributions</span> <span className="font-bold text-slate-900">LKR {(data?.epf_etf_expense || 0).toLocaleString()}</span></div>
                    <div className="flex justify-between"><span className="font-sans text-slate-600">Verified Vendor &amp; Corporate Expenses</span> <span className="font-bold text-slate-900">LKR {(data?.other_expenses || 0).toLocaleString()}</span></div>
                  </div>
                  <div className="pt-2.5 border-t border-slate-200 flex justify-between font-bold text-slate-900 text-sm">
                    <span className="font-sans">Total Operating Costs</span>
                    <span className="text-rose-700 font-extrabold">LKR {(data?.total_expenses || 0).toLocaleString()}</span>
                  </div>
                </div>

                {/* Net Profit Summary */}
                <div className="p-5 rounded-2xl bg-slate-900 text-white flex justify-between items-center shadow-lg print:bg-slate-100 print:text-slate-900 print:border print:border-slate-300">
                  <div>
                    <span className="font-sans font-extrabold text-xs uppercase text-slate-400 print:text-slate-600">3. Net Operating Profit / (Loss)</span>
                    <p className="text-2xl font-black text-cyan-300 print:text-slate-900">LKR {(data?.net_profit || 0).toLocaleString()}</p>
                  </div>
                  <span className="px-4 py-2 bg-blue-600 text-white font-extrabold text-xs rounded-xl shadow-md print:bg-slate-900">
                    {data?.profit_margin_percentage || 0}% Profit Margin
                  </span>
                </div>
              </div>
            </div>
          ) : reportType === "trial_balance" ? (
            <div className="space-y-4">
              <h3 className="text-base font-extrabold text-slate-900 uppercase tracking-wider border-b border-slate-200 pb-3">Double-Entry Trial Balance Statement</h3>
              <div className="overflow-x-auto border border-slate-200 rounded-2xl">
                <table className="w-full text-left text-xs font-mono">
                  <thead>
                    <tr className="bg-slate-100 text-slate-800 uppercase text-[10px] font-extrabold border-b border-slate-200">
                      <th className="py-3.5 px-4 font-sans">Account Code &amp; Title</th>
                      <th className="py-3.5 px-4 font-sans">Type</th>
                      <th className="py-3.5 px-4 text-right font-sans">Debit (LKR)</th>
                      <th className="py-3.5 px-4 text-right font-sans">Credit (LKR)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 font-medium">
                    {(data?.rows || data?.trial_balance || []).map((tb: any, idx: number) => (
                      <tr key={idx} className="hover:bg-slate-50/80">
                        <td className="py-3.5 px-4 font-bold text-slate-900">{tb.code} - {tb.name}</td>
                        <td className="py-3.5 px-4 font-sans"><span className="px-2 py-0.5 rounded bg-slate-100 font-bold text-[10px] text-slate-700">{tb.type}</span></td>
                        <td className="py-3.5 px-4 text-right text-emerald-700 font-bold">{tb.debit > 0 ? `LKR ${tb.debit.toLocaleString()}` : "—"}</td>
                        <td className="py-3.5 px-4 text-right text-indigo-700 font-bold">{tb.credit > 0 ? `LKR ${tb.credit.toLocaleString()}` : "—"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              <h3 className="text-base font-extrabold text-slate-900 uppercase tracking-wider border-b border-slate-200 pb-3">Company Balance Sheet</h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs font-mono">
                <div className="p-5 rounded-2xl bg-emerald-50/80 border border-emerald-200 space-y-2">
                  <span className="font-sans font-extrabold uppercase text-emerald-800">Total Assets</span>
                  <p className="text-2xl font-black text-emerald-950">LKR {(data?.assets?.totalAssets ?? (typeof data?.assets === "number" ? data?.assets : 0)).toLocaleString()}</p>
                </div>
                <div className="p-5 rounded-2xl bg-blue-50/80 border border-blue-200 space-y-2">
                  <span className="font-sans font-extrabold uppercase text-blue-800">Total Liabilities &amp; Equity</span>
                  <p className="text-2xl font-black text-blue-950">LKR {(data?.equity?.totalEquity ?? (typeof data?.liabilities_and_equity === "number" ? data?.liabilities_and_equity : 0)).toLocaleString()}</p>
                </div>
              </div>
            </div>
          )}

          {/* DUAL AUTHORIZED SIGNATURE APPROVAL BLOCK FOR PRINT / AUDIT */}
          <div className="pt-8 border-t border-slate-300 grid grid-cols-2 gap-8 text-left text-xs">
            <div className="space-y-2">
              <p className="text-[10px] font-extrabold text-slate-400 uppercase tracking-wider">Prepared By</p>
              <div className="h-10 font-serif italic text-slate-800 text-sm font-bold border-b border-slate-300 flex items-end pb-1">
                Chief Accountant
              </div>
              <p className="font-extrabold text-slate-900 text-[11px]">{profile?.name || "Accounting Officer"}</p>
              <p className="text-[10px] text-slate-500 font-medium">Head of Finance &amp; Accounts Division</p>
            </div>

            <div className="space-y-2">
              <p className="text-[10px] font-extrabold text-slate-400 uppercase tracking-wider">Approved &amp; Certified By</p>
              <div className="h-10 font-serif italic text-slate-800 text-sm font-bold border-b border-slate-300 flex items-end pb-1">
                Sarah Jenkins
              </div>
              <p className="font-extrabold text-slate-900 text-[11px]">Sarah Jenkins</p>
              <p className="text-[10px] text-slate-500 font-medium">Director of Finance &amp; Statutory Audit</p>
            </div>
          </div>
        </div>
      </div>
    </AppShell>
  );
}
