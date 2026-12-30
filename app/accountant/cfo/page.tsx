"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  BarChart3, TrendingUp, Wallet, Users, DollarSign, ArrowUpRight,
  ShieldCheck, Download, RefreshCw, Loader2, Landmark, Building2
} from "lucide-react";
import AppShell from "@/components/AppShell";

export default function CfoExecutiveConsolePage() {
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<any>(null);

  async function loadCfoData() {
    setLoading(true);
    try {
      const res = await fetch("/api/accountant/cfo-dashboard");
      if (res.ok) {
        const json = await res.json();
        setData(json);
      }
    } catch (err) {
      console.error("Failed to load CFO data:", err);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadCfoData();
  }, []);

  return (
    <AppShell>
      <div className="max-w-7xl mx-auto space-y-6 pb-12">
        {/* Header Banner */}
        <div className="bg-gradient-to-r from-blue-900 via-indigo-900 to-slate-900 text-white rounded-3xl p-6 border border-white/20 shadow-xl flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div>
            <span className="text-[10px] uppercase tracking-widest font-mono font-bold bg-blue-500/20 text-blue-300 px-3 py-1 rounded-full border border-blue-400/30">
              Executive Financial Control Suite
            </span>
            <h1 className="text-2xl font-bold mt-2 flex items-center gap-2">
              <BarChart3 className="w-6 h-6 text-blue-400" />
              CFO Executive Console
            </h1>
            <p className="text-sm text-slate-300 mt-1">
              Real-time drillable analytics across Profitability, Workforce Cost Ratios, Cashflow Forecasts, and Department Profitability.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={loadCfoData}
              disabled={loading}
              className="btn-press flex items-center gap-2 bg-white/10 hover:bg-white/20 text-white text-xs font-bold px-4 py-2.5 rounded-2xl border border-white/20 transition-all cursor-pointer"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
              Refresh Analytics
            </button>
          </div>
        </div>

        {/* 4 Main Financial KPI Cards */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <div className="bg-white border border-slate-200 rounded-3xl p-5 shadow-xs">
            <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Gross Revenue</p>
            <h3 className="text-2xl font-extrabold text-slate-900 mt-1">
              LKR {(((data?.profitability?.totalRevenue ?? 0)) / 1000000).toFixed(2)}M
            </h3>
            <span className="inline-block mt-2 text-[10px] font-bold text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded-md">
              Live Ledger Analytics
            </span>
          </div>

          <div className="bg-white border border-slate-200 rounded-3xl p-5 shadow-xs">
            <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Net Profit Margin</p>
            <h3 className="text-2xl font-extrabold text-indigo-600 mt-1">
              {data?.profitability?.netMarginPercentage ?? 0}%
            </h3>
            <span className="inline-block mt-2 text-[10px] font-bold text-indigo-600 bg-indigo-50 px-2 py-0.5 rounded-md">
              LKR {(((data?.profitability?.netProfit ?? 0)) / 1000000).toFixed(2)}M Net Profit
            </span>
          </div>

          <div className="bg-white border border-slate-200 rounded-3xl p-5 shadow-xs">
            <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Workforce Payroll Ratio</p>
            <h3 className="text-2xl font-extrabold text-blue-600 mt-1">
              {data?.profitability?.payrollRatioPercentage ?? 0}%
            </h3>
            <span className="inline-block mt-2 text-[10px] font-bold text-blue-600 bg-blue-50 px-2 py-0.5 rounded-md">
              LKR {(((data?.workforceCost?.totalEmployerWorkforceCost ?? 0)) / 1000000).toFixed(2)}M Total Cost
            </span>
          </div>

          <div className="bg-white border border-slate-200 rounded-3xl p-5 shadow-xs">
            <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Avg Cost Per Employee</p>
            <h3 className="text-2xl font-extrabold text-emerald-600 mt-1">
              LKR {Number(data?.workforceCost?.costPerEmployee ?? 0).toLocaleString()}
            </h3>
            <span className="inline-block mt-2 text-[10px] font-bold text-slate-600 bg-slate-100 px-2 py-0.5 rounded-md">
              {data?.workforceCost?.headcount ?? 0} Active Headcount
            </span>
          </div>
        </div>

        {/* 2 Detailed Breakdown Grids */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* Departmental Workforce Cost Breakdown */}
          <div className="bg-white border border-slate-200 rounded-3xl p-6 shadow-sm space-y-4">
            <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <Building2 className="w-5 h-5 text-indigo-600" />
              Departmental Workforce Cost Distribution
            </h2>

            <div className="space-y-3">
              {(data?.workforceCost?.departmentalBreakdown || []).length === 0 ? (
                <div className="py-6 text-center text-xs text-slate-400 font-medium border border-dashed border-slate-200 rounded-2xl">
                  No active employees added yet.
                </div>
              ) : (
                (data?.workforceCost?.departmentalBreakdown || []).map((dept: any, idx: number) => (
                  <div key={idx} className="p-4 bg-slate-50 border border-slate-200 rounded-2xl flex items-center justify-between">
                    <div>
                      <p className="text-xs font-bold text-slate-900">{dept.department}</p>
                      <p className="text-[10px] text-slate-500">Gross Salaries + EPF 12% + ETF 3%</p>
                    </div>
                    <span className="text-xs font-extrabold text-slate-900 bg-white border border-slate-200 px-3 py-1 rounded-xl shadow-xs">
                      LKR {Number(dept.totalCost).toLocaleString()}
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Cashflow & Liquidity Forecast */}
          <div className="bg-white border border-slate-200 rounded-3xl p-6 shadow-sm space-y-4">
            <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <Landmark className="w-5 h-5 text-emerald-600" />
              Liquidity & Cashflow Forecast
            </h2>

            <div className="space-y-3">
              <div className="p-4 bg-emerald-50/50 border border-emerald-100 rounded-2xl flex items-center justify-between">
                <div>
                  <p className="text-xs font-bold text-slate-900">Operating Bank Balance (Account 1010)</p>
                  <p className="text-[10px] text-emerald-700 font-medium">Reconciled Commercial Bank Account</p>
                </div>
                <span className="text-sm font-extrabold text-emerald-700">
                  LKR {Number(data?.cashflow?.bankBalance ?? 0).toLocaleString()}
                </span>
              </div>

              <div className="p-4 bg-blue-50/50 border border-blue-100 rounded-2xl flex items-center justify-between">
                <div>
                  <p className="text-xs font-bold text-slate-900">Accounts Receivable (Account 1200)</p>
                  <p className="text-[10px] text-blue-700 font-medium">Owed by Enterprise Customers</p>
                </div>
                <span className="text-sm font-extrabold text-blue-700">
                  LKR {Number(data?.cashflow?.receivablesOwed ?? 0).toLocaleString()}
                </span>
              </div>

              <div className="p-4 bg-slate-50 border border-slate-200 rounded-2xl flex items-center justify-between">
                <div>
                  <p className="text-xs font-bold text-slate-900">Petty Cash Vault Balance (Account 1020)</p>
                  <p className="text-[10px] text-slate-500">Physical Float Cash</p>
                </div>
                <span className="text-sm font-extrabold text-slate-800">
                  LKR {Number(data?.cashflow?.cashBalance ?? 0).toLocaleString()}
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </AppShell>
  );
}
