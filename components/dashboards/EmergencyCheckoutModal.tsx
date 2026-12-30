"use client";

import { useState, useEffect } from "react";
import {
  AlertTriangle,
  Clock,
  X,
  Send,
  Loader2,
  ShieldAlert,
  FileText,
  CheckCircle2,
  Building2,
  HeartPulse,
  Sparkles,
  Users,
  CalendarDays,
} from "lucide-react";
import { csrfHeaders } from "@/lib/csrf-client";
import { useToast } from "@/components/ui/Toast";

type Props = {
  isOpen: boolean;
  onClose: () => void;
  onSuccess?: () => void;
};

const QUICK_REASONS = [
  { label: "🏥 Medical Emergency", text: "Medical emergency requiring immediate hospital or clinic consultation." },
  { label: "👨‍👩‍👧 Family Emergency", text: "Urgent family situation requiring immediate departure." },
  { label: "🤒 Sudden Illness", text: "Severe sudden illness or medical discomfort during shift." },
  { label: "🚗 Urgent Personal Matter", text: "Critical unforeseen personal matter requiring immediate departure." },
  { label: "🚨 Doctor Appointment", text: "Scheduled urgent medical consultation / doctor appointment." },
];

export default function EmergencyCheckoutModal({ isOpen, onClose, onSuccess }: Props) {
  const { toast } = useToast();
  const [reason, setReason] = useState("");
  const [proofDescription, setProofDescription] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [currentTime, setCurrentTime] = useState("");
  const [currentDate, setCurrentDate] = useState("");

  useEffect(() => {
    const update = () => {
      const now = new Date();
      setCurrentTime(now.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: true }));
      setCurrentDate(now.toLocaleDateString("en-US", { weekday: "long", month: "short", day: "numeric", year: "numeric" }));
    };
    update();
    const interval = setInterval(update, 1000);
    return () => clearInterval(interval);
  }, []);

  if (!isOpen) return null;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!reason.trim()) {
      toast({
        variant: "error",
        title: "Reason Required",
        description: "Please specify the official reason for your emergency early checkout.",
      });
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/attendance/emergency-checkout", {
        method: "POST",
        headers: csrfHeaders(),
        credentials: "include",
        body: JSON.stringify({
          reason: reason.trim(),
          proofDescription: proofDescription.trim() || reason.trim(),
        }),
      });

      const data = await res.json();
      if (res.ok) {
        toast({
          variant: "success",
          title: "🚨 Emergency Checkout Dispatched",
          description: "Your early departure and reason have been logged and routed directly to the HR Director & HR Admin.",
        });
        setReason("");
        setProofDescription("");
        onClose();
        if (onSuccess) onSuccess();
      } else {
        toast({
          variant: "error",
          title: "Submission Failed",
          description: data.error || "Could not submit emergency checkout request.",
        });
      }
    } catch {
      toast({
        variant: "error",
        title: "Network Error",
        description: "Could not communicate with the attendance server.",
      });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/80 animate-in fade-in duration-200">
      <div className="relative w-full max-w-xl bg-white rounded-3xl shadow-2xl border border-slate-200 overflow-hidden text-slate-900 max-h-[94vh] flex flex-col">
        {/* Executive Header Banner */}
        <div className="bg-gradient-to-r from-red-600 via-rose-600 to-red-700 p-6 text-white flex items-start justify-between shrink-0 shadow-lg relative overflow-hidden">
          {/* Subtle background texture */}
          <div className="absolute -top-10 -right-10 w-40 h-40 bg-white/10 rounded-full blur-2xl pointer-events-none" />

          <div className="flex items-center gap-4 relative z-10">
            <div className="w-14 h-14 rounded-2xl bg-white/20 flex items-center justify-center text-3xl border border-white/30 shrink-0 shadow-inner">
              🚨
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-[11px] uppercase font-mono font-extrabold tracking-wider px-2.5 py-0.5 rounded-full bg-white/25 text-white shadow-xs">
                  Official Early Departure Form
                </span>
                <span className="text-xs font-mono text-red-100 flex items-center gap-1 bg-black/20 px-2.5 py-0.5 rounded-full">
                  <Clock className="w-3.5 h-3.5 text-amber-300" /> {currentTime || "Live Clock"}
                </span>
              </div>
              <h2 className="text-xl sm:text-2xl font-black tracking-tight mt-1 text-white">Emergency Checkout Desk</h2>
              <p className="text-xs text-red-100 mt-0.5">{currentDate}</p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="text-white/80 hover:text-white p-2 rounded-full hover:bg-white/15 transition-colors cursor-pointer relative z-10"
            title="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="p-6 sm:p-7 space-y-5 overflow-y-auto flex-1 bg-slate-50/50">
          {/* Direct HR Routing Notice */}
          <div className="bg-gradient-to-r from-amber-50 to-orange-50 border border-amber-200/90 rounded-2xl p-4 flex items-start gap-3 shadow-xs">
            <ShieldAlert className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
            <div className="text-xs">
              <h4 className="font-extrabold text-amber-950 text-sm">Direct HR Director &amp; HR Admin Notification</h4>
              <p className="text-amber-800 mt-0.5 leading-relaxed">
                Submitting this request will immediately record your departure timestamp (<strong>{currentTime}</strong>) and route your reason directly to the <strong>HR Director &amp; HR Admin</strong> for formal approval on the Executive Approvals dashboard.
              </p>
            </div>
          </div>

          {/* Quick 1-Tap Presets */}
          <div>
            <label className="text-xs font-extrabold text-slate-700 uppercase tracking-wider block mb-2">
              Select Quick Reason Preset:
            </label>
            <div className="flex flex-wrap gap-2">
              {QUICK_REASONS.map((q) => (
                <button
                  key={q.label}
                  type="button"
                  onClick={() => setReason(q.text)}
                  className="btn-press text-xs font-bold bg-white hover:bg-red-50 text-slate-700 hover:text-red-700 border border-slate-200 hover:border-red-300 px-3.5 py-1.5 rounded-xl transition-all shadow-2xs cursor-pointer flex items-center gap-1.5"
                >
                  {q.label}
                </button>
              ))}
            </div>
          </div>

          {/* Required Reason Box */}
          <div className="space-y-1.5">
            <label className="text-xs font-extrabold text-slate-900 flex items-center justify-between">
              <span className="flex items-center gap-1 text-sm">
                <span>Reason for Emergency Departure</span>
                <span className="text-red-500 font-black">*</span>
              </span>
              <span className="text-[11px] text-slate-400 font-mono">
                {reason.length} characters
              </span>
            </label>
            <textarea
              required
              rows={4}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Provide clear details regarding the medical emergency, urgent family matter, or unforeseen situation..."
              className="w-full text-xs sm:text-sm bg-white border-2 border-slate-200 focus:border-red-500 focus:ring-4 focus:ring-red-500/15 rounded-2xl p-4 outline-none transition-all placeholder:text-slate-400 shadow-sm resize-none font-medium leading-relaxed text-slate-900"
            />
          </div>

          {/* Optional Proof / Document Details */}
          <div className="space-y-1.5">
            <label className="text-xs font-bold text-slate-700 flex items-center justify-between">
              <span className="flex items-center gap-1.5">
                <FileText className="w-3.5 h-3.5 text-slate-500" />
                Supporting Proof / Document Reference (Optional)
              </span>
              <span className="text-[10px] text-slate-400 font-normal">Optional</span>
            </label>
            <input
              type="text"
              value={proofDescription}
              onChange={(e) => setProofDescription(e.target.value)}
              placeholder="e.g. Hospital prescription reference, doctor name, clinic token, or document details"
              className="w-full text-xs sm:text-sm bg-white border border-slate-200 focus:border-red-500 focus:ring-3 focus:ring-red-500/15 rounded-xl px-4 py-3 outline-none transition-all placeholder:text-slate-400 shadow-2xs font-medium text-slate-900"
            />
          </div>

          {/* Action Buttons with Big Professional Submit Button */}
          <div className="pt-4 border-t border-slate-200 flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-3">
            <button
              type="button"
              disabled={submitting}
              onClick={onClose}
              className="btn-press text-xs sm:text-sm font-bold text-slate-600 hover:text-slate-900 bg-slate-100 hover:bg-slate-200 py-3.5 px-6 rounded-2xl transition-colors cursor-pointer text-center"
            >
              Cancel
            </button>

            <button
              type="submit"
              disabled={submitting || !reason.trim()}
              className="btn-press text-xs sm:text-sm font-black tracking-wide uppercase text-white bg-gradient-to-r from-red-600 via-rose-600 to-red-700 hover:from-red-700 hover:via-rose-700 hover:to-red-800 disabled:opacity-50 py-3.5 sm:py-4 px-8 rounded-2xl shadow-xl shadow-red-950/30 ring-2 ring-red-400/40 flex items-center justify-center gap-2.5 transition-all cursor-pointer text-center flex-1 sm:flex-initial"
            >
              {submitting ? (
                <>
                  <Loader2 className="w-5 h-5 animate-spin" />
                  <span>Submitting to HR Director...</span>
                </>
              ) : (
                <>
                  <Send className="w-5 h-5" />
                  <span>Submit Emergency Checkout</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
