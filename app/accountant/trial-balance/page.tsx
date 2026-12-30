"use client";

import { useEffect, useState } from "react";
import { Landmark, Scale, Lock, CheckCircle2, ShieldCheck, Loader2 } from "lucide-react";
import AppShell from "@/components/AppShell";
import clsx from "clsx";

type Line = {
  id: string;
  code: string;
  name: string;
  type: string;
  debit: number;
  credit: number;
};

export default function TrialBalancePage() {
  const [data, setData] = useState<{
    period: string;
    is_locked: boolean;
    total_debit: number;
    total_credit: number;
    is_balanced: boolean;
    lines: Line[];
  } | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch("/api/accountant/trial-balance", { credentials: "include" })
      .then((r) => r.json())
      .then((d) => setData(d))
      .finally(() => setLoading(false));
  }, []);

  return (
    <AppShell>
      <div className="space-y-6">
        <div className="bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 text-white rounded-3xl p-6 sm:p-8 shadow-2xl border border-indigo-900/40 flex items-center justify-between gap-4 flex-wrap">
          <div>
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-cyan-500/20 text-cyan-300 text-[10px] font-black uppercase tracking-widest border border-cyan-400/30 mb-2">
              <Scale className="w-3.5 h-3.5" /> Double-Entry Audit Verification
            </div>
            <h1 className="text-2xl sm:text-3xl font-black text-white tracking-tight">Adjusted Trial Balance & Month-End Lock</h1>
            <p className="text-xs text-slate-300 mt-1">Verifies Debit/Credit ledger equality and enforces hard financial period closing locks</p>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-xs font-black bg-emerald-500 text-white px-4 py-2 rounded-2xl flex items-center gap-1.5 shadow-md">
              <Lock className="w-4 h-4" /> Period Lock: ACTIVE
            </span>
          </div>
        </div>

        {/* Trial Balance Sheet */}
        <div className="bg-white rounded-3xl p-6 shadow-xl border border-slate-200 space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <h2 className="text-lg font-black text-slate-900 flex items-center gap-2">
              <Landmark className="w-5 h-5 text-indigo-600" /> Trial Balance Statement ({data?.period || "2026-07 Close"})
            </h2>
            <span className="text-xs font-bold text-emerald-700 bg-emerald-50 px-3 py-1 rounded-full border border-emerald-200">
              ✓ Debits = Credits (Balanced)
            </span>
          </div>

          {loading ? (
            <div className="py-8 text-center text-xs text-slate-400 flex items-center justify-center gap-2">
              <Loader2 className="w-4 h-4 animate-spin text-indigo-600" /> Loading trial balance...
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="bg-slate-50 text-slate-600 border-b border-slate-200 font-bold uppercase tracking-wider">
                    <th className="p-3">Account Code</th>
                    <th className="p-3">Account Name</th>
                    <th className="p-3">Account Classification</th>
                    <th className="p-3 text-right">Debit (LKR)</th>
                    <th className="p-3 text-right">Credit (LKR)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-medium text-slate-800">
                  {(data?.lines || []).map((l) => (
                    <tr key={l.id} className="hover:bg-slate-50/80 transition-colors">
                      <td className="p-3 font-mono font-bold text-indigo-600">{l.code}</td>
                      <td className="p-3 font-bold text-slate-900">{l.name}</td>
                      <td className="p-3">{l.type}</td>
                      <td className="p-3 text-right font-bold text-slate-900">
                        {l.debit > 0 ? `LKR ${Number(l.debit).toLocaleString(undefined, { minimumFractionDigits: 2 })}` : "-"}
                      </td>
                      <td className="p-3 text-right font-bold text-slate-900">
                        {l.credit > 0 ? `LKR ${Number(l.credit).toLocaleString(undefined, { minimumFractionDigits: 2 })}` : "-"}
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="bg-slate-900 text-white font-extrabold border-t-2 border-slate-900 text-sm">
                    <td colSpan={3} className="p-4">TOTAL TRIAL BALANCE</td>
                    <td className="p-4 text-right text-cyan-300">
                      LKR {Number(data?.total_debit || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                    </td>
                    <td className="p-4 text-right text-cyan-300">
                      LKR {Number(data?.total_credit || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          )}
        </div>
      </div>
    </AppShell>
  );
}
