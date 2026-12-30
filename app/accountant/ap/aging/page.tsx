"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ClipboardList, Download, Printer, Filter, Table } from "lucide-react";
import AppShell from "@/components/AppShell";
import CsvViewerModal from "@/components/CsvViewerModal";

export default function ApAgingPage() {
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<any>(null);
  const [csvModalOpen, setCsvModalOpen] = useState(false);
  const [csvContent, setCsvContent] = useState("");

  async function fetchAgingData() {
    setLoading(true);
    try {
      const res = await fetch("/api/accountant/ap/aging");
      if (res.ok) {
        const json = await res.json();
        setData(json);
      }
    } catch (err) {
      console.error("Fetch aging error:", err);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    fetchAgingData();
  }, []);

  function handleExportCsv() {
    if (!data?.invoices) return;
    const headers = ["Invoice Number", "Vendor Name", "Invoice Date", "Due Date", "Total Amount (LKR)", "Paid Amount", "Outstanding Balance", "Days Overdue", "Aging Bucket"];
    const rows = data.invoices.map((inv: any) => [
      inv.invoice_number,
      `"${(inv.vendor?.display_name || inv.vendor?.legal_name || "Vendor").replace(/"/g, '""')}"`,
      inv.invoice_date,
      inv.due_date,
      Number(inv.total_amount).toFixed(2),
      Number(inv.paid_amount || 0).toFixed(2),
      Number(inv.outstanding_balance).toFixed(2),
      inv.days_overdue,
      inv.aging_bucket,
    ]);

    const csvText = [headers.join(","), ...rows.map((r: any) => r.join(","))].join("\n");
    setCsvContent(csvText);
    setCsvModalOpen(true);
  }

  const b = data?.agingBuckets || {};
  const invoices = data?.invoices || [];

  return (
    <AppShell>
      <div className="max-w-7xl mx-auto space-y-6 pb-12">
        {/* Header */}
        <div className="bg-gradient-to-r from-blue-900 via-indigo-900 to-slate-900 text-white rounded-3xl p-6 border border-white/20 shadow-xl flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div>
            <span className="text-[10px] uppercase tracking-widest font-mono font-bold bg-blue-500/20 text-blue-300 px-3 py-1 rounded-full border border-blue-400/30">
              Subledger Aging Analysis
            </span>
            <h1 className="text-2xl font-bold mt-2 flex items-center gap-2">
              <ClipboardList className="w-6 h-6 text-blue-400" />
              Accounts Payable Aging Analysis
            </h1>
            <p className="text-sm text-slate-300 mt-1">
              Multi-bucket payables maturity breakdown: Current, 1–30, 31–60, 61–90, 91–120, and 120+ Days.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={handleExportCsv}
              className="btn-press flex items-center gap-2 bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold px-4 py-2.5 rounded-2xl shadow-lg border border-emerald-400/30 transition-all cursor-pointer"
            >
              <Table className="w-4 h-4" />
              Export & Inspect CSV
            </button>
            <button
              onClick={() => window.print()}
              className="btn-press flex items-center gap-2 bg-white/10 hover:bg-white/20 text-white text-xs font-bold px-4 py-2.5 rounded-2xl border border-white/20 transition-all cursor-pointer"
            >
              <Printer className="w-4 h-4" />
              Print Report
            </button>
          </div>
        </div>

        {/* 6 Aging Buckets Overview */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          <div className="bg-white border border-slate-200 rounded-3xl p-4 shadow-xs">
            <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Current</p>
            <h3 className="text-lg font-extrabold text-slate-900 mt-1">LKR {Number(b.current || 0).toLocaleString()}</h3>
          </div>
          <div className="bg-white border border-amber-200 rounded-3xl p-4 shadow-xs">
            <p className="text-[10px] font-bold text-amber-600 uppercase tracking-wider">1 – 30 Days</p>
            <h3 className="text-lg font-extrabold text-amber-600 mt-1">LKR {Number(b.days1_30 || 0).toLocaleString()}</h3>
          </div>
          <div className="bg-white border border-amber-300 rounded-3xl p-4 shadow-xs">
            <p className="text-[10px] font-bold text-amber-700 uppercase tracking-wider">31 – 60 Days</p>
            <h3 className="text-lg font-extrabold text-amber-700 mt-1">LKR {Number(b.days31_60 || 0).toLocaleString()}</h3>
          </div>
          <div className="bg-white border border-red-200 rounded-3xl p-4 shadow-xs">
            <p className="text-[10px] font-bold text-red-600 uppercase tracking-wider">61 – 90 Days</p>
            <h3 className="text-lg font-extrabold text-red-600 mt-1">LKR {Number(b.days61_90 || 0).toLocaleString()}</h3>
          </div>
          <div className="bg-white border border-red-300 rounded-3xl p-4 shadow-xs">
            <p className="text-[10px] font-bold text-red-700 uppercase tracking-wider">91 – 120 Days</p>
            <h3 className="text-lg font-extrabold text-red-700 mt-1">LKR {Number(b.days91_120 || 0).toLocaleString()}</h3>
          </div>
          <div className="bg-white border border-red-400 rounded-3xl p-4 shadow-xs">
            <p className="text-[10px] font-bold text-red-800 uppercase tracking-wider">120+ Days</p>
            <h3 className="text-lg font-extrabold text-red-800 mt-1">LKR {Number(b.days120Plus || 0).toLocaleString()}</h3>
          </div>
        </div>

        {/* Detailed Aging Table */}
        <div className="bg-white border border-slate-200 rounded-3xl overflow-hidden shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs text-slate-600">
              <thead className="bg-slate-50 text-slate-500 uppercase tracking-wider font-bold border-b border-slate-200 text-[10px]">
                <tr>
                  <th className="px-6 py-4">Invoice No & Vendor</th>
                  <th className="px-6 py-4">Invoice Date</th>
                  <th className="px-6 py-4">Due Date</th>
                  <th className="px-6 py-4">Original Amount</th>
                  <th className="px-6 py-4">Outstanding</th>
                  <th className="px-6 py-4">Overdue Days</th>
                  <th className="px-6 py-4">Aging Bucket</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-medium">
                {invoices.map((inv: any) => (
                  <tr key={inv.id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="px-6 py-4">
                      <div className="font-bold text-slate-900 text-sm">{inv.invoice_number}</div>
                      <div className="text-[10px] text-slate-400 font-mono mt-0.5">{inv.vendor?.display_name || inv.vendor?.legal_name}</div>
                    </td>
                    <td className="px-6 py-4 font-semibold text-slate-900">{inv.invoice_date}</td>
                    <td className="px-6 py-4 font-semibold text-slate-900">{inv.due_date}</td>
                    <td className="px-6 py-4 font-semibold text-slate-900">LKR {Number(inv.total_amount).toLocaleString()}</td>
                    <td className="px-6 py-4 font-bold text-slate-900">LKR {Number(inv.outstanding_balance).toLocaleString()}</td>
                    <td className="px-6 py-4 font-bold text-slate-700">{inv.days_overdue} Days</td>
                    <td className="px-6 py-4">
                      <span className={`font-bold px-2.5 py-1 rounded-full text-[10px] ${inv.days_overdue > 0 ? "bg-red-100 text-red-800" : "bg-emerald-100 text-emerald-800"}`}>
                        {inv.aging_bucket}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <CsvViewerModal
        isOpen={csvModalOpen}
        onClose={() => setCsvModalOpen(false)}
        title="AP Aging Subledger Inspection"
        csvData={csvContent}
        filename="ap_aging_analysis.csv"
      />
    </AppShell>
  );
}
