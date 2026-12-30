"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  ShieldAlert, AlertTriangle, Clock, CheckCircle2, RefreshCw, Loader2,
  ArrowRight, Landmark, FileText, ChevronRight, MessageSquare
} from "lucide-react";
import AppShell from "@/components/AppShell";
import AccountantAiAssistantModal from "@/components/AccountantAiAssistantModal";

export default function MyWorkAccountantCenterPage() {
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<any>(null);
  const [aiModalOpen, setAiModalOpen] = useState(false);

  async function loadMyWorkData() {
    setLoading(true);
    try {
      const res = await fetch("/api/accountant/my-work");
      if (res.ok) {
        const json = await res.json();
        setData(json);
      }
    } catch (err) {
      console.error("Failed to load My Work data:", err);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadMyWorkData();
  }, []);

  return (
    <AppShell>
      <div className="max-w-7xl mx-auto space-y-6 pb-12">
        {/* Header Greeting Banner */}
        <div className="bg-gradient-to-r from-blue-900 via-indigo-900 to-slate-900 text-white rounded-3xl p-6 border border-white/20 shadow-xl flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div>
            <span className="text-[10px] uppercase tracking-widest font-mono font-bold bg-blue-500/20 text-blue-300 px-3 py-1 rounded-full border border-blue-400/30">
              Low-Stress Accountant Workspace
            </span>
            <h1 className="text-2xl font-bold mt-2 flex items-center gap-2">
              Good Morning 👋
            </h1>
            <p className="text-sm text-slate-300 mt-1 max-w-xl">
              {data?.summary?.criticalCount === 0
                ? "Everything looks healthy! Payroll processed, bank reconciliation up to date, and petty cash balanced."
                : `System automated calculations complete. You have ${data?.summary?.criticalCount || 0} critical exceptions requiring review.`}
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={() => setAiModalOpen(true)}
              className="btn-press flex items-center gap-2 bg-gradient-to-r from-emerald-500 to-teal-600 text-white font-bold text-xs px-4 py-2.5 rounded-2xl hover:brightness-110 shadow-lg cursor-pointer transition-all"
            >
              <MessageSquare className="w-4 h-4" />
              Ask AI Accountant
            </button>
            <button
              onClick={loadMyWorkData}
              disabled={loading}
              className="btn-press bg-white/10 hover:bg-white/20 text-white p-2.5 rounded-2xl border border-white/20 transition-all cursor-pointer"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
            </button>
          </div>
        </div>

        {/* 4 Summary Stat Cards */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <div className="bg-white border border-red-200 rounded-3xl p-5 shadow-xs flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Critical Alerts</p>
              <h3 className="text-2xl font-extrabold text-red-600 mt-1">{data?.summary?.criticalCount || 0}</h3>
            </div>
            <div className="p-3 bg-red-50 text-red-600 rounded-2xl">
              <ShieldAlert className="w-6 h-6" />
            </div>
          </div>

          <div className="bg-white border border-amber-200 rounded-3xl p-5 shadow-xs flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Needs Review</p>
              <h3 className="text-2xl font-extrabold text-amber-600 mt-1">{data?.summary?.reviewCount || 0}</h3>
            </div>
            <div className="p-3 bg-amber-50 text-amber-600 rounded-2xl">
              <AlertTriangle className="w-6 h-6" />
            </div>
          </div>

          <div className="bg-white border border-blue-200 rounded-3xl p-5 shadow-xs flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Upcoming Deadlines</p>
              <h3 className="text-2xl font-extrabold text-blue-600 mt-1">{data?.summary?.upcomingCount ?? 0}</h3>
            </div>
            <div className="p-3 bg-blue-50 text-blue-600 rounded-2xl">
              <Clock className="w-6 h-6" />
            </div>
          </div>

          <div className="bg-white border border-emerald-200 rounded-3xl p-5 shadow-xs flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Posted / Completed</p>
              <h3 className="text-2xl font-extrabold text-emerald-600 mt-1">{data?.summary?.completedCount || 0}</h3>
            </div>
            <div className="p-3 bg-emerald-50 text-emerald-600 rounded-2xl">
              <CheckCircle2 className="w-6 h-6" />
            </div>
          </div>
        </div>

        {/* 2 Main Action Columns */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* Critical Items & Needs Review */}
          <div className="space-y-4">
            <div className="bg-white border border-slate-200 rounded-3xl p-6 shadow-sm">
              <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <ShieldAlert className="w-5 h-5 text-red-600" />
                Critical Attention Required
              </h2>

              {loading ? (
                <div className="py-8 text-center text-slate-400 flex items-center justify-center gap-2">
                  <Loader2 className="w-5 h-5 animate-spin text-blue-600" />
                  Loading exception feed...
                </div>
              ) : (data?.criticalItems || []).length === 0 ? (
                <div className="py-6 text-center text-slate-500 text-xs font-medium bg-emerald-50/50 rounded-2xl border border-emerald-100 mt-4">
                  <CheckCircle2 className="w-5 h-5 text-emerald-600 mx-auto mb-1" />
                  No critical accounting errors! All vouchers balanced.
                </div>
              ) : (
                <div className="mt-4 space-y-2">
                  {(data?.criticalItems || []).map((item: any) => (
                    <div key={item.id} className="p-4 bg-red-50/50 border border-red-100 rounded-2xl flex items-center justify-between gap-3">
                      <div>
                        <p className="text-xs font-bold text-slate-900">{item.title}</p>
                        <p className="text-[11px] text-slate-500 mt-0.5">{item.subtitle}</p>
                      </div>
                      <Link
                        href={item.link}
                        className="btn-press text-xs font-bold text-red-700 bg-red-100 px-3 py-1.5 rounded-xl hover:bg-red-200 shrink-0"
                      >
                        Investigate
                      </Link>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="bg-white border border-slate-200 rounded-3xl p-6 shadow-sm">
              <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <AlertTriangle className="w-5 h-5 text-amber-500" />
                Items Needing Review
              </h2>

              {(data?.reviewItems || []).length === 0 ? (
                <p className="text-xs text-slate-400 py-4">No pending items for review.</p>
              ) : (
                <div className="mt-4 space-y-2">
                  {(data?.reviewItems || []).map((item: any) => (
                    <div key={item.id} className="p-4 bg-amber-50/40 border border-amber-100 rounded-2xl flex items-center justify-between gap-3">
                      <div>
                        <p className="text-xs font-bold text-slate-900">{item.title}</p>
                        <p className="text-[11px] text-slate-500 mt-0.5">{item.subtitle}</p>
                      </div>
                      <Link
                        href={item.link}
                        className="btn-press text-xs font-bold text-amber-800 bg-amber-100 px-3 py-1.5 rounded-xl hover:bg-amber-200 shrink-0"
                      >
                        Review
                      </Link>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Upcoming Deadlines & Quick Action Links */}
          <div className="space-y-4">
            <div className="bg-white border border-slate-200 rounded-3xl p-6 shadow-sm">
              <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <Clock className="w-5 h-5 text-blue-600" />
                Upcoming Deadlines & Compliance
              </h2>
              <div className="mt-4 space-y-3">
                {(data?.upcomingDeadlines || []).map((item: any) => (
                  <div key={item.id} className="p-4 bg-slate-50 border border-slate-200 rounded-2xl flex items-center justify-between">
                    <div>
                      <p className="text-xs font-bold text-slate-900">{item.title}</p>
                      <p className="text-[11px] text-slate-500 mt-0.5">{item.subtitle}</p>
                    </div>
                    <span className="text-[10px] font-bold text-blue-600 bg-blue-50 border border-blue-200 px-2.5 py-1 rounded-full">
                      On Track
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {/* Quick Action Navigation Studio */}
            <div className="bg-white border border-slate-200 rounded-3xl p-6 shadow-sm space-y-3">
              <h3 className="text-sm font-bold text-slate-900">Direct Financial Workspace Actions</h3>
              <div className="grid grid-cols-2 gap-2">
                <Link
                  href="/accountant/cfo"
                  className="p-3 bg-slate-50 border border-slate-200 hover:border-blue-400 rounded-2xl text-xs font-bold text-slate-800 flex items-center justify-between transition-all"
                >
                  <span>📊 CFO Console</span>
                  <ChevronRight className="w-4 h-4 text-slate-400" />
                </Link>
                <Link
                  href="/accountant/bank-reconciliation"
                  className="p-3 bg-slate-50 border border-slate-200 hover:border-blue-400 rounded-2xl text-xs font-bold text-slate-800 flex items-center justify-between transition-all"
                >
                  <span>🏦 Bank Recon</span>
                  <ChevronRight className="w-4 h-4 text-slate-400" />
                </Link>
                <Link
                  href="/accountant/compliance"
                  className="p-3 bg-slate-50 border border-slate-200 hover:border-blue-400 rounded-2xl text-xs font-bold text-slate-800 flex items-center justify-between transition-all"
                >
                  <span>🛡️ Tax Compliance</span>
                  <ChevronRight className="w-4 h-4 text-slate-400" />
                </Link>
                <Link
                  href="/accountant/audit-dossier"
                  className="p-3 bg-slate-50 border border-slate-200 hover:border-blue-400 rounded-2xl text-xs font-bold text-slate-800 flex items-center justify-between transition-all"
                >
                  <span>📑 Audit Dossier</span>
                  <ChevronRight className="w-4 h-4 text-slate-400" />
                </Link>
              </div>
            </div>
          </div>
        </div>
      </div>

      <AccountantAiAssistantModal isOpen={aiModalOpen} onClose={() => setAiModalOpen(false)} />
    </AppShell>
  );
}
