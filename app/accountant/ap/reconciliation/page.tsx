"use client";

import { useEffect, useState } from "react";
import { Landmark, ShieldCheck, AlertTriangle, RefreshCw } from "lucide-react";
import AppShell from "@/components/AppShell";

export default function ApReconciliationPage() {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  async function fetchRecon() {
    setLoading(true);
    try {
      const res = await fetch("/api/accountant/ap/reconciliation");
      if (res.ok) setData(await res.json());
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    fetchRecon();
  }, []);

  const r = data?.reconciliation || {};

  return (
    <AppShell>
      <div className="max-w-7xl mx-auto space-y-6 pb-12">
        <div className="bg-gradient-to-r from-blue-900 via-indigo-900 to-slate-900 text-white rounded-3xl p-6 border border-white/20 shadow-xl flex items-center justify-between">
          <div>
            <span className="text-[10px] uppercase tracking-widest font-mono font-bold bg-blue-500/20 text-blue-300 px-3 py-1 rounded-full border border-blue-400/30">
              Subledger vs General Ledger Integrity
            </span>
            <h1 className="text-2xl font-bold mt-2 flex items-center gap-2">
              <Landmark className="w-6 h-6 text-blue-400" />
              AP Reconciliation Center
            </h1>
            <p className="text-sm text-slate-300 mt-1">
              Compares Vendor Subledger aggregate balances against Accounts Payable Control GL Account (2000).
            </p>
          </div>

          <button onClick={fetchRecon} className="btn-press p-2.5 bg-white/10 hover:bg-white/20 text-white rounded-2xl border border-white/20">
            <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
          </button>
        </div>

        {/* Comparison Cards */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="bg-white border border-slate-200 rounded-3xl p-6 shadow-sm">
            <span className="text-xs font-bold text-slate-400 uppercase tracking-wider block">Vendor Subledger Total</span>
            <h3 className="text-2xl font-extrabold text-slate-900 mt-2">LKR {Number(r.subledgerTotal || 0).toLocaleString()}</h3>
            <p className="text-[11px] text-slate-500 mt-1">Sum of unpaid/partially paid vendor invoices.</p>
          </div>

          <div className="bg-white border border-slate-200 rounded-3xl p-6 shadow-sm">
            <span className="text-xs font-bold text-slate-400 uppercase tracking-wider block">General Ledger Control (2000)</span>
            <h3 className="text-2xl font-extrabold text-slate-900 mt-2">LKR {Number(r.glTotal || 0).toLocaleString()}</h3>
            <p className="text-[11px] text-slate-500 mt-1">Accounts Payable Account balance in Chart of Accounts.</p>
          </div>

          <div className="bg-white border border-slate-200 rounded-3xl p-6 shadow-sm">
            <span className="text-xs font-bold text-slate-400 uppercase tracking-wider block">Reconciliation Discrepancy</span>
            <h3 className={`text-2xl font-extrabold mt-2 ${Math.abs(r.discrepancy || 0) < 0.01 ? "text-emerald-600" : "text-red-600"}`}>
              LKR {Number(r.discrepancy || 0).toLocaleString()}
            </h3>
            <span className={`inline-flex items-center gap-1 font-bold text-[10px] mt-2 px-2.5 py-0.5 rounded-full ${Math.abs(r.discrepancy || 0) < 0.01 ? "bg-emerald-100 text-emerald-800" : "bg-red-100 text-red-800"}`}>
              {Math.abs(r.discrepancy || 0) < 0.01 ? "✓ MATCHED & BALANCED" : "⚠ DISCREPANCY DETECTED"}
            </span>
          </div>
        </div>
      </div>
    </AppShell>
  );
}
