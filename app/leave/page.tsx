"use client";

import { useState } from "react";
import { Plus, X, Check, XCircle, CalendarX2, Paperclip, Eye, Download, FileText, ShieldAlert } from "lucide-react";
import AppShell from "@/components/AppShell";
import ApplyLeaveModal from "@/components/ApplyLeaveModal";
import EmptyState from "@/components/ui/EmptyState";
import { useToast } from "@/components/ui/Toast";
import { useStore } from "@/lib/store";
import { colorForName } from "@/lib/avatarColor";
import clsx from "clsx";

const STATUS_STYLES: Record<string, string> = {
  Pending: "bg-amber-50 text-amber-700",
  "Pending Director Approval": "bg-blue-50 text-blue-700",
  Approved: "bg-emerald-50 text-emerald-700",
  Rejected: "bg-red-50 text-red-700",
  Cancelled: "bg-slate-100 text-slate-500",
};

export default function LeavePage() {
  const { leaveBalance, leaveRequests, cancelLeaveRequest, actionLeaveRequest, profile } = useStore();
  const { toast } = useToast();
  const [modalOpen, setModalOpen] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [previewProof, setPreviewProof] = useState<{ url: string; name: string; title: string; employeeName: string } | null>(null);
  const canConfirm = profile.role === "hr_admin" || profile.role === "hr_director" || profile.role === "super_admin";
  const canDecide = profile.role === "hr_director" || profile.role === "super_admin";
  const isApprover = canConfirm; // anyone in the approval chain sees everyone's requests, not just their own

  async function handleConfirm(id: string, label: string) {
    setBusyId(id);
    const res = await actionLeaveRequest(id, "confirm");
    setBusyId(null);
    if (res.ok) {
      toast({ variant: "success", title: "Forwarded to HR Director", description: `${label}'s request is now awaiting director approval.` });
    } else {
      toast({ variant: "error", title: "Couldn't confirm request", description: res.error });
    }
  }

  async function handleDecide(id: string, action: "approve" | "reject", label: string) {
    setBusyId(id);
    const res = await actionLeaveRequest(id, action);
    setBusyId(null);
    if (res.ok) {
      toast({
        variant: action === "approve" ? "success" : "info",
        title: action === "approve" ? "Leave request approved" : "Leave request rejected",
        description: `${label} has been notified.`,
      });
    } else {
      toast({ variant: "error", title: "Couldn't update request", description: res.error });
    }
  }

  async function handleCancel(id: string) {
    setBusyId(id);
    const res = await cancelLeaveRequest(id);
    setBusyId(null);
    if (res.ok) {
      toast({ variant: "success", title: "Leave request cancelled" });
    } else {
      toast({ variant: "error", title: "Couldn't cancel request", description: res.error });
    }
  }

  return (
    <AppShell>
      <div className="bg-white rounded-3xl p-6 pt-[22px] shadow-premium ring-1 ring-slate-200/70 border-t-[3px] border-t-emerald-500 flex items-center justify-between flex-wrap gap-4">
        <div className="flex items-center gap-4">
          <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-emerald-400 to-teal-500 flex items-center justify-center shrink-0 shadow-[0_3px_8px_-2px_rgba(15,23,42,0.12)]">
            <CalendarX2 className="w-5 h-5 text-white" />
          </div>
          <div>
            <p className="text-sm text-slate-500">Available leave balance</p>
            <p className="text-2xl font-bold text-slate-900">{leaveBalance} days</p>
          </div>
        </div>
        <button
          onClick={() => setModalOpen(true)}
          className="btn-press flex items-center gap-2 bg-blue-600 text-white text-sm font-semibold px-5 py-2.5 rounded-full hover:bg-blue-700 transition-colors duration-150"
        >
          <Plus className="w-4 h-4" />
          Apply for leave
        </button>
      </div>

      {/* Sri Lankan Statutory Leave Rules Guide Card */}
      <div className="bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 rounded-3xl p-6 text-white shadow-xl space-y-3 border border-indigo-500/20">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <div className="flex items-center gap-2">
            <span className="px-2.5 py-0.5 rounded-full text-xs font-extrabold bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
              🇱🇰 Sri Lankan Labour Law Compliance
            </span>
            <h3 className="font-bold text-sm text-white">Statutory Leave Rules &amp; Policy Guidelines</h3>
          </div>
          <span className="text-[11px] font-mono text-indigo-300">Shop &amp; Office Act No. 19 of 1954</span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs pt-1">
          <div className="bg-white/10 rounded-2xl p-3.5 border border-white/10 space-y-1">
            <span className="font-extrabold text-emerald-300 block text-xs">Permanent Employees</span>
            <p className="text-slate-300 leading-relaxed">
              <strong>14 Annual</strong> + <strong>7 Casual</strong> + <strong>7 Medical</strong> days/year. Full paid entitlements active.
            </p>
          </div>
          <div className="bg-white/10 rounded-2xl p-3.5 border border-white/10 space-y-1">
            <span className="font-extrabold text-amber-300 block text-xs">Probationary Employees (1st Year)</span>
            <p className="text-slate-300 leading-relaxed">
              <strong>0 Annual Leave</strong> (Restricted in 1st year). Casual/Medical leave accrues at <strong>0.5 days/month worked</strong>.
            </p>
          </div>
          <div className="bg-white/10 rounded-2xl p-3.5 border border-white/10 space-y-1">
            <span className="font-extrabold text-sky-300 block text-xs">Interns &amp; Trainees</span>
            <p className="text-slate-300 leading-relaxed">
              <strong>0 Annual Leave</strong>. Casual/Sick leave accrued at <strong>1 day/month worked</strong> (Max 6 days/internship).
            </p>
          </div>
        </div>
      </div>

      <div className="bg-white rounded-3xl p-6 pt-[22px] shadow-premium ring-1 ring-slate-200/70 border-t-[3px] border-t-blue-500">
        <p className="font-semibold text-slate-900 mb-4">{isApprover ? "All leave requests" : "Your requests"}</p>

        {leaveRequests.length === 0 ? (
          <EmptyState
            icon={CalendarX2}
            title="No leave requests yet"
            description={isApprover ? "Requests from your team will show up here once submitted." : "Apply for your first leave to see it here."}
            action={
              !isApprover && (
                <button
                  onClick={() => setModalOpen(true)}
                  className="btn-press text-sm font-medium text-blue-600 hover:text-blue-700"
                >
                  Apply for your first leave
                </button>
              )
            }
          />
        ) : (
          <div className="space-y-3">
            {leaveRequests.map((r) => {
              const isImage = r.proofUrl && (r.proofUrl.startsWith("data:image/") || /\.(png|jpe?g|webp|gif|avif|heic)(\?|$)/i.test(r.proofUrl));
              return (
                <div
                  key={r.id}
                  className="relative p-4 pl-5 rounded-2xl border border-slate-200 hover:border-slate-300 transition-colors duration-150 overflow-hidden bg-white shadow-xs space-y-3"
                >
                  <span
                    className="absolute left-0 top-0 bottom-0 w-[3px]"
                    style={{ backgroundColor: colorForName(r.userName || profile.name) }}
                  />

                  <div className="flex items-center justify-between gap-4 flex-wrap">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 mb-1 flex-wrap">
                        <p className="text-sm font-bold text-slate-900">
                          {isApprover && r.userName ? `${r.userName} · ` : ""}
                          {r.type} leave
                        </p>
                        <span className={clsx("text-[11px] font-semibold px-2 py-0.5 rounded-full", STATUS_STYLES[r.status])}>
                          {r.status}
                        </span>
                      </div>
                      <p className="text-xs text-slate-500">
                        {r.from} → {r.to} · <span className="font-semibold text-slate-700">{r.days} day{r.days > 1 ? "s" : ""}</span>
                        {r.unpaidDays > 0 && <span className="text-amber-600 font-semibold"> ({r.unpaidDays} unpaid)</span>} · {r.reason}
                      </p>
                      <p className="text-[11px] text-slate-400 mt-0.5">Submitted {r.submittedAt}</p>
                      {r.status === "Pending Director Approval" && r.hrConfirmationNote && (
                        <p className="text-[11px] text-blue-600 mt-1">HR note: {r.hrConfirmationNote}</p>
                      )}
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {canConfirm && !canDecide && r.status === "Pending" && (
                        <button
                          onClick={() => handleConfirm(r.id, r.userName || "The employee")}
                          disabled={busyId === r.id}
                          className="btn-press text-xs font-semibold px-4 py-2 rounded-full bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-50 shadow-sm"
                        >
                          Confirm &amp; send to Director
                        </button>
                      )}
                      {canDecide && (r.status === "Pending" || r.status === "Pending Director Approval") && (
                        <>
                          <button
                            onClick={() => handleDecide(r.id, "approve", r.userName || "The employee")}
                            disabled={busyId === r.id}
                            className="btn-press text-xs font-semibold px-3 py-1.5 rounded-full bg-emerald-600 text-white hover:bg-emerald-700 flex items-center gap-1 shadow-sm disabled:opacity-40"
                          >
                            <Check className="w-3.5 h-3.5" /> Approve
                          </button>
                          <button
                            onClick={() => handleDecide(r.id, "reject", r.userName || "The employee")}
                            disabled={busyId === r.id}
                            className="btn-press text-xs font-semibold px-3 py-1.5 rounded-full bg-rose-50 text-rose-600 hover:bg-rose-100 flex items-center gap-1 border border-rose-200/60 disabled:opacity-40"
                          >
                            <XCircle className="w-3.5 h-3.5" /> Reject
                          </button>
                        </>
                      )}
                      {!isApprover && (r.status === "Pending" || r.status === "Pending Director Approval") && (
                        <button
                          onClick={() => handleCancel(r.id)}
                          disabled={busyId === r.id}
                          aria-label="Cancel request"
                          className="btn-press text-xs font-semibold px-3 py-1.5 rounded-full bg-slate-100 text-slate-600 hover:bg-red-50 hover:text-red-600 flex items-center gap-1 transition-colors disabled:opacity-40"
                        >
                          <X className="w-3.5 h-3.5" /> Cancel Request
                        </button>
                      )}
                    </div>
                  </div>

                  {r.proofUrl && (
                    <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-3 flex-wrap bg-slate-50/60 p-2.5 rounded-xl">
                      <div className="flex items-center gap-2 min-w-0">
                        {isImage ? (
                          <img
                            src={r.proofUrl}
                            alt="Proof thumbnail"
                            onClick={() => setPreviewProof({
                              url: r.proofUrl!,
                              name: r.proofName || "Proof_Document",
                              title: `${r.type} Leave Proof`,
                              employeeName: r.userName || profile.name,
                            })}
                            className="w-12 h-12 object-cover rounded-lg border border-slate-200 cursor-pointer hover:scale-105 transition-transform shadow-xs shrink-0"
                          />
                        ) : (
                          <div className="w-10 h-10 rounded-lg bg-blue-100 text-blue-700 flex items-center justify-center shrink-0">
                            <FileText className="w-5 h-5" />
                          </div>
                        )}
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-slate-800 truncate flex items-center gap-1">
                            <Paperclip className="w-3 h-3 text-blue-600 shrink-0" />
                            {r.proofName || "Attached Proof Document"}
                          </p>
                          <p className="text-[10px] text-slate-500">
                            {isImage ? "Click thumbnail or preview button to view full resolution" : "Document attached for HR verification"}
                          </p>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => setPreviewProof({
                          url: r.proofUrl!,
                          name: r.proofName || "Proof_Document",
                          title: `${r.type} Leave Proof`,
                          employeeName: r.userName || profile.name,
                        })}
                        className="btn-press text-xs font-bold text-blue-600 hover:text-blue-800 bg-white hover:bg-blue-50 px-3 py-1.5 rounded-lg border border-slate-200 shadow-2xs flex items-center gap-1 shrink-0"
                      >
                        <Eye className="w-3.5 h-3.5" /> View Proof
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {previewProof && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-slate-900/60" onClick={() => setPreviewProof(null)} />
          <div className="relative bg-white rounded-3xl p-6 w-full max-w-2xl max-h-[90vh] shadow-2xl ring-1 ring-slate-900/10 flex flex-col overflow-hidden animate-in fade-in zoom-in-95">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200">
              <div className="min-w-0">
                <h3 className="font-bold text-slate-900 text-base truncate">{previewProof.title}</h3>
                <p className="text-xs text-slate-500 truncate">Submitted by {previewProof.employeeName} · {previewProof.name}</p>
              </div>
              <div className="flex items-center gap-2">
                <a
                  href={previewProof.url}
                  target="_blank"
                  rel="noreferrer"
                  download={previewProof.name}
                  className="btn-press p-2 rounded-full hover:bg-slate-100 text-slate-600 transition-colors"
                  title="Download or Open in New Tab"
                >
                  <Download className="w-4 h-4" />
                </a>
                <button
                  onClick={() => setPreviewProof(null)}
                  className="btn-press p-2 rounded-full hover:bg-slate-100 text-slate-500 transition-colors"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-auto p-4 flex items-center justify-center bg-slate-950/5 rounded-2xl my-3">
              {previewProof.url.startsWith("data:image/") || /\.(png|jpe?g|webp|gif|avif|heic)(\?|$)/i.test(previewProof.url) ? (
                <img
                  src={previewProof.url}
                  alt={previewProof.name}
                  className="max-h-[60vh] max-w-full object-contain rounded-xl shadow-lg ring-1 ring-black/10"
                />
              ) : (
                <iframe
                  src={previewProof.url}
                  title="Document Preview"
                  className="w-full h-[60vh] rounded-xl border border-slate-200 bg-white"
                />
              )}
            </div>

            <div className="pt-2 flex items-center justify-between text-xs text-slate-500">
              <span>Medical and document proof submitted by employee.</span>
              <button
                type="button"
                onClick={() => setPreviewProof(null)}
                className="btn-press font-bold text-slate-700 hover:text-slate-900 bg-slate-100 hover:bg-slate-200 px-4 py-2 rounded-full transition-colors"
              >
                Close Preview
              </button>
            </div>
          </div>
        </div>
      )}

      <ApplyLeaveModal open={modalOpen} onClose={() => setModalOpen(false)} />
    </AppShell>
  );
}
