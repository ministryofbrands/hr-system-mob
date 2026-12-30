"use client";

import { useEffect, useState, use } from "react";
import {
  ShieldCheck,
  ShieldAlert,
  CheckCircle2,
  XCircle,
  Clock,
  User,
  FileText,
  AlertTriangle,
  Lock,
  MessageSquare,
  ArrowRight,
  Sparkles,
  Building2,
  Calendar,
  DollarSign,
  Download,
  KeyRound,
  ExternalLink,
} from "lucide-react";
import MobHrLogo from "@/components/MobHrLogo";

type RequestDetail = {
  id: string;
  requestNumber: string;
  requestType: string;
  title: string;
  description?: string;
  amount?: number;
  highRisk: boolean;
  status: string;
  supportingDocs?: Array<{ name: string; url: string }>;
  metadata?: any;
  createdAt: string;
  createdBy?: { name: string; email: string; role: string };
  assignedApprover?: { name: string; email: string; role: string };
  employee?: { name: string; department?: string; job_title?: string };
};

export default function SecureApprovalPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = use(params);

  const [loading, setLoading] = useState(true);
  const [valid, setValid] = useState<boolean | null>(null);
  const [invalidReason, setInvalidReason] = useState<string>("");
  const [request, setRequest] = useState<RequestDetail | null>(null);
  const [status, setStatus] = useState<string>("Pending");

  // Action states
  const [actionModal, setActionModal] = useState<"approve" | "reject" | "changes" | null>(null);
  const [comment, setComment] = useState("");
  const [password, setPassword] = useState("");
  const [processing, setProcessing] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [successMsg, setSuccessMsg] = useState("");

  useEffect(() => {
    async function loadTokenData() {
      try {
        const res = await fetch(`/api/approvals/token/${token}`);
        const data = await res.json();
        if (!res.ok || !data.valid) {
          setValid(false);
          setInvalidReason(data.reason || "Invalid or expired token");
          setStatus(data.status || "Expired");
        } else {
          setValid(true);
          setRequest(data.request);
          setStatus(data.request.status);
        }
      } catch {
        setValid(false);
        setInvalidReason("Failed to connect to MOB HR servers");
      } finally {
        setLoading(false);
      }
    }
    loadTokenData();
  }, [token]);

  const handleExecuteAction = async (actionType: "approve" | "reject" | "request_changes") => {
    setProcessing(true);
    setErrorMsg("");
    setSuccessMsg("");

    const endpoint = `/api/approvals/${request?.id}/${actionType === "request_changes" ? "request-changes" : actionType}`;
    const payload: any = { token };

    if (actionType === "approve") {
      if (request?.highRisk) {
        payload.verificationPassword = password;
      }
      payload.comment = comment;
    } else if (actionType === "reject") {
      payload.reason = comment;
    } else if (actionType === "request_changes") {
      payload.comment = comment;
    }

    try {
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || "Action execution failed");
      } else {
        setSuccessMsg(data.message || "Action successfully recorded.");
        setStatus(data.status);
        setActionModal(null);
      }
    } catch {
      setErrorMsg("Network error communicating with server.");
    } finally {
      setProcessing(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-950 text-white flex flex-col items-center justify-center p-4">
        <div className="w-12 h-12 border-4 border-emerald-500 border-t-transparent rounded-full animate-spin mb-4"></div>
        <p className="text-slate-400 font-medium animate-pulse">Securing MOB HR Approval Connection...</p>
      </div>
    );
  }

  if (!valid || !request) {
    return (
      <div className="min-h-screen bg-slate-950 text-white flex flex-col items-center justify-center p-4">
        <div className="w-full max-w-md bg-slate-900/80 border border-slate-800 rounded-3xl p-8 text-center shadow-2xl">
          <div className="w-16 h-16 bg-red-500/10 border border-red-500/30 rounded-2xl flex items-center justify-center mx-auto mb-5">
            <XCircle className="w-8 h-8 text-red-400" />
          </div>
          <h1 className="text-2xl font-bold text-white mb-2">Approval Link Invalid</h1>
          <p className="text-slate-400 text-sm mb-6">{invalidReason}</p>
          <div className="p-4 bg-slate-800/50 rounded-2xl border border-slate-700/50 mb-6 text-left">
            <div className="text-xs text-slate-400 uppercase tracking-wider font-semibold mb-1">Status</div>
            <span className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold bg-red-500/10 text-red-400 border border-red-500/20">
              {status}
            </span>
          </div>
          <a
            href="/login"
            className="w-full py-3 px-4 bg-emerald-600 hover:bg-emerald-500 text-white font-medium rounded-xl transition flex items-center justify-center gap-2 shadow-lg shadow-emerald-600/20"
          >
            Go to MOB HR Login
            <ArrowRight className="w-4 h-4" />
          </a>
        </div>
      </div>
    );
  }

  const isCompleted = status === "Approved" || status === "Rejected" || status === "Cancelled";

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col items-center justify-center p-3 sm:p-6 font-sans">
      {/* Container */}
      <div className="w-full max-w-2xl bg-slate-900/90 border border-slate-800 rounded-3xl overflow-hidden shadow-2xl">
        {/* Header */}
        <div className="bg-gradient-to-r from-emerald-950 via-slate-900 to-slate-950 p-6 border-b border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <MobHrLogo className="h-9 w-auto" />
            <span className="text-xs font-semibold uppercase tracking-widest text-emerald-400 bg-emerald-950/80 px-2.5 py-1 rounded-full border border-emerald-800/40">
              Secure Approval
            </span>
          </div>
          <span className="text-xs text-slate-400 font-mono">{request.requestNumber}</span>
        </div>

        {/* Success Alert Banner */}
        {successMsg && (
          <div className="bg-emerald-950/80 border-b border-emerald-800/60 p-4 px-6 flex items-center gap-3 text-emerald-300">
            <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
            <div className="text-sm font-medium">{successMsg}</div>
          </div>
        )}

        {/* High Risk Security Banner */}
        {request.highRisk && (
          <div className="bg-amber-950/40 border-b border-amber-800/40 p-3.5 px-6 flex items-center gap-3 text-amber-300 text-xs font-medium">
            <ShieldAlert className="w-4 h-4 text-amber-400 shrink-0" />
            <span>
              High-Risk Approval: This operation involves sensitive payroll, compensation, or structural changes. Additional verification is required.
            </span>
          </div>
        )}

        {/* Content Body */}
        <div className="p-6 space-y-6">
          {/* Request Header Section */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-800/80 pb-6">
            <div>
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">Request Type</span>
              <h2 className="text-xl font-bold text-white capitalize mt-0.5">{request.requestType.replace(/_/g, " ")}</h2>
              <p className="text-sm text-slate-300 mt-1">{request.title}</p>
            </div>
            <div>
              <span
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold border ${
                  status === "Approved"
                    ? "bg-emerald-500/10 text-emerald-400 border-emerald-500/20"
                    : status === "Rejected"
                    ? "bg-red-500/10 text-red-400 border-red-500/20"
                    : status === "Changes Requested"
                    ? "bg-amber-500/10 text-amber-400 border-amber-500/20"
                    : "bg-blue-500/10 text-blue-400 border-blue-500/20"
                }`}
              >
                <Clock className="w-3.5 h-3.5" />
                {status}
              </span>
            </div>
          </div>

          {/* Details Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="p-4 bg-slate-800/40 rounded-2xl border border-slate-800">
              <div className="flex items-center gap-2 text-xs text-slate-400 font-semibold mb-1">
                <User className="w-3.5 h-3.5 text-emerald-400" />
                Target Employee
              </div>
              <p className="text-sm font-semibold text-white">{request.employee?.name || "N/A"}</p>
              <p className="text-xs text-slate-400">{request.employee?.department || "General"} {request.employee?.job_title ? `• ${request.employee?.job_title}` : ""}</p>
            </div>

            <div className="p-4 bg-slate-800/40 rounded-2xl border border-slate-800">
              <div className="flex items-center gap-2 text-xs text-slate-400 font-semibold mb-1">
                <Building2 className="w-3.5 h-3.5 text-emerald-400" />
                Submitted By
              </div>
              <p className="text-sm font-semibold text-white">{request.createdBy?.name || "HR Director"}</p>
              <p className="text-xs text-slate-400">{request.createdBy?.role ? request.createdBy.role.replace(/_/g, " ") : "HR Department"}</p>
            </div>

            <div className="p-4 bg-slate-800/40 rounded-2xl border border-slate-800">
              <div className="flex items-center gap-2 text-xs text-slate-400 font-semibold mb-1">
                <Calendar className="w-3.5 h-3.5 text-emerald-400" />
                Submission Date
              </div>
              <p className="text-sm font-semibold text-white">
                {new Date(request.createdAt).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", hour: "2-digit", minute: "2-digit" })}
              </p>
            </div>

            {request.amount !== undefined && request.amount !== null && (
              <div className="p-4 bg-slate-800/40 rounded-2xl border border-slate-800">
                <div className="flex items-center gap-2 text-xs text-slate-400 font-semibold mb-1">
                  <DollarSign className="w-3.5 h-3.5 text-emerald-400" />
                  Amount / Value
                </div>
                <p className="text-sm font-bold text-emerald-400">LKR {Number(request.amount).toLocaleString(undefined, { minimumFractionDigits: 2 })}</p>
              </div>
            )}
          </div>

          {/* Description */}
          {request.description && (
            <div className="p-4 bg-slate-800/30 rounded-2xl border border-slate-800">
              <div className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2">Request Details</div>
              <p className="text-sm text-slate-200 leading-relaxed">{request.description}</p>
            </div>
          )}

          {/* Supporting Documents */}
          {request.supportingDocs && request.supportingDocs.length > 0 && (
            <div className="p-4 bg-slate-800/30 rounded-2xl border border-slate-800">
              <div className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2">Supporting Attachments</div>
              <div className="space-y-2">
                {request.supportingDocs.map((doc, idx) => (
                  <a
                    key={idx}
                    href={doc.url}
                    target="_blank"
                    rel="noreferrer"
                    className="flex items-center justify-between p-2.5 bg-slate-800/60 hover:bg-slate-700/60 rounded-xl border border-slate-700/60 text-xs font-medium text-slate-200 transition"
                  >
                    <span className="flex items-center gap-2 truncate">
                      <FileText className="w-4 h-4 text-emerald-400 shrink-0" />
                      {doc.name}
                    </span>
                    <ExternalLink className="w-3.5 h-3.5 text-slate-400" />
                  </a>
                ))}
              </div>
            </div>
          )}

          {/* Decision Buttons (If active) */}
          {!isCompleted ? (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-4 border-t border-slate-800">
              <button
                onClick={() => setActionModal("approve")}
                className="py-3 px-4 bg-emerald-600 hover:bg-emerald-500 text-white font-semibold rounded-2xl shadow-lg shadow-emerald-600/20 transition flex items-center justify-center gap-2"
              >
                <CheckCircle2 className="w-4 h-4" />
                Approve
              </button>

              <button
                onClick={() => setActionModal("changes")}
                className="py-3 px-4 bg-amber-600/20 hover:bg-amber-600/30 text-amber-300 border border-amber-500/30 font-semibold rounded-2xl transition flex items-center justify-center gap-2"
              >
                <MessageSquare className="w-4 h-4" />
                Request Changes
              </button>

              <button
                onClick={() => setActionModal("reject")}
                className="py-3 px-4 bg-red-600/20 hover:bg-red-600/30 text-red-400 border border-red-500/30 font-semibold rounded-2xl transition flex items-center justify-center gap-2"
              >
                <XCircle className="w-4 h-4" />
                Reject
              </button>
            </div>
          ) : (
            <div className="p-4 bg-slate-800/50 rounded-2xl border border-slate-700 text-center">
              <span className="text-sm font-semibold text-slate-300">This approval request has been finalized: {status}.</span>
            </div>
          )}
        </div>

        {/* Footer Branding */}
        <div className="bg-slate-950 p-4 border-t border-slate-800 text-center">
          <p className="text-xs text-slate-400">
            Powered by <strong className="text-emerald-400 font-semibold">MOB HR Management System</strong> • Encrypted End-to-End Meta Cloud Workflow
          </p>
        </div>
      </div>

      {/* Action Modal */}
      {actionModal && (
        <div className="fixed inset-0 bg-slate-950/80 flex items-center justify-center p-4 z-50 animate-in fade-in duration-200">
          <div className="w-full max-w-md bg-slate-900 border border-slate-800 rounded-3xl p-6 shadow-2xl space-y-4">
            <h3 className="text-lg font-bold text-white flex items-center gap-2">
              {actionModal === "approve" && <CheckCircle2 className="w-5 h-5 text-emerald-400" />}
              {actionModal === "reject" && <XCircle className="w-5 h-5 text-red-400" />}
              {actionModal === "changes" && <MessageSquare className="w-5 h-5 text-amber-400" />}
              {actionModal === "approve" ? "Confirm Approval" : actionModal === "reject" ? "Reject Approval Request" : "Request Changes"}
            </h3>

            <p className="text-xs text-slate-300">
              {actionModal === "approve"
                ? "Are you sure you want to approve this request? This action is legally recorded in MOB HR audit logs."
                : actionModal === "reject"
                ? "Please provide a reason for rejecting this request."
                : "Please describe the changes required by the submitter."}
            </p>

            {errorMsg && (
              <div className="p-3 bg-red-950/60 border border-red-800/50 rounded-xl text-xs text-red-300">
                {errorMsg}
              </div>
            )}

            {/* Comment/Reason Field */}
            <div>
              <label className="block text-xs font-semibold text-slate-400 mb-1">
                {actionModal === "approve" ? "Optional Notes / Remarks" : actionModal === "reject" ? "Rejection Reason *" : "Change Details *"}
              </label>
              <textarea
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                placeholder="Enter details here..."
                rows={3}
                className="w-full bg-slate-800/60 border border-slate-700 rounded-xl p-3 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500"
              />
            </div>

            {/* High-Risk Password Verification Field */}
            {actionModal === "approve" && request.highRisk && (
              <div>
                <label className="block text-xs font-semibold text-amber-400 mb-1 flex items-center gap-1">
                  <KeyRound className="w-3.5 h-3.5" />
                  Administrator Password Required *
                </label>
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your account password"
                  className="w-full bg-slate-800/60 border border-amber-500/40 rounded-xl p-3 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-amber-400"
                />
              </div>
            )}

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setActionModal(null)}
                className="px-4 py-2.5 text-xs font-medium text-slate-400 hover:text-white transition"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={processing}
                onClick={() => handleExecuteAction(actionModal === "approve" ? "approve" : actionModal === "reject" ? "reject" : "request_changes")}
                className={`px-5 py-2.5 text-xs font-semibold rounded-xl text-white shadow-lg transition ${
                  actionModal === "approve"
                    ? "bg-emerald-600 hover:bg-emerald-500 shadow-emerald-600/20"
                    : actionModal === "reject"
                    ? "bg-red-600 hover:bg-red-500 shadow-red-600/20"
                    : "bg-amber-600 hover:bg-amber-500 shadow-amber-600/20"
                }`}
              >
                {processing ? "Processing..." : "Confirm Action"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
