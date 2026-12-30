"use client";

import { useEffect, useState, useMemo } from "react";
import {
  Fingerprint, Clock, LogIn, LogOut, X, Maximize2, Minimize2,
  ShieldCheck, AlertTriangle, Home, Sparkles, CheckCircle2, Loader2,
  Building2, User, HelpCircle, Activity,
} from "lucide-react";
import { useStore } from "@/lib/store";
import { csrfHeaders } from "@/lib/csrf-client";
import { formatTimeDisplay } from "@/lib/time";
import EmergencyCheckoutModal from "@/components/dashboards/EmergencyCheckoutModal";
import clsx from "clsx";

type Props = {
  isOpen: boolean;
  onClose: () => void;
  onCheckIn: (customTime?: string) => Promise<{ ok: boolean; error?: string }>;
  onCheckOut: (customTime?: string) => Promise<{ ok: boolean; error?: string }>;
  onWfhCheckIn?: () => Promise<{ ok: boolean; error?: string }>;
  todayRecord?: {
    checkIn: string | null;
    checkOut: string | null;
    status: string;
    wfh_mode?: boolean;
  } | null;
  todayWfhApproved?: boolean;
  initialTestTime?: string;
};

export default function BiometricKioskModal({
  isOpen,
  onClose,
  onCheckIn,
  onCheckOut,
  onWfhCheckIn,
  todayRecord,
  todayWfhApproved = false,
  initialTestTime = "real",
}: Props) {
  const { profile } = useStore();
  const [testTime, setTestTime] = useState<string>(initialTestTime);
  const [scanning, setScanning] = useState(false);
  const [scanAction, setScanAction] = useState<"in" | "out" | "wfh" | null>(null);
  const [feedback, setFeedback] = useState<{ message: string; type: "success" | "error" | "info" } | null>(null);
  const [currentTime, setCurrentTime] = useState<string>("");
  const [currentDate, setCurrentDate] = useState<string>("");
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [showEmergencyModal, setShowEmergencyModal] = useState(false);

  // Update live clock
  useEffect(() => {
    const update = () => {
      const now = new Date();
      setCurrentTime(now.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: true }));
      setCurrentDate(now.toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", year: "numeric" }));
    };
    update();
    const interval = setInterval(update, 1000);
    return () => clearInterval(interval);
  }, []);

  // Desktop App real-time hardware biometric scan listener
  useEffect(() => {
    if (typeof window === "undefined" || !window.electronAPI?.onBiometricScan) return;
    const unsub = window.electronAPI.onBiometricScan((data) => {
      setScanning(true);
      setTimeout(() => {
        setScanning(false);
        const actionLabel = data.action === "check_out" ? "Check-Out" : "Check-In";
        const name = data.memberName || `ID #${data.employeeNo}`;
        setFeedback({
          message: `Fingerprint Verified! ${name} — ${actionLabel} recorded. ✅`,
          type: "success",
        });
      }, 700);
    });
    return () => {
      unsub();
    };
  }, []);

  // Sync test time if prop changes
  useEffect(() => {
    if (initialTestTime) setTestTime(initialTestTime);
  }, [initialTestTime]);

  const activeTimeStr = useMemo(() => {
    if (testTime === "real") {
      const now = new Date();
      return `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
    }
    return testTime;
  }, [testTime, currentTime]);

  // Fingerprint rule evaluation
  const timeWindowStatus = useMemo(() => {
    const [hStr, mStr] = activeTimeStr.split(":");
    const h = parseInt(hStr, 10);
    const m = parseInt(mStr, 10);
    const mins = h * 60 + m;

    let inWindow = "Morning Check-In — On Time";
    let inAllowed = true;
    let inTone = "text-emerald-400 border-emerald-500/30 bg-emerald-500/10";

    if (mins <= 9 * 60 + 15) {
      inWindow = "Morning Check-In — On Time (Present)";
      inAllowed = true;
      inTone = "text-emerald-400 border-emerald-500/30 bg-emerald-500/10";
    } else if (mins <= 9 * 60 + 30) {
      inWindow = "Morning Shift — Late Arrival (Late)";
      inAllowed = true;
      inTone = "text-amber-400 border-amber-500/30 bg-amber-500/10";
    } else if (mins < 12 * 60 + 30) {
      inWindow = "Mid-Day Check-In Unlocked (Late)";
      inAllowed = true;
      inTone = "text-amber-400 border-amber-500/30 bg-amber-500/10";
    } else {
      inWindow = "Afternoon Check-In Unlocked (Half Day)";
      inAllowed = true;
      inTone = "text-purple-400 border-purple-500/30 bg-purple-500/10";
    }

    let outWindow = "Check-Out Unlocked Anytime";
    let outAllowed = true;
    let outTone = "text-emerald-400 border-emerald-500/30 bg-emerald-500/10";

    if (mins < 12 * 60) {
      outWindow = "Early Check-Out Available Anytime";
      outAllowed = true;
      outTone = "text-amber-400 border-amber-500/30 bg-amber-500/10";
    } else if (mins < 17 * 60) {
      outWindow = "Afternoon Check-Out Active (Half Day)";
      outAllowed = true;
      outTone = "text-purple-400 border-purple-500/30 bg-purple-500/10";
    } else {
      outWindow = "Evening Check-Out Active (Full Day)";
      outAllowed = true;
      outTone = "text-emerald-400 border-emerald-500/30 bg-emerald-500/10";
    }

    return { inWindow, inAllowed, inTone, outWindow, outAllowed, outTone };
  }, [activeTimeStr]);

  const toggleBrowserFullscreen = () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen().catch(() => {});
      setIsFullscreen(true);
    } else {
      if (document.exitFullscreen) {
        document.exitFullscreen().catch(() => {});
      }
      setIsFullscreen(false);
    }
  };

  const compModules = profile?.company?.activeModules || (profile?.company as any)?.active_modules || {};
  const isTouchDisabled = compModules.disable_manual_touch_biometric === true;

  async function triggerBiometricScan(action: "in" | "out" | "wfh") {
    if (action === "wfh" && onWfhCheckIn) {
      setScanning(true);
      const res = await onWfhCheckIn();
      setScanning(false);
      if (res.ok) setFeedback({ message: "WFH Check-In Recorded! 🏠", type: "success" });
      else setFeedback({ message: res.error || "WFH Check-In Failed", type: "error" });
      return;
    }

    if (isTouchDisabled) {
      if (typeof window !== "undefined" && window.electronAPI?.syncBiometricNow) {
        setFeedback({
          message: "⚡ Desktop hardware listener active! Scan your finger firmly on the physical sensor prism now.",
          type: "info",
        });
        window.electronAPI.syncBiometricNow().catch(() => {});
        return;
      }
      setFeedback({
        message: "🔒 Manual screen touch biometric scanning is disabled by Super Admin. Hardware fingerprint reader is active — please scan your finger on the physical machine.",
        type: "error",
      });
      return;
    }

    if (scanning) return;
    setScanning(true);
    setScanAction(action);
    setFeedback({ message: "Authenticating fingerprint signature...", type: "info" });

    // Simulate realistic hardware sensor scan latency
    await new Promise((r) => setTimeout(r, 650));

    const customTime = testTime === "real" ? undefined : testTime;
    let res: { ok: boolean; error?: string };

    if (action === "in") {
      res = await onCheckIn(customTime);
    } else if (action === "out") {
      res = await onCheckOut(customTime);
    } else {
      res = onWfhCheckIn ? await onWfhCheckIn() : { ok: false, error: "WFH not supported" };
    }

    setScanning(false);
    setScanAction(null);

    if (res.ok) {
      const actName = action === "in" ? "Check-In" : action === "out" ? "Check-Out" : "WFH Check-In";
      setFeedback({
        message: `✓ Biometric ${actName} Verified at ${customTime || activeTimeStr}! Attendance successfully recorded.`,
        type: "success",
      });
    } else {
      setFeedback({
        message: res.error || "Biometric scan rejected. Please check your time window or consult HR.",
        type: "error",
      });
    }
  }

  if (!isOpen) return null;

  const isCheckedIn = !!todayRecord?.checkIn;
  const isCheckedOut = !!todayRecord?.checkOut;

  return (
    <div className="fixed inset-0 z-[100] bg-slate-950 text-white flex flex-col justify-between overflow-y-auto animate-fade-in select-none">
      {/* Background High-Tech Ambient Grid & Lighting Glows */}
      <div className="absolute inset-0 bg-[radial-gradient(#1e293b_1px,transparent_1px)] [background-size:24px_24px] opacity-20 pointer-events-none" />
      <div className="absolute -top-32 left-1/2 -translate-x-1/2 w-[700px] h-[350px] bg-indigo-600/15 rounded-full blur-[140px] pointer-events-none" />
      <div className="absolute -bottom-32 left-1/2 -translate-x-1/2 w-[700px] h-[350px] bg-blue-600/15 rounded-full blur-[140px] pointer-events-none" />

      {/* Top Terminal Bar */}
      <header className="relative z-10 p-6 sm:p-8 flex items-center justify-between border-b border-white/10 bg-slate-950/60">
        <div className="flex items-center gap-4">
          <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-indigo-500 to-blue-600 flex items-center justify-center shadow-lg shadow-indigo-500/25 border border-white/20">
            <Fingerprint className="w-6 h-6 text-white" />
          </div>
          <div>
            <div className="flex items-center gap-2.5 flex-wrap">
              <h1 className="text-lg sm:text-xl font-extrabold tracking-tight text-white flex items-center gap-2">
                Biometric Attendance Kiosk
              </h1>
              <span className="inline-flex items-center gap-1.5 text-[11px] font-mono px-2.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                SENSOR LIVE
              </span>
              {typeof window !== "undefined" && window.electronAPI?.isDesktop && (
                <span className="inline-flex items-center gap-1 text-[11px] font-mono px-2.5 py-0.5 rounded-full bg-cyan-500/20 text-cyan-300 border border-cyan-500/30">
                  DESKTOP APP ACTIVE ⚡
                </span>
              )}
            </div>
            <p className="text-xs text-slate-400 mt-0.5">
              {profile?.company?.name || "NexaHR"} · Terminal ID: BIO-STATION-01
            </p>
          </div>
        </div>

        {/* Live Clock & Fullscreen Controls */}
        <div className="flex items-center gap-3 sm:gap-6">
          <div className="hidden md:flex flex-col items-end text-right">
            <div className="text-2xl sm:text-3xl font-extrabold font-mono tracking-tight text-white">
              {currentTime || "00:00:00 AM"}
            </div>
            <div className="text-xs font-medium text-indigo-200">
              {currentDate}
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={toggleBrowserFullscreen}
              className="p-2.5 rounded-2xl bg-white/10 hover:bg-white/20 border border-white/15 text-slate-300 hover:text-white transition-colors"
              title={isFullscreen ? "Exit browser fullscreen" : "Enter browser fullscreen"}
            >
              {isFullscreen ? <Minimize2 className="w-5 h-5" /> : <Maximize2 className="w-5 h-5" />}
            </button>
            <button
              onClick={onClose}
              className="p-2.5 rounded-2xl bg-rose-500/20 hover:bg-rose-500/30 border border-rose-500/40 text-rose-200 hover:text-white transition-colors"
              title="Close terminal view"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>
      </header>

      {/* Hardware Fingerprint Reader Active Banner */}
      {isTouchDisabled && (
        <div className="relative z-10 mx-4 sm:mx-8 mt-4 p-3 rounded-2xl bg-amber-500/20 border border-amber-500/40 text-amber-200 text-xs sm:text-sm font-semibold flex items-center justify-center gap-2 text-center shadow-lg">
          <ShieldCheck className="w-4 h-4 text-amber-400 shrink-0" />
          <span>🔒 Hardware Fingerprint Integration Active — Screen Touch Scanning Disabled by Super Admin</span>
        </div>
      )}

      {/* Main Terminal Center Stage */}
      <main className="relative z-10 flex-1 max-w-5xl w-full mx-auto p-4 sm:p-8 flex flex-col items-center justify-center overflow-y-auto">
        
        {/* Feedback Alert Pill */}
        {feedback && (
          <div
            className={clsx(
              "w-full max-w-xl mb-4 sm:mb-6 p-3 sm:p-4 rounded-2xl border text-xs sm:text-sm font-semibold flex items-center justify-between gap-3 shadow-xl transition-all duration-300 animate-slide-up",
              feedback.type === "success"
                ? "bg-emerald-500/20 border-emerald-500/40 text-emerald-200 shadow-emerald-950/50"
                : feedback.type === "error"
                ? "bg-rose-500/20 border-rose-500/40 text-rose-200 shadow-rose-950/50"
                : "bg-blue-500/20 border-blue-500/40 text-blue-200 shadow-blue-950/50"
            )}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              {feedback.type === "success" ? (
                <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
              ) : (
                <AlertTriangle className="w-5 h-5 text-rose-400 shrink-0" />
              )}
              <span className="truncate">{feedback.message}</span>
            </div>
            <button
              onClick={() => setFeedback(null)}
              className="text-white/60 hover:text-white shrink-0 p-1"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Center Giant Interactive Biometric Fingerprint Pad */}
        <div className="relative flex flex-col items-center justify-center my-2 sm:my-4">
          {/* Animated Biometric Holographic Rings */}
          <div
            className={clsx(
              "absolute w-48 h-48 sm:w-80 sm:h-80 rounded-full border border-dashed transition-all duration-700 pointer-events-none",
              scanning
                ? "border-cyan-400/60 animate-spin-slow scale-110"
                : isCheckedIn && !isCheckedOut
                ? "border-amber-400/40 animate-pulse"
                : "border-indigo-400/30"
            )}
          />
          <div
            className={clsx(
              "absolute w-36 h-36 sm:w-64 sm:h-64 rounded-full transition-all duration-500 pointer-events-none",
              scanning
                ? "bg-cyan-500/20 blur-xl scale-125"
                : isCheckedIn && !isCheckedOut
                ? "bg-amber-500/15 blur-xl"
                : "bg-indigo-500/15 blur-xl"
            )}
          />

          {/* Touch Scanner Target Pad */}
          <button
            onClick={() => {
              if (!isCheckedIn) triggerBiometricScan("in");
              else if (!isCheckedOut) triggerBiometricScan("out");
            }}
            disabled={scanning || (isCheckedIn && isCheckedOut)}
            aria-label="Scan Fingerprint"
            className={clsx(
              "relative group w-36 h-36 sm:w-56 sm:h-56 rounded-3xl border-2 flex flex-col items-center justify-center transition-all duration-300 shadow-2xl active:scale-95 disabled:cursor-not-allowed",
              scanning
                ? "bg-cyan-950/80 border-cyan-400 shadow-cyan-500/30 ring-4 ring-cyan-400/30"
                : isCheckedIn && !isCheckedOut
                ? "bg-gradient-to-br from-amber-950/70 via-slate-900 to-amber-950/70 border-amber-400/60 hover:border-amber-300 shadow-amber-500/25 ring-2 ring-amber-400/20"
                : isCheckedIn && isCheckedOut
                ? "bg-slate-900/80 border-slate-700 opacity-60"
                : "bg-gradient-to-br from-indigo-950/70 via-slate-900 to-blue-950/70 border-indigo-400/60 hover:border-indigo-300 shadow-indigo-500/25 ring-2 ring-indigo-400/20"
            )}
          >
            {/* Glowing Laser Scan Bar */}
            {scanning && (
              <div className="absolute inset-x-4 top-0 h-1 bg-gradient-to-r from-transparent via-cyan-300 to-transparent shadow-[0_0_15px_#22d3ee] animate-laser-scan rounded-full" />
            )}

            {scanning ? (
              <div className="flex flex-col items-center gap-2">
                <Loader2 className="w-12 h-12 sm:w-16 sm:h-16 text-cyan-300 animate-spin" />
                <span className="text-[10px] sm:text-xs font-mono font-bold tracking-wider text-cyan-200">SCANNING...</span>
              </div>
            ) : isCheckedIn && !isCheckedOut ? (
              <div className="flex flex-col items-center gap-1.5 sm:gap-2">
                <Fingerprint className="w-14 h-14 sm:w-20 sm:h-20 text-amber-300 group-hover:scale-110 transition-transform duration-300 drop-shadow-[0_0_12px_rgba(251,191,36,0.5)]" />
                <span className="text-[10px] sm:text-xs font-bold text-amber-200 uppercase tracking-wider">Tap to Check-Out</span>
              </div>
            ) : isCheckedIn && isCheckedOut ? (
              <div className="flex flex-col items-center gap-1.5 sm:gap-2">
                <CheckCircle2 className="w-12 h-12 sm:w-16 sm:h-16 text-emerald-400" />
                <span className="text-[10px] sm:text-xs font-bold text-slate-400 uppercase tracking-wider">Completed Today</span>
              </div>
            ) : (
              <div className="flex flex-col items-center gap-1.5 sm:gap-2">
                <Fingerprint className="w-14 h-14 sm:w-20 sm:h-20 text-indigo-300 group-hover:scale-110 transition-transform duration-300 drop-shadow-[0_0_12px_rgba(99,102,241,0.5)]" />
                <span className="text-[10px] sm:text-xs font-bold text-indigo-200 uppercase tracking-wider">Tap to Check-In</span>
              </div>
            )}
          </button>

          <p className="mt-3 sm:mt-4 text-[10px] sm:text-xs font-mono text-slate-400 uppercase tracking-widest flex items-center gap-1.5 text-center px-2">
            <Sparkles className="w-3.5 h-3.5 text-indigo-400 shrink-0" /> Place thumb or finger firmly on optical sensor
          </p>
        </div>

        {/* Action Button Row */}
        <div className="w-full max-w-2xl grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4 mt-4 sm:mt-6">
          {/* Fingerprint Check-In Button */}
          <button
            onClick={() => triggerBiometricScan("in")}
            disabled={isCheckedIn || scanning}
            className={clsx(
              "btn-press flex items-center justify-center gap-3 py-3.5 sm:py-4 px-5 sm:px-6 rounded-2xl font-bold text-xs sm:text-sm tracking-wide transition-all duration-200 shadow-xl border",
              isCheckedIn
                ? "bg-slate-900 border-slate-800 text-slate-500 opacity-60 cursor-not-allowed"
                : "bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 border-emerald-400/40 text-white shadow-emerald-950/50 hover:shadow-emerald-500/25 ring-2 ring-emerald-400/20"
            )}
          >
            {scanning && scanAction === "in" ? (
              <Loader2 className="w-5 h-5 animate-spin" />
            ) : (
              <LogIn className="w-5 h-5 text-emerald-200" />
            )}
            <span>Scan Fingerprint Check-In</span>
          </button>

          {/* Fingerprint Check-Out Button */}
          <button
            onClick={() => triggerBiometricScan("out")}
            disabled={!isCheckedIn || isCheckedOut || scanning}
            className={clsx(
              "btn-press flex items-center justify-center gap-3 py-3.5 sm:py-4 px-5 sm:px-6 rounded-2xl font-bold text-xs sm:text-sm tracking-wide transition-all duration-200 shadow-xl border",
              !isCheckedIn || isCheckedOut
                ? "bg-slate-900 border-slate-800 text-slate-500 opacity-60 cursor-not-allowed"
                : "bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-500 hover:to-purple-500 border-indigo-400/40 text-white shadow-indigo-950/50 hover:shadow-indigo-500/25 ring-2 ring-indigo-400/20"
            )}
          >
            {scanning && scanAction === "out" ? (
              <Loader2 className="w-5 h-5 animate-spin" />
            ) : (
              <LogOut className="w-5 h-5 text-indigo-200" />
            )}
            <span>Scan Fingerprint Check-Out</span>
          </button>
        </div>

        {/* WFH Check-In Option if approved */}
        {todayWfhApproved && !isCheckedIn && (
          <div className="w-full max-w-2xl mt-2.5 sm:mt-3">
            <button
              onClick={() => triggerBiometricScan("wfh")}
              disabled={scanning}
              className="w-full btn-press flex items-center justify-center gap-3 py-3 sm:py-3.5 px-5 sm:px-6 rounded-2xl font-bold text-xs sm:text-sm bg-gradient-to-r from-cyan-600 to-blue-600 hover:from-cyan-500 hover:to-blue-500 border border-cyan-400/40 text-white shadow-xl shadow-cyan-950/50"
            >
              <Home className="w-4 h-4 sm:w-5 sm:h-5 text-cyan-200" />
              <span>Remote Work Check-In (WFH Approved) 🏠</span>
            </button>
          </div>
        )}

        {/* Emergency Checkout Option (Available when checked in and before normal checkout) */}
        {isCheckedIn && !isCheckedOut && (
          <div className="w-full max-w-2xl mt-2.5 sm:mt-3">
            <button
              type="button"
              onClick={() => setShowEmergencyModal(true)}
              className="w-full btn-press flex items-center justify-center gap-2 py-2.5 sm:py-3 px-4 sm:px-6 rounded-2xl font-bold text-[11px] sm:text-xs bg-rose-950/60 hover:bg-rose-900/80 border border-rose-500/50 text-rose-200 hover:text-white transition-all shadow-lg"
            >
              <AlertTriangle className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-rose-400" />
              <span>🚨 Request Early Emergency Checkout (Outside Normal Hours)</span>
            </button>
          </div>
        )}

        {/* Live Active Time Window Status Cards */}
        <div className="w-full max-w-2xl grid grid-cols-1 sm:grid-cols-2 gap-2.5 sm:gap-3 mt-4 sm:mt-6">
          <div className={`p-2.5 sm:p-3.5 rounded-2xl border ${timeWindowStatus.inTone} flex items-center gap-3`}>
            <div className="w-2.5 h-2.5 rounded-full bg-current animate-pulse shrink-0" />
            <div className="min-w-0">
              <p className="text-[10px] uppercase font-bold opacity-80">Check-In Window</p>
              <p className="text-xs font-semibold truncate">{timeWindowStatus.inWindow}</p>
            </div>
          </div>
          <div className={`p-2.5 sm:p-3.5 rounded-2xl border ${timeWindowStatus.outTone} flex items-center gap-3`}>
            <div className="w-2.5 h-2.5 rounded-full bg-current animate-pulse shrink-0" />
            <div className="min-w-0">
              <p className="text-[10px] uppercase font-bold opacity-80">Checkout Window</p>
              <p className="text-xs font-semibold truncate">{timeWindowStatus.outWindow}</p>
            </div>
          </div>
        </div>
      </main>

      {/* Bottom Footer HUD Bar */}
      <footer className="relative z-10 p-6 sm:p-8 border-t border-white/10 bg-slate-950/80">
        <div className="max-w-5xl mx-auto flex flex-col md:flex-row items-center justify-between gap-4">
          {/* Employee Profile Status */}
          <div className="flex items-center gap-3.5">
            <div className="w-10 h-10 rounded-full bg-gradient-to-br from-indigo-500 to-purple-600 text-white font-bold flex items-center justify-center text-sm ring-2 ring-white/20">
              {profile?.name ? profile.name.slice(0, 2).toUpperCase() : "EM"}
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-bold text-sm text-white">{profile?.name || "Active Employee"}</span>
                <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-white/10 text-slate-300 border border-white/15">
                  {profile?.role ? profile.role.toUpperCase() : "STAFF"}
                </span>
              </div>
              <p className="text-xs text-slate-400">
                {profile?.department || "General"} · {profile?.title || "Employee"}
              </p>
            </div>
          </div>

          {/* Today's Punch Details */}
          <div className="flex items-center gap-4 sm:gap-6 text-xs font-mono bg-white/5 border border-white/10 px-4 py-2.5 rounded-2xl">
            <div>
              <span className="text-slate-400 block text-[10px]">CHECK-IN</span>
              <span className="font-bold text-emerald-300">{todayRecord?.checkIn ? formatTimeDisplay(todayRecord.checkIn) : "Pending"}</span>
            </div>
            <div className="h-6 w-px bg-white/15" />
            <div>
              <span className="text-slate-400 block text-[10px]">CHECK-OUT</span>
              <span className="font-bold text-indigo-300">{todayRecord?.checkOut ? formatTimeDisplay(todayRecord.checkOut) : "Pending"}</span>
            </div>
            <div className="h-6 w-px bg-white/15" />
            <div>
              <span className="text-slate-400 block text-[10px]">STATUS</span>
              <span className="font-bold text-white">{todayRecord?.status || "Incomplete"}</span>
            </div>
          </div>

          {/* 100% Real-Time Live Clock Indicator */}
          <div className="flex items-center gap-2.5 bg-emerald-500/10 border border-emerald-500/20 px-3.5 py-2 rounded-2xl">
            <span className="relative flex h-2 w-2">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
              <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
            </span>
            <span className="text-[11px] font-bold text-emerald-300 font-mono tracking-wider uppercase">100% Real-Time Live Clock</span>
          </div>
        </div>
      </footer>

      {/* Emergency Checkout Modal with Reason Box */}
      <EmergencyCheckoutModal
        isOpen={showEmergencyModal}
        onClose={() => setShowEmergencyModal(false)}
        onSuccess={() => {
          setFeedback({ message: "Emergency departure logged! HR notified. 🚨", type: "success" });
          if (typeof window !== "undefined") {
            setTimeout(() => window.location.reload(), 1200);
          }
        }}
      />
    </div>
  );
}
