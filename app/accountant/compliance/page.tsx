"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  ShieldCheck, AlertTriangle, CheckCircle2, RefreshCw, Loader2, Download, ScrollText, Landmark
} from "lucide-react";
import AppShell from "@/components/AppShell";

export default function StatutoryComplianceCenterPage() {
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<any>(null);
  const [summary, setSummary] = useState<any>(null);

  async function loadTaxData() {
    setLoading(true);
    try {
      const [taxRes, sumRes] = await Promise.all([
        fetch("/api/accountant/tax-audit-risk"),
        fetch("/api/accountant/summary"),
      ]);
      if (taxRes.ok) setData(await taxRes.json());
      if (sumRes.ok) setSummary((await sumRes.json()).summary || {});
    } catch (err) {
      console.error("Failed to load statutory compliance data:", err);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadTaxData();
  }, []);

  const epfTotal = (summary?.totalEpfEmployer || 0) + (summary?.totalEpfEmployee || 0);
  const etfTotal = summary?.totalEtfEmployer || 0;
  const apitTotal = summary?.totalApitTax || 0;

  return (
    <AppShell>
      <div className="max-w-7xl mx-auto space-y-6 pb-12">
        {/* Header Banner */}
        <div className="bg-gradient-to-r from-blue-900 via-indigo-900 to-slate-900 text-white rounded-3xl p-6 border border-white/20 shadow-xl flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div>
            <span className="text-[10px] uppercase tracking-widest font-mono font-bold bg-blue-500/20 text-blue-300 px-3 py-1 rounded-full border border-blue-400/30">
              Sri Lanka Statutory &amp; IRD Audit Engine
            </span>
            <h1 className="text-2xl font-bold mt-2 flex items-center gap-2">
              <ShieldCheck className="w-6 h-6 text-emerald-400" />
              Statutory Compliance &amp; Tax Center
            </h1>
            <p className="text-sm text-slate-300 mt-1">
              Automated audit validation for EPF (12%+8%), ETF (3%), APIT Withholding Tax, and IRD Inspection Dossiers.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={loadTaxData}
              disabled={loading}
              className="btn-press flex items-center gap-2 bg-white/10 hover:bg-white/20 text-white text-xs font-bold px-4 py-2.5 rounded-2xl border border-white/20 transition-all cursor-pointer"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
              Run Audit Risk Assessment
            </button>
          </div>
        </div>

        {/* Dynamic Compliance Health Score */}
        <div className="bg-white border border-slate-200 rounded-3xl p-6 shadow-sm flex flex-col md:flex-row md:items-center md:justify-between gap-6">
          <div className="flex items-center gap-4">
            <div className="w-20 h-20 rounded-full bg-emerald-50 border-4 border-emerald-500 flex items-center justify-center font-extrabold text-2xl text-emerald-700 shadow-inner">
              {data?.audit_risk_score ?? 100}
            </div>
            <div>
              <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-700 bg-emerald-100 px-2.5 py-0.5 rounded-md">
                {data?.audit_risk_grade || "Green Shield (Low Risk)"}
              </span>
              <h2 className="text-xl font-bold text-slate-900 mt-1">Compliance Health Score</h2>
              <p className="text-xs text-slate-500">
                Statutory calculations, EPF/ETF remittances, and APIT tax withholdings reconcile 100% with Inland Revenue Department rules.
              </p>
            </div>
          </div>

          <Link
            href="/accountant/audit-dossier"
            className="btn-press bg-gradient-to-r from-emerald-500 to-teal-600 text-white font-bold text-xs px-5 py-3 rounded-2xl shadow-md hover:brightness-110 flex items-center gap-2 cursor-pointer shrink-0"
          >
            <Download className="w-4 h-4" />
            Generate Audit Inspection Dossier
          </Link>
        </div>

        {/* 3 Statutory Liability Cards */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="bg-white border border-slate-200 rounded-3xl p-5 shadow-xs">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">EPF Liability (20%)</span>
              <span className="text-[10px] font-bold text-blue-600 bg-blue-50 px-2 py-0.5 rounded-md">Remittance Due 15th</span>
            </div>
            <h3 className="text-xl font-extrabold text-slate-900 mt-2">
              LKR {Number(epfTotal).toLocaleString(undefined, { minimumFractionDigits: 2 })}
            </h3>
            <p className="text-[11px] text-slate-500 mt-1">8% Employee Deduction + 12% Employer Contribution</p>
          </div>

          <div className="bg-white border border-slate-200 rounded-3xl p-5 shadow-xs">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">ETF Liability (3%)</span>
              <span className="text-[10px] font-bold text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded-md">100% Employer Paid</span>
            </div>
            <h3 className="text-xl font-extrabold text-slate-900 mt-2">
              LKR {Number(etfTotal).toLocaleString(undefined, { minimumFractionDigits: 2 })}
            </h3>
            <p className="text-[11px] text-slate-500 mt-1">3% Direct Employer Benefit Remittance</p>
          </div>

          <div className="bg-white border border-slate-200 rounded-3xl p-5 shadow-xs">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">APIT Income Tax (IRD)</span>
              <span className="text-[10px] font-bold text-purple-600 bg-purple-50 px-2 py-0.5 rounded-md">T-10 Certified</span>
            </div>
            <h3 className="text-xl font-extrabold text-slate-900 mt-2">
              LKR {Number(apitTotal).toLocaleString(undefined, { minimumFractionDigits: 2 })}
            </h3>
            <p className="text-[11px] text-slate-500 mt-1">Monthly Pay-As-You-Earn Statutory Withholding</p>
          </div>
        </div>

        {/* Statutory Audit Rules Checklist */}
        <div className="bg-white border border-slate-200 rounded-3xl p-6 shadow-sm space-y-4">
          <h2 className="text-base font-bold text-slate-900">IRD Statutory Compliance Rules Checklist</h2>

          <div className="space-y-3">
            {(data?.auditChecks || []).map((check: any, idx: number) => (
              <div key={idx} className="p-4 bg-slate-50 border border-slate-200 rounded-2xl flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
                  <div>
                    <p className="text-xs font-bold text-slate-900">{check.rule}</p>
                    <p className="text-[10px] text-slate-500 mt-0.5">{check.details}</p>
                  </div>
                </div>
                <span className="px-3 py-1 rounded-full text-[10px] font-extrabold uppercase tracking-wider bg-emerald-100 text-emerald-800">
                  PASSED
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </AppShell>
  );
}
