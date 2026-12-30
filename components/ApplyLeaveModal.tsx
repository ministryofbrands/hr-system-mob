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
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-slate-900/40" onClick={handleClose} />
      <div className="relative bg-white rounded-3xl p-6 w-full max-w-md shadow-[0_6px_16px_rgba(15,23,42,0.07),0_1px_4px_rgba(15,23,42,0.05)] ring-1 ring-white/[0.08]">
        <div className="flex items-center justify-between mb-5">
          <h2 className="text-lg font-bold text-slate-900">
            {submitted ? "Request submitted" : "Apply for leave"}
          </h2>
          <button onClick={handleClose} aria-label="Close" className="w-8 h-8 rounded-full hover:bg-slate-100 flex items-center justify-center transition-colors duration-150">
            <X className="w-4 h-4 text-slate-500" />
          </button>
        </div>

        {submitted ? (
          <div className="space-y-4">
            <p className="text-sm text-slate-600 leading-relaxed">
              Your {type.toLowerCase()} leave request for {days} day{days === 1 ? "" : "s"} ({from}{duration === "full" && to !== from ? ` to ${to}` : ""}) has
              been sent to HR for approval. You&apos;ll get a real-time notification the moment it&apos;s reviewed.
            </p>
            {proofFile && (
              <div className="flex items-center gap-2 text-xs bg-emerald-50 text-emerald-800 p-3 rounded-2xl border border-emerald-200">
                <Paperclip className="w-4 h-4 text-emerald-600 shrink-0" />
                <span className="truncate">Document proof attached: <strong>{proofFile.name}</strong></span>
              </div>
            )}
            <button
              onClick={handleClose}
              className="btn-press w-full bg-blue-600 text-white text-sm font-semibold py-2.5 rounded-full hover:bg-blue-700 transition-colors duration-150"
            >
              Done
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="flex items-center justify-between flex-wrap gap-2 text-xs -mt-2">
              <span className="text-slate-500">
                Available {type.toLowerCase()} balance: <strong className="text-slate-900">{balanceForType} day(s)</strong>
              </span>
              <span className="font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 uppercase tracking-wider text-[10px]">
                Status: {sriLankanEntitlement.normalizedType}
              </span>
            </div>

            {/* Sri Lankan Statutory Rule Warning for Probation / Interns */}
            {type === "Annual" && !sriLankanEntitlement.allowAnnualLeave && (
              <div className="p-3 bg-amber-50 border border-amber-200 text-amber-900 text-xs rounded-2xl space-y-1">
                <p className="font-bold flex items-center gap-1.5 text-amber-800">
                  🇱🇰 Sri Lankan Shop &amp; Office Act Rule
                </p>
                <p className="leading-relaxed">
                  Employees on <strong>{sriLankanEntitlement.normalizedType}</strong> status (1st year of service) are restricted from taking Annual Leave. Requests will be processed as <strong>Unpaid Leave</strong>.
                </p>
              </div>
            )}

            <div>
              <label className="text-xs font-medium text-slate-600 mb-1.5 block">Leave type</label>
              <div className="flex gap-2">
                {(["Annual", "Casual", "Medical"] as const).map((t) => (
                  <button
                    type="button"
                    key={t}
                    onClick={() => setType(t)}
                    className={`flex-1 text-sm font-medium py-2 rounded-xl border transition-colors duration-150 ${
                      type === t
                        ? "bg-blue-600 border-blue-600 text-white shadow-sm"
                        : "border-slate-200 text-slate-500 hover:bg-slate-50"
                    }`}
                  >
                    {t}
                  </button>
                ))}
              </div>
            </div>

            {/* Duration selector: Full Day vs Half Day */}
            <div>
              <label className="text-xs font-medium text-slate-600 mb-1.5 block">Duration</label>
              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => setDuration("full")}
                  className={`text-xs font-medium py-2 px-2 rounded-xl border transition-colors duration-150 ${
                    duration === "full"
                      ? "bg-indigo-600 border-indigo-600 text-white shadow-sm"
                      : "border-slate-200 text-slate-600 hover:bg-slate-50"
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
                  className={`text-xs font-medium py-2 px-2 rounded-xl border transition-colors duration-150 ${
                    duration === "half_morning"
                      ? "bg-purple-600 border-purple-600 text-white shadow-sm"
                      : "border-slate-200 text-slate-600 hover:bg-slate-50"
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
                  className={`text-xs font-medium py-2 px-2 rounded-xl border transition-colors duration-150 ${
                    duration === "half_afternoon"
                      ? "bg-purple-600 border-purple-600 text-white shadow-sm"
                      : "border-slate-200 text-slate-600 hover:bg-slate-50"
                  }`}
                >
                  Half (Afternoon)
                </button>
              </div>
            </div>

            <div className={`grid ${duration === "full" ? "grid-cols-2" : "grid-cols-1"} gap-3`}>
              <div>
                <label className="text-xs font-medium text-slate-600 mb-1.5 block">
                  {duration === "full" ? "From Date" : "Leave Date"}
                </label>
                <input
                  type="date"
                  value={from}
                  onChange={(e) => {
                    setFrom(e.target.value);
                    if (duration !== "full") setTo(e.target.value);
                  }}
                  className="w-full text-sm border border-slate-200 rounded-xl px-3 py-2 outline-none focus:border-blue-400 transition-colors duration-150"
                />
              </div>
              {duration === "full" && (
                <div>
                  <label className="text-xs font-medium text-slate-600 mb-1.5 block">To Date</label>
                  <input
                    type="date"
                    value={to}
                    onChange={(e) => setTo(e.target.value)}
                    className="w-full text-sm border border-slate-200 rounded-xl px-3 py-2 outline-none focus:border-blue-400 transition-colors duration-150"
                  />
                </div>
              )}
            </div>

            {days > 0 && (
              <p className="text-xs text-slate-500">
                That&apos;s <span className="font-semibold text-slate-700">{days} day{days === 1 ? "" : "s"}</span> ({duration === "full" ? "Full day" : duration === "half_morning" ? "Morning 0.5 day" : "Afternoon 0.5 day"}).
              </p>
            )}
            {days > balanceForType && (
              <p className="text-xs text-amber-600 -mt-2">
                {days - balanceForType} day{days - balanceForType > 1 ? "s" : ""} exceed your {balanceForType}-day balance and will be unpaid,
                deducted from your salary once approved.
              </p>
            )}

            <div>
              <label className="text-xs font-medium text-slate-600 mb-1.5 block">Reason</label>
              <textarea
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                rows={2}
                placeholder={type === "Medical" ? "e.g. Doctor prescribed rest due to fever" : "e.g. Personal engagement"}
                className="w-full text-sm border border-slate-200 rounded-xl px-3 py-2 outline-none focus:border-blue-400 transition-colors duration-150 resize-none"
              />
            </div>

            {/* Document / Medical Certificate Attachment Field */}
            <div>
              <label className="text-xs font-semibold text-slate-700 mb-1.5 flex items-center justify-between">
                <span className="flex items-center gap-1.5">
                  <Paperclip className="w-3.5 h-3.5 text-blue-600" />
                  {type === "Medical" ? "Doctor / Medical Certificate Proof" : "Proof Picture / Document"}
                  {type === "Medical" && <span className="text-rose-500 font-bold">*</span>}
                </span>
                {type !== "Medical" && <span className="text-[11px] text-slate-400 font-normal">Optional</span>}
              </label>

              {proofFile ? (
                <div className="p-3 bg-blue-50/80 border border-blue-200 rounded-2xl text-xs space-y-2">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5 min-w-0">
                      {previewUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={previewUrl} alt="Attached proof" className="w-12 h-12 object-cover rounded-xl border border-blue-300 shadow-xs shrink-0" />
                      ) : (
                        <div className="w-10 h-10 rounded-xl bg-blue-100 text-blue-700 flex items-center justify-center shrink-0">
                          <FileText className="w-5 h-5" />
                        </div>
                      )}
                      <div className="min-w-0">
                        <span className="font-bold text-slate-900 truncate block text-xs">{proofFile.name}</span>
                        <span className="text-slate-500 text-[10px] block">
                          {Math.round(proofFile.size / 1024)} KB · Ready to attach
                        </span>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => { setProofFile(null); setPreviewUrl(null); }}
                      className="p-1.5 text-slate-400 hover:text-rose-600 rounded-full hover:bg-white transition-colors"
                      title="Remove file"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ) : (
                <div
                  onClick={() => fileInputRef.current?.click()}
                  className="flex flex-col items-center justify-center p-4 border-2 border-dashed border-slate-300 hover:border-blue-500 rounded-2xl cursor-pointer bg-slate-50/70 hover:bg-blue-50/40 transition-all group"
                >
                  <div className="w-10 h-10 rounded-full bg-blue-100/70 group-hover:bg-blue-100 flex items-center justify-center mb-1.5 transition-colors">
                    <Upload className="w-5 h-5 text-blue-600" />
                  </div>
                  <p className="text-xs font-bold text-slate-800 group-hover:text-blue-700">
                    Click to upload {type === "Medical" ? "medical certificate / doctor note" : "proof picture"}
                  </p>
                  <p className="text-[10px] text-slate-500 mt-0.5">Supports PNG, JPG, JPEG, WebP, PDF, DOCX (up to 30MB)</p>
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

            {error && <p className="text-xs text-red-500 font-medium">{error}</p>}

            <button
              type="submit"
              disabled={submitting}
              className="btn-press w-full flex items-center justify-center gap-2 bg-blue-600 text-white text-sm font-semibold py-2.5 rounded-full hover:bg-blue-700 disabled:opacity-60 transition-colors duration-150 shadow-md"
            >
              {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
              Submit request
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
