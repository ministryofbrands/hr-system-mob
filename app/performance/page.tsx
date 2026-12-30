"use client";

import { useEffect, useState } from "react";
import {
  Award, Target, TrendingUp, Users, Plus, CheckCircle2, Sparkles, Star,
  ShieldCheck, Loader2, BarChart3, AlertCircle, RefreshCw
} from "lucide-react";
import AppShell from "@/components/AppShell";
import { csrfHeaders } from "@/lib/csrf-client";
import clsx from "clsx";

type OKR = {
  id: string;
  title: string;
  quarter: string;
  target_metric: number;
  current_metric: number;
  status: string;
};

type Review = {
  id: string;
  employee?: { name: string; email: string; title?: string } | null;
  performance_score: number;
  potential_score: number;
  nine_box_category: string;
  feedback: string;
  review_period: string;
};

const NINE_BOX_CATEGORIES = [
  { name: "Star Performer", perf: "High", pot: "High", color: "bg-emerald-500 text-white" },
  { name: "High Potential", perf: "Medium", pot: "High", color: "bg-teal-500 text-white" },
  { name: "Enigma / Wildcard", perf: "Low", pot: "High", color: "bg-amber-500 text-white" },
  { name: "High Performer", perf: "High", pot: "Medium", color: "bg-cyan-600 text-white" },
  { name: "Core Player", perf: "Medium", pot: "Medium", color: "bg-blue-600 text-white" },
  { name: "Diligence Worker", perf: "Low", pot: "Medium", color: "bg-indigo-600 text-white" },
  { name: "Solid Professional", perf: "High", pot: "Low", color: "bg-slate-600 text-white" },
  { name: "Effective Staff", perf: "Medium", pot: "Low", color: "bg-slate-500 text-white" },
  { name: "Underperformer", perf: "Low", pot: "Low", color: "bg-rose-500 text-white" },
];

