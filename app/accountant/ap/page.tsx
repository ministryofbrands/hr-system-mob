"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  CreditCard, ShieldAlert, AlertTriangle, Clock, CheckCircle2, RefreshCw, Loader2,
  Building2, ScrollText, FileText, ClipboardList, Wallet, ArrowRight, Eye, Table,
  Sparkles, Lock, TrendingDown, DollarSign, AlertCircle, ShieldCheck
} from "lucide-react";
import AppShell from "@/components/AppShell";
import CsvViewerModal from "@/components/CsvViewerModal";
import AiApAssistantDrawer from "@/components/ap/AiApAssistantDrawer";

export default function AccountsPayableDashboardPage() {
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<any>(null);
  const [csvModalOpen, setCsvModalOpen] = useState(false);
  const [sampleCsvData, setSampleCsvData] = useState("");
  const [aiDrawerOpen, setAiDrawerOpen] = useState(false);

  async function loadApDashboardData() {
    setLoading(true);
    try {
      const res = await fetch("/api/accountant/ap/dashboard");
      if (res.ok) {
        const json = await res.json();
        setData(json);
      }
    } catch (err) {
      console.error("Failed to load AP Dashboard data:", err);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadApDashboardData();
  }, []);

  function handleOpenCsvViewer() {
    const csvContent = `Invoice Number,Vendor Name,Invoice Date,Due Date,Total Amount (LKR),Status,Matching Status
INV-DLG-9402,Dialog Axiata PLC,2026-07-15,2026-08-15,1350000.00,Overdue,MATCH_PASSED
INV-MAS-9405,MAS Holdings Corporate,2026-07-28,2026-08-28,800000.00,Approved,MATCH_PASSED
INV-SUP-1022,Abans Electricals PLC,2026-08-05,2026-08-20,300000.00,Mismatch,MATCH_FAILED
INV-ABN-4410,Singer Sri Lanka PLC,2026-08-01,2026-08-31,450000.00,Partially Paid,MATCH_PASSED`;
    setSampleCsvData(csvContent);
    setCsvModalOpen(true);
  }

  const s = data?.summary || {};
  const aging = data?.apAging || {};
  const cashForecast = data?.cashForecast || {};

  return (
    <AppShell>
      <div className="max-w-7xl mx-auto space-y-6 pb-12">
        {/* Header Banner */}
        <div className="bg-gradient-to-r from-blue-900 via-indigo-900 to-slate-900 text-white rounded-3xl p-6 border border-white/20 shadow-xl flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <span className="text-[10px] uppercase tracking-widest font-mono font-bold bg-blue-500/20 text-blue-300 px-3 py-1 rounded-full border border-blue-400/30">
                Enterprise AP Control Center
              </span>
              <span className="text-[10px] font-bold bg-emerald-500/20 text-emerald-300 px-3 py-1 rounded-full border border-emerald-400/30 flex items-center gap-1">
                <Lock className="w-3 h-3" /> Fiscal Period: OPEN (August 2026)
              </span>
            </div>
            <h1 className="text-2xl font-bold mt-2 flex items-center gap-2">
              <CreditCard className="w-6 h-6 text-blue-400" />
              Accounts Payable Dashboard
            </h1>
            <p className="text-sm text-slate-300 mt-1">
              Vendor Management, Purchase Orders, 3-Way Matching, Duplicate Detection, Payment Proposals & Cash Forecasting.
            </p>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <button
              onClick={() => setAiDrawerOpen(true)}
              className="btn-press flex items-center gap-2 bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold px-4 py-2.5 rounded-2xl shadow-lg border border-blue-400/30 transition-all cursor-pointer"
            >
              <Sparkles className="w-4 h-4 text-blue-200" />
              AI AP Assistant
            </button>
            <button
              onClick={handleOpenCsvViewer}
              className="btn-press flex items-center gap-2 bg-white/10 hover:bg-white/20 text-white text-xs font-bold px-4 py-2.5 rounded-2xl border border-white/20 transition-all cursor-pointer"
            >
              <Table className="w-4 h-4 text-emerald-300" />
              Inspect CSV
            </button>
            <button
              onClick={loadApDashboardData}
              disabled={loading}
              className="btn-press bg-white/10 hover:bg-white/20 text-white p-2.5 rounded-2xl border border-white/20 transition-all cursor-pointer"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
            </button>
          </div>
        </div>

        {/* 12 Clickable KPI Cards */}
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3">
          {/* 1. Total Payables */}
          <Link href="/accountant/ap/invoices" className="bg-white border border-slate-200 hover:border-blue-500 rounded-3xl p-4 shadow-xs transition-all cursor-pointer group">
            <p className="text-[10px] font-semibold text-slate-500 uppercase tracking-wider">Total Payables</p>
            <h3 className="text-lg font-extrabold text-slate-900 mt-1">
              LKR {(((s?.totalPayables ?? 0)) / 1000000).toFixed(2)}M
            </h3>
            <span className="text-[10px] text-emerald-600 font-bold flex items-center gap-0.5 mt-1">
              <TrendingDown className="w-3 h-3" /> Live Subledger
            </span>
          </Link>

          {/* 2. Due Today */}
          <Link href="/accountant/ap/invoices?filter=DUE_TODAY" className="bg-white border border-amber-200 hover:border-amber-500 rounded-3xl p-4 shadow-xs transition-all cursor-pointer">
            <p className="text-[10px] font-semibold text-slate-500 uppercase tracking-wider">Due Today</p>
            <h3 className="text-lg font-extrabold text-amber-600 mt-1">{s?.dueToday ?? 0}</h3>
            <span className="text-[10px] text-amber-600 font-bold flex items-center gap-1 mt-1">
              Requires Settlement <ArrowRight className="w-3 h-3" />
            </span>
          </Link>

          {/* 3. Due This Week */}
          <Link href="/accountant/ap/invoices?filter=DUE_THIS_WEEK" className="bg-white border border-slate-200 hover:border-blue-500 rounded-3xl p-4 shadow-xs transition-all cursor-pointer">
            <p className="text-[10px] font-semibold text-slate-500 uppercase tracking-wider">Due This Week</p>
            <h3 className="text-lg font-extrabold text-slate-900 mt-1">{s?.dueThisWeek ?? 0}</h3>
            <span className="text-[10px] text-blue-600 font-bold flex items-center gap-1 mt-1">
              View Schedule <ArrowRight className="w-3 h-3" />
            </span>
          </Link>

          {/* 4. Due This Month */}
          <Link href="/accountant/ap/invoices?filter=DUE_THIS_MONTH" className="bg-white border border-slate-200 hover:border-blue-500 rounded-3xl p-4 shadow-xs transition-all cursor-pointer">
            <p className="text-[10px] font-semibold text-slate-500 uppercase tracking-wider">Due This Month</p>
            <h3 className="text-lg font-extrabold text-slate-900 mt-1">{s?.dueThisMonth ?? 0}</h3>
            <span className="text-[10px] text-blue-600 font-bold flex items-center gap-1 mt-1">
              Monthly Forecast <ArrowRight className="w-3 h-3" />
            </span>
          </Link>

          {/* 5. Overdue */}
          <Link href="/accountant/ap/aging" className="bg-white border border-red-200 hover:border-red-500 rounded-3xl p-4 shadow-xs transition-all cursor-pointer">
            <p className="text-[10px] font-semibold text-slate-500 uppercase tracking-wider">Overdue</p>
            <h3 className="text-lg font-extrabold text-red-600 mt-1">
              LKR {(((s?.overduePayables ?? 0)) / 1000000).toFixed(2)}M
            </h3>
            <span className="text-[10px] text-red-600 font-bold flex items-center gap-1 mt-1">
              AP Aging Breakdown <ArrowRight className="w-3 h-3" />
            </span>
          </Link>

          {/* 6. Vendor Count */}
          <Link href="/accountant/ap/vendors" className="bg-white border border-slate-200 hover:border-blue-500 rounded-3xl p-4 shadow-xs transition-all cursor-pointer">
            <p className="text-[10px] font-semibold text-slate-500 uppercase tracking-wider">Vendor Count</p>
            <h3 className="text-lg font-extrabold text-slate-900 mt-1">{s?.vendorCount ?? 0}</h3>
            <span className="text-[10px] text-blue-600 font-bold flex items-center gap-1 mt-1">
              Master Directory <ArrowRight className="w-3 h-3" />
            </span>
          </Link>

          {/* 7. Pending Approval */}
          <Link href="/accountant/ap/invoices?status=Submitted" className="bg-white border border-purple-200 hover:border-purple-500 rounded-3xl p-4 shadow-xs transition-all cursor-pointer">
            <p className="text-[10px] font-semibold text-slate-500 uppercase tracking-wider">Pending Approval</p>
            <h3 className="text-lg font-extrabold text-purple-600 mt-1">{s?.pendingApprovalCount ?? 0}</h3>
            <span className="text-[10px] text-purple-600 font-bold flex items-center gap-1 mt-1">
              Sign-off Workbench <ArrowRight className="w-3 h-3" />
            </span>
          </Link>

          {/* 8. Pending Payment */}
          <Link href="/accountant/ap/payments" className="bg-white border border-slate-200 hover:border-blue-500 rounded-3xl p-4 shadow-xs transition-all cursor-pointer">
            <p className="text-[10px] font-semibold text-slate-500 uppercase tracking-wider">Pending Payment</p>
            <h3 className="text-lg font-extrabold text-emerald-600 mt-1">{s?.pendingPaymentCount ?? 0}</h3>
            <span className="text-[10px] text-emerald-600 font-bold flex items-center gap-1 mt-1">
              Payment Proposal <ArrowRight className="w-3 h-3" />
            </span>
          </Link>

          {/* 9. Payment Scheduled */}
          <Link href="/accountant/ap/payments" className="bg-white border border-slate-200 hover:border-blue-500 rounded-3xl p-4 shadow-xs transition-all cursor-pointer">
            <p className="text-[10px] font-semibold text-slate-500 uppercase tracking-wider">Payment Scheduled</p>
            <h3 className="text-lg font-extrabold text-slate-900 mt-1">{s?.paymentScheduledCount ?? 0}</h3>
            <span className="text-[10px] text-blue-600 font-bold flex items-center gap-1 mt-1">
              Bank Batches <ArrowRight className="w-3 h-3" />
            </span>
          </Link>

          {/* 10. Unmatched Invoices */}
          <Link href="/accountant/ap/exceptions" className="bg-white border border-amber-200 hover:border-amber-500 rounded-3xl p-4 shadow-xs transition-all cursor-pointer">
            <p className="text-[10px] font-semibold text-slate-500 uppercase tracking-wider">Unmatched Invoices</p>
            <h3 className="text-lg font-extrabold text-amber-600 mt-1">{s?.unmatchedCount ?? 0}</h3>
            <span className="text-[10px] text-amber-600 font-bold flex items-center gap-1 mt-1">
              3-Way Match Review <ArrowRight className="w-3 h-3" />
            </span>
          </Link>

          {/* 11. Duplicate Alerts */}
          <Link href="/accountant/ap/exceptions" className="bg-white border border-purple-200 hover:border-purple-500 rounded-3xl p-4 shadow-xs transition-all cursor-pointer">
            <p className="text-[10px] font-semibold text-slate-500 uppercase tracking-wider">Duplicate Alerts</p>
            <h3 className="text-lg font-extrabold text-purple-600 mt-1">{s?.duplicateCount ?? 0}</h3>
            <span className="text-[10px] text-purple-600 font-bold flex items-center gap-1 mt-1">
              Verify Duplicates <ArrowRight className="w-3 h-3" />
            </span>
          </Link>

          {/* 12. Cash Requirement */}
          <Link href="/accountant/ap/payments" className="bg-white border border-blue-200 hover:border-blue-500 rounded-3xl p-4 shadow-xs transition-all cursor-pointer">
            <p className="text-[10px] font-semibold text-slate-500 uppercase tracking-wider">Cash Requirement</p>
            <h3 className="text-lg font-extrabold text-blue-600 mt-1">
              LKR {(((s?.cashRequirement ?? 0)) / 1000000).toFixed(2)}M
            </h3>
            <span className="text-[10px] text-blue-600 font-bold flex items-center gap-1 mt-1">
              Outflow Forecast <ArrowRight className="w-3 h-3" />
            </span>
          </Link>
        </div>

        {/* AP Aging & Cash Forecasting Center */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* AP Aging Summary Card */}
          <div className="bg-white border border-slate-200 rounded-3xl p-6 shadow-sm flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between">
                <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                  <ClipboardList className="w-5 h-5 text-blue-600" />
                  AP Aging Summary
                </h2>
                <Link href="/accountant/ap/aging" className="text-xs font-bold text-blue-600 hover:underline">
                  Full Aging Report $\rightarrow$
                </Link>
              </div>
              <p className="text-xs text-slate-500 mt-1">Distribution of unpaid payables across standard maturity windows.</p>

              <div className="mt-4 space-y-3">
                <div>
                  <div className="flex justify-between text-xs font-medium mb-1">
                    <span className="text-slate-700">Current (Not Overdue)</span>
                    <span className="font-bold text-slate-900">LKR {Number(aging?.current ?? 0).toLocaleString()}</span>
                  </div>
                  <div className="w-full bg-slate-100 rounded-full h-2">
                    <div className="bg-emerald-500 h-2 rounded-full" style={{ width: `${Math.min(100, Math.round(((aging?.current ?? 0) / (s?.totalPayables || 1)) * 100))}%` }}></div>
                  </div>
                </div>

                <div>
                  <div className="flex justify-between text-xs font-medium mb-1">
                    <span className="text-slate-700">1 – 30 Days Overdue</span>
                    <span className="font-bold text-amber-600">LKR {Number(aging?.days1_30 ?? 0).toLocaleString()}</span>
                  </div>
                  <div className="w-full bg-slate-100 rounded-full h-2">
                    <div className="bg-amber-500 h-2 rounded-full" style={{ width: `${Math.min(100, Math.round(((aging?.days1_30 ?? 0) / (s?.totalPayables || 1)) * 100))}%` }}></div>
                  </div>
                </div>

                <div>
                  <div className="flex justify-between text-xs font-medium mb-1">
                    <span className="text-slate-700">31 – 60 Days Overdue</span>
                    <span className="font-bold text-red-600">LKR {Number(aging?.days31_60 ?? 0).toLocaleString()}</span>
                  </div>
                  <div className="w-full bg-slate-100 rounded-full h-2">
                    <div className="bg-red-500 h-2 rounded-full" style={{ width: `${Math.min(100, Math.round(((aging?.days31_60 ?? 0) / (s?.totalPayables || 1)) * 100))}%` }}></div>
                  </div>
                </div>
              </div>
            </div>

            <div className="mt-6 pt-4 border-t border-slate-100 flex items-center justify-between text-xs font-bold text-slate-700">
              <span>Total Subledger Payables</span>
              <span className="text-base font-extrabold text-slate-900">
                LKR {Number((aging?.current ?? 0) + (aging?.days1_30 ?? 0) + (aging?.days31_60 ?? 0)).toLocaleString()}
              </span>
            </div>
          </div>

          {/* Cash Flow Forecast & Impact Widget */}
          <div className="bg-white border border-slate-200 rounded-3xl p-6 shadow-sm flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between">
                <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                  <DollarSign className="w-5 h-5 text-emerald-600" />
                  Cash Flow Impact & Liquidity Forecast
                </h2>
                <span className="text-[10px] font-bold uppercase tracking-wider bg-emerald-100 text-emerald-800 px-2.5 py-0.5 rounded-full">
                  Status: {cashForecast?.healthStatus || "HEALTHY"}
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-1">Calculates projected cash position after committing approved AP settlements.</p>

              <div className="mt-4 space-y-2.5 text-xs">
                <div className="flex justify-between p-2.5 bg-slate-50 rounded-xl">
                  <span className="text-slate-600 font-medium">Current Cash Balance</span>
                  <span className="font-bold text-slate-900">LKR {Number(cashForecast?.currentCashBalance ?? 0).toLocaleString()}</span>
                </div>
                <div className="flex justify-between p-2.5 bg-emerald-50 text-emerald-900 rounded-xl">
                  <span className="font-medium">+ Expected AR Receipts</span>
                  <span className="font-bold">+ LKR {Number(cashForecast?.expectedReceivables ?? 0).toLocaleString()}</span>
                </div>
                <div className="flex justify-between p-2.5 bg-red-50 text-red-900 rounded-xl">
                  <span className="font-medium">- Approved AP Payment Commitments</span>
                  <span className="font-bold">- LKR {Number(cashForecast?.approvedPayables ?? 0).toLocaleString()}</span>
                </div>
                <div className="flex justify-between p-2.5 bg-slate-50 rounded-xl">
                  <span className="text-slate-600 font-medium">- Upcoming Payroll & Statutory Obligations</span>
                  <span className="font-bold text-slate-900">- LKR {Number((cashForecast?.upcomingPayroll ?? 0) + (cashForecast?.statutoryTaxes ?? 0)).toLocaleString()}</span>
                </div>
              </div>
            </div>

            <div className="mt-6 pt-4 border-t border-slate-100 flex items-center justify-between">
              <span className="text-xs font-bold text-slate-700">Projected Net Cash Position</span>
              <span className="text-lg font-extrabold text-emerald-600">
                LKR {Number(cashForecast?.projectedCash ?? 0).toLocaleString()}
              </span>
            </div>
          </div>
        </div>

        {/* AP Workflow Quick Navigation Studio */}
        <div className="bg-white border border-slate-200 rounded-3xl p-6 shadow-sm space-y-4">
          <h2 className="text-base font-bold text-slate-900">Accounts Payable Enterprise Workflow Navigation</h2>
          <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-3">
            <Link href="/accountant/ap/vendors" className="p-4 bg-slate-50 border border-slate-200 hover:border-blue-500 rounded-2xl flex flex-col justify-between transition-all">
              <Building2 className="w-5 h-5 text-blue-600 mb-2" />
              <div>
                <h4 className="font-bold text-slate-900 text-xs">1. Vendor Master</h4>
                <p className="text-[10px] text-slate-500 mt-0.5">Onboarding & Banking</p>
              </div>
            </Link>

            <Link href="/accountant/ap/purchase-requests" className="p-4 bg-slate-50 border border-slate-200 hover:border-blue-500 rounded-2xl flex flex-col justify-between transition-all">
              <ClipboardList className="w-5 h-5 text-purple-600 mb-2" />
              <div>
                <h4 className="font-bold text-slate-900 text-xs">2. Purchase Requests</h4>
                <p className="text-[10px] text-slate-500 mt-0.5">Requisitions</p>
              </div>
            </Link>

            <Link href="/accountant/ap/purchase-orders" className="p-4 bg-slate-50 border border-slate-200 hover:border-blue-500 rounded-2xl flex flex-col justify-between transition-all">
              <ScrollText className="w-5 h-5 text-indigo-600 mb-2" />
              <div>
                <h4 className="font-bold text-slate-900 text-xs">3. Purchase Orders</h4>
                <p className="text-[10px] text-slate-500 mt-0.5">Orders & Amendments</p>
              </div>
            </Link>

            <Link href="/accountant/ap/goods-receipts" className="p-4 bg-slate-50 border border-slate-200 hover:border-blue-500 rounded-2xl flex flex-col justify-between transition-all">
              <CheckCircle2 className="w-5 h-5 text-emerald-600 mb-2" />
              <div>
                <h4 className="font-bold text-slate-900 text-xs">4. Goods Receipts</h4>
                <p className="text-[10px] text-slate-500 mt-0.5">GRN & Service Check</p>
              </div>
            </Link>

            <Link href="/accountant/ap/invoices" className="p-4 bg-slate-50 border border-slate-200 hover:border-blue-500 rounded-2xl flex flex-col justify-between transition-all">
              <FileText className="w-5 h-5 text-amber-600 mb-2" />
              <div>
                <h4 className="font-bold text-slate-900 text-xs">5. Vendor Invoices</h4>
                <p className="text-[10px] text-slate-500 mt-0.5">AI OCR & 3-Way Match</p>
              </div>
            </Link>

            <Link href="/accountant/ap/payments" className="p-4 bg-slate-50 border border-slate-200 hover:border-blue-500 rounded-2xl flex flex-col justify-between transition-all">
              <Wallet className="w-5 h-5 text-emerald-600 mb-2" />
              <div>
                <h4 className="font-bold text-slate-900 text-xs">6. Payment Proposals</h4>
                <p className="text-[10px] text-slate-500 mt-0.5">Batches & Bank Export</p>
              </div>
            </Link>
          </div>
        </div>
      </div>

      <CsvViewerModal
        isOpen={csvModalOpen}
        onClose={() => setCsvModalOpen(false)}
        title="Accounts Payable Master Data CSV Inspection"
        csvData={sampleCsvData}
        filename="ap_master_invoices.csv"
      />

      <AiApAssistantDrawer
        isOpen={aiDrawerOpen}
        onClose={() => setAiDrawerOpen(false)}
      />
    </AppShell>
  );
}
