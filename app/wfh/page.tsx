"use client";

import { useEffect, useMemo, useState } from "react";
import {
  Laptop, Home, CheckCircle2, Clock, XCircle, Search, Filter,
  Paperclip, FileText, Send, Loader2, Sparkles, AlertCircle, MessageSquare,
  BarChart3, PieChart as PieIcon, Plus, Check, X, ShieldAlert, ArrowRight
} from "lucide-react";
import { ResponsiveContainer, PieChart, Pie, Cell, Tooltip, BarChart, Bar, XAxis, YAxis } from "recharts";
import AppShell from "@/components/AppShell";
import MetricCard from "@/components/MetricCard";
import ChartTooltip from "@/components/ui/ChartTooltip";
import { useStore } from "@/lib/store";
import { csrfHeaders } from "@/lib/csrf-client";
import { useToast } from "@/components/ui/Toast";

type WfhRequest = {
  id: string;
  user_id: string;
  date: string;
  reason: string;
  status: "Pending" | "Approved" | "Rejected";
  proof_url?: string | null;
  review_note?: string | null;
  approved_at?: string | null;
  created_at: string;
  requester?: {
    id?: string;
    name: string;
    department?: string;
    title?: string;
  } | null;
};

const STATUS_COLORS = {
  Approved: "#10b981",
  Pending: "#f59e0b",
  Rejected: "#ef4444",
};

