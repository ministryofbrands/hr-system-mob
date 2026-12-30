"use client";

import { useEffect, useState } from "react";
import { Fingerprint, CheckCircle2, LogIn, LogOut, Loader2, Maximize2, Clock } from "lucide-react";
import { formatTimeDisplay } from "@/lib/time";
import { useStore } from "@/lib/store";
import clsx from "clsx";

interface GreetingBiometricBoxProps {
  todayRecord?: {
    checkIn?: string | null;
    checkOut?: string | null;
    status?: string;
  } | null;
  onCheckIn: (customTime?: string) => Promise<{ ok: boolean; error?: string }>;
  onCheckOut: (customTime?: string) => Promise<{ ok: boolean; error?: string }>;
  onOpenFullscreen: () => void;
}

export default function GreetingBiometricBox({
  todayRecord,
  onCheckIn,
  onCheckOut,
  onOpenFullscreen,
}: GreetingBiometricBoxProps) {
  const { profile } = useStore();
  const compModules = profile?.company?.activeModules || (profile?.company as any)?.active_modules || {};
  const isTouchDisabled = compModules.disable_manual_touch_biometric === true;

  const [clock, setClock] = useState<string>("");
  const [busy, setBusy] = useState<"in" | "out" | null>(null);
  const [feedback, setFeedback] = useState<{ text: string; type: "success" | "error" } | null>(null);

  useEffect(() => {
    const update = () => {
      setClock(new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" }));
    };
    update();
    const interval = setInterval(update, 1000);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    if (typeof window === "undefined" || !window.electronAPI?.onBiometricScan) return;
    const unsub = window.electronAPI.onBiometricScan((data) => {
      const actionText = data.action === "check_out" ? "Check-Out" : "Check-In";
      const name = data.memberName || `ID #${data.employeeNo}`;
      setFeedback({ text: `Terminal scan: ${name} (${actionText})`, type: "success" });
    });
    return () => unsub();
  }, []);

  const isCheckedIn = !!todayRecord?.checkIn;
  const isCheckedOut = !!todayRecord?.checkOut;

  const handlePadTap = async () => {
    if (isTouchDisabled) {
      if (typeof window !== "undefined" && window.electronAPI?.syncBiometricNow) {
        setFeedback({ text: "Syncing with hardware terminal...", type: "success" });
        window.electronAPI.syncBiometricNow().catch(() => {});
        return;
      }
      setFeedback({ text: "Hardware terminal required for check-in", type: "error" });
      return;
    }

    if (isCheckedOut) {
      onOpenFullscreen();
      return;
    }

    if (!isCheckedIn) {
      setBusy("in");
      setFeedback(null);
      const res = await onCheckIn();
      setBusy(null);
      setFeedback(res.ok ? { text: "Checked in", type: "success" } : { text: res.error || "Check-in failed", type: "error" });
    } else {
      setBusy("out");
      setFeedback(null);
      const res = await onCheckOut();
      setBusy(null);
      setFeedback(res.ok ? { text: "Checked out", type: "success" } : { text: res.error || "Check-out failed", type: "error" });
    }
  };

  return (
    <div className="bg-slate-50 rounded-2xl p-4 border border-slate-200/80 w-full sm:w-[270px] shrink-0 text-slate-900">
      {/* Header with Live Clock & Terminal Launcher */}
      <div className="flex items-center justify-between gap-2 mb-3">
        <div className="flex items-center gap-1.5 font-mono text-xs text-slate-700 font-semibold tabular-nums">
          <Clock className="w-3.5 h-3.5 text-slate-400" />
          <span>{clock || "--:--:--"}</span>
        </div>

        <button
          type="button"
          onClick={onOpenFullscreen}
          title="Open Fullscreen Attendance Terminal"
          className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-600 hover:text-slate-900 bg-white hover:bg-slate-100 border border-slate-200 px-2.5 py-1 rounded-lg transition-colors"
        >
          <Maximize2 className="w-3 h-3 text-slate-500" />
          <span>Terminal</span>
        </button>
      </div>

      {/* Status & Quick Scan Trigger */}
      <div className="flex items-center gap-3 mb-3">
        <button
          type="button"
          onClick={handlePadTap}
          disabled={busy !== null}
          title={
            !isCheckedIn
              ? "Click to check in"
              : !isCheckedOut
              ? "Click to check out"
              : "Completed for today - open terminal"
          }
          className={clsx(
            "w-12 h-12 rounded-xl flex items-center justify-center shrink-0 border transition-colors cursor-pointer",
            isCheckedOut
              ? "bg-slate-100 border-slate-200 text-slate-400"
              : isCheckedIn
              ? "bg-emerald-50 border-emerald-200 text-emerald-600 hover:bg-emerald-100"
              : "bg-blue-50 border-blue-200 text-blue-600 hover:bg-blue-100"
          )}
        >
          {busy ? <Loader2 className="w-5 h-5 animate-spin" /> : <Fingerprint className="w-6 h-6" />}
        </button>

        <div className="min-w-0 flex-1">
          <p className="text-xs font-semibold text-slate-900 flex items-center gap-1.5">
            {isCheckedOut ? (
              <>
                <CheckCircle2 className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                <span className="truncate">Out at {formatTimeDisplay(todayRecord?.checkOut)}</span>
              </>
            ) : isCheckedIn ? (
              <>
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                <span className="truncate">In at {formatTimeDisplay(todayRecord?.checkIn)}</span>
              </>
            ) : (
              <span>Not checked in</span>
            )}
          </p>
          <p className="text-[11px] text-slate-500 mt-0.5 truncate">
            {feedback ? (
              <span className={feedback.type === "success" ? "text-emerald-600 font-medium" : "text-rose-600 font-medium"}>
                {feedback.text}
              </span>
            ) : isTouchDisabled ? (
              "Hardware terminal active"
            ) : isCheckedOut ? (
              "Shift completed"
            ) : isCheckedIn ? (
              "Shift in progress"
            ) : (
              "Tap to record attendance"
            )}
          </p>
        </div>
      </div>

      {/* Action Buttons */}
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          disabled={busy !== null || isCheckedIn || isTouchDisabled}
          onClick={async () => {
            setBusy("in");
            setFeedback(null);
            const res = await onCheckIn();
            setBusy(null);
            setFeedback(res.ok ? { text: "Checked in", type: "success" } : { text: res.error || "Failed", type: "error" });
          }}
          className={clsx(
            "py-1.5 px-2.5 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors",
            isCheckedIn || isTouchDisabled
              ? "bg-slate-200/70 text-slate-400 cursor-not-allowed"
              : "bg-slate-900 hover:bg-slate-800 text-white"
          )}
        >
          <LogIn className="w-3.5 h-3.5" />
          <span>Check In</span>
        </button>

        <button
          type="button"
          disabled={busy !== null || !isCheckedIn || isCheckedOut || isTouchDisabled}
          onClick={async () => {
            setBusy("out");
            setFeedback(null);
            const res = await onCheckOut();
            setBusy(null);
            setFeedback(res.ok ? { text: "Checked out", type: "success" } : { text: res.error || "Failed", type: "error" });
          }}
          className={clsx(
            "py-1.5 px-2.5 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors border",
            !isCheckedIn || isCheckedOut || isTouchDisabled
              ? "bg-slate-100 text-slate-400 border-slate-200 cursor-not-allowed"
              : "bg-white hover:bg-slate-100 text-slate-700 border-slate-300"
          )}
        >
          <LogOut className="w-3.5 h-3.5" />
          <span>Check Out</span>
        </button>
      </div>
    </div>
  );
}
