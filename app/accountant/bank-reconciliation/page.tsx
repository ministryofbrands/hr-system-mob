"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  Landmark, RefreshCw, Loader2, CheckCircle2, AlertTriangle, Download, Upload, Search
} from "lucide-react";
import AppShell from "@/components/AppShell";

export default function BankReconciliationPage() {
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<any>(null);
  const [matchingId, setMatchingId] = useState<string | null>(null);

  async function loadBankData() {
    setLoading(true);
    try {
      const res = await fetch("/api/accountant/bank-reconciliation");
      if (res.ok) {
        const json = await res.json();
        setData(json);
      }
    } catch (err) {
      console.error("Failed to load bank reconciliation data:", err);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadBankData();
  }, []);

  async function handleMatchTransaction(txId: string) {
    setMatchingId(txId);
    try {
      const res = await fetch("/api/accountant/bank-reconciliation", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "match", transactionId: txId }),
      });
      if (res.ok) {
        loadBankData();
      }
    } catch (err) {
      console.error("Reconciliation match error:", err);
    } finally {
      setMatchingId(null);
    }
  }

  return (
    <AppShell>
      <div className="max-w-7xl mx-auto space-y-6 pb-12">
        {/* Header Banner */}
        <div className="bg-gradient-to-r from-blue-900 via-indigo-900 to-slate-900 text-white rounded-3xl p-6 border border-white/20 shadow-xl flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div>
            <span className="text-[10px] uppercase tracking-widest font-mono font-bold bg-blue-500/20 text-blue-300 px-3 py-1 rounded-full border border-blue-400/30">
              Automated Financial Matching Engine
            </span>
            <h1 className="text-2xl font-bold mt-2 flex items-center gap-2">
              <Landmark className="w-6 h-6 text-blue-400" />
              Bank Reconciliation Studio
            </h1>
            <p className="text-sm text-slate-300 mt-1">
              Match imported bank statement transactions against General Ledger cash vouchers. Highlight and resolve exceptions in 1-click.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={loadBankData}
              disabled={loading}
              className="btn-press flex items-center gap-2 bg-white/10 hover:bg-white/20 text-white text-xs font-bold px-4 py-2.5 rounded-2xl border border-white/20 transition-all cursor-pointer"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
              Refresh Bank Feed
            </button>
          </div>
        </div>

        {/* 3 Status KPI Cards */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="bg-white border border-slate-200 rounded-3xl p-5 shadow-xs flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Reconciliation Rate</p>
              <h3 className="text-2xl font-extrabold text-emerald-600 mt-1">{data?.summary?.reconciliationRate ?? 0}%</h3>
            </div>
            <div className="p-3 bg-emerald-50 text-emerald-600 rounded-2xl">
              <CheckCircle2 className="w-6 h-6" />
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-3xl p-5 shadow-xs flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Matched Transactions</p>
              <h3 className="text-2xl font-extrabold text-slate-900 mt-1">{data?.summary?.matchedCount || 0}</h3>
            </div>
            <div className="p-3 bg-blue-50 text-blue-600 rounded-2xl">
              <Landmark className="w-6 h-6" />
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-3xl p-5 shadow-xs flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Unmatched Feed Items</p>
              <h3 className="text-2xl font-extrabold text-amber-600 mt-1">{data?.summary?.unmatchedCount || 0}</h3>
            </div>
            <div className="p-3 bg-amber-50 text-amber-600 rounded-2xl">
              <AlertTriangle className="w-6 h-6" />
            </div>
          </div>
        </div>

        {/* Bank Feed Table */}
        <div className="bg-white border border-slate-200 rounded-3xl p-6 shadow-sm space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-slate-900">Imported Bank Statement Feed</h2>
            <span className="text-xs text-slate-500 font-medium">Commercial Bank Account #8001492041</span>
          </div>

          {loading ? (
            <div className="py-12 text-center text-slate-400 flex items-center justify-center gap-2">
              <Loader2 className="w-5 h-5 animate-spin text-blue-600" />
              Fetching statement feeds...
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs text-slate-700">
                <thead className="bg-slate-50 text-slate-700 uppercase font-bold text-[10px] border-b border-slate-200">
                  <tr>
                    <th className="py-3 px-4">Date</th>
                    <th className="py-3 px-4">Description</th>
                    <th className="py-3 px-4">Reference No</th>
                    <th className="py-3 px-4 text-right">Amount (LKR)</th>
                    <th className="py-3 px-4 text-center">Status</th>
                    <th className="py-3 px-4 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-medium">
                  {(data?.transactions || []).map((tx: any) => (
                    <tr key={tx.id} className="hover:bg-slate-50/80 transition-colors">
                      <td className="py-3 px-4 font-mono">{tx.transaction_date}</td>
                      <td className="py-3 px-4 font-semibold text-slate-900">{tx.description}</td>
                      <td className="py-3 px-4 font-mono text-slate-500">{tx.reference_no || "N/A"}</td>
                      <td className={`py-3 px-4 text-right font-bold ${Number(tx.amount) < 0 ? "text-red-600" : "text-emerald-600"}`}>
                        {Number(tx.amount) > 0 ? "+" : ""}{Number(tx.amount).toLocaleString()}
                      </td>
                      <td className="py-3 px-4 text-center">
                        <span className={`px-2.5 py-1 rounded-full text-[10px] font-bold ${tx.status === "Matched" ? "bg-emerald-50 text-emerald-700 border border-emerald-200" : "bg-amber-50 text-amber-700 border border-amber-200"}`}>
                          {tx.status}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right">
                        {tx.status === "Unmatched" ? (
                          <button
                            onClick={() => handleMatchTransaction(tx.id)}
                            disabled={matchingId === tx.id}
                            className="btn-press bg-blue-600 text-white font-bold text-[11px] px-3 py-1.5 rounded-xl hover:bg-blue-700 disabled:opacity-50 cursor-pointer"
                          >
                            {matchingId === tx.id ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : "1-Click Match"}
                          </button>
                        ) : (
                          <span className="text-[11px] font-bold text-slate-400">Reconciled</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </AppShell>
  );
}