export default function WfhPage() {
  const { profile } = useStore();
  const { toast } = useToast();

  const [requests, setRequests] = useState<WfhRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [filterStatus, setFilterStatus] = useState<string>("ALL");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [highlightId, setHighlightId] = useState<string | null>(null);

  useEffect(() => {
    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      const id = params.get("id");
      const status = params.get("status");
      if (id) setHighlightId(id);
      if (status && ["Pending", "Approved", "Rejected"].includes(status)) {
        setFilterStatus(status);
      } else if (id) {
        setFilterStatus("ALL");
      }
    }
  }, []);

  // Submit Modal state
  const [showSubmitModal, setShowSubmitModal] = useState(false);
  const [wfhDate, setWfhDate] = useState<string>(new Date().toISOString().slice(0, 10));
  const [wfhReason, setWfhReason] = useState<string>("");
  const [proofFile, setProofFile] = useState<File | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Review Modal state (Approve / Reject with message note)
  const [reviewTarget, setReviewTarget] = useState<{ req: WfhRequest; approve: boolean } | null>(null);
  const [reviewNote, setReviewNote] = useState("");
  const [reviewing, setReviewing] = useState(false);
  const [previewTargetModal, setPreviewTargetModal] = useState<{ fileName?: string; imageUrl?: string } | null>(null);

  const isHrOrAdmin = profile && ["hr_director", "hr_admin", "super_admin", "system_admin", "admin", "hr"].includes(profile.role);

  const fetchRequests = async () => {
    try {
      const res = await fetch("/api/wfh", { credentials: "include" });
      if (res.ok) {
        const data = await res.json();
        setRequests(data.requests || []);
      } else {
        setRequests([]);
      }
    } catch {
      setRequests([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchRequests();
  }, []);

  // Compute Metrics
  const totalCount = requests.length;
  const approvedCount = requests.filter((r) => r.status === "Approved").length;
  const pendingCount = requests.filter((r) => r.status === "Pending").length;
  const rejectedCount = requests.filter((r) => r.status === "Rejected").length;

  // Donut Chart Data
  const donutData = useMemo(() => {
    return [
      { name: "Approved", value: approvedCount, color: STATUS_COLORS.Approved },
      { name: "Pending", value: pendingCount, color: STATUS_COLORS.Pending },
      { name: "Rejected", value: rejectedCount, color: STATUS_COLORS.Rejected },
    ].filter((d) => d.value > 0);
  }, [approvedCount, pendingCount, rejectedCount]);

  // Department Breakdown Bar Chart Data
  const deptBarData = useMemo(() => {
    const counts: Record<string, { approved: number; pending: number; rejected: number }> = {};
    for (const req of requests) {
      const dept = req.requester?.department || "General";
      if (!counts[dept]) counts[dept] = { approved: 0, pending: 0, rejected: 0 };
      if (req.status === "Approved") counts[dept].approved++;
      else if (req.status === "Pending") counts[dept].pending++;
      else if (req.status === "Rejected") counts[dept].rejected++;
    }
    return Object.entries(counts).map(([name, data]) => ({
      name,
      ...data,
    }));
  }, [requests]);

  // Filtered Requests
  const filteredRequests = useMemo(() => {
    return requests.filter((r) => {
      const matchesStatus = filterStatus === "ALL" || r.status === filterStatus;
      const query = searchQuery.trim().toLowerCase();
      const requesterName = r.requester?.name || "Employee";
      const matchesQuery =
        !query ||
        requesterName.toLowerCase().includes(query) ||
        r.reason.toLowerCase().includes(query) ||
        r.date.includes(query);
      return matchesStatus && matchesQuery;
    });
  }, [requests, filterStatus, searchQuery]);

  async function handleSubmitWfh(e: React.FormEvent) {
    e.preventDefault();
    if (!wfhReason.trim()) return;
    setSubmitting(true);
    try {
      let uploadedProofUrl: string | null = null;
      if (proofFile) {
        uploadedProofUrl = await new Promise<string>((resolve) => {
          const reader = new FileReader();
          reader.onloadend = () => resolve(reader.result as string);
          reader.readAsDataURL(proofFile);
        });
      }

      const fullReason = wfhReason.trim() + (proofFile ? ` [Attached proof: ${proofFile.name}]` : "");
      const res = await fetch("/api/wfh", {
        method: "POST",
        headers: csrfHeaders(),
        credentials: "include",
        body: JSON.stringify({ date: wfhDate, reason: fullReason, proof_url: uploadedProofUrl }),
      });
      const data = await res.json();
      if (res.ok) {
        toast({ variant: "success", title: "WFH request submitted successfully!" });
        setShowSubmitModal(false);
        setWfhReason("");
        setProofFile(null);
        fetchRequests();
      } else {
        toast({ variant: "error", title: data.error || "Could not submit WFH request" });
      }
    } catch {
      toast({ variant: "error", title: "Network error submitting request" });
    } finally {
      setSubmitting(false);
    }
  }

  async function handleActionSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!reviewTarget) return;
    setReviewing(true);
    try {
      const res = await fetch(`/api/wfh/${reviewTarget.req.id}`, {
        method: "PATCH",
        headers: csrfHeaders(),
        credentials: "include",
        body: JSON.stringify({ approve: reviewTarget.approve, review_note: reviewNote }),
      });
      const data = await res.json();
      if (res.ok) {
        toast({
          variant: "success",
          title: `WFH Request ${reviewTarget.approve ? "Approved" : "Rejected"} successfully!`,
        });
        setReviewTarget(null);
        setReviewNote("");
        fetchRequests();
      } else {
        toast({ variant: "error", title: data.error || "Could not update WFH request" });
      }
    } catch {
      toast({ variant: "error", title: "Network error processing decision" });
    } finally {
      setReviewing(false);
    }
  }

  return (
    <AppShell>
      <div className="space-y-6 max-w-7xl mx-auto pb-12">
        
        {/* Calm Solid Header */}
        <div className="bg-slate-800 text-white rounded-xl p-5 border border-slate-700 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-300">
              {isHrOrAdmin ? "Remote Work Management" : "Remote Work Portal"}
            </span>
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight">
              {isHrOrAdmin ? "WFH Applications" : "My WFH Applications"}
            </h1>
            <p className="text-xs text-slate-300">
              {isHrOrAdmin
                ? "Review and approve employee remote work requests."
                : "Submit Work From Home applications and track approval status."}
            </p>
          </div>
          <button
            onClick={() => setShowSubmitModal(true)}
            className="self-start md:self-auto inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white font-semibold text-xs transition-colors shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4" /> Apply for WFH
          </button>
        </div>

        {/* Executive HR Analytics & KPI Cards (Only visible to HR Directors, HR Admins, System Admins & Super Admins) */}
        {isHrOrAdmin && (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-5">
              <MetricCard
                label="Total WFH Requests"
                value={loading ? "…" : String(totalCount)}
                sub="All-time applications"
                delta="Company-wide queue"
                progress={100}
                gradient="bg-gradient-to-br from-cyan-400 to-blue-600"
                accent="border-t-cyan-500"
                tint="bg-gradient-to-br from-cyan-100 to-cyan-50"
                icon={Laptop}
              />
              <MetricCard
                label="Approved WFH"
                value={loading ? "…" : String(approvedCount)}
                sub={totalCount > 0 ? `${Math.round((approvedCount / totalCount) * 100)}% approval rate` : "0%"}
                delta="Active remote clearance"
                progress={totalCount > 0 ? (approvedCount / totalCount) * 100 : 0}
                gradient="bg-gradient-to-br from-emerald-400 to-teal-600"
                accent="border-t-emerald-500"
                tint="bg-gradient-to-br from-emerald-100 to-emerald-50"
                icon={CheckCircle2}
              />
              <MetricCard
                label="Pending HR Approval"
                value={loading ? "…" : String(pendingCount)}
                sub="Awaiting decision"
                delta="Action required"
                progress={totalCount > 0 ? (pendingCount / totalCount) * 100 : 0}
                gradient="bg-gradient-to-br from-amber-400 to-orange-500"
                accent="border-t-amber-500"
                tint="bg-gradient-to-br from-amber-100 to-amber-50"
                icon={Clock}
              />
              <MetricCard
                label="Rejected Requests"
                value={loading ? "…" : String(rejectedCount)}
                sub="Declined with reasons"
                delta="Reviewed items"
                progress={totalCount > 0 ? (rejectedCount / totalCount) * 100 : 0}
                gradient="bg-gradient-to-br from-rose-400 to-red-500"
                accent="border-t-rose-500"
                tint="bg-gradient-to-br from-rose-100 to-rose-50"
                icon={XCircle}
              />
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
              <div className="lg:col-span-2 bg-gradient-to-br from-white to-cyan-50/50 rounded-3xl p-6 shadow-premium ring-1 ring-slate-200/70 border-t-[3px] border-t-cyan-500">
                <div className="flex items-center justify-between mb-4">
                  <div>
                    <h3 className="font-bold text-slate-900 flex items-center gap-2 text-base">
                      <BarChart3 className="w-4 h-4 text-cyan-600" /> WFH Requests by Department
                    </h3>
                    <p className="text-xs text-slate-500 mt-0.5">Departmental distribution of remote work requests</p>
                  </div>
                  <span className="text-xs font-semibold text-cyan-700 bg-cyan-100 px-3 py-1 rounded-full">
                    {deptBarData.length} Departments
                  </span>
                </div>
                <div className="h-48 mt-2">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={deptBarData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                      <XAxis dataKey="name" tick={{ fontSize: 11, fill: "#475569" }} axisLine={false} tickLine={false} />
                      <YAxis tick={{ fontSize: 10, fill: "#94a3b8" }} axisLine={false} tickLine={false} width={28} allowDecimals={false} />
                      <Tooltip content={<ChartTooltip formatter={(v) => `${v} request(s)`} />} cursor={{ fill: "#f1f5f9" }} />
                      <Bar dataKey="approved" name="Approved" fill="#10b981" radius={[4, 4, 0, 0]} stackId="a" />
                      <Bar dataKey="pending" name="Pending" fill="#f59e0b" radius={[4, 4, 0, 0]} stackId="a" />
                      <Bar dataKey="rejected" name="Rejected" fill="#ef4444" radius={[4, 4, 0, 0]} stackId="a" />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="bg-gradient-to-br from-white to-indigo-50/50 rounded-3xl p-6 shadow-premium ring-1 ring-slate-200/70 border-t-[3px] border-t-indigo-500 flex flex-col justify-between">
                <div>
                  <h3 className="font-bold text-slate-900 flex items-center gap-2 text-base">
                    <PieIcon className="w-4 h-4 text-indigo-600" /> WFH Status Breakdown
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">Overall clearance ratio</p>
                </div>
                <div className="relative h-44 flex items-center justify-center">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie data={donutData} dataKey="value" nameKey="name" innerRadius={48} outerRadius={72} paddingAngle={4} cornerRadius={6}>
                        {donutData.map((d, i) => (
                          <Cell key={i} fill={d.color} />
                        ))}
                      </Pie>
                      <Tooltip content={<ChartTooltip formatter={(v) => `${v} request(s)`} />} />
                    </PieChart>
                  </ResponsiveContainer>
                  <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none text-center">
                    <span className="text-2xl font-black text-slate-900">{totalCount}</span>
                    <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Total</span>
                  </div>
                </div>
                <div className="grid grid-cols-3 gap-1.5 text-center text-xs pt-2 border-t border-slate-100">
                  <div className="bg-emerald-50 border border-emerald-100 p-1.5 rounded-xl">
                    <span className="block text-[10px] text-emerald-700 font-bold uppercase">Approved</span>
                    <span className="text-sm font-extrabold text-emerald-900">{approvedCount}</span>
                  </div>
                  <div className="bg-amber-50 border border-amber-100 p-1.5 rounded-xl">
                    <span className="block text-[10px] text-amber-700 font-bold uppercase">Pending</span>
                    <span className="text-sm font-extrabold text-amber-900">{pendingCount}</span>
                  </div>
                  <div className="bg-rose-50 border border-rose-100 p-1.5 rounded-xl">
                    <span className="block text-[10px] text-rose-700 font-bold uppercase">Rejected</span>
                    <span className="text-sm font-extrabold text-rose-900">{rejectedCount}</span>
                  </div>
                </div>
              </div>
            </div>
          </>
        )}

        {/* Requests Management Table & Filter Hub */}
        <div className="bg-white rounded-3xl p-6 shadow-premium border border-slate-200 space-y-4">
          
          {/* Controls Bar */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100">
            <div className="flex items-center gap-2">
              <Laptop className="w-5 h-5 text-cyan-600" />
              <h2 className="font-bold text-slate-900 text-base">
                {isHrOrAdmin ? "Company WFH Applications Roster" : "My WFH Applications History"}
              </h2>
            </div>
            
            <div className="flex items-center gap-2.5 flex-wrap">
              {/* Status Filter Tabs */}
              <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-2xl">
                {["ALL", "Pending", "Approved", "Rejected"].map((st) => (
                  <button
                    key={st}
                    onClick={() => setFilterStatus(st)}
                    className={`text-xs font-semibold px-3 py-1.5 rounded-xl transition-all ${
                      filterStatus === st
                        ? "bg-white text-slate-900 shadow-sm"
                        : "text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    {st === "ALL" ? `All (${totalCount})` : st}
                  </button>
                ))}
              </div>

              {/* Search Bar */}
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search applicant or reason..."
                  className="text-xs pl-8 pr-3 py-1.5 border border-slate-200 rounded-2xl outline-none focus:border-cyan-500 w-full sm:w-48 bg-slate-50 focus:bg-white transition-all"
                />
              </div>
            </div>
          </div>

          {/* Table */}
          {loading ? (
            <div className="py-12 text-center text-slate-400 flex items-center justify-center">
              <Loader2 className="w-5 h-5 animate-spin mr-2" /> Loading WFH applications...
            </div>
          ) : filteredRequests.length === 0 ? (
            <div className="py-12 text-center text-slate-500 bg-slate-50 rounded-2xl border border-slate-100">
              <p className="text-xs font-semibold">No WFH requests match your filter.</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500 font-semibold uppercase text-[10px] tracking-wider bg-slate-50/70">
                    <th className="py-3 px-4 rounded-l-xl">Employee</th>
                    <th className="py-3 px-4">WFH Date</th>
                    <th className="py-3 px-4">Reason &amp; Document Proof</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4">Approval Note / Reason</th>
                    <th className="py-3 px-4 text-right rounded-r-xl">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredRequests.map((req) => {
                    const proofMatch = req.reason.match(/\[Attached proof:\s*(.*?)\]/i);
                    const attachedFileName = proofMatch ? proofMatch[1] : null;

                    const realProofUrl = req.proof_url && req.proof_url.trim() ? req.proof_url : null;
                    const hasProof = Boolean(realProofUrl || attachedFileName);
                    const cleanReason = req.reason.replace(/\[Attached proof:.*?\]/g, "").trim();
                    const isHighlighted = req.id === highlightId;
                    return (
                      <tr
                        key={req.id}
                        className={`transition-all duration-300 ${
                          isHighlighted
                            ? "bg-amber-50/90 border-l-4 border-l-amber-500 shadow-sm ring-2 ring-amber-400/50"
                            : "hover:bg-slate-50/80"
                        }`}
                      >
                        {/* Employee */}
                        <td className="py-3.5 px-4">
                          <div className="font-bold text-slate-900">{req.requester?.name || "Employee"}</div>
                          <div className="text-[11px] text-slate-500">{req.requester?.title || "Staff"} · <span className="text-cyan-600 font-semibold">{req.requester?.department || "General"}</span></div>
                        </td>

                        {/* Date */}
                        <td className="py-3.5 px-4 font-semibold text-slate-800 shrink-0">
                          {req.date}
                        </td>

                        {/* Reason & Proof */}
                        <td className="py-3.5 px-4 max-w-xs">
                          <p className="text-slate-700 line-clamp-2 leading-relaxed font-medium">{cleanReason || req.reason}</p>
                          {hasProof && (
                            <div className="mt-2 flex items-center gap-2">
                              <button
                                onClick={() => setPreviewTargetModal({ fileName: attachedFileName || undefined, imageUrl: realProofUrl || undefined })}
                                className="inline-flex items-center gap-1.5 text-[10px] font-black uppercase tracking-wider text-cyan-900 bg-cyan-100 hover:bg-cyan-200 border border-cyan-300 px-3 py-1.5 rounded-xl transition-all cursor-pointer shadow-xs group"
                                title="View attached document proof"
                              >
                                <Paperclip className="w-3.5 h-3.5 text-cyan-700 group-hover:scale-110 transition-transform" />
                                <span>{realProofUrl ? "📷 View Live Image Proof" : `📎 View Attached Proof`}</span>
                              </button>
                            </div>
                          )}
                        </td>

                        {/* Status Badge */}
                        <td className="py-3.5 px-4">
                          <span
                            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold ${
                              req.status === "Approved"
                                ? "bg-emerald-100 text-emerald-800 border border-emerald-200"
                                : req.status === "Rejected"
                                ? "bg-rose-100 text-rose-800 border border-rose-200"
                                : "bg-amber-100 text-amber-800 border border-amber-200"
                            }`}
                          >
                            {req.status === "Approved" && <CheckCircle2 className="w-3 h-3" />}
                            {req.status === "Pending" && <Clock className="w-3 h-3" />}
                            {req.status === "Rejected" && <XCircle className="w-3 h-3" />}
                            {req.status}
                          </span>
                        </td>

                        {/* Approval Note / Message */}
                        <td className="py-3.5 px-4 max-w-xs">
                          {req.review_note ? (
                            <div className="p-2 rounded-xl bg-slate-50 border border-slate-200 text-slate-700 text-[11px] flex items-start gap-1.5">
                              <MessageSquare className="w-3.5 h-3.5 text-cyan-600 shrink-0 mt-0.5" />
                              <span className="italic">"{req.review_note}"</span>
                            </div>
                          ) : (
                            <span className="text-slate-400 italic text-[11px]">No reviewer note</span>
                          )}
                        </td>

                        {/* Actions */}
                        <td className="py-3.5 px-4 text-right">
                          {req.status === "Pending" && isHrOrAdmin ? (
                            <div className="flex items-center justify-end gap-1.5">
                              <button
                                onClick={() => setReviewTarget({ req, approve: true })}
                                className="btn-press px-2.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-[11px] inline-flex items-center gap-1 shadow-xs"
                              >
                                <Check className="w-3 h-3" /> Approve
                              </button>
                              <button
                                onClick={() => setReviewTarget({ req, approve: false })}
                                className="btn-press px-2.5 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-semibold text-[11px] inline-flex items-center gap-1 shadow-xs"
                              >
                                <X className="w-3 h-3" /> Reject
                              </button>
                            </div>
                          ) : (
                            <span className="text-[11px] font-semibold text-slate-400">
                              {req.status === "Approved" ? "Authorized" : req.status === "Rejected" ? "Closed" : "Pending"}
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

      </div>

      {/* Submit WFH Modal */}
      {showSubmitModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-slate-900/60" onClick={() => setShowSubmitModal(false)} />
          <div className="relative bg-white rounded-3xl p-6 sm:p-7 w-full max-w-lg shadow-2xl border border-slate-200 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <div className="w-9 h-9 rounded-2xl bg-cyan-100 text-cyan-700 flex items-center justify-center font-bold">
                  <Laptop className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-bold text-slate-900 text-base">Request Work From Home</h3>
                  <p className="text-xs text-slate-500">Submit date and proof attachment for HR approval</p>
                </div>
              </div>
              <button onClick={() => setShowSubmitModal(false)} className="p-1.5 text-slate-400 hover:text-slate-600 rounded-full">
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmitWfh} className="space-y-4 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">WFH Date <span className="text-rose-500">*</span></label>
                <input
                  type="date"
                  required
                  value={wfhDate}
                  min={new Date().toISOString().slice(0, 10)}
                  onChange={(e) => setWfhDate(e.target.value)}
                  className="w-full text-xs px-3.5 py-2.5 border border-slate-200 rounded-2xl outline-none focus:border-cyan-500 focus:ring-2 focus:ring-cyan-500/20"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Reason for WFH Request <span className="text-rose-500">*</span></label>
                <textarea
                  required
                  rows={3}
                  value={wfhReason}
                  onChange={(e) => setWfhReason(e.target.value)}
                  placeholder="e.g. ISP maintenance at office, Family medical care, Client remote task..."
                  className="w-full text-xs p-3 border border-slate-200 rounded-2xl outline-none focus:border-cyan-500 focus:ring-2 focus:ring-cyan-500/20"
                />
              </div>

              {/* Proof Document Upload */}
              <div>
                <label className="block font-semibold text-slate-700 mb-1 flex items-center justify-between">
                  <span className="flex items-center gap-1.5">
                    <Paperclip className="w-3.5 h-3.5 text-cyan-600" />
                    Attach Document / Proof
                  </span>
                  <span className="text-[10px] text-slate-400 font-normal">Optional</span>
                </label>
                {proofFile ? (
                  <div className="flex items-center justify-between p-2.5 bg-cyan-50 border border-cyan-200 rounded-2xl">
                    <div className="flex items-center gap-2 min-w-0">
                      <FileText className="w-4 h-4 text-cyan-600 shrink-0" />
                      <span className="font-semibold text-slate-800 truncate text-[11px]">{proofFile.name}</span>
                    </div>
                    <button type="button" onClick={() => setProofFile(null)} className="p-1 text-slate-400 hover:text-slate-600">
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ) : (
                  <label className="flex items-center justify-center gap-2 p-3 border-2 border-dashed border-slate-200 hover:border-cyan-400 rounded-2xl cursor-pointer bg-slate-50/50 hover:bg-cyan-50/30 transition-colors group">
                    <Paperclip className="w-4 h-4 text-slate-400 group-hover:text-cyan-600" />
                    <span className="text-[11px] font-medium text-slate-600 group-hover:text-cyan-600">Upload document proof (PDF, PNG, JPG)</span>
                    <input
                      type="file"
                      accept="image/*,.pdf,.doc,.docx"
                      onChange={(e) => {
                        if (e.target.files && e.target.files[0]) setProofFile(e.target.files[0]);
                      }}
                      className="hidden"
                    />
                  </label>
                )}
              </div>

              <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2">
                <button type="button" onClick={() => setShowSubmitModal(false)} className="px-4 py-2 rounded-full border border-slate-200 text-slate-600 font-semibold">Cancel</button>
                <button type="submit" disabled={submitting} className="btn-press flex items-center gap-2 px-5 py-2 rounded-full bg-cyan-600 hover:bg-cyan-700 text-white font-semibold shadow-md disabled:opacity-50">
                  {submitting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
                  Submit Application
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Decision Review Note Modal */}
      {reviewTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-slate-900/60" onClick={() => setReviewTarget(null)} />
          <div className="relative bg-white rounded-3xl p-6 sm:p-7 w-full max-w-md shadow-2xl border border-slate-200 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <div className={`w-9 h-9 rounded-2xl flex items-center justify-center font-bold text-white ${
                  reviewTarget.approve ? "bg-emerald-600" : "bg-rose-600"
                }`}>
                  {reviewTarget.approve ? <Check className="w-5 h-5" /> : <X className="w-5 h-5" />}
                </div>
                <div>
                  <h3 className="font-bold text-slate-900 text-base">
                    {reviewTarget.approve ? "Approve" : "Reject"} WFH Request
                  </h3>
                  <p className="text-xs text-slate-500">Applicant: {reviewTarget.req.requester?.name || "Employee"}</p>
                </div>
              </div>
              <button onClick={() => setReviewTarget(null)} className="p-1.5 text-slate-400 hover:text-slate-600 rounded-full">
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleActionSubmit} className="space-y-4 text-xs">
              <div className="p-3 rounded-2xl bg-slate-50 border border-slate-200">
                <p className="font-semibold text-slate-800">Date: {reviewTarget.req.date}</p>
                <p className="text-slate-600 mt-1">Reason: "{reviewTarget.req.reason}"</p>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  {reviewTarget.approve ? "Approval Message / Note for Employee" : "Rejection Reason & Feedback"}
                </label>
                <textarea
                  rows={3}
                  value={reviewNote}
                  onChange={(e) => setReviewNote(e.target.value)}
                  placeholder={
                    reviewTarget.approve
                      ? "e.g. Approved. Please ensure Slack responsiveness during working hours."
                      : "e.g. Rejected due to scheduled client meeting on-site."
                  }
                  className="w-full text-xs p-3 border border-slate-200 rounded-2xl outline-none focus:border-cyan-500 focus:ring-2 focus:ring-cyan-500/20"
                />
              </div>

              <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2">
                <button type="button" onClick={() => setReviewTarget(null)} className="px-4 py-2 rounded-full border border-slate-200 text-slate-600 font-semibold">Cancel</button>
                <button
                  type="submit"
                  disabled={reviewing}
                  className={`btn-press flex items-center gap-2 px-5 py-2 rounded-full text-white font-semibold shadow-md disabled:opacity-50 ${
                    reviewTarget.approve ? "bg-emerald-600 hover:bg-emerald-700" : "bg-rose-600 hover:bg-rose-700"
                  }`}
                >
                  {reviewing && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  Confirm {reviewTarget.approve ? "Approval" : "Rejection"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Image Proof Preview Modal */}
      {previewTargetModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 animate-in fade-in">
          <div className="bg-white rounded-3xl p-6 max-w-2xl w-full shadow-2xl border border-slate-200 space-y-4 text-center">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <Paperclip className="w-5 h-5 text-cyan-600" />
                <h3 className="font-bold text-slate-900 text-sm">WFH Document / Image Proof Verification</h3>
              </div>
              <button onClick={() => setPreviewTargetModal(null)} className="text-slate-400 hover:text-slate-600 p-1 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>

            {previewTargetModal.imageUrl ? (
              <div className="relative rounded-2xl overflow-hidden border border-slate-200 max-h-[70vh] bg-slate-950 flex items-center justify-center p-2">
                <img
                  src={previewTargetModal.imageUrl}
                  alt="Live WFH Uploaded Proof"
                  className="max-h-[65vh] w-auto object-contain rounded-xl"
                />
              </div>
            ) : (
              <div className="p-8 rounded-2xl bg-cyan-50/70 border border-cyan-200 text-center space-y-3">
                <div className="w-12 h-12 rounded-2xl bg-cyan-600 text-white flex items-center justify-center mx-auto shadow-md">
                  <FileText className="w-6 h-6" />
                </div>
                <div className="space-y-1">
                  <h4 className="font-extrabold text-slate-900 text-sm">
                    {previewTargetModal.fileName || "WFH Document Proof"}
                  </h4>
                  <p className="text-xs text-slate-500 max-w-md mx-auto">
                    Verified proof attachment registered during employee remote work submission.
                  </p>
                </div>
              </div>
            )}

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                onClick={() => setPreviewTargetModal(null)}
                className="btn-press px-5 py-2 bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold rounded-xl cursor-pointer"
              >
                Close Preview
              </button>
            </div>
          </div>
        </div>
      )}

    </AppShell>
  );
}
