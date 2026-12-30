"use client";

import { useEffect, useState } from "react";
import { Target, Star, Loader2, BarChart3, X } from "lucide-react";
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
  { name: "Star Performer", perf: "High", pot: "High" },
  { name: "High Potential", perf: "Medium", pot: "High" },
  { name: "Enigma / Wildcard", perf: "Low", pot: "High" },
  { name: "High Performer", perf: "High", pot: "Medium" },
  { name: "Core Player", perf: "Medium", pot: "Medium" },
  { name: "Diligence Worker", perf: "Low", pot: "Medium" },
  { name: "Solid Professional", perf: "High", pot: "Low" },
  { name: "Effective Staff", perf: "Medium", pot: "Low" },
  { name: "Underperformer", perf: "Low", pot: "Low" },
];

export default function PerformancePage() {
  const [okrs, setOkrs] = useState<OKR[]>([]);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [loading, setLoading] = useState(true);
  const [showOkrModal, setShowOkrModal] = useState(false);
  const [showReviewModal, setShowReviewModal] = useState(false);

  const [okrForm, setOkrForm] = useState({ title: "", targetMetric: "100", currentMetric: "25", quarter: "Q4-2026" });
  const [reviewForm, setReviewForm] = useState({
    employeeName: "",
    performanceScore: "4.5",
    potentialScore: "4.5",
    category: "Star Performer",
    feedback: "",
  });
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
        setOkrForm({ title: "", targetMetric: "100", currentMetric: "25", quarter: "Q4-2026" });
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
        setReviewForm({ employeeName: "", performanceScore: "4.5", potentialScore: "4.5", category: "Star Performer", feedback: "" });
        fetchPerformanceData();
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AppShell>
      <div className="space-y-5 pb-8">
        {/* Clean Executive Header */}
        <div className="bg-gradient-to-r from-[#1e3a5f] to-[#274c77] text-white rounded-xl p-5 shadow-xs flex items-center justify-between gap-4 flex-wrap">
          <div className="flex items-center gap-3.5">
            <div className="w-10 h-10 rounded-lg bg-white/10 border border-white/15 flex items-center justify-center shrink-0 text-blue-100">
              <BarChart3 className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-lg font-bold text-white tracking-tight">Performance &amp; Goals</h1>
              <p className="text-xs text-blue-100/80 mt-0.5">Track quarterly OKRs and employee talent evaluations</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setShowOkrModal(true)}
              className="bg-white hover:bg-blue-50 text-[#1e3a5f] text-xs font-semibold px-3.5 py-2 rounded-lg flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <Target className="w-3.5 h-3.5" /> New OKR
            </button>
            <button
              onClick={() => setShowReviewModal(true)}
              className="bg-white/15 hover:bg-white/25 border border-white/20 text-white text-xs font-semibold px-3.5 py-2 rounded-lg flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <Star className="w-3.5 h-3.5" /> Add Review
            </button>
          </div>
        </div>

        {/* 9-Box Talent Matrix */}
        <div className="bg-white rounded-xl p-5 shadow-xs border border-slate-200 space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3 flex-wrap gap-2">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">9-Box Talent Matrix</h2>
              <p className="text-xs text-slate-500">Performance (X-Axis) vs. Potential (Y-Axis)</p>
            </div>
            <span className="text-xs bg-slate-100 text-slate-700 font-medium px-2.5 py-1 rounded-md border border-slate-200">
              Evaluations: {reviews.length}
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {NINE_BOX_CATEGORIES.map((box) => {
              const matched = reviews.filter((r) => r.nine_box_category === box.name);
              return (
                <div
                  key={box.name}
                  className={clsx(
                    "rounded-lg p-3.5 border flex flex-col justify-between min-h-[92px]",
                    matched.length > 0 ? "bg-blue-50/40 border-blue-200" : "bg-slate-50 border-slate-200"
                  )}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-slate-900">{box.name}</span>
                      <span className="text-[10px] font-medium text-slate-500">
                        Pot: {box.pot} · Perf: {box.perf}
                      </span>
                    </div>
                    <p className="text-xs font-medium text-slate-700 mt-2">
                      {matched.length > 0 ? `${matched.length} Employee(s)` : "No evaluations"}
                    </p>
                  </div>
                  {matched.length > 0 && (
                    <div className="text-[11px] text-slate-600 mt-1.5 truncate">
                      {matched.map((m) => m.employee?.name || "Staff").join(", ")}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Company OKR Goals */}
        <div className="bg-white rounded-xl p-5 shadow-xs border border-slate-200 space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <h2 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
              <Target className="w-4 h-4 text-slate-500" /> Company OKRs
            </h2>
            <span className="text-xs font-medium text-slate-600 bg-slate-100 px-2.5 py-1 rounded-md border border-slate-200">
              Q4-2026
            </span>
          </div>

          {loading ? (
            <div className="py-6 text-center text-xs text-slate-400 flex items-center justify-center gap-2">
              <Loader2 className="w-4 h-4 animate-spin text-slate-500" /> Loading OKRs...
            </div>
          ) : (
            <div className="space-y-2.5">
              {okrs.length === 0 ? (
                <div className="p-6 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-500 text-center">
                  No OKRs created yet. Click &ldquo;New OKR&rdquo; to add an objective.
                </div>
              ) : (
                okrs.map((o) => {
                  const pct = Math.min(100, Math.round((o.current_metric / (o.target_metric || 1)) * 100));
                  return (
                    <div
                      key={o.id}
                      className="p-4 bg-slate-50 rounded-lg border border-slate-200 flex items-center justify-between gap-4 flex-wrap"
                    >
                      <div className="min-w-[220px]">
                        <p className="text-sm font-semibold text-slate-900">{o.title}</p>
                        <p className="text-xs text-slate-500 mt-0.5">
                          {o.quarter} · {o.current_metric} / {o.target_metric}
                        </p>
                      </div>
                      <div className="flex-1 max-w-xs min-w-[180px]">
                        <div className="flex items-center justify-between text-xs font-medium mb-1">
                          <span className="text-slate-600">Progress</span>
                          <span className="text-slate-900 font-semibold">{pct}%</span>
                        </div>
                        <div className="h-2 bg-slate-200 rounded-full overflow-hidden">
                          <div className="h-full bg-[#1e3a5f] rounded-full transition-all" style={{ width: `${pct}%` }} />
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

      {/* New OKR Modal */}
      {showOkrModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <form onSubmit={handleCreateOkr} className="bg-white rounded-xl border border-slate-200 shadow-xl w-full max-w-md overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900">New OKR Goal</h3>
              <button type="button" onClick={() => setShowOkrModal(false)} className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-3.5 text-xs">
              <div>
                <label className="font-medium text-slate-700 block mb-1">Objective Title</label>
                <input
                  required
                  value={okrForm.title}
                  onChange={(e) => setOkrForm({ ...okrForm, title: e.target.value })}
                  placeholder="e.g. Increase on-time attendance to 95%"
                  className="w-full border border-slate-200 rounded-lg px-3 py-2 outline-none focus:border-blue-500"
                />
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="font-medium text-slate-700 block mb-1">Quarter</label>
                  <input
                    value={okrForm.quarter}
                    onChange={(e) => setOkrForm({ ...okrForm, quarter: e.target.value })}
                    className="w-full border border-slate-200 rounded-lg px-3 py-2 outline-none focus:border-blue-500"
                  />
                </div>
                <div>
                  <label className="font-medium text-slate-700 block mb-1">Current</label>
                  <input
                    type="number"
                    value={okrForm.currentMetric}
                    onChange={(e) => setOkrForm({ ...okrForm, currentMetric: e.target.value })}
                    className="w-full border border-slate-200 rounded-lg px-3 py-2 outline-none focus:border-blue-500"
                  />
                </div>
                <div>
                  <label className="font-medium text-slate-700 block mb-1">Target</label>
                  <input
                    type="number"
                    value={okrForm.targetMetric}
                    onChange={(e) => setOkrForm({ ...okrForm, targetMetric: e.target.value })}
                    className="w-full border border-slate-200 rounded-lg px-3 py-2 outline-none focus:border-blue-500"
                  />
                </div>
              </div>
            </div>
            <div className="px-5 py-3 bg-slate-50 border-t border-slate-200 flex justify-end gap-2">
              <button type="button" onClick={() => setShowOkrModal(false)} className="px-3.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-200/70 rounded-lg cursor-pointer">
                Cancel
              </button>
              <button type="submit" disabled={submitting} className="px-4 py-1.5 text-xs font-semibold bg-[#1e3a5f] hover:bg-[#274c77] text-white rounded-lg cursor-pointer disabled:opacity-50">
                {submitting ? "Saving..." : "Save OKR"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Add Review Modal */}
      {showReviewModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <form onSubmit={handleCreateReview} className="bg-white rounded-xl border border-slate-200 shadow-xl w-full max-w-md overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900">Add Performance Review</h3>
              <button type="button" onClick={() => setShowReviewModal(false)} className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-3.5 text-xs">
              <div>
                <label className="font-medium text-slate-700 block mb-1">Employee Name</label>
                <input
                  required
                  value={reviewForm.employeeName}
                  onChange={(e) => setReviewForm({ ...reviewForm, employeeName: e.target.value })}
                  placeholder="Employee full name"
                  className="w-full border border-slate-200 rounded-lg px-3 py-2 outline-none focus:border-blue-500"
                />
              </div>
              <div>
                <label className="font-medium text-slate-700 block mb-1">9-Box Category</label>
                <select
                  value={reviewForm.category}
                  onChange={(e) => setReviewForm({ ...reviewForm, category: e.target.value })}
                  className="w-full border border-slate-200 rounded-lg px-3 py-2 bg-white outline-none focus:border-blue-500"
                >
                  {NINE_BOX_CATEGORIES.map((c) => (
                    <option key={c.name} value={c.name}>{c.name}</option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-medium text-slate-700 block mb-1">Performance (1–5)</label>
                  <input
                    type="number"
                    step="0.1"
                    min="1"
                    max="5"
                    value={reviewForm.performanceScore}
                    onChange={(e) => setReviewForm({ ...reviewForm, performanceScore: e.target.value })}
                    className="w-full border border-slate-200 rounded-lg px-3 py-2 outline-none focus:border-blue-500"
                  />
                </div>
                <div>
                  <label className="font-medium text-slate-700 block mb-1">Potential (1–5)</label>
                  <input
                    type="number"
                    step="0.1"
                    min="1"
                    max="5"
                    value={reviewForm.potentialScore}
                    onChange={(e) => setReviewForm({ ...reviewForm, potentialScore: e.target.value })}
                    className="w-full border border-slate-200 rounded-lg px-3 py-2 outline-none focus:border-blue-500"
                  />
                </div>
              </div>
              <div>
                <label className="font-medium text-slate-700 block mb-1">Feedback</label>
                <textarea
                  rows={3}
                  value={reviewForm.feedback}
                  onChange={(e) => setReviewForm({ ...reviewForm, feedback: e.target.value })}
                  placeholder="Summary of performance and key results"
                  className="w-full border border-slate-200 rounded-lg px-3 py-2 outline-none focus:border-blue-500"
                />
              </div>
            </div>
            <div className="px-5 py-3 bg-slate-50 border-t border-slate-200 flex justify-end gap-2">
              <button type="button" onClick={() => setShowReviewModal(false)} className="px-3.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-200/70 rounded-lg cursor-pointer">
                Cancel
              </button>
              <button type="submit" disabled={submitting} className="px-4 py-1.5 text-xs font-semibold bg-[#1e3a5f] hover:bg-[#274c77] text-white rounded-lg cursor-pointer disabled:opacity-50">
                {submitting ? "Saving..." : "Save Review"}
              </button>
            </div>
          </form>
        </div>
      )}
    </AppShell>
  );
}
