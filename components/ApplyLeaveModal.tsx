import { useState, useRef } from "react";
import { X, Loader2, Paperclip, FileText, Upload, Image as ImageIcon, CheckCircle2 } from "lucide-react";
import { useStore } from "@/lib/store";

import { getSriLankanLeaveEntitlement } from "@/lib/srilanka-leave";

type Props = {
  open: boolean;
  onClose: () => void;
};

function daysBetween(from: string, to: string) {
  if (!from || !to) return 0;
  const a = new Date(from);
  const b = new Date(to);
  const diff = Math.round((b.getTime() - a.getTime()) / (1000 * 60 * 60 * 24)) + 1;
  return diff > 0 ? diff : 0;
}

export default function ApplyLeaveModal({ open, onClose }: Props) {
  const { leaveBalances, applyForLeave, profile } = useStore();
  const [type, setType] = useState<"Annual" | "Casual" | "Medical">("Annual");
  const [duration, setDuration] = useState<"full" | "half_morning" | "half_afternoon">("full");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [reason, setReason] = useState("");
  const [proofFile, setProofFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  if (!open) return null;

  const rawDays = daysBetween(from, to || from);
  const days = duration === "full" ? rawDays : (from ? 0.5 : 0);
  const balanceForType = leaveBalances[type.toLowerCase() as "annual" | "casual" | "medical"];

  const sriLankanEntitlement = getSriLankanLeaveEntitlement(
    (profile as any)?.employmentType || (profile as any)?.employment_type || "permanent",
    (profile as any)?.dateOfJoining || (profile as any)?.date_of_joining || (profile as any)?.start_date
  );

  function reset() {
    setType("Annual");
    setDuration("full");
    setFrom("");
    setTo("");
    setReason("");
    setProofFile(null);
    setPreviewUrl(null);
    setError("");
    setSubmitted(false);
    setSubmitting(false);
  }

  function handleClose() {
    reset();
    onClose();
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!from || (duration === "full" && !to)) {
      setError("Pick a start and end date.");
      return;
    }
    if (days <= 0) {
      setError("End date must be on or after the start date.");
      return;
    }
    if (!reason.trim()) {
      setError("Add a short reason for the request.");
      return;
    }
    if (type === "Medical" && !proofFile) {
      setError("Please attach your medical certificate or document proof.");
      return;
    }
    setSubmitting(true);
    let uploadedProofUrl: string | null = null;
    let uploadedProofName: string | null = null;
    if (proofFile) {
      const formData = new FormData();
      formData.append("file", proofFile);
      const uploadRes = await fetch("/api/upload/leave-proof", {
        method: "POST",
        body: formData,
      });
      if (!uploadRes.ok) {
        const data = await uploadRes.json().catch(() => ({}));
        setError(data.error || "Could not upload proof document");
        setSubmitting(false);
        return;
      }
      const data = await uploadRes.json();
      uploadedProofUrl = data.proofUrl || null;
      uploadedProofName = data.proofName || proofFile.name;
    }

    const durationLabel = duration === "half_morning" ? " [Half Day - Morning]" : duration === "half_afternoon" ? " [Half Day - Afternoon]" : "";
    const result = await applyForLeave({
      type,
      from,
      to: duration === "full" ? to : from,
      days,
      reason: reason.trim() + durationLabel,
      proofUrl: uploadedProofUrl,
      proofName: uploadedProofName,
    });
    setSubmitting(false);
    if (!result.ok) {
      setError(result.error || "Could not submit request.");
      return;
    }
    setSubmitted(true);
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50">
      <div className="relative bg-white rounded-xl w-full max-w-lg border border-slate-200 shadow-xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200">
          <h2 className="text-sm font-semibold text-slate-900">
            {submitted ? "Leave Request Submitted" : "Request Leave"}
          </h2>
          <button
            onClick={handleClose}
            aria-label="Close"
            className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-400 hover:text-slate-700 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 max-h-[82vh] overflow-y-auto">
        {submitted ? (
          <div className="space-y-4">
            <p className="text-xs text-slate-600 leading-relaxed">
              Your {type.toLowerCase()} leave request for {days} day{days === 1 ? "" : "s"} ({from}{duration === "full" && to !== from ? ` to ${to}` : ""}) has
              been submitted for approval.
            </p>
            {proofFile && (
              <div className="flex items-center gap-2 text-xs bg-slate-50 text-slate-800 p-3 rounded-lg border border-slate-200">
                <Paperclip className="w-4 h-4 text-slate-500 shrink-0" />
                <span className="truncate">Attached document: <strong>{proofFile.name}</strong></span>
              </div>
            )}
            <button
              onClick={handleClose}
              className="w-full bg-[#1e3a5f] hover:bg-[#274c77] text-white text-xs font-semibold py-2.5 rounded-lg transition-colors cursor-pointer"
            >
              Done
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="flex items-center justify-between flex-wrap gap-2 text-xs">
              <span className="text-slate-600">
                Available {type.toLowerCase()} balance: <strong className="text-slate-900">{balanceForType} day(s)</strong>
              </span>
              <span className="font-medium px-2 py-0.5 rounded bg-slate-100 text-slate-700 border border-slate-200 text-[11px] capitalize">
                {sriLankanEntitlement.normalizedType}
              </span>
            </div>

            {/* Statutory Rule Notice for Probation / Interns */}
            {type === "Annual" && !sriLankanEntitlement.allowAnnualLeave && (
              <div className="p-3 bg-amber-50 border border-amber-200 text-amber-900 text-xs rounded-lg space-y-1">
                <p className="font-semibold text-amber-800">Shop &amp; Office Act Policy</p>
                <p className="leading-relaxed text-[11px]">
                  Employees on <strong>{sriLankanEntitlement.normalizedType}</strong> status (1st year) are not eligible for Annual Leave. This request will be recorded as <strong>Unpaid Leave</strong>.
                </p>
              </div>
            )}

            <div>
              <label className="text-xs font-medium text-slate-700 mb-1.5 block">Leave Type</label>
              <div className="grid grid-cols-3 gap-2">
                {(["Annual", "Casual", "Medical"] as const).map((t) => (
                  <button
                    type="button"
                    key={t}
                    onClick={() => setType(t)}
                    className={`text-xs font-medium py-2 rounded-lg border transition-colors cursor-pointer ${
                      type === t
                        ? "bg-[#1e3a5f] border-[#1e3a5f] text-white"
                        : "bg-white border-slate-200 text-slate-700 hover:bg-slate-50"
                    }`}
                  >
                    {t}
                  </button>
                ))}
              </div>
            </div>

            {/* Duration selector */}
            <div>
              <label className="text-xs font-medium text-slate-700 mb-1.5 block">Duration</label>
              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => setDuration("full")}
                  className={`text-xs font-medium py-2 px-2 rounded-lg border transition-colors cursor-pointer ${
                    duration === "full"
                      ? "bg-[#1e3a5f] border-[#1e3a5f] text-white"
                      : "bg-white border-slate-200 text-slate-700 hover:bg-slate-50"
                  }`}
                >
                  Full Day(s)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setDuration("half_morning");
                    if (from) setTo(from);
                  }}
                  className={`text-xs font-medium py-2 px-2 rounded-lg border transition-colors cursor-pointer ${
                    duration === "half_morning"
                      ? "bg-[#1e3a5f] border-[#1e3a5f] text-white"
                      : "bg-white border-slate-200 text-slate-700 hover:bg-slate-50"
                  }`}
                >
                  Half (Morning)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setDuration("half_afternoon");
                    if (from) setTo(from);
                  }}
                  className={`text-xs font-medium py-2 px-2 rounded-lg border transition-colors cursor-pointer ${
                    duration === "half_afternoon"
                      ? "bg-[#1e3a5f] border-[#1e3a5f] text-white"
                      : "bg-white border-slate-200 text-slate-700 hover:bg-slate-50"
                  }`}
                >
                  Half (Afternoon)
                </button>
              </div>
            </div>

            <div className={`grid ${duration === "full" ? "grid-cols-2" : "grid-cols-1"} gap-3`}>
              <div>
                <label className="text-xs font-medium text-slate-700 mb-1 block">
                  {duration === "full" ? "From Date" : "Leave Date"}
                </label>
                <input
                  type="date"
                  value={from}
                  onChange={(e) => {
                    setFrom(e.target.value);
                    if (duration !== "full") setTo(e.target.value);
                  }}
                  className="w-full text-xs border border-slate-200 rounded-lg px-3 py-2 outline-none focus:border-[#1e3a5f]"
                />
              </div>
              {duration === "full" && (
                <div>
                  <label className="text-xs font-medium text-slate-700 mb-1 block">To Date</label>
                  <input
                    type="date"
                    value={to}
                    onChange={(e) => setTo(e.target.value)}
                    className="w-full text-xs border border-slate-200 rounded-lg px-3 py-2 outline-none focus:border-[#1e3a5f]"
                  />
                </div>
              )}
            </div>

            {days > 0 && (
              <p className="text-xs text-slate-600">
                Total: <span className="font-semibold text-slate-900">{days} day{days === 1 ? "" : "s"}</span> ({duration === "full" ? "Full day" : duration === "half_morning" ? "Morning 0.5 day" : "Afternoon 0.5 day"})
              </p>
            )}
            {days > balanceForType && (
              <p className="text-xs text-amber-700 -mt-2">
                {days - balanceForType} day{days - balanceForType > 1 ? "s" : ""} exceed your {balanceForType}-day balance and will be processed as unpaid leave.
              </p>
            )}

            <div>
              <label className="text-xs font-medium text-slate-700 mb-1 block">Reason</label>
              <textarea
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                rows={2}
                placeholder={type === "Medical" ? "e.g. Medical rest advised by physician" : "e.g. Personal leave"}
                className="w-full text-xs border border-slate-200 rounded-lg px-3 py-2 outline-none focus:border-[#1e3a5f] resize-none"
              />
            </div>

            {/* Document / Medical Certificate Attachment Field */}
            <div>
              <label className="text-xs font-medium text-slate-700 mb-1.5 flex items-center justify-between">
                <span className="flex items-center gap-1.5">
                  <Paperclip className="w-3.5 h-3.5 text-slate-500" />
                  {type === "Medical" ? "Medical Certificate Proof" : "Supporting Document"}
                  {type === "Medical" && <span className="text-rose-600">*</span>}
                </span>
                {type !== "Medical" && <span className="text-[11px] text-slate-400 font-normal">Optional</span>}
              </label>

              {proofFile ? (
                <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg text-xs">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5 min-w-0">
                      {previewUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={previewUrl} alt="Attached proof" className="w-10 h-10 object-cover rounded-md border border-slate-200 shrink-0" />
                      ) : (
                        <div className="w-9 h-9 rounded-md bg-slate-200 text-slate-700 flex items-center justify-center shrink-0">
                          <FileText className="w-4 h-4" />
                        </div>
                      )}
                      <div className="min-w-0">
                        <span className="font-medium text-slate-900 truncate block text-xs">{proofFile.name}</span>
                        <span className="text-slate-500 text-[10px] block">
                          {Math.round(proofFile.size / 1024)} KB
                        </span>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => { setProofFile(null); setPreviewUrl(null); }}
                      className="p-1 text-slate-400 hover:text-rose-600 rounded-md hover:bg-slate-200/60 transition-colors cursor-pointer"
                      title="Remove file"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ) : (
                <div
                  onClick={() => fileInputRef.current?.click()}
                  className="flex flex-col items-center justify-center p-4 border border-dashed border-slate-300 hover:border-slate-400 rounded-lg cursor-pointer bg-slate-50/70 hover:bg-slate-100/70 transition-colors"
                >
                  <Upload className="w-4 h-4 text-slate-500 mb-1" />
                  <p className="text-xs font-medium text-slate-700">
                    Upload {type === "Medical" ? "medical certificate" : "supporting document"}
                  </p>
                  <p className="text-[10px] text-slate-400 mt-0.5">PNG, JPG, PDF, DOCX (up to 30MB)</p>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*,.pdf,.doc,.docx"
                    onChange={(e) => {
                      if (e.target.files && e.target.files[0]) {
                        const file = e.target.files[0];
                        setProofFile(file);
                        setError("");
                        if (file.type.startsWith("image/") || /\.(png|jpe?g|webp|gif|avif|heic)$/i.test(file.name)) {
                          setPreviewUrl(URL.createObjectURL(file));
                        } else {
                          setPreviewUrl(null);
                        }
                      }
                    }}
                    className="hidden"
                  />
                </div>
              )}
            </div>

            {error && <p className="text-xs text-rose-600 font-medium">{error}</p>}

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={handleClose}
                className="px-3.5 py-2 rounded-lg text-xs font-medium text-slate-600 hover:bg-slate-100 transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="flex items-center justify-center gap-1.5 bg-[#1e3a5f] hover:bg-[#274c77] text-white text-xs font-semibold px-4 py-2 rounded-lg disabled:opacity-60 transition-colors cursor-pointer"
              >
                {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                Submit Request
              </button>
            </div>
          </form>
        )}
        </div>
      </div>
    </div>
  );
}
