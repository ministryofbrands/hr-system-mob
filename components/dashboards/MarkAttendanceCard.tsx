"use client";

import { useEffect, useState } from "react";
import { Fingerprint, Loader2, LogOut, Home, Send, X, Paperclip, FileText, Upload, Maximize2 } from "lucide-react";
import BiometricKioskModal from "@/components/dashboards/BiometricKioskModal";
import { csrfHeaders } from "@/lib/csrf-client";
import { acquireDeviceLocation } from "@/lib/browserLocation";
import { formatTimeDisplay, calculateHoursWorked, formatHoursWorked, getColomboTime } from "@/lib/time";
import clsx from "clsx";

type Props = {
  checkedIn: boolean;
  checkInTime: string | null;
  onMark: () => Promise<{ ok: boolean; error?: string }>;
  checkedOut?: boolean;
  checkOutTime?: string | null;
  onCheckOut?: () => Promise<{ ok: boolean; error?: string }>;
};

// UI-only "Mark Attendance" card — no biometric hardware involved. The
// fingerprint glyph is decorative; the button calls the same self
// check-in/check-out flow already used on /attendance
// (POST /api/attendance/checkin, POST /api/attendance/checkout).
//
// Supports WFH mode: employees can request WFH and check in remotely
// once approved by HR Director.
export default function MarkAttendanceCard({
  checkedIn,
  checkInTime,
  onMark,
  checkedOut = false,
  checkOutTime = null,
  onCheckOut,
}: Props) {
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [kioskOpen, setKioskOpen] = useState(false);

  // WFH state
  const [todayWfhReq, setTodayWfhReq] = useState<{ id: string; status: string; date: string; reason: string } | null>(null);
  const [showWfhModal, setShowWfhModal] = useState(false);
  const [wfhReason, setWfhReason] = useState("");
  const [wfhProofFile, setWfhProofFile] = useState<File | null>(null);
  const [submittingWfh, setSubmittingWfh] = useState(false);
  const [checkingInWfh, setCheckingInWfh] = useState(false);
  const [currentCardTime, setCurrentCardTime] = useState(() => getColomboTime());

  useEffect(() => {
    const timer = setInterval(() => setCurrentCardTime(getColomboTime()), 30_000);
    return () => clearInterval(timer);
  }, []);

  const today = new Date().toISOString().slice(0, 10);

  const fetchWfhStatus = async () => {
    try {
      const res = await fetch("/api/wfh", { credentials: "include" });
      if (res.ok) {
        const data = await res.json();
        const todayReq = (data.requests || []).find((r: { date: string }) => r.date === today);
        setTodayWfhReq(todayReq || null);
      }
    } catch {
      // silent
    }
  };

  useEffect(() => {
    fetchWfhStatus();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Desktop App real-time hardware biometric scan listener
  useEffect(() => {
    if (typeof window === "undefined" || !window.electronAPI?.onBiometricScan) return;
    const unsub = window.electronAPI.onBiometricScan((data) => {
      const actionText = data.action === "check_out" ? "Check-Out" : "Check-In";
      const name = data.memberName || `ID #${data.employeeNo}`;
      setNote(`Biometric Punch Verified: ${name} (${actionText}) ✅`);
    });
    return () => unsub();
  }, []);

  async function handleTap() {
    if (typeof window !== "undefined" && window.electronAPI?.syncBiometricNow) {
      window.electronAPI.syncBiometricNow().catch(() => {});
    }
    setBusy(true);
    setNote(null);
    const res = awaitingCheckOut && onCheckOut ? await onCheckOut() : await onMark();
    setNote(res.ok ? null : res.error || (awaitingCheckOut ? "Could not check out." : "Could not mark attendance."));
    setBusy(false);
  }

  async function handleWfhSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!wfhReason.trim()) return;
    setSubmittingWfh(true);
    try {
      const res = await fetch("/api/wfh", {
        method: "POST",
        headers: csrfHeaders(),
        credentials: "include",
        body: JSON.stringify({
          date: today,
          reason: wfhReason.trim() + (wfhProofFile ? ` [Attached proof: ${wfhProofFile.name}]` : ""),
        }),
      });
      const data = await res.json();
      if (res.ok) {
        setNote("WFH request submitted! Awaiting HR Director approval.");
        setShowWfhModal(false);
        setWfhReason("");
        setWfhProofFile(null);
        fetchWfhStatus();
      } else {
        setNote(data.error || "Could not submit WFH request.");
      }
    } catch {
      setNote("Network error.");
    } finally {
      setSubmittingWfh(false);
    }
  }

  async function handleWfhCheckIn(): Promise<{ ok: boolean; error?: string }> {
    setCheckingInWfh(true);
    setNote(null);
    try {
      let geo: { lat?: number; lng?: number } = {};
      try {
        const loc = await acquireDeviceLocation();
        if (loc.lat && loc.lng) geo = { lat: loc.lat, lng: loc.lng };
      } catch {}

      const res = await fetch("/api/attendance/checkin", {
        method: "POST",
        headers: csrfHeaders(),
        credentials: "include",
        body: JSON.stringify({ wfhMode: true, ...geo }),
      });
      const data = await res.json();
      if (res.ok) {
        setNote(`🏠 WFH Check-In successful! Status: ${data.record?.status}`);
        // Force page refresh to update dashboard state
        window.location.reload();
        return { ok: true };
      } else {
        const err = data.error || "WFH Check-In failed.";
        setNote(err);
        return { ok: false, error: err };
      }
    } catch {
      const err = "Network error during WFH check-in.";
      setNote(err);
      return { ok: false, error: err };
    } finally {
      setCheckingInWfh(false);
    }
  }

  const awaitingCheckOut = checkedIn && !checkedOut && !!onCheckOut;
  const disabled = busy || checkedOut;
  const label = checkedOut ? "Done for the day" : awaitingCheckOut ? "Tap to check out" : "Tap to mark attendance";
  const wfhApproved = todayWfhReq?.status === "Approved";

  return (
    <>
      {/* WFH Request Modal */}
      {showWfhModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60">
          <div className="bg-white rounded-3xl p-6 max-w-md w-full shadow-2xl border border-slate-200 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <div className="w-9 h-9 rounded-xl bg-cyan-100 flex items-center justify-center text-lg">🏠</div>
                <div>
                  <h3 className="font-bold text-slate-900 text-sm">Request Work From Home</h3>
                  <p className="text-xs text-slate-500">For today — requires HR Director approval</p>
                </div>
              </div>
              <button onClick={() => setShowWfhModal(false)} className="text-slate-400 hover:text-slate-600 p-1 rounded-full hover:bg-slate-100">
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleWfhSubmit} className="space-y-3 text-xs">
              <div className="bg-cyan-50 border border-cyan-200 p-3 rounded-2xl text-cyan-800 text-[11px]">
                <strong>Policy:</strong> Same time rules apply for WFH check-in (before 09:30 AM). Once approved, a remote check-in button will appear here.
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Reason for WFH <span className="text-rose-500">*</span></label>
                <textarea
                  required
                  rows={2}
                  value={wfhReason}
                  onChange={(e) => setWfhReason(e.target.value)}
                  placeholder="e.g. Working from home due to personal appointment..."
                  className="w-full text-xs p-3 border border-slate-200 rounded-2xl outline-none focus:border-cyan-500 focus:ring-2 focus:ring-cyan-500/20"
                />
              </div>

              {/* Document Proof Attachment Section */}
              <div>
                <label className="block font-semibold text-slate-700 mb-1 flex items-center justify-between">
                  <span className="flex items-center gap-1.5">
                    <Paperclip className="w-3.5 h-3.5 text-cyan-600" />
                    Attach Document / Proof
                  </span>
                  <span className="text-[10px] text-slate-400 font-normal">Optional</span>
                </label>

                {wfhProofFile ? (
                  <div className="flex items-center justify-between p-2.5 bg-cyan-50/80 border border-cyan-200 rounded-2xl text-xs">
                    <div className="flex items-center gap-2 min-w-0">
                      <FileText className="w-4 h-4 text-cyan-600 shrink-0" />
                      <span className="font-semibold text-slate-800 truncate text-[11px]">{wfhProofFile.name}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setWfhProofFile(null)}
                      className="p-1 text-slate-400 hover:text-slate-600 rounded-full hover:bg-white"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ) : (
                  <label className="flex items-center justify-center gap-2 p-2.5 border-2 border-dashed border-slate-200 hover:border-cyan-400 rounded-2xl cursor-pointer bg-slate-50/50 hover:bg-cyan-50/30 transition-colors group">
                    <Upload className="w-4 h-4 text-slate-400 group-hover:text-cyan-600 transition-colors" />
                    <span className="text-[11px] font-medium text-slate-600 group-hover:text-cyan-600">Upload document proof (PDF, PNG, JPG)</span>
                    <input
                      type="file"
                      accept="image/*,.pdf,.doc,.docx"
                      onChange={(e) => {
                        if (e.target.files && e.target.files[0]) {
                          setWfhProofFile(e.target.files[0]);
                        }
                      }}
                      className="hidden"
                    />
                  </label>
                )}
              </div>
              <div className="pt-2 flex items-center justify-end gap-2 border-t border-slate-100">
                <button type="button" onClick={() => setShowWfhModal(false)} className="px-4 py-2 rounded-full border border-slate-200 text-slate-600 hover:bg-slate-50 font-semibold text-xs">Cancel</button>
                <button type="submit" disabled={submittingWfh} className="flex items-center gap-2 px-4 py-2 rounded-full bg-cyan-600 hover:bg-cyan-700 text-white font-semibold text-xs shadow-md disabled:opacity-50">
                  {submittingWfh ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
                  Submit
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <div
        className={`rounded-3xl p-6 pt-[22px] shadow-premium text-white flex flex-col items-center text-center transition-colors duration-300 ${
          awaitingCheckOut
            ? "bg-gradient-to-br from-amber-500 to-orange-600"
            : wfhApproved && !checkedIn
            ? "bg-gradient-to-br from-cyan-500 to-teal-600"
            : "bg-gradient-to-br from-indigo-600 to-blue-600"
        }`}
      >
        <div className="w-full flex items-center justify-between mb-3">
          <p className="font-semibold text-sm">Mark Attendance</p>
          <button
            type="button"
            onClick={() => setKioskOpen(true)}
            className="flex items-center gap-1 text-[11px] font-semibold bg-white/15 hover:bg-white/25 px-2.5 py-1 rounded-full border border-white/25 transition-all shadow-sm active:scale-95"
            title="Open Fullscreen Biometric Terminal"
          >
            <Maximize2 className="w-3 h-3" />
            <span>Fullscreen</span>
          </button>
        </div>

        {/* Main fingerprint tap button — hidden when WFH approved and not yet checked in */}
        {!(wfhApproved && !checkedIn) && (
          <button
            onClick={handleTap}
            disabled={disabled}
            className="btn-press w-28 h-28 rounded-full bg-white/15 hover:bg-white/25 disabled:hover:bg-white/15 border-2 border-white/40 flex items-center justify-center transition-colors duration-150 disabled:cursor-not-allowed mb-4 shadow-lg shadow-black/10 ring-4 ring-white/10"
          >
            {busy ? (
              <Loader2 className="w-9 h-9 animate-spin" />
            ) : awaitingCheckOut ? (
              <LogOut className="w-9 h-9" />
            ) : (
              <Fingerprint className="w-9 h-9" />
            )}
          </button>
        )}

        {/* WFH Check-In button — shown when approved and not yet checked in */}
        {wfhApproved && !checkedIn && (
          <button
            onClick={handleWfhCheckIn}
            disabled={checkingInWfh}
            className="btn-press w-28 h-28 rounded-full bg-white/20 hover:bg-white/30 border-2 border-white/50 flex items-center justify-center transition-colors duration-150 mb-4 ring-4 ring-white/20 shadow-lg"
          >
            {checkingInWfh ? <Loader2 className="w-9 h-9 animate-spin" /> : <Home className="w-9 h-9" />}
          </button>
        )}

        <p className="text-sm text-white/90 font-medium mb-1">
          {wfhApproved && !checkedIn ? "Tap to check in (WFH) 🏠" : label}
        </p>
        {note && <p className="text-xs text-white/80 mt-1 px-2">{note}</p>}

        {/* WFH request status pill */}
        {todayWfhReq && !wfhApproved && (
          <span className={clsx(
            "text-[10px] font-bold px-2.5 py-1 rounded-full border mt-2",
            todayWfhReq.status === "Rejected"
              ? "bg-rose-500/30 border-rose-400/50 text-rose-100"
              : "bg-white/20 border-white/30 text-white/90 animate-pulse"
          )}>
            {todayWfhReq.status === "Pending" ? "WFH REQUEST PENDING…" : `WFH ${todayWfhReq.status.toUpperCase()}`}
          </span>
        )}

        <div className="w-full mt-4 pt-4 border-t border-white/15 flex flex-col gap-1.5 text-xs">
          <div className="flex items-center justify-between">
            <span className="text-white/70">Checked in</span>
            <span className="font-semibold">{checkInTime ? `Today, ${formatTimeDisplay(checkInTime)}` : "Not yet today"}</span>
          </div>
          {onCheckOut && (
            <div className="flex items-center justify-between">
              <span className="text-white/70">Checked out</span>
              <span className="font-semibold">{checkOutTime ? `Today, ${formatTimeDisplay(checkOutTime)}` : "Not yet today"}</span>
            </div>
          )}
          {checkedIn && checkInTime && (
            <div className="flex items-center justify-between pt-1 border-t border-white/10">
              <span className="text-white/70">Worked Time</span>
              {(() => {
                const hours = checkedOut && checkOutTime
                  ? calculateHoursWorked(checkInTime, checkOutTime)
                  : calculateHoursWorked(checkInTime, currentCardTime);
                return (
                  <span className="font-bold text-white flex items-center gap-1.5">
                    {!checkedOut && <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />}
                    <span>{formatHoursWorked(hours)}</span>
                    <span className="text-white/75 font-mono text-[11px]">({hours.toFixed(2)}h{!checkedOut ? " live" : ""})</span>
                  </span>
                );
              })()}
            </div>
          )}
        </div>

        {/* WFH request button — shown only if no WFH request yet and not checked in */}
        {!checkedIn && !checkedOut && !todayWfhReq && (
          <button
            onClick={() => setShowWfhModal(true)}
            className="mt-3 flex items-center gap-1.5 text-xs font-semibold text-white/80 hover:text-white underline underline-offset-2 transition-colors"
          >
            <Home className="w-3.5 h-3.5" /> Working from home today?
          </button>
        )}
      </div>

      {/* Fullscreen Biometric Terminal Modal */}
      <BiometricKioskModal
        isOpen={kioskOpen}
        onClose={() => setKioskOpen(false)}
        onCheckIn={onMark}
        onCheckOut={onCheckOut || onMark}
        onWfhCheckIn={handleWfhCheckIn}
        todayRecord={{
          checkIn: checkInTime,
          checkOut: checkOutTime,
          status: checkedOut ? "Present" : checkedIn ? "In Progress" : "Pending",
          wfh_mode: wfhApproved,
        }}
        todayWfhApproved={wfhApproved}
      />
    </>
  );
}
