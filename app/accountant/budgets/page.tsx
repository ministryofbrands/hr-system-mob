"use client";

import { useEffect, useState } from "react";
import { Landmark, PieChart, TrendingUp, AlertTriangle, CheckCircle2, Loader2 } from "lucide-react";
import AppShell from "@/components/AppShell";
import clsx from "clsx";

type DeptBudget = {
  id: string;
  department: string;
  quarter: string;
  allocated_budget: number;
  actual_spend: number;
  variance_amount: number;
  variance_percentage: number;
  variance_type: string;
  status: string;
};

export default function BudgetsPage() {
  const [budgets, setBudgets] = useState<DeptBudget[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch("/api/accountant/budgets", { credentials: "include" })
      .then((r) => r.json())
      .then((d) => setBudgets(d.departments || []))
      .finally(() => setLoading(false));
  }, []);

  return (
    <AppShell>
      <div className="space-y-6">
        <div className="bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 text-white rounded-3xl p-6 sm:p-8 shadow-2xl border border-indigo-900/40 flex items-center justify-between gap-4 flex-wrap">
          <div>
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-cyan-500/20 text-cyan-300 text-[10px] font-black uppercase tracking-widest border border-cyan-400/30 mb-2">
              <PieChart className="w-3.5 h-3.5" /> Departmental Budget & Variance Control
            </div>
            <h1 className="text-2xl sm:text-3xl font-black text-white tracking-tight">Budget vs Actual Variance Analysis</h1>
            <p className="text-xs text-slate-300 mt-1">Tracks departmental expenditure allocations against actual spending with Favorable (F) and Unfavorable (U) variance alerts</p>
          </div>
        </div>

        {/* Budget Cards */}
        <div className="bg-white rounded-3xl p-6 shadow-xl border border-slate-200 space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <h2 className="text-lg font-black text-slate-900 flex items-center gap-2">
              <TrendingUp className="w-5 h-5 text-indigo-600" /> Quarterly Departmental Variance Analysis (Q3-2026)
            </h2>
          </div>

          {loading ? (
            <div className="py-8 text-center text-xs text-slate-400 flex items-center justify-center gap-2">
              <Loader2 className="w-4 h-4 animate-spin text-indigo-600" /> Loading budget analysis...
            </div>
          ) : (
            <div className="space-y-3">
              {budgets.map((b) => {
                const isFavorable = b.variance_type.includes("Favorable");
                const pct = Math.min(100, Math.round((b.actual_spend / (b.allocated_budget || 1)) * 100));

                return (
                  <div key={b.id} className="p-5 bg-slate-50 rounded-2xl border border-slate-200 space-y-3">
                    <div className="flex items-center justify-between gap-4 flex-wrap">
                      <div>
                        <span className="text-sm font-bold text-slate-900">{b.department}</span>
                        <p className="text-xs text-slate-500 mt-0.5">
                          Allocated: LKR {Number(b.allocated_budget).toLocaleString()} · Actual: LKR {Number(b.actual_spend).toLocaleString()}
                        </p>
                      </div>
                      <div className="text-right">
                        <span className={clsx("text-xs font-black px-3 py-1 rounded-full border", isFavorable ? "bg-emerald-50 text-emerald-700 border-emerald-200" : "bg-rose-50 text-rose-700 border-rose-200")}>
                          {b.variance_type}: LKR {Number(b.variance_amount).toLocaleString()} ({b.variance_percentage.toFixed(1)}%)
                        </span>
                      </div>
                    </div>

                    <div className="space-y-1">
                      <div className="flex items-center justify-between text-[11px] font-bold">
                        <span className="text-slate-600">Budget Utilization</span>
                        <span className={isFavorable ? "text-emerald-600" : "text-rose-600"}>{pct}% Spent</span>
                      </div>
                      <div className="h-2.5 bg-slate-200 rounded-full overflow-hidden">
                        <div className={clsx("h-full rounded-full transition-all", isFavorable ? "bg-emerald-500" : "bg-rose-500")} style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </AppShell>
  );
}
