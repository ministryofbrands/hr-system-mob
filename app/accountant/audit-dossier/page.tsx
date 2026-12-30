"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  ClipboardList, Download, Printer, RefreshCw, Loader2, CheckCircle2, FileText, Plus, ShieldCheck
} from "lucide-react";
import AppShell from "@/components/AppShell";

export default function AuditInspectionDossierPage() {
  const [loading, setLoading] = useState(true);
  const [dossiers, setDossiers] = useState<any[]>([]);
  const [generating, setGenerating] = useState(false);

  async function loadDossiers() {
    setLoading(true);
    try {
      const res = await fetch("/api/accountant/audit-dossier");
      if (res.ok) {
        const json = await res.json();
        setDossiers(json.dossiers || []);
      }
    } catch (err) {
      console.error("Failed to load audit dossiers:", err);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadDossiers();
  }, []);

  async function handleGenerateDossier() {
    setGenerating(true);
    try {
      const res = await fetch("/api/accountant/audit-dossier", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          dossierName: `Audit Inspection Dossier - ${new Date().toLocaleString("default", { month: "long", year: "numeric" })}`,
          periodLabel: `${new Date().getFullYear()} Fiscal Year`,
        }),
      });

      if (res.ok) {
        loadDossiers();
      }
    } catch (err) {
      console.error("Dossier generation error:", err);
    } finally {
      setGenerating(false);
    }
  }

  return (
    <AppShell>
      <div className="max-w-7xl mx-auto space-y-6 pb-12">
        {/* Header Banner */}
        <div className="bg-gradient-to-r from-blue-900 via-indigo-900 to-slate-900 text-white rounded-3xl p-6 border border-white/20 shadow-xl flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div>
            <span className="text-[10px] uppercase tracking-widest font-mono font-bold bg-blue-500/20 text-blue-300 px-3 py-1 rounded-full border border-blue-400/30">
              One-Click Financial Audit Package Generator
            </span>
            <h1 className="text-2xl font-bold mt-2 flex items-center gap-2">
              <ClipboardList className="w-6 h-6 text-emerald-400" />
              Audit Inspection Dossiers
            </h1>
            <p className="text-sm text-slate-300 mt-1">
              Generates a complete, structured package containing Payroll Summaries, GL Ledgers, Trial Balance, P&L, Balance Sheet, EPF/ETF/APIT IRD records, and Audit Logs.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={handleGenerateDossier}
              disabled={generating}
              className="btn-press flex items-center gap-2 bg-gradient-to-r from-emerald-500 to-teal-600 text-white font-bold text-xs px-5 py-3 rounded-2xl shadow-lg hover:brightness-110 disabled:opacity-50 cursor-pointer"
            >
              {generating ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
              Generate New Audit Package
            </button>
          </div>
        </div>

        {/* Dossiers List */}
        <div className="bg-white border border-slate-200 rounded-3xl p-6 shadow-sm space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-slate-900">Generated Audit Inspection Packages</h2>
            <button onClick={loadDossiers} className="p-2 text-slate-400 hover:text-slate-600 rounded-xl hover:bg-slate-100">
              <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
            </button>
          </div>

          {loading ? (
            <div className="py-12 text-center text-slate-400 flex items-center justify-center gap-2">
              <Loader2 className="w-5 h-5 animate-spin text-blue-600" />
              Loading audit packages...
            </div>
          ) : dossiers.length === 0 ? (
            <div className="py-8 text-center text-slate-400">No audit dossiers generated yet.</div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {dossiers.map((d) => (
                <div key={d.id} className="p-5 bg-slate-50 border border-slate-200 rounded-3xl space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-mono font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 rounded-full">
                      Compliance Health: {d.compliance_health_score || 95}%
                    </span>
                    <span className="text-[10px] text-slate-400 font-mono">
                      {new Date(d.created_at).toLocaleDateString()}
                    </span>
                  </div>

                  <div>
                    <h3 className="font-bold text-slate-900 text-sm">{d.dossier_name}</h3>
                    <p className="text-xs text-slate-500 mt-0.5">Fiscal Period: {d.period_label}</p>
                  </div>

                  <div className="pt-2 border-t border-slate-200/80 flex items-center justify-between text-xs font-bold text-slate-700">
                    <span className="text-[11px] text-slate-500">Includes GL, P&L, EPF, ETF & Bank Recon</span>
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => window.print()}
                        className="btn-press p-2 bg-white border border-slate-200 hover:bg-slate-100 rounded-xl text-slate-700 cursor-pointer"
                        title="Print Dossier"
                      >
                        <Printer className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => {
                          const jsonStr = JSON.stringify(d, null, 2);
                          const blob = new Blob([jsonStr], { type: "application/json" });
                          const url = URL.createObjectURL(blob);
                          const a = document.createElement("a");
                          a.href = url;
                          a.download = `${d.dossier_name.replace(/\s+/g, "_")}.json`;
                          a.click();
                        }}
                        className="btn-press flex items-center gap-1 bg-blue-600 hover:bg-blue-700 text-white font-bold px-3 py-1.5 rounded-xl cursor-pointer text-[11px]"
                      >
                        <Download className="w-3.5 h-3.5" />
                        Download Package
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </AppShell>
  );
}
