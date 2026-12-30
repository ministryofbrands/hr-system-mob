"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  CalendarClock,
  Check,
  X,
  ArrowRight,
  FileText,
  Paperclip,
  CheckCircle2,
  AlertCircle,
  Clock,
  Sparkles,
  ShieldCheck,
  ChevronDown,
  ChevronUp,
  Download,
  Eye,
  Loader2,
} from "lucide-react";
import { colorForName, initialsFor } from "@/lib/avatarColor";
import { useToast } from "@/components/ui/Toast";
import { csrfHeaders } from "@/lib/csrf-client";

export type LeaveRequestRow = {
  id: string;
  type: string;
  from_date: string;
  to_date: string;
  days: number;
  unpaid_days?: number;
  escalated?: boolean;
  reason: string;
  status: string;
  hr_confirmation_note?: string | null;
  proof_url?: string | null;
  proof_name?: string | null;
  created_at?: string;
  applicant?: {
    name: string;
    department?: string;
    avatar_color?: string;
  } | null;
  confirmedBy?: {
    name: string;
  } | null;
};

type Props = {
  role: "hr_director" | "hr_admin" | "super_admin" | "system_admin" | string;
  requests: LeaveRequestRow[];
  loading?: boolean;
  onRefresh: () => void;
};

export default function GreetingLeaveRequestsCard({
  role,
  requests,
  loading = false,
  onRefresh,
}: Props) {
  const router = useRouter();
  const { toast } = useToast();
  const [filter, setFilter] = useState<"all" | "pending_hr" | "pending_director">("all");
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [noteMap, setNoteMap] = useState<Record<string, string>>({});
  const [showNoteForId, setShowNoteForId] = useState<string | null>(null);
  const [proofModal, setProofModal] = useState<{ url: string; name: string; applicantName: string } | null>(null);

  const pendingRequests = useMemo(() => {
    return requests.filter((r) => {
      const s = (r.status || "").toLowerCase();
      return s.includes("pending");
    });
  }, [requests]);

  const filteredRequests = useMemo(() => {
    if (filter === "pending_hr") {
      return pendingRequests.filter((r) => r.status === "Pending");
    }
    if (filter === "pending_director") {
      return pendingRequests.filter((r) => r.status === "Pending Director Approval");
    }
    return pendingRequests;
  }, [pendingRequests, filter]);

  const pendingHrCount = useMemo(() => {
    return pendingRequests.filter((r) => r.status === "Pending").length;
  }, [pendingRequests]);

  const pendingDirectorCount = useMemo(() => {
    return pendingRequests.filter((r) => r.status === "Pending Director Approval").length;
  }, [pendingRequests]);

  const canConfirm = role === "hr_admin" || role === "hr_director" || role === "super_admin" || role === "system_admin";
  const canDecide = role === "hr_director" || role === "super_admin" || role === "system_admin" || role === "hr_admin";

  async function handleAction(r: LeaveRequestRow, action: "confirm" | "approve" | "reject") {
    setBusyId(r.id);
    const reviewNote = noteMap[r.id] || "";
    try {
      const res = await fetch(`/api/leave/${r.id}`, {
        method: "PATCH",
        credentials: "include",
        headers: csrfHeaders(),
        body: JSON.stringify({ action, reviewNote }),
      });
      if (res.ok) {
        let title = "Leave request updated";
        if (action === "confirm") title = "Leave confirmed & forwarded";
        if (action === "approve") title = "Leave approved 🎉";
        if (action === "reject") title = "Leave rejected";

        toast({
          variant: action === "reject" ? "info" : "success",
          title,
          description: `Updated request for ${r.applicant?.name || "the employee"}.`,
        });
        setShowNoteForId(null);
        onRefresh();
      } else {
        const data = await res.json().catch(() => ({}));
        toast({
          variant: "error",
          title: "Action failed",
          description: data.error || "Could not process request",
        });
      }
    } catch (err) {
      toast({
        variant: "error",
        title: "Network error",
        description: "Failed to connect to server",
      });
    } finally {
      setBusyId(null);
    }
  }

  function getTypeBadge(type: string) {
    const t = (type || "").toLowerCase();
    if (t.includes("annual")) {
      return "bg-indigo-100 text-indigo-800 border-indigo-200";
    }
    if (t.includes("casual")) {
      return "bg-emerald-100 text-emerald-800 border-emerald-200";
    }
    if (t.includes("medical") || t.includes("sick")) {
      return "bg-rose-100 text-rose-800 border-rose-200";
    }
    return "bg-amber-100 text-amber-800 border-amber-200";
  }

  if (!loading && pendingRequests.length === 0) {
    return (
      <div className="bg-white rounded-xl px-4 py-2.5 border border-slate-200 border-l-4 border-l-amber-500 shadow-sm flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <CalendarClock className="w-4 h-4 text-amber-600 shrink-0" />
          <span className="text-xs font-semibold text-slate-800">Leave Requests</span>
          <span className="text-xs font-medium px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200">
            0 pending
          </span>
        </div>
        <button
          onClick={() => router.push("/approvals")}
          className="text-xs font-semibold text-slate-700 hover:text-slate-900 flex items-center gap-1 cursor-pointer"
        >
          All Approvals <ArrowRight className="w-3.5 h-3.5" />
        </button>
      </div>
    );
  }

  return (
    <div className="bg-white rounded-xl p-5 shadow-sm border border-slate-200 border-t-4 border-t-amber-500 space-y-4">
      {/* Header Bar */}
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-amber-500 flex items-center justify-center text-white">
            <CalendarClock className="w-4 h-4" />
          </div>
          <div className="flex items-center gap-2">
            <h3 className="font-bold text-slate-900 text-sm">
              Pending Leave Requests
            </h3>
            <span className="inline-flex items-center px-2 py-0.5 rounded-md text-xs font-semibold bg-amber-100 text-amber-800">
              {pendingRequests.length}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {/* Quick Filter Tabs */}
          <div className="bg-slate-100 p-0.5 rounded-lg flex items-center gap-1 border border-slate-200">
            <button
              onClick={() => setFilter("all")}
              className={`text-xs font-medium px-2.5 py-1 rounded-md transition-colors ${
                filter === "all"
                  ? "bg-white text-slate-900 font-semibold shadow-2xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              All ({pendingRequests.length})
            </button>
            <button
              onClick={() => setFilter("pending_hr")}
              className={`text-xs font-medium px-2.5 py-1 rounded-md transition-colors ${
                filter === "pending_hr"
                  ? "bg-white text-amber-700 font-semibold shadow-2xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              HR ({pendingHrCount})
            </button>
            <button
              onClick={() => setFilter("pending_director")}
              className={`text-xs font-medium px-2.5 py-1 rounded-md transition-colors ${
                filter === "pending_director"
                  ? "bg-white text-blue-700 font-semibold shadow-2xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              Director ({pendingDirectorCount})
            </button>
          </div>

          <button
            onClick={() => router.push("/approvals")}
            className="text-xs font-semibold px-3 py-1.5 rounded-lg bg-slate-900 text-white hover:bg-slate-800 transition-colors flex items-center gap-1"
          >
            All Approvals <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Leave Request List */}
      {loading ? (
        <div className="p-6 text-center text-slate-400 text-xs flex items-center justify-center gap-2">
          <Loader2 className="w-4 h-4 animate-spin text-amber-500" />
          Loading leave requests...
        </div>
      ) : filteredRequests.length === 0 ? (
        <div className="bg-slate-50 border border-slate-200 rounded-lg p-4 text-center text-xs text-slate-500">
          No requests in this filter.
        </div>
      ) : (
        <div className="space-y-3">
          {filteredRequests.map((r) => {
            const isBusy = busyId === r.id;
            const isExpanded = expandedId === r.id;
            const isDirectorApproval = r.status === "Pending Director Approval";
            const avatarBg = r.applicant?.avatar_color || colorForName(r.applicant?.name);
            const isShowingNoteInput = showNoteForId === r.id;

            return (
              <div
                key={r.id}
                className="bg-slate-50/90 hover:bg-amber-50/30 transition-all rounded-2xl border border-slate-200/80 p-4 space-y-3 shadow-sm hover:border-amber-200"
              >
                <div className="flex items-start justify-between gap-3 flex-wrap sm:flex-nowrap">
                  {/* Left: Applicant info */}
                  <div className="flex items-start gap-3">
                    <div
                      className="w-10 h-10 rounded-full flex items-center justify-center text-white font-extrabold text-sm shrink-0 shadow-sm"
                      style={{ backgroundColor: avatarBg }}
                    >
                      {initialsFor(r.applicant?.name || "?")}
                    </div>
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-bold text-slate-900 text-sm">
                          {r.applicant?.name || "Employee"}
                        </span>
                        {r.applicant?.department && (
                          <span className="text-[11px] font-medium bg-slate-200/80 text-slate-700 rounded-full px-2.5 py-0.5">
                            {r.applicant.department}
                          </span>
                        )}
                        <span
                          className={`text-[11px] font-semibold rounded-full px-2.5 py-0.5 border ${getTypeBadge(
                            r.type
                          )}`}
                        >
                          {r.type} Leave
                        </span>
                        {r.escalated && (
                          <span className="text-[10px] font-bold bg-rose-100 text-rose-700 border border-rose-300 rounded-full px-2 py-0.5">
                            ⚠️ Escalated (&gt;5 days)
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-3 text-xs text-slate-500 mt-1 flex-wrap">
                        <span className="font-medium text-slate-700">
                          📅 {r.from_date} to {r.to_date}
                        </span>
                        <span className="font-bold text-slate-900 bg-white px-2 py-0.5 rounded border border-slate-200">
                          {r.days} {r.days === 1 ? "day" : "days"}
                          {r.unpaid_days && r.unpaid_days > 0 ? ` (${r.unpaid_days} unpaid)` : ""}
                        </span>
                        <span
                          className={`font-semibold rounded-full px-2 py-0.5 text-[10px] uppercase tracking-wider ${
                            isDirectorApproval
                              ? "bg-sky-100 text-sky-800 border border-sky-200"
                              : "bg-amber-100 text-amber-800 border border-amber-200"
                          }`}
                        >
                          {r.status}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Right: Actions */}
                  <div className="flex items-center gap-2 shrink-0 self-start sm:self-center">
                    {r.proof_url && (
                      <button
                        onClick={() =>
                          setProofModal({
                            url: r.proof_url!,
                            name: r.proof_name || "Attachment",
                            applicantName: r.applicant?.name || "Employee",
                          })
                        }
                        className="text-xs font-semibold px-2.5 py-1.5 rounded-xl bg-blue-50 text-blue-700 border border-blue-200 hover:bg-blue-100 transition-colors flex items-center gap-1"
                        title="View attached proof document"
                      >
                        <Paperclip className="w-3.5 h-3.5" /> Proof
                      </button>
                    )}

                    {/* Action buttons based on Role & Status */}
                    {r.status === "Pending" && (role === "hr_admin" || role === "hr_director" || role === "super_admin" || role === "system_admin") && (
                      <button
                        disabled={isBusy}
                        onClick={() => handleAction(r, "confirm")}
                        className="btn-press text-xs font-semibold px-3 py-1.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white transition-colors flex items-center gap-1 shadow-sm disabled:opacity-50"
                        title="Forward to HR Director with optional note"
                      >
                        {isBusy ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <ShieldCheck className="w-3.5 h-3.5" />
                        )}
                        Confirm &amp; Forward
                      </button>
                    )}

                    {canDecide && (
                      <>
                        <button
                          disabled={isBusy}
                          onClick={() => handleAction(r, "approve")}
                          className="btn-press text-xs font-semibold px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white transition-colors flex items-center gap-1 shadow-sm disabled:opacity-50"
                        >
                          {isBusy ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Check className="w-3.5 h-3.5" />
                          )}
                          Approve
                        </button>
                        <button
                          disabled={isBusy}
                          onClick={() => handleAction(r, "reject")}
                          className="btn-press text-xs font-semibold px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white transition-colors flex items-center gap-1 shadow-sm disabled:opacity-50"
                        >
                          {isBusy ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <X className="w-3.5 h-3.5" />
                          )}
                          Reject
                        </button>
                      </>
                    )}

                    <button
                      onClick={() => setExpandedId(isExpanded ? null : r.id)}
                      className="p-1.5 rounded-xl text-slate-500 hover:bg-slate-200 transition-colors"
                      title={isExpanded ? "Hide Details" : "View Reason & Details"}
                    >
                      {isExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                {/* Reason snippet */}
                <div className="bg-white/80 rounded-xl p-3 border border-slate-200/60 text-xs text-slate-700 space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-slate-900 flex items-center gap-1 text-[11px] uppercase tracking-wider">
                      <FileText className="w-3.5 h-3.5 text-slate-400" /> Reason
                    </span>
                    <button
                      onClick={() => setShowNoteForId(isShowingNoteInput ? null : r.id)}
                      className="text-[11px] font-medium text-amber-700 hover:underline"
                    >
                      {isShowingNoteInput ? "Close Note" : "+ Add Note"}
                    </button>
                  </div>
                  <p className="leading-relaxed text-slate-800">
                    {r.reason || "No explicit reason provided."}
                  </p>

                  {r.hr_confirmation_note && (
                    <div className="mt-2 pt-2 border-t border-slate-100 flex items-start gap-1.5 text-[11px] text-sky-800 bg-sky-50/80 p-2 rounded-lg">
                      <ShieldCheck className="w-3.5 h-3.5 text-sky-600 shrink-0 mt-0.5" />
                      <div>
                        <span className="font-bold">HR Confirmation Note</span>
                        {r.confirmedBy?.name ? ` (by ${r.confirmedBy.name})` : ""}:{" "}
                        {r.hr_confirmation_note}
                      </div>
                    </div>
                  )}

                  {/* Optional Review Note Input */}
                  {isShowingNoteInput && (
                    <div className="pt-2 border-t border-slate-200 space-y-2">
                      <input
                        type="text"
                        placeholder="Add review/confirmation note (optional)..."
                        value={noteMap[r.id] || ""}
                        onChange={(e) =>
                          setNoteMap((prev) => ({ ...prev, [r.id]: e.target.value }))
                        }
                        className="w-full text-xs p-2 rounded-lg border border-slate-300 focus:ring-2 focus:ring-amber-500 focus:outline-none"
                      />
                    </div>
                  )}
                </div>

                {/* Expanded Details */}
                {isExpanded && (
                  <div className="pt-2 border-t border-slate-200 text-xs text-slate-600 space-y-2 bg-amber-50/50 p-3 rounded-xl">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <div>
                        <span className="font-semibold text-slate-900">Submitted On: </span>
                        {r.created_at ? new Date(r.created_at).toLocaleString() : "Recently"}
                      </div>
                      <div>
                        <span className="font-semibold text-slate-900">Request ID: </span>
                        <code className="font-mono text-[10px] bg-white px-1.5 py-0.5 rounded border border-slate-200">
                          {r.id}
                        </code>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Proof Preview Modal */}
      {proofModal && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-lg w-full p-6 space-y-4 shadow-2xl border border-slate-100 animate-in fade-in zoom-in duration-200">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h4 className="font-bold text-slate-900 text-sm">
                  Proof Attachment — {proofModal.applicantName}
                </h4>
                <p className="text-xs text-slate-500">{proofModal.name}</p>
              </div>
              <button
                onClick={() => setProofModal(null)}
                className="p-1 rounded-full hover:bg-slate-100 text-slate-400 hover:text-slate-700"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="bg-slate-50 rounded-2xl p-4 border border-slate-200 text-center space-y-3">
              {proofModal.url.match(/\.(jpeg|jpg|gif|png|webp)$/i) ? (
                <img
                  src={proofModal.url}
                  alt={proofModal.name}
                  className="max-h-64 mx-auto rounded-xl object-contain border border-slate-200 shadow-sm"
                />
              ) : (
                <div className="p-6 space-y-2">
                  <Paperclip className="w-10 h-10 text-slate-400 mx-auto" />
                  <p className="text-xs font-semibold text-slate-700">{proofModal.name}</p>
                </div>
              )}

              <div className="flex items-center justify-center gap-3 pt-2">
                <a
                  href={proofModal.url}
                  target="_blank"
                  rel="noreferrer"
                  className="btn-press text-xs font-semibold px-4 py-2 rounded-xl bg-slate-900 text-white hover:bg-slate-800 transition-colors inline-flex items-center gap-1.5"
                >
                  <Eye className="w-3.5 h-3.5" /> Open Full Document
                </a>
                <a
                  href={proofModal.url}
                  download={proofModal.name}
                  className="btn-press text-xs font-semibold px-4 py-2 rounded-xl bg-slate-100 text-slate-800 hover:bg-slate-200 transition-colors inline-flex items-center gap-1.5"
                >
                  <Download className="w-3.5 h-3.5" /> Download
                </a>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