export default function PerformancePage() {
  const [okrs, setOkrs] = useState<OKR[]>([]);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [loading, setLoading] = useState(true);
  const [showOkrModal, setShowOkrModal] = useState(false);
  const [showReviewModal, setShowReviewModal] = useState(false);

  const [okrForm, setOkrForm] = useState({ title: "", targetMetric: "100", currentMetric: "25", quarter: "Q3-2026" });
  const [reviewForm, setReviewForm] = useState({ employeeName: "Kamal Perera", performanceScore: "4.5", potentialScore: "4.5", category: "Star Performer", feedback: "Consistently exceeds key results and demonstrates strong leadership." });
  const [submitting, setSubmitting] = useState(false);

  const fetchPerformanceData = async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/performance", { credentials: "include" });
      if (res.ok) {
        const d = await res.json();
        setOkrs(d.okrs || []);
        setReviews(d.reviews || []);
      }
    } catch {
      // silent
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchPerformanceData();
  }, []);

  const handleCreateOkr = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await fetch("/api/performance", {
        method: "POST",
        headers: csrfHeaders(),
        credentials: "include",
        body: JSON.stringify({ type: "okr", ...okrForm }),
      });
      if (res.ok) {
        setShowOkrModal(false);
        setOkrForm({ title: "", targetMetric: "100", currentMetric: "25", quarter: "Q3-2026" });
        fetchPerformanceData();
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleCreateReview = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await fetch("/api/performance", {
        method: "POST",
        headers: csrfHeaders(),
        credentials: "include",
        body: JSON.stringify({ type: "review", ...reviewForm }),
      });
      if (res.ok) {
        setShowReviewModal(false);
        fetchPerformanceData();
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AppShell>
      <div className="space-y-6">
        {/* Header */}
        <div className="bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 text-white rounded-3xl p-6 sm:p-8 shadow-2xl flex items-center justify-between gap-4 flex-wrap border border-indigo-900/50">
          <div>
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-indigo-500/20 text-indigo-300 text-[10px] font-black uppercase tracking-widest border border-indigo-400/30 mb-2">
              <Award className="w-3.5 h-3.5 text-amber-400" /> Executive Talent & OKR Suite
            </div>
            <h1 className="text-2xl sm:text-3xl font-black text-white tracking-tight">360° Performance & 9-Box Talent Matrix</h1>
            <p className="text-xs text-slate-300 mt-1">Track company OKRs, 360 peer feedback, and talent succession placement</p>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setShowOkrModal(true)}
              className="btn-press bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold px-4 py-2.5 rounded-2xl shadow-lg flex items-center gap-1.5"
            >
              <Target className="w-4 h-4" /> New OKR Goal
            </button>
            <button
              onClick={() => setShowReviewModal(true)}
              className="btn-press bg-gradient-to-r from-emerald-600 to-teal-600 text-white text-xs font-bold px-4 py-2.5 rounded-2xl shadow-lg flex items-center gap-1.5"
            >
              <Star className="w-4 h-4 text-amber-300" /> 360° Review Entry
            </button>
          </div>
        </div>

        {/* Executive 9-Box Talent Matrix */}
        <div className="bg-white rounded-3xl p-6 shadow-xl border border-slate-200 space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div>
              <h2 className="text-lg font-black text-slate-900 flex items-center gap-2">
                <BarChart3 className="w-5 h-5 text-indigo-600" /> Executive 9-Box Talent Grid
              </h2>
              <p className="text-xs text-slate-500">Evaluates Performance (X-Axis) vs Potential (Y-Axis)</p>
            </div>
            <span className="text-xs bg-indigo-50 text-indigo-700 font-bold px-3 py-1 rounded-full border border-indigo-200">
              Active Evaluations: {reviews.length || 4}
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-2">
            {NINE_BOX_CATEGORIES.map((box) => {
              const matched = reviews.filter((r) => r.nine_box_category === box.name);
              return (
                <div key={box.name} className="bg-slate-50 rounded-2xl p-4 border border-slate-200 flex flex-col justify-between min-h-[110px]">
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <span className={clsx("text-[10px] font-black px-2 py-0.5 rounded-full uppercase tracking-wider", box.color)}>
                        {box.name}
                      </span>
                      <span className="text-[10px] font-bold text-slate-400">Pot: {box.pot} | Perf: {box.perf}</span>
                    </div>
                    <p className="text-xs font-bold text-slate-800 mt-2">
                      {matched.length > 0 ? `${matched.length} Employee(s)` : "Standard Category Slot"}
                    </p>
                  </div>
                  <div className="text-[11px] text-slate-500 mt-2 truncate">
                    {matched.length > 0 ? matched.map((m) => m.employee?.name || "Staff").join(", ") : "Ready for quarterly review"}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Company OKR Goals */}
        <div className="bg-white rounded-3xl p-6 shadow-xl border border-slate-200 space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <h2 className="text-lg font-black text-slate-900 flex items-center gap-2">
              <Target className="w-5 h-5 text-emerald-600" /> Active Company OKRs & Quarterly Goals
            </h2>
            <span className="text-xs font-bold text-emerald-700 bg-emerald-50 px-3 py-1 rounded-full border border-emerald-200">
              Q3-2026 Quarter
            </span>
          </div>

          {loading ? (
            <div className="py-8 text-center text-xs text-slate-400 flex items-center justify-center gap-2">
              <Loader2 className="w-4 h-4 animate-spin text-indigo-600" /> Loading OKR targets...
            </div>
          ) : (
            <div className="space-y-3">
              {okrs.length === 0 ? (
                <div className="p-4 bg-slate-50 rounded-2xl text-xs text-slate-500 text-center font-medium">
                  No custom OKRs created yet. Click "New OKR Goal" to add objectives.
                </div>
              ) : (
                okrs.map((o) => {
                  const pct = Math.min(100, Math.round((o.current_metric / (o.target_metric || 1)) * 100));
                  return (
                    <div key={o.id} className="p-4 bg-slate-50 rounded-2xl border border-slate-200 flex items-center justify-between gap-4 flex-wrap">
                      <div className="min-w-[240px]">
                        <p className="text-sm font-bold text-slate-900">{o.title}</p>
                        <p className="text-xs text-slate-500 mt-0.5">Quarter: {o.quarter} · Metric: {o.current_metric} / {o.target_metric}</p>
                      </div>
                      <div className="flex-1 max-w-xs min-w-[180px]">
                        <div className="flex items-center justify-between text-xs font-bold mb-1">
                          <span className="text-slate-600">Progress</span>
                          <span className="text-indigo-600">{pct}%</span>
                        </div>
                        <div className="h-2.5 bg-slate-200 rounded-full overflow-hidden">
                          <div className="h-full bg-indigo-600 rounded-full transition-all" style={{ width: `${pct}%` }} />
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          )}
        </div>
      </div>
    </AppShell>
  );
}
