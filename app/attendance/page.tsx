"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Clock3, LogIn, LogOut, Loader2, Fingerprint, ShieldAlert, CheckCircle2, AlertTriangle, ShieldX, Home, Send, Paperclip, FileText, Upload, X, Maximize2, Sparkles, MapPin, UserCheck, Pencil, AlertCircle, Printer, Download, FileDown, Calendar, FileSpreadsheet, ChevronLeft, ChevronRight, Users, Check, Search, Filter, TrendingUp } from "lucide-react";
import AppShell from "@/components/AppShell";
import MetricCard from "@/components/MetricCard";
import BiometricKioskModal from "@/components/dashboards/BiometricKioskModal";
import EmergencyCheckoutModal from "@/components/dashboards/EmergencyCheckoutModal";
import ManualAttendanceModal from "@/components/dashboards/ManualAttendanceModal";
import StrictLocationPermissionGate from "@/components/StrictLocationPermissionGate";
import { useStore } from "@/lib/store";
import { csrfHeaders } from "@/lib/csrf-client";
import { acquireDeviceLocation } from "@/lib/browserLocation";
import { getColomboDate, getColomboTime, getColomboTimeWithSeconds, formatTimeDisplay } from "@/lib/time";
import { speakClockOutGoodbye } from "@/lib/voice-greeting";
import clsx from "clsx";

type Range = "today" | "date" | "week" | "month" | "year";

export default function AttendancePage() {
  const { attendance, refreshAttendance, checkIn, checkOut, profile } = useStore();
  const [range, setRange] = useState<Range>("today");
  const [selectedDate, setSelectedDate] = useState<string>(() => getColomboDate());
  const [liveTimeWithSecs, setLiveTimeWithSecs] = useState(() => getColomboTimeWithSeconds());

  const formattedLiveClock12 = useMemo(() => {
    const [hh, mm, ss] = (liveTimeWithSecs || "00:00:00").split(":");
    let h = parseInt(hh, 10);
    const ampm = h >= 12 ? "PM" : "AM";
    h = h % 12 === 0 ? 12 : h % 12;
    return `${String(h).padStart(2, "0")}:${mm}:${ss} ${ampm}`;
  }, [liveTimeWithSecs]);
  const [busy, setBusy] = useState<"in" | "out" | null>(null);
  const [note, setNote] = useState<{ message: string; type: "success" | "error" | "info" } | null>(null);
  const [testTime, setTestTime] = useState<string>("real"); // "real" or "09:10", "09:25", "10:30", "12:00", "14:00", "17:00"
  const [kioskOpen, setKioskOpen] = useState(false);
  const [printModalOpen, setPrintModalOpen] = useState(false);
  const [showManualModal, setShowManualModal] = useState(false);
  const [manualModalUserId, setManualModalUserId] = useState<string | undefined>(undefined);
  const [manualModalDate, setManualModalDate] = useState<string | undefined>(undefined);
  const [shiftModalOpen, setShiftModalOpen] = useState(false);
  const [activeShift, setActiveShift] = useState<{ name: string; start: string; end: string }>({
    name: "Standard Shift",
    start: "08:30",
    end: "17:15",
  });
  const [shiftDraft, setShiftDraft] = useState<{ name: string; start: string; end: string }>({
    name: "Standard Shift",
    start: "08:30",
    end: "17:15",
  });
  const [shiftEmployees, setShiftEmployees] = useState<Array<{ id: string; name: string; department?: string }>>([]);
  const [shiftTargetUserId, setShiftTargetUserId] = useState<string>("self");
  const [employeeShifts, setEmployeeShifts] = useState<Record<string, { name: string; start: string; end: string }>>({});

  useEffect(() => {
    try {
      const savedShift = localStorage.getItem("mobhr_active_shift");
      if (savedShift) {
        const parsed = JSON.parse(savedShift);
        if (parsed?.name && parsed?.start && parsed?.end) {
          setActiveShift(parsed);
          setShiftDraft(parsed);
        }
      }
      const savedMap = localStorage.getItem("mobhr_employee_shifts");
      if (savedMap) {
        setEmployeeShifts(JSON.parse(savedMap));
      }
    } catch {}
  }, []);

  useEffect(() => {
    const canAssignShift = ["hr_admin", "hr_director", "super_admin", "system_admin"].includes(profile?.role || "");
    if (!shiftModalOpen || !canAssignShift) return;
    fetch("/api/employees?status=active&pageSize=200", { credentials: "include" })
      .then((r) => (r.ok ? r.json() : { employees: [] }))
      .then((d) => setShiftEmployees(d.employees || []))
      .catch(() => {});
  }, [shiftModalOpen, profile?.role]);

  const handleOpenManualModal = (userId?: string, dateStr?: string) => {
    setManualModalUserId(userId);
    setManualModalDate(dateStr);
    setShowManualModal(true);
  };

  const [showGpsVerifyGate, setShowGpsVerifyGate] = useState(false);
  const [geofenceBreachAlert, setGeofenceBreachAlert] = useState<{ isBreached: boolean; distanceMeters: number | null; officeName: string } | null>(null);
  const [deviceSyncTick, setDeviceSyncTick] = useState(0);
  const [lastDeviceSyncAt, setLastDeviceSyncAt] = useState<string | null>(null);
  const [currentTime, setCurrentTime] = useState(() => getColomboTime());

  useEffect(() => {
    if (typeof window !== "undefined") {
      const sp = new URLSearchParams(window.location.search);
      if (sp.get("action") === "print" || sp.get("tab") === "print") {
        setPrintModalOpen(true);
      }
    }
  }, []);

  useEffect(() => {
    const timer = setInterval(() => {
      setLiveTimeWithSecs(getColomboTimeWithSeconds());
      setCurrentTime(getColomboTime());
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  const canManualMark =
    !profile?.role ||
    profile.role !== "employee" ||
    (profile as any)?.isPlatformAdmin ||
    ["super_admin", "system_admin", "hr_director", "hr_admin", "admin", "hr"].includes(profile.role);

  useEffect(() => {
    if (range === "date") {
      refreshAttendance("today", selectedDate);
    } else {
      refreshAttendance(range);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [range, selectedDate]);

  // Background device event sync — every fingerprint punch becomes attendance
  useEffect(() => {
    if (!profile?.id) return;

    const syncDevice = () => {
      fetch("/api/fingerprint/events", {
        method: "POST",
        credentials: "include",
        headers: csrfHeaders(),
        body: JSON.stringify({}),
      })
        .then((r) => (r.ok ? r.json() : null))
        .then((json) => {
          if (!json?.ok) return;
          setLastDeviceSyncAt(new Date().toISOString());
          if ((json.events || []).length > 0) {
            if (range === "date") refreshAttendance("today", selectedDate);
            else refreshAttendance(range);
            setDeviceSyncTick((t) => t + 1);
          }
        })
        .catch(() => {});
    };

    syncDevice();
    const poll = setInterval(syncDevice, 8_000);
    return () => clearInterval(poll);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profile?.id, range, selectedDate]);

  // Real-time listener for hardware biometric scans in Desktop app
  useEffect(() => {
    if (typeof window === "undefined" || !window.electronAPI?.onBiometricScan) return;
    const unsub = window.electronAPI.onBiometricScan((_data) => {
      setLastDeviceSyncAt(new Date().toISOString());
      if (range === "date") refreshAttendance("today", selectedDate);
      else refreshAttendance(range);
      setDeviceSyncTick((t) => t + 1);
    });
    return () => unsub();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [range, selectedDate]);

  const today = getColomboDate();
  const todayRecord = attendance.find((r) => r.date === today);

  const windowed = useMemo(() => {
    if (range === "date") {
      return attendance.filter((r) => r.date === selectedDate);
    }
    if (range === "today") {
      return attendance.filter((r) => r.date === today);
    }
    if (range === "week") {
      const since = new Date();
      since.setDate(since.getDate() - 7);
      const sinceStr = since.toISOString().slice(0, 10);
      return attendance.filter((r) => r.date >= sinceStr);
    }
    if (range === "month") {
      const curMonth = today.slice(0, 7);
      return attendance.filter((r) => r.date?.startsWith(curMonth));
    }
    if (range === "year") {
      const curYear = today.slice(0, 4);
      return attendance.filter((r) => r.date?.startsWith(curYear));
    }
    return attendance;
  }, [attendance, range, today, selectedDate]);

  const presentCount = windowed.filter((r) => r.status === "Present" || r.status === "Late" || r.status === "Half Day").length;
  const lateCount = windowed.filter((r) => r.status === "Late").length;
  const halfDayCount = windowed.filter((r) => r.status === "Half Day").length;
  const dateRecord = attendance.find((r) => r.date === selectedDate);
  const avgAttendance = windowed.length
    ? Math.round((presentCount / windowed.length) * 100)
    : range === "today" && todayRecord
    ? 100
    : range === "date" && dateRecord && (dateRecord.status === "Present" || dateRecord.status === "Late" || dateRecord.status === "Half Day")
    ? 100
    : 0;

  const currentMonthStr = today.slice(0, 7);
  const currentYearStr = today.slice(0, 4);

  const myMonthlyRecords = useMemo(() => {
    return attendance.filter((r) => r.date?.startsWith(currentMonthStr));
  }, [attendance, currentMonthStr]);
  const myDaysWorkedCount = useMemo(() => {
    return myMonthlyRecords.filter((r) =>
      !!r.checkIn ||
      String(r.status).toLowerCase().includes("present") ||
      String(r.status).toLowerCase().includes("late") ||
      String(r.status).toLowerCase().includes("half")
    ).length;
  }, [myMonthlyRecords]);
  const myManualDaysCount = useMemo(() => {
    return myMonthlyRecords.filter((r) =>
      String((r as any).notes || "").includes("Manual") ||
      String((r as any).wfh_task_note || "").includes("Manual")
    ).length;
  }, [myMonthlyRecords]);

  const myYearlyRecords = useMemo(() => {
    return attendance.filter((r) => r.date?.startsWith(currentYearStr));
  }, [attendance, currentYearStr]);
  const myYearlyDaysWorkedCount = useMemo(() => {
    return myYearlyRecords.filter((r) =>
      !!r.checkIn ||
      String(r.status).toLowerCase().includes("present") ||
      String(r.status).toLowerCase().includes("late") ||
      String(r.status).toLowerCase().includes("half")
    ).length;
  }, [myYearlyRecords]);

  const STATUS_COLOR: Record<string, string> = {
    Present: "#10b981",
    Late: "#f59e0b",
    "Half Day": "#8b5cf6",
    Absent: "#ef4444",
    "Present (WFH)": "#06b6d4",
    "Late (WFH)": "#f97316",
    "Half Day (WFH)": "#a855f7",
    "Emergency Checkout": "#ef4444",
  };

  // Compute active time string for fingerprint rule display
  const activeTimeStr = testTime === "real" ? getColomboTime() : testTime;

  // Evaluate fingerprint scanner accessibility for check-in & checkout
  const checkInStatus = useMemo(() => {
    const t = activeTimeStr;
    if (t <= "09:15") return { allowed: true, status: "Present", label: "Morning Shift (On Time)", color: "text-emerald-600 bg-emerald-50 border-emerald-200" };
    if (t <= "09:30") return { allowed: true, status: "Late", label: "Late Morning Window (09:15 - 09:30)", color: "text-amber-600 bg-amber-50 border-amber-200" };
    if (t < "12:30") return { allowed: false, status: null, label: "Biometric Locked (09:30 AM - 12:30 PM)", color: "text-rose-600 bg-rose-50 border-rose-200" };
    if (t <= "13:00") return { allowed: true, status: "Half Day", label: "Half Day Check-in Unlocked (12:30 - 01:00 PM)", color: "text-purple-600 bg-purple-50 border-purple-200" };
    return { allowed: false, status: null, label: "Biometric Locked (After 01:00 PM)", color: "text-slate-600 bg-slate-100 border-slate-200" };
  }, [activeTimeStr]);

  const checkOutStatus = useMemo(() => {
    const t = activeTimeStr;
    const isHalfDayWindow = t >= "12:00" && t < "17:00";
    const isEveningWindow = t >= "17:00";
    if (isHalfDayWindow) return { allowed: true, label: "Half Day Checkout Unlocked (12:00 PM - 05:00 PM)", color: "text-purple-600 bg-purple-50 border-purple-200" };
    if (isEveningWindow) return { allowed: true, label: "Evening Checkout Unlocked (05:00 PM Onwards)", color: "text-emerald-600 bg-emerald-50 border-emerald-200" };
    return { allowed: false, label: "Checkout Locked (Unlocks at 12:00 PM for Half Day)", color: "text-rose-600 bg-rose-50 border-rose-200" };
  }, [activeTimeStr]);

  async function handleCheckIn() {
    setBusy("in");
    setNote(null);
    setGeofenceBreachAlert(null);
    try {
      // Verify device GPS location before Punch In
      let loc;
      try {
        loc = await acquireDeviceLocation();
      } catch {
        setShowGpsVerifyGate(true);
        setNote({ message: "Location verification required. Please allow location access to Punch In.", type: "info" });
        return;
      }

      if (!loc || !loc.lat || !loc.lng) {
        setShowGpsVerifyGate(true);
        setNote({ message: "Location verification required. Please allow device GPS to Punch In.", type: "info" });
        return;
      }

      const customTime = testTime === "real" ? undefined : testTime;
      const res = await checkIn(customTime);
      if (res.ok) {
        if ((res as any).geofenceAlert?.isBreached) {
          setGeofenceBreachAlert((res as any).geofenceAlert);
        }
        setNote({
          message: `✓ Location Verified (${loc.name || "Office HQ"}). Check-In Successful at ${customTime || activeTimeStr}!`,
          type: "success",
        });
      } else {
        setNote({ message: res.error || "Fingerprint Check-In rejected by scanner.", type: "error" });
      }
    } catch (err) {
      console.error("Check-in error:", err);
      setShowGpsVerifyGate(true);
      setNote({ message: "Location verification required. Please allow location access to Punch In.", type: "error" });
    } finally {
      setBusy(null);
    }
  }

  const [showEmergencyModal, setShowEmergencyModal] = useState(false);
  const [emergencyReason, setEmergencyReason] = useState("");
  const [emergencyProof, setEmergencyProof] = useState("");
  const [submittingEmergency, setSubmittingEmergency] = useState(false);
  const [myEmergencyRequests, setMyEmergencyRequests] = useState<any[]>([]);

  // WFH state
  const [showWfhModal, setShowWfhModal] = useState(false);
  const [wfhDate, setWfhDate] = useState(today);
  const [wfhReason, setWfhReason] = useState("");
  const [wfhProofFile, setWfhProofFile] = useState<File | null>(null);
  const [wfhTaskNote, setWfhTaskNote] = useState("");
  const [submittingWfh, setSubmittingWfh] = useState(false);
  const [myWfhRequests, setMyWfhRequests] = useState<any[]>([]);
  const [checkingInWfh, setCheckingInWfh] = useState(false);

  const fetchEmergencyRequests = async () => {
    try {
      const res = await fetch("/api/attendance/emergency-checkout", { credentials: "include" });
      if (res.ok) {
        const data = await res.json();
        setMyEmergencyRequests(data.requests || []);
      }
    } catch (e) {
      console.error(e);
    }
  };

  const fetchWfhRequests = async () => {
    try {
      const res = await fetch("/api/wfh", { credentials: "include" });
      if (res.ok) {
        const data = await res.json();
        setMyWfhRequests(data.requests || []);
      }
    } catch (e) {
      console.error(e);
    }
  };

  useEffect(() => {
    fetchEmergencyRequests();
    fetchWfhRequests();
  }, []);

  const todayEmergencyReq = myEmergencyRequests.find((r) => r.date === today);
  const todayWfhReq = myWfhRequests.find((r) => r.date === today);
  const todayWfhApproved = todayWfhReq?.status === "Approved";

  async function handleWfhSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!wfhReason.trim()) {
      setNote({ message: "Please provide a reason for your WFH request.", type: "error" });
      return;
    }
    setSubmittingWfh(true);
    try {
      const res = await fetch("/api/wfh", {
        method: "POST",
        headers: csrfHeaders(),
        credentials: "include",
        body: JSON.stringify({
          date: wfhDate,
          reason: wfhReason.trim() + (wfhProofFile ? ` [Attached proof: ${wfhProofFile.name}]` : ""),
        }),
      });
      const data = await res.json();
      if (res.ok) {
        setNote({ message: `WFH request for ${wfhDate} submitted! Awaiting HR Director approval.`, type: "success" });
        setShowWfhModal(false);
        setWfhReason("");
        setWfhProofFile(null);
        fetchWfhRequests();
      } else {
        setNote({ message: data.error || "Could not submit WFH request.", type: "error" });
      }
    } catch {
      setNote({ message: "Network error submitting WFH request.", type: "error" });
    } finally {
      setSubmittingWfh(false);
    }
  }

  async function handleWfhCheckIn() {
    setCheckingInWfh(true);
    setNote(null);
    try {
      let geo: { lat?: number; lng?: number } = {};
      try {
        const loc = await acquireDeviceLocation();
        if (loc.lat && loc.lng) geo = { lat: loc.lat, lng: loc.lng };
      } catch {}

      const customTime = testTime === "real" ? undefined : testTime;
      const res = await fetch("/api/attendance/checkin", {
        method: "POST",
        headers: csrfHeaders(),
        credentials: "include",
        body: JSON.stringify({ wfhMode: true, wfhTaskNote: wfhTaskNote || undefined, customTime, ...geo }),
      });
      const data = await res.json();
      if (res.ok) {
        setNote({ message: `🏠 WFH Check-In successful at ${customTime || activeTimeStr}! Status logged as ${data.record?.status}.`, type: "success" });
        refreshAttendance(range);
      } else {
        setNote({ message: data.error || "WFH Check-In failed.", type: "error" });
      }
    } catch {
      setNote({ message: "Network error during WFH check-in.", type: "error" });
    } finally {
      setCheckingInWfh(false);
    }
  }

  async function handleEmergencySubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!emergencyReason.trim()) {
      setNote({ message: "Please enter a valid reason for emergency checkout.", type: "error" });
      return;
    }
    if (!emergencyProof.trim()) {
      setNote({ message: "Please provide proof / explanation document details for emergency checkout.", type: "error" });
      return;
    }

    setSubmittingEmergency(true);
    try {
      const customTime = testTime === "real" ? undefined : testTime;
      const res = await fetch("/api/attendance/emergency-checkout", {
        method: "POST",
        headers: csrfHeaders(),
        credentials: "include",
        body: JSON.stringify({
          reason: emergencyReason,
          proofDescription: emergencyProof,
          customTime,
        }),
      });
      const data = await res.json();
      if (res.ok) {
        setNote({
          message: "Emergency Checkout Request submitted successfully! Awaiting HR Director sign-off.",
          type: "success",
        });
        setShowEmergencyModal(false);
        setEmergencyReason("");
        setEmergencyProof("");
        fetchEmergencyRequests();
      } else {
        setNote({ message: data.error || "Could not submit emergency checkout request.", type: "error" });
      }
    } catch (err) {
      console.error("Emergency submit error:", err);
      setNote({ message: "Network error submitting request.", type: "error" });
    } finally {
      setSubmittingEmergency(false);
    }
  }

  async function handleCheckOut() {
    setBusy("out");
    setNote(null);
    try {
      const customTime = testTime === "real" ? undefined : testTime;
      const res = await checkOut(customTime);
      if (res.ok) {
        setNote({ message: `Fingerprint Check-Out Successful at ${customTime || activeTimeStr}! Hours updated.`, type: "success" });
        speakClockOutGoodbye(profile?.name || "Employee");
      } else {
        setNote({ message: res.error || "Fingerprint Check-Out rejected by scanner.", type: "error" });
      }
    } catch (err) {
      console.error("Check-out error:", err);
      setNote({ message: "Check-out failed. Please verify network connection.", type: "error" });
    } finally {
      setBusy(null);
    }
  }

  return (
    <AppShell>
      {/* Manual & Previous Attendance Entry Modal */}
      <ManualAttendanceModal
        isOpen={showManualModal}
        onClose={() => {
          setShowManualModal(false);
          setManualModalUserId(undefined);
          setManualModalDate(undefined);
        }}
        onSuccess={() => {
          refreshAttendance(range);
          setDeviceSyncTick((t) => t + 1);
        }}
        initialUserId={manualModalUserId}
        initialDate={manualModalDate}
      />

      {/* WFH Request Modal */}
      {showWfhModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 animate-in fade-in duration-200">
          <div className="bg-white rounded-3xl p-6 max-w-lg w-full shadow-2xl border border-slate-200 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <div className="w-9 h-9 rounded-xl bg-cyan-100 text-cyan-600 flex items-center justify-center font-bold text-lg">🏠</div>
                <div>
                  <h3 className="font-bold text-slate-900 text-base">Request Work From Home</h3>
                  <p className="text-xs text-slate-500">Requires HR Director approval before you can check in remotely</p>
                </div>
              </div>
              <button onClick={() => setShowWfhModal(false)} className="text-slate-400 hover:text-slate-600 text-sm font-bold p-1 rounded-full hover:bg-slate-100">✕</button>
            </div>

            <form onSubmit={handleWfhSubmit} className="space-y-4 text-xs">
              <div className="bg-cyan-50 border border-cyan-200/80 p-3 rounded-2xl text-cyan-800 space-y-1">
                <p className="font-semibold flex items-center gap-1.5"><Home className="w-4 h-4 text-cyan-600 shrink-0" />WFH Policy:</p>
                <p className="text-[11px] text-cyan-700">Submit your WFH request at least the same day (before 09:15 AM for morning approval). Once the <strong>HR Director approves</strong>, a remote check-in button will appear here. The same attendance time rules apply.</p>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">WFH Date <span className="text-rose-500">*</span></label>
                <input
                  type="date"
                  required
                  min={today}
                  value={wfhDate}
                  onChange={(e) => setWfhDate(e.target.value)}
                  className="w-full text-xs px-3 py-2.5 border border-slate-200 rounded-2xl outline-none focus:border-cyan-500 focus:ring-2 focus:ring-cyan-500/20"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Reason for WFH <span className="text-rose-500">*</span></label>
                <textarea
                  required
                  rows={2}
                  value={wfhReason}
                  onChange={(e) => setWfhReason(e.target.value)}
                  placeholder="e.g. Network maintenance at office, Child care emergency, Medical appointment..."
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
                <button type="button" onClick={() => setShowWfhModal(false)} className="px-4 py-2 rounded-full border border-slate-200 text-slate-600 hover:bg-slate-50 font-semibold">Cancel</button>
                <button type="submit" disabled={submittingWfh} className="flex items-center gap-2 px-5 py-2 rounded-full bg-cyan-600 hover:bg-cyan-700 text-white font-semibold shadow-md disabled:opacity-50">
                  {submittingWfh ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
                  Submit Request
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Emergency Checkout Modal */}
      <EmergencyCheckoutModal
        isOpen={showEmergencyModal}
        onClose={() => setShowEmergencyModal(false)}
        onSuccess={() => {
          refreshAttendance(range);
          fetchEmergencyRequests();
        }}
      />

      {/* Geofence Breach Red Alert Banner for Employee */}
      {geofenceBreachAlert && (
        <div className="bg-red-600 text-white rounded-3xl p-5 shadow-xl border-2 border-red-400 flex items-center justify-between gap-4 animate-in fade-in duration-200">
          <div className="flex items-center gap-3.5">
            <div className="w-11 h-11 rounded-2xl bg-white/20 flex items-center justify-center text-2xl shrink-0">
              🚨
            </div>
            <div>
              <h4 className="font-extrabold text-sm tracking-tight uppercase">
                Warning: Out of Office Area Check-In Detected
              </h4>
              <p className="text-xs text-red-100 mt-0.5">
                Your GPS coordinates were recorded {geofenceBreachAlert.distanceMeters && geofenceBreachAlert.distanceMeters > 1000 ? `${(geofenceBreachAlert.distanceMeters / 1000).toFixed(1)} km` : `${geofenceBreachAlert.distanceMeters || 0} m`} outside the designated office boundary ({geofenceBreachAlert.officeName}). HR Director &amp; HR Admin have received an automated alert.
              </p>
            </div>
          </div>
          <Link
            href="/attendance/map"
            className="text-xs font-bold bg-white text-red-700 hover:bg-red-50 px-4 py-2 rounded-xl shadow-xs shrink-0 flex items-center gap-1.5 transition-colors"
          >
            <MapPin className="w-3.5 h-3.5" /> View on Map
          </Link>
        </div>
      )}

      {/* Clean Executive Attendance Header */}
      <div className="bg-gradient-to-r from-[#1e3a5f] to-[#274c77] text-white rounded-xl p-5 shadow-xs space-y-4">
        <div className="flex items-center justify-between flex-wrap gap-4">
          <div className="flex items-center gap-3.5">
            <div className="w-10 h-10 rounded-lg bg-white/10 border border-white/15 flex items-center justify-center shrink-0 text-blue-100">
              <Fingerprint className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-blue-200">Attendance</span>
                {todayRecord?.status && (
                  <span
                    className={clsx(
                      "font-medium px-2 py-0.5 rounded text-[11px]",
                      todayRecord.status === "Late"
                        ? "bg-amber-400/20 text-amber-100 border border-amber-300/30"
                        : todayRecord.status === "Half Day"
                        ? "bg-white/15 text-slate-100 border border-white/20"
                        : todayRecord.status === "Emergency Checkout" || todayRecord.status === "Absent"
                        ? "bg-rose-400/20 text-rose-100 border border-rose-300/30"
                        : "bg-emerald-400/20 text-emerald-100 border border-emerald-300/30"
                    )}
                  >
                    {todayRecord.status}
                  </span>
                )}
              </div>
              <p className="text-lg sm:text-xl font-bold text-white mt-0.5">
                {todayRecord?.checkIn ? `Checked in at ${todayRecord.checkIn}` : "Not checked in today"}
                {todayRecord?.checkOut ? ` · Out at ${todayRecord.checkOut}` : ""}
              </p>
              <p className="text-xs text-blue-100/80 mt-0.5">
                {activeShift.name} ({activeShift.start} – {activeShift.end}) · {myDaysWorkedCount} days this month · {myYearlyDaysWorkedCount} days in {currentYearStr}
                {range === "date" && ` · Viewing ${selectedDate}`}
              </p>
            </div>
          </div>

          <div className="text-right">
            <div className="text-base font-semibold font-mono text-white tabular-nums">
              {formattedLiveClock12} <span className="text-[11px] font-sans text-blue-200/80">SLST</span>
            </div>
            <p className="text-xs text-blue-200/80 mt-0.5">
              {new Date(today + "T00:00:00").toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", year: "numeric" })}
            </p>
          </div>
        </div>

        {/* Clean Action Bar: Manual Adding & Shift Changing */}
        <div className="pt-3 border-t border-white/15 flex items-center justify-between flex-wrap gap-3">
          <div className="flex items-center gap-2 flex-wrap">
            {canManualMark && (
              <button
                type="button"
                onClick={() => handleOpenManualModal()}
                className="flex items-center gap-1.5 bg-white text-[#1e3a5f] hover:bg-blue-50 text-xs font-semibold px-4 py-2 rounded-lg transition-colors cursor-pointer"
              >
                <UserCheck className="w-3.5 h-3.5" />
                <span>Manual Attendance</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                setShiftDraft(activeShift);
                setShiftModalOpen(true);
              }}
              className="flex items-center gap-1.5 bg-white/15 hover:bg-white/25 border border-white/20 text-white text-xs font-semibold px-4 py-2 rounded-lg transition-colors cursor-pointer"
            >
              <Clock3 className="w-3.5 h-3.5 text-blue-100" />
              <span>Change Shift</span>
            </button>
          </div>

          <div className="text-xs text-blue-100/80 font-medium">
            Active: <span className="text-white font-semibold">{activeShift.name}</span> ({activeShift.start} – {activeShift.end})
          </div>
        </div>

        {/* WFH Request Status Banner */}
        {todayWfhReq && (
          <div className="flex items-center justify-between gap-3 p-2.5 rounded-lg bg-white/10 border border-white/15 text-blue-50 text-xs">
            <div className="flex items-center gap-2">
              <Home className="w-3.5 h-3.5 text-sky-200 shrink-0" />
              <span>
                <strong>WFH ({todayWfhReq.date}):</strong> {todayWfhReq.reason}
              </span>
            </div>
            <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-slate-800 text-slate-200 shrink-0">
              {todayWfhReq.status === "Pending" ? "Pending HR" : todayWfhReq.status}
            </span>
          </div>
        )}

        {/* Emergency Checkout Request Status Banner */}
        {todayEmergencyReq && (
          <div className="flex items-center justify-between gap-3 p-2.5 rounded-lg bg-slate-700/60 border border-slate-600 text-slate-200 text-xs">
            <div className="flex items-center gap-2">
              <ShieldAlert className="w-3.5 h-3.5 text-amber-300 shrink-0" />
              <span>
                <strong>Emergency Checkout ({todayEmergencyReq.request_time}):</strong> {todayEmergencyReq.reason}
              </span>
            </div>
            <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-slate-800 text-slate-200 shrink-0">
              {todayEmergencyReq.status === "Pending" ? "Pending Approval" : todayEmergencyReq.status}
            </span>
          </div>
        )}

        {/* Feedback Alert Note */}
        {note && (
          <div
            className={clsx(
              "flex items-center gap-2.5 px-3.5 py-2.5 rounded-lg text-xs font-medium border",
              note.type === "success"
                ? "bg-emerald-900/50 text-emerald-100 border-emerald-700"
                : note.type === "error"
                ? "bg-rose-900/50 text-rose-100 border-rose-700"
                : "bg-slate-700 text-slate-100 border-slate-600"
            )}
          >
            {note.type === "success" ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-300 shrink-0" />
            ) : note.type === "error" ? (
              <ShieldX className="w-4 h-4 text-rose-300 shrink-0" />
            ) : (
              <AlertTriangle className="w-4 h-4 text-slate-300 shrink-0" />
            )}
            <p className="flex-1">{note.message}</p>
          </div>
        )}
      </div>

      {/* KPI Cards Row — Days Worked & Punch Times */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
        <MetricCard
          label="Days worked"
          value={`${range === "month" ? myDaysWorkedCount : presentCount} Days`}
          sub={
            range === "today"
              ? presentCount > 0 ? "Present today" : "Not yet clocked in"
              : range === "date"
              ? `Date: ${selectedDate} ${presentCount > 0 ? "(Present)" : "(No Punch)"}`
              : range === "year"
              ? `In ${currentYearStr} (${myYearlyDaysWorkedCount} days worked)`
              : `In this ${range} (${myDaysWorkedCount} days worked this month)`
          }
          delta="Verified Days"
          progress={100}
          gradient="bg-gradient-to-br from-emerald-500 to-teal-600"
          accent="border-t-emerald-500"
          tint="bg-gradient-to-br from-emerald-100 to-emerald-50"
          icon={Calendar}
        />
        <MetricCard
          label="Attendance rate"
          value={`${avgAttendance}%`}
          sub={`${presentCount} Present · ${lateCount} Late · ${halfDayCount} Half Day`}
          delta={avgAttendance >= 90 ? "On track" : "Below target"}
          progress={avgAttendance}
          gradient="bg-gradient-to-br from-blue-400 to-indigo-600"
          accent="border-t-blue-500"
          tint="bg-gradient-to-br from-blue-100 to-blue-50"
          icon={TrendingUp}
        />
        <MetricCard
          label="Today's punch times"
          value={todayRecord?.checkIn ? formatTimeDisplay(todayRecord.checkIn) : "Not In"}
          sub={
            todayRecord?.checkOut
              ? `Check-out: ${todayRecord.checkOut === "17:15" ? "05:15 PM" : formatTimeDisplay(todayRecord.checkOut)}`
              : todayRecord?.checkIn
              ? "Shift in progress"
              : "No punch recorded today"
          }
          delta={todayRecord?.status || "Off Shift"}
          progress={todayRecord?.checkIn ? 100 : 0}
          gradient="bg-slate-700"
          accent="border-t-slate-600"
          tint="bg-slate-100"
          icon={Clock3}
        />
      </div>

      {/* Attendance History Log */}
      <div className="bg-white rounded-xl p-5 shadow-xs border border-slate-200">
        <div className="flex items-center justify-between mb-4 flex-wrap gap-3">
          <div>
            <p className="text-sm font-semibold text-slate-900">Attendance Log</p>
            <p className="text-xs text-slate-500 mt-0.5">
              Biometric fingerprint check-in &amp; check-out records
              {lastDeviceSyncAt ? (
                <span className="ml-2 text-[11px] text-emerald-600 font-medium">
                  · Device synced {formatTimeDisplay(getColomboTime(new Date(lastDeviceSyncAt)))}
                </span>
              ) : null}
            </p>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={() => setPrintModalOpen(true)}
              className="px-3 py-1.5 rounded-lg bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 font-medium text-xs flex items-center gap-1.5 transition-colors cursor-pointer"
              title="Print official attendance register"
            >
              <Printer className="w-3.5 h-3.5 text-slate-500" />
              <span>Print</span>
            </button>
            <button
              type="button"
              onClick={() => setPrintModalOpen(true)}
              className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-medium text-xs flex items-center gap-1.5 transition-colors cursor-pointer"
              title="Download attendance PDF report"
            >
              <Download className="w-3.5 h-3.5" />
              <span>PDF</span>
            </button>
            <div className="flex bg-slate-100 rounded-lg p-1 border border-slate-200 gap-0.5">
            {(["today", "date", "week", "month", "year"] as Range[]).map((r) => (
              <button
                key={r}
                onClick={() => setRange(r)}
                className={clsx(
                  "px-3 py-1 rounded-md text-xs font-medium capitalize transition-colors duration-150 cursor-pointer",
                  range === r ? "bg-blue-600 text-white shadow-xs" : "text-slate-600 hover:text-slate-900"
                )}
              >
                {r}
              </button>
            ))}
            </div>
          </div>
        </div>

        {/* Date Selector Navigation Toolbar when Date mode is active */}
        {range === "date" && (
          <div className="mb-4 flex items-center justify-between bg-indigo-50/70 border border-indigo-200/80 px-4 py-2.5 rounded-2xl flex-wrap gap-3 animate-in fade-in duration-200">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-xs font-extrabold uppercase text-indigo-900 tracking-wider flex items-center gap-1.5">
                <Calendar className="w-4 h-4 text-indigo-600" />
                Select Attendance Date:
              </span>
              <div className="flex items-center bg-white rounded-xl border border-indigo-200 shadow-xs p-0.5">
                <button
                  type="button"
                  onClick={() => {
                    const d = new Date(selectedDate);
                    d.setDate(d.getDate() - 1);
                    setSelectedDate(d.toISOString().slice(0, 10));
                  }}
                  className="p-1.5 text-indigo-700 hover:bg-indigo-50 rounded-lg transition-colors cursor-pointer"
                  title="Previous Day"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <input
                  type="date"
                  value={selectedDate}
                  max={today}
                  onChange={(e) => {
                    if (e.target.value) setSelectedDate(e.target.value);
                  }}
                  className="text-xs font-bold px-2.5 py-1 text-slate-800 outline-none cursor-pointer"
                />
                <button
                  type="button"
                  onClick={() => {
                    const d = new Date(selectedDate);
                    d.setDate(d.getDate() + 1);
                    const nextStr = d.toISOString().slice(0, 10);
                    if (nextStr <= today) {
                      setSelectedDate(nextStr);
                    }
                  }}
                  disabled={selectedDate >= today}
                  className="p-1.5 text-indigo-700 hover:bg-indigo-50 disabled:opacity-30 disabled:cursor-not-allowed rounded-lg transition-colors cursor-pointer"
                  title="Next Day"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
              <span className="text-xs font-bold text-indigo-900 ml-1">
                {new Date(selectedDate + "T00:00:00").toLocaleDateString("en-US", { weekday: "long", month: "short", day: "numeric", year: "numeric" })}
              </span>
            </div>

            <div className="flex items-center gap-2">
              {selectedDate !== today && (
                <button
                  type="button"
                  onClick={() => setSelectedDate(today)}
                  className="px-3 py-1 text-xs font-extrabold bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl shadow-xs transition-all cursor-pointer"
                >
                  ⚡ Jump to Today
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  const y = new Date();
                  y.setDate(y.getDate() - 1);
                  setSelectedDate(y.toISOString().slice(0, 10));
                }}
                className="px-3 py-1 text-xs font-bold bg-white text-indigo-700 hover:bg-indigo-100 border border-indigo-200 rounded-xl transition-all cursor-pointer"
              >
                Yesterday
              </button>
              <a
                href={`/api/attendance/pdf?date=${encodeURIComponent(selectedDate)}&scope=personal&auto=print`}
                target="_blank"
                rel="noopener noreferrer"
                className="btn-press px-3.5 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-extrabold text-xs flex items-center gap-1.5 transition-all shadow-xs cursor-pointer hover:scale-105 active:scale-95"
                title={`Print verified daily attendance register for ${selectedDate}`}
              >
                <Printer className="w-3.5 h-3.5 text-cyan-200" />
                <span>Print {selectedDate}</span>
              </a>
              <a
                href={`/api/attendance/pdf?date=${encodeURIComponent(selectedDate)}&scope=personal`}
                target="_blank"
                rel="noopener noreferrer"
                className="btn-press px-3.5 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-extrabold text-xs flex items-center gap-1.5 transition-all shadow-xs cursor-pointer hover:scale-105 active:scale-95"
                title={`Download verified daily attendance register PDF for ${selectedDate}`}
              >
                <Download className="w-3.5 h-3.5 text-emerald-400" />
                <span>PDF {selectedDate}</span>
              </a>
            </div>

            {dateRecord && (
              <div className="w-full flex items-center justify-between text-xs bg-white/90 p-2.5 rounded-xl border border-indigo-100 flex-wrap gap-2">
                <div className="flex items-center gap-3 flex-wrap">
                  <span className="font-bold text-slate-700 flex items-center gap-1">
                    <Clock3 className="w-3.5 h-3.5 text-indigo-600" /> Recorded Punch Times:
                  </span>
                  <span className="font-mono font-bold text-slate-800">
                    Check-in: {dateRecord.checkIn ? formatTimeDisplay(dateRecord.checkIn) : "—"}
                  </span>
                  <span className="font-mono font-bold text-slate-800">
                    Check-out: {dateRecord.checkOut ? (dateRecord.checkOut === "17:15" ? "05:15 PM" : formatTimeDisplay(dateRecord.checkOut)) : "—"}
                  </span>
                  <span className="font-extrabold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-lg border border-emerald-200">
                    ● Attendance Logged
                  </span>
                </div>
                <span
                  className={clsx(
                    "px-2.5 py-0.5 rounded-full font-extrabold text-[11px]",
                    dateRecord.status === "Present"
                      ? "bg-emerald-100 text-emerald-800 border border-emerald-300"
                      : dateRecord.status === "Late"
                      ? "bg-amber-100 text-amber-800 border border-amber-300"
                      : "bg-purple-100 text-purple-800 border border-purple-300"
                  )}
                >
                  {dateRecord.status}
                </span>
              </div>
            )}
          </div>
        )}

        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-slate-500 text-xs border-b border-slate-200">
                <th className="font-semibold pb-2.5 pr-4">Date</th>
                <th className="font-semibold pb-2.5 pr-4">Check-in Time</th>
                <th className="font-semibold pb-2.5 pr-4">Check-out Time</th>
                <th className="font-semibold pb-2.5">Shift Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {windowed.length === 0 ? (
                <tr>
                  <td colSpan={4} className="py-8 text-center text-slate-500 text-xs">
                    {range === "date" ? (
                      <div className="space-y-2 py-2">
                        <p className="font-semibold text-slate-800 text-sm">No attendance record for {selectedDate}</p>
                        <p className="text-xs text-slate-500 max-w-md mx-auto">
                          No check-in or check-out recorded on this date.
                        </p>
                        {canManualMark && (
                          <div className="pt-2">
                            <button
                              type="button"
                              onClick={() => handleOpenManualModal(profile?.id, selectedDate)}
                              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-white text-xs font-medium cursor-pointer transition-colors"
                            >
                              <UserCheck className="w-3.5 h-3.5" />
                              <span>Mark Attendance for {selectedDate}</span>
                            </button>
                          </div>
                        )}
                      </div>
                    ) : (
                      "No attendance records for this period."
                    )}
                  </td>
                </tr>
              ) : (
                windowed.map((row) => (
                  <tr key={row.id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="py-3 pr-4 font-medium text-slate-900 text-xs">
                      <span>{row.date}</span>
                      <span className="text-slate-400 font-normal ml-1.5">
                        ({new Date(row.date + "T00:00:00").toLocaleDateString("en-US", { weekday: "short" })})
                      </span>
                    </td>
                    <td className="py-3 pr-4 font-mono text-xs text-slate-800">
                      {row.checkIn ? formatTimeDisplay(row.checkIn) : <span className="text-slate-400">—</span>}
                    </td>
                    <td className="py-3 pr-4 font-mono text-xs text-slate-800">
                      {row.checkOut ? (
                        row.checkOut === "17:15" ? "05:15 PM" : formatTimeDisplay(row.checkOut)
                      ) : row.checkIn && row.date === today ? (
                        <span className="inline-flex items-center gap-1.5 text-[11px] font-sans font-medium text-blue-700">
                          <span className="w-1.5 h-1.5 rounded-full bg-blue-600" /> Active Shift
                        </span>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </td>
                    <td className="py-3">
                      <span
                        className={clsx(
                          "text-[11px] font-medium px-2.5 py-0.5 rounded-md inline-flex items-center gap-1.5 border",
                          row.status === "Late" || row.status === "Late (WFH)"
                            ? "bg-amber-50 text-amber-700 border-amber-200"
                            : row.status === "Half Day" || row.status === "Half Day (WFH)"
                            ? "bg-slate-100 text-slate-700 border-slate-200"
                            : row.status === "Absent" || row.status === "Emergency Checkout"
                            ? "bg-rose-50 text-rose-700 border-rose-200"
                            : row.status === "Present (WFH)"
                            ? "bg-blue-50 text-blue-700 border-blue-200"
                            : "bg-emerald-50 text-emerald-700 border-emerald-200"
                        )}
                      >
                        <span
                          className="w-1.5 h-1.5 rounded-full"
                          style={{ backgroundColor: STATUS_COLOR[row.status] || "#10b981" }}
                        />
                        {row.wfh_mode ? `${row.status} (WFH)` : row.status}
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Admin Attendance & Login Audit Tracker (Restricted to HR Director, HR Admin, System Admin) */}
      {canManualMark && (
        <AdminAttendanceAuditLogSection
          refreshTick={deviceSyncTick}
          onOpenManualModal={handleOpenManualModal}
          onOpenPrintModal={() => setPrintModalOpen(true)}
        />
      )}

      {/* Shift Change Modal */}
      {shiftModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl border border-slate-200 shadow-xl w-full max-w-md overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">Change Shift</h3>
                <p className="text-xs text-slate-500 mt-0.5">Select a preset shift or set custom shift hours</p>
              </div>
              <button
                type="button"
                onClick={() => setShiftModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-4">
              {canManualMark && (
                <div>
                  <label className="text-[11px] font-medium text-slate-600 block mb-1">Employee</label>
                  <select
                    value={shiftTargetUserId}
                    onChange={(e) => {
                      const val = e.target.value;
                      setShiftTargetUserId(val);
                      if (val === "self") {
                        setShiftDraft(activeShift);
                      } else if (employeeShifts[val]) {
                        setShiftDraft(employeeShifts[val]);
                      }
                    }}
                    className="w-full text-xs border border-slate-200 rounded-lg px-3 py-2 bg-slate-50 text-slate-800 outline-none focus:border-[#1e3a5f]"
                  >
                    <option value="self">My Shift ({profile.name})</option>
                    {shiftEmployees.map((emp) => (
                      <option key={emp.id} value={emp.id}>
                        {emp.name} ({emp.department || "Staff"})
                        {employeeShifts[emp.id] ? ` — ${employeeShifts[emp.id].name}` : ""}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="flex items-center justify-between p-3 rounded-lg bg-slate-50 border border-slate-200">
                <div>
                  <p className="text-xs font-semibold text-slate-900">Morning Shift</p>
                  <p className="text-[11px] text-slate-500">Mark employee for Morning Shift (08:00 – 16:30)</p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setShiftDraft(
                      shiftDraft.name === "Morning Shift"
                        ? { name: "Standard Shift", start: "08:30", end: "17:15" }
                        : { name: "Morning Shift", start: "08:00", end: "16:30" }
                    )
                  }
                  className={clsx(
                    "px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer",
                    shiftDraft.name === "Morning Shift"
                      ? "bg-[#1e3a5f] text-white"
                      : "bg-white border border-slate-200 text-slate-700 hover:bg-slate-100"
                  )}
                >
                  {shiftDraft.name === "Morning Shift" ? "Morning Shift ✓" : "Set Morning Shift"}
                </button>
              </div>

              <div className="grid grid-cols-1 gap-2">
                {[
                  { name: "Standard Shift", start: "08:30", end: "17:15" },
                  { name: "Morning Shift", start: "08:00", end: "16:30" },
                  { name: "Day Shift", start: "09:00", end: "17:30" },
                  { name: "Evening Shift", start: "13:00", end: "21:30" },
                  { name: "Night Shift", start: "21:00", end: "05:30" },
                ].map((preset) => {
                  const selected = shiftDraft.name === preset.name && shiftDraft.start === preset.start && shiftDraft.end === preset.end;
                  return (
                    <button
                      key={preset.name}
                      type="button"
                      onClick={() => setShiftDraft(preset)}
                      className={clsx(
                        "flex items-center justify-between px-3.5 py-2 rounded-lg border text-xs transition-colors cursor-pointer",
                        selected
                          ? "bg-blue-50 border-blue-500 text-blue-900 font-semibold"
                          : "bg-white border-slate-200 text-slate-700 hover:bg-slate-50"
                      )}
                    >
                      <span>{preset.name}</span>
                      <span className="font-mono text-slate-500">{preset.start} – {preset.end}</span>
                    </button>
                  );
                })}
              </div>

              <div className="grid grid-cols-2 gap-3 pt-2 border-t border-slate-100">
                <div>
                  <label className="text-[11px] font-medium text-slate-600 block mb-1">Start Time</label>
                  <input
                    type="time"
                    value={shiftDraft.start}
                    onChange={(e) => setShiftDraft({ ...shiftDraft, name: "Custom Shift", start: e.target.value })}
                    className="w-full text-xs border border-slate-200 rounded-lg px-2.5 py-2 outline-none focus:border-blue-500"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-medium text-slate-600 block mb-1">End Time</label>
                  <input
                    type="time"
                    value={shiftDraft.end}
                    onChange={(e) => setShiftDraft({ ...shiftDraft, name: "Custom Shift", end: e.target.value })}
                    className="w-full text-xs border border-slate-200 rounded-lg px-2.5 py-2 outline-none focus:border-blue-500"
                  />
                </div>
              </div>
            </div>
            <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setShiftModalOpen(false)}
                className="px-3.5 py-1.5 rounded-lg text-xs font-medium text-slate-600 hover:bg-slate-200/70 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  const targetName =
                    shiftTargetUserId === "self"
                      ? profile.name
                      : shiftEmployees.find((e) => e.id === shiftTargetUserId)?.name || "Employee";
                  if (shiftTargetUserId === "self" || shiftTargetUserId === profile.id) {
                    setActiveShift(shiftDraft);
                    try {
                      localStorage.setItem("mobhr_active_shift", JSON.stringify(shiftDraft));
                    } catch {}
                  }
                  if (shiftTargetUserId !== "self") {
                    const updated = { ...employeeShifts, [shiftTargetUserId]: shiftDraft };
                    setEmployeeShifts(updated);
                    try {
                      localStorage.setItem("mobhr_employee_shifts", JSON.stringify(updated));
                    } catch {}
                  }
                  setShiftModalOpen(false);
                  setNote({
                    message: `${targetName} assigned to ${shiftDraft.name} (${shiftDraft.start} – ${shiftDraft.end})`,
                    type: "success",
                  });
                }}
                className="px-4 py-1.5 rounded-lg text-xs font-semibold bg-[#1e3a5f] hover:bg-[#274c77] text-white cursor-pointer"
              >
                Save Shift
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Fullscreen Biometric Terminal / Kiosk Modal */}
      <BiometricKioskModal
        isOpen={kioskOpen}
        onClose={() => setKioskOpen(false)}
        onCheckIn={async (customTime) => {
          const res = await checkIn(customTime);
          if (res.ok) refreshAttendance(range);
          return res;
        }}
        onCheckOut={async (customTime) => {
          const res = await checkOut(customTime);
          if (res.ok) refreshAttendance(range);
          return res;
        }}
        onWfhCheckIn={async () => {
          setCheckingInWfh(true);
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
              refreshAttendance(range);
              return { ok: true };
            }
            return { ok: false, error: data.error || "Could not check in." };
          } catch {
            return { ok: false, error: "Network error checking in (WFH)." };
          } finally {
            setCheckingInWfh(false);
          }
        }}
        todayRecord={todayRecord}
        todayWfhApproved={todayWfhApproved}
        initialTestTime={testTime}
      />

      {/* Mandatory Location Verification Gate Modal when Punch In is pressed */}
      {showGpsVerifyGate && (
        <StrictLocationPermissionGate
          userId={profile.id}
          userName={profile.name}
          onClose={() => setShowGpsVerifyGate(false)}
          onLocationAcquired={() => {
            setShowGpsVerifyGate(false);
            handleCheckIn();
          }}
        />
      )}

      {/* Print Attendance Register & PDF Modal */}
      <PrintAttendanceRegisterModal
        isOpen={printModalOpen}
        onClose={() => setPrintModalOpen(false)}
        userRole={profile.role}
        userName={profile.name}
        userId={profile.id}
      />
    </AppShell>
  );
}

function AdminAttendanceAuditLogSection({
  refreshTick = 0,
  onOpenManualModal,
  onOpenPrintModal,
}: {
  refreshTick?: number;
  onOpenManualModal?: (userId?: string, dateStr?: string) => void;
  onOpenPrintModal?: () => void;
}) {
  const [viewTab, setViewTab] = useState<"daily" | "monthly" | "yearly">("daily");
  const [showUnrecorded, setShowUnrecorded] = useState(false);
  const [selectedMonth, setSelectedMonth] = useState(() => getColomboDate().slice(0, 7));
  const [selectedYear, setSelectedYear] = useState(() => getColomboDate().slice(0, 4));
  const [monthlySummaries, setMonthlySummaries] = useState<any[]>([]);
  const [yearlySummaries, setYearlySummaries] = useState<any[]>([]);
  const [monthSearch, setMonthSearch] = useState("");
  const [monthDeptFilter, setMonthDeptFilter] = useState("all");
  const [yearSearch, setYearSearch] = useState("");
  const [yearDeptFilter, setYearDeptFilter] = useState("all");

  const [date, setDate] = useState(() => getColomboDate());
  const [logs, setLogs] = useState<any[]>([]);
  const [branchSummaries, setBranchSummaries] = useState<any[]>([]);
  const [companyEmployees, setCompanyEmployees] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState("all");
  const [branchFilter, setBranchFilter] = useState("all");
  const [currentAdminTime, setCurrentAdminTime] = useState(() => getColomboTime());

  useEffect(() => {
    const timer = setInterval(() => setCurrentAdminTime(getColomboTime()), 30_000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    fetch("/api/employees", { credentials: "include" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => setCompanyEmployees(d?.employees || []))
      .catch(() => {});
  }, []);

  const loggedUserIds = useMemo(() => new Set(logs.map((l) => l.user_id)), [logs]);
  const unrecordedEmployees = useMemo(
    () => companyEmployees.filter((emp) => !loggedUserIds.has(emp.id)),
    [companyEmployees, loggedUserIds]
  );

  const fetchAuditLogs = async (d: string, m?: string, y?: string) => {
    setLoading(true);
    try {
      const monthToQuery = m || selectedMonth || d.slice(0, 7);
      const yearToQuery = y || selectedYear || d.slice(0, 4);
      const [resAudit, resToday] = await Promise.all([
        fetch(`/api/attendance/audit-log?date=${encodeURIComponent(d)}&month=${encodeURIComponent(monthToQuery)}&year=${encodeURIComponent(yearToQuery)}`, { credentials: "include" }),
        fetch(`/api/attendance/today`, { credentials: "include" }),
      ]);

      if (resAudit.ok) {
        const data = await resAudit.json();
        setLogs(data.auditLogs || []);
        if (data.monthlyEmployeeSummaries) {
          setMonthlySummaries(data.monthlyEmployeeSummaries);
        }
        if (data.yearlyEmployeeSummaries) {
          setYearlySummaries(data.yearlyEmployeeSummaries);
        }
      }
      if (resToday.ok) {
        const dataToday = await resToday.json();
        setBranchSummaries(dataToday.branchSummaries || []);
      }
    } catch {
      // silent catch
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAuditLogs(date, selectedMonth, selectedYear);
  }, [date, selectedMonth, selectedYear, refreshTick]);

  const handlePrevMonth = () => {
    const [y, m] = selectedMonth.split("-").map(Number);
    const d = new Date(y, m - 2, 1);
    const newY = d.getFullYear();
    const newM = String(d.getMonth() + 1).padStart(2, "0");
    setSelectedMonth(`${newY}-${newM}`);
  };

  const handleNextMonth = () => {
    const [y, m] = selectedMonth.split("-").map(Number);
    const d = new Date(y, m, 1);
    const newY = d.getFullYear();
    const newM = String(d.getMonth() + 1).padStart(2, "0");
    setSelectedMonth(`${newY}-${newM}`);
  };

  const handlePrevYear = () => {
    setSelectedYear((prev) => String(Number(prev) - 1));
  };

  const handleNextYear = () => {
    setSelectedYear((prev) => String(Number(prev) + 1));
  };

  const formattedMonthLabel = useMemo(() => {
    const [y, m] = selectedMonth.split("-").map(Number);
    if (!y || !m) return selectedMonth;
    const d = new Date(y, m - 1, 1);
    return d.toLocaleDateString("en-US", { month: "long", year: "numeric" });
  }, [selectedMonth]);

  const filteredMonthlySummaries = useMemo(() => {
    return monthlySummaries.filter((emp) => {
      const s = monthSearch.toLowerCase();
      const matchesSearch =
        (emp.employee_name || "").toLowerCase().includes(s) ||
        (emp.employee_email || "").toLowerCase().includes(s) ||
        (emp.department || "").toLowerCase().includes(s) ||
        (emp.employee_code || "").toLowerCase().includes(s);
      const matchesDept = monthDeptFilter === "all" || emp.department === monthDeptFilter;
      return matchesSearch && matchesDept;
    });
  }, [monthlySummaries, monthSearch, monthDeptFilter]);

  const filteredYearlySummaries = useMemo(() => {
    return yearlySummaries.filter((emp) => {
      const s = yearSearch.toLowerCase();
      const matchesSearch =
        (emp.employee_name || "").toLowerCase().includes(s) ||
        (emp.employee_email || "").toLowerCase().includes(s) ||
        (emp.department || "").toLowerCase().includes(s) ||
        (emp.employee_code || "").toLowerCase().includes(s);
      const matchesDept = yearDeptFilter === "all" || emp.department === yearDeptFilter;
      return matchesSearch && matchesDept;
    });
  }, [yearlySummaries, yearSearch, yearDeptFilter]);

  const uniqueDepartments = useMemo(() => {
    const s = new Set<string>();
    monthlySummaries.forEach((e) => {
      if (e.department) s.add(e.department);
    });
    yearlySummaries.forEach((e) => {
      if (e.department) s.add(e.department);
    });
    return Array.from(s).sort();
  }, [monthlySummaries, yearlySummaries]);

  const teamTotalDaysWorked = useMemo(() => {
    return monthlySummaries.reduce((sum, e) => sum + (e.total_days_worked || 0), 0);
  }, [monthlySummaries]);

  const teamTotalBiometricDays = useMemo(() => {
    return monthlySummaries.reduce((sum, e) => sum + (e.biometric_days || 0), 0);
  }, [monthlySummaries]);

  const teamTotalManualDays = useMemo(() => {
    return monthlySummaries.reduce((sum, e) => sum + (e.manual_days || 0), 0);
  }, [monthlySummaries]);

  const teamAvgDaysWorked = useMemo(() => {
    if (monthlySummaries.length === 0) return "0.0";
    return (teamTotalDaysWorked / monthlySummaries.length).toFixed(1);
  }, [teamTotalDaysWorked, monthlySummaries.length]);

  const teamYearTotalDaysWorked = useMemo(() => {
    return yearlySummaries.reduce((sum, e) => sum + (e.total_days_worked || 0), 0);
  }, [yearlySummaries]);

  const teamYearTotalBiometricDays = useMemo(() => {
    return yearlySummaries.reduce((sum, e) => sum + (e.biometric_days || 0), 0);
  }, [yearlySummaries]);

  const teamYearTotalManualDays = useMemo(() => {
    return yearlySummaries.reduce((sum, e) => sum + (e.manual_days || 0), 0);
  }, [yearlySummaries]);

  const teamYearTotalHours = useMemo(() => {
    return Math.round(yearlySummaries.reduce((sum, e) => sum + (e.total_hours || 0), 0) * 10) / 10;
  }, [yearlySummaries]);

  const teamYearAvgDaysWorked = useMemo(() => {
    if (yearlySummaries.length === 0) return "0.0";
    return (teamYearTotalDaysWorked / yearlySummaries.length).toFixed(1);
  }, [teamYearTotalDaysWorked, yearlySummaries.length]);

  const handleExportMonthlyCsv = () => {
    if (!monthlySummaries || monthlySummaries.length === 0) return;
    const headers = [
      "Employee Code",
      "Employee Name",
      "Email",
      "Department",
      "Branch",
      "Total Days Worked (Month)",
      "Biometric / GPS Logins",
      "Manually Marked Days",
      "WFH Days",
      "Late Days",
      "Half Days",
      "Absent Days",
      "Total Hours Worked",
      "Dates Worked",
    ];
    const rows = [headers.join(",")];
    for (const emp of monthlySummaries) {
      rows.push([
        `"${emp.employee_code || ""}"`,
        `"${(emp.employee_name || "").replace(/"/g, '""')}"`,
        `"${(emp.employee_email || "").replace(/"/g, '""')}"`,
        `"${(emp.department || "").replace(/"/g, '""')}"`,
        `"${(emp.branch_name || "").replace(/"/g, '""')}"`,
        `"${emp.total_days_worked || 0}"`,
        `"${emp.biometric_days || 0}"`,
        `"${emp.manual_days || 0}"`,
        `"${emp.wfh_days || 0}"`,
        `"${emp.late_days || 0}"`,
        `"${emp.half_days || 0}"`,
        `"${emp.absent_days || 0}"`,
        `"${(emp.total_hours || 0).toFixed(2)}"`,
        `"${(emp.dates_worked || []).join("; ")}"`,
      ].join(","));
    }
    const csvContent = "\uFEFF" + rows.join("\r\n");
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `Monthly_Attendance_Days_Worked_${selectedMonth}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleExportYearlyCsv = () => {
    if (!yearlySummaries || yearlySummaries.length === 0) return;
    const headers = [
      "Employee Code",
      "Employee Name",
      "Email",
      "Department",
      "Branch",
      `Total Days Worked (${selectedYear})`,
      "Biometric / GPS Logins",
      "Manually Marked Days",
      "WFH Days",
      "Late Days",
      "Half Days",
      "Absent Days",
      "Total Hours Worked",
    ];
    const rows = [headers.join(",")];
    for (const emp of yearlySummaries) {
      rows.push([
        `"${emp.employee_code || ""}"`,
        `"${(emp.employee_name || "").replace(/"/g, '""')}"`,
        `"${(emp.employee_email || "").replace(/"/g, '""')}"`,
        `"${(emp.department || "").replace(/"/g, '""')}"`,
        `"${(emp.branch_name || "").replace(/"/g, '""')}"`,
        `"${emp.total_days_worked || 0}"`,
        `"${emp.biometric_days || 0}"`,
        `"${emp.manual_days || 0}"`,
        `"${emp.wfh_days || 0}"`,
        `"${emp.late_days || 0}"`,
        `"${emp.half_days || 0}"`,
        `"${emp.absent_days || 0}"`,
        `"${(emp.total_hours || 0).toFixed(2)}"`,
      ].join(","));
    }
    const csvContent = "\uFEFF" + rows.join("\r\n");
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `Yearly_Attendance_Days_Worked_${selectedYear}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const uniqueBranches = useMemo(() => {
    const setB = new Set<string>();
    branchSummaries.forEach((b: any) => setB.add(b.branch_name));
    logs.forEach((l: any) => {
      if (l.branch_name) setB.add(l.branch_name);
    });
    return Array.from(setB);
  }, [branchSummaries, logs]);

  const filteredLogs = useMemo(() => {
    return logs.filter((log) => {
      const branchName = log.branch_name || "Headquarters";
      const matchesSearch =
        log.employee_name.toLowerCase().includes(search.toLowerCase()) ||
        log.employee_email.toLowerCase().includes(search.toLowerCase()) ||
        log.department.toLowerCase().includes(search.toLowerCase()) ||
        branchName.toLowerCase().includes(search.toLowerCase()) ||
        log.title.toLowerCase().includes(search.toLowerCase());
      const matchesType = typeFilter === "all" || log.entry_type === typeFilter;
      const matchesBranch = branchFilter === "all" || branchName === branchFilter;
      return matchesSearch && matchesType && matchesBranch;
    });
  }, [logs, search, typeFilter, branchFilter]);

  const realtimeCount = useMemo(() => logs.filter((l) => l.entry_type === "realtime").length, [logs]);
  const manualCount = useMemo(() => logs.filter((l) => l.entry_type === "manual").length, [logs]);
  const wfhCount = useMemo(() => logs.filter((l) => l.entry_type === "wfh").length, [logs]);
  const autoCheckoutCount = useMemo(() => logs.filter((l) => l.check_out === "17:15").length, [logs]);

  return (
    <div className="bg-white rounded-xl shadow-xs border border-slate-200 overflow-hidden">
      {/* Console Top Header & View Switcher */}
      <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4 bg-slate-50/80 border-b border-slate-200 px-5 py-4">
        <div>
          <h3 className="text-lg font-bold text-slate-900 tracking-tight">Staff Attendance</h3>
          <p className="text-xs text-slate-500">Daily shift logs, monthly days worked, and yearly register</p>
        </div>

        {/* View Mode Toggle Switcher */}
        <div className="flex items-center bg-slate-200/70 p-1 rounded-lg border border-slate-200 shrink-0 flex-wrap gap-1">
          <button
            type="button"
            onClick={() => setViewTab("daily")}
            className={clsx(
              "px-3 py-1.5 rounded-md text-xs font-semibold transition-colors flex items-center gap-1.5 cursor-pointer",
              viewTab === "daily"
                ? "bg-blue-700 text-white shadow-2xs"
                : "text-slate-700 hover:text-slate-900"
            )}
          >
            <span>Daily Logs</span>
            <span className={clsx(
              "text-[11px] px-1.5 py-0.2 rounded font-semibold tabular-nums",
              viewTab === "daily" ? "bg-blue-600 text-blue-100" : "bg-white text-slate-700"
            )}>
              {logs.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setViewTab("monthly")}
            className={clsx(
              "px-3 py-1.5 rounded-md text-xs font-semibold transition-colors flex items-center gap-1.5 cursor-pointer",
              viewTab === "monthly"
                ? "bg-blue-700 text-white shadow-2xs"
                : "text-slate-700 hover:text-slate-900"
            )}
          >
            <span>Monthly</span>
            <span className={clsx(
              "text-[11px] px-1.5 py-0.2 rounded font-semibold tabular-nums",
              viewTab === "monthly" ? "bg-blue-600 text-blue-100" : "bg-white text-slate-700"
            )}>
              {monthlySummaries.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setViewTab("yearly")}
            className={clsx(
              "px-3 py-1.5 rounded-md text-xs font-semibold transition-colors flex items-center gap-1.5 cursor-pointer",
              viewTab === "yearly"
                ? "bg-blue-700 text-white shadow-2xs"
                : "text-slate-700 hover:text-slate-900"
            )}
          >
            <span>Yearly ({selectedYear})</span>
            <span className={clsx(
              "text-[11px] px-1.5 py-0.2 rounded font-semibold tabular-nums",
              viewTab === "yearly" ? "bg-blue-600 text-blue-100" : "bg-white text-slate-700"
            )}>
              {yearlySummaries.length}
            </span>
          </button>
        </div>
      </div>

      <div className="p-5 space-y-5">

      {/* ==================================================================== */}
      {/* TAB 1: ALL STAFF MONTHLY DAYS WORKED SUMMARY                        */}
      {/* ==================================================================== */}
      {viewTab === "monthly" ? (
        <div className="space-y-6">
          {/* Month Selector Bar & Quick Actions */}
          <div className="p-4 rounded-2xl bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 text-white flex flex-col md:flex-row items-center justify-between gap-4 shadow-md">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-xs font-bold uppercase tracking-wider text-indigo-300">Selected Month:</span>
              <div className="flex items-center bg-white/10 rounded-xl p-1 border border-white/20">
                <button
                  type="button"
                  onClick={handlePrevMonth}
                  className="p-1.5 hover:bg-white/20 rounded-lg transition-colors cursor-pointer"
                  title="Previous month"
                >
                  <ChevronLeft className="w-4 h-4 text-white" />
                </button>
                <span className="px-3 text-xs font-black text-white">{formattedMonthLabel}</span>
                <button
                  type="button"
                  onClick={handleNextMonth}
                  className="p-1.5 hover:bg-white/20 rounded-lg transition-colors cursor-pointer"
                  title="Next month"
                >
                  <ChevronRight className="w-4 h-4 text-white" />
                </button>
              </div>

              <input
                type="month"
                value={selectedMonth}
                onChange={(e) => setSelectedMonth(e.target.value)}
                className="text-xs font-bold px-3 py-1.5 bg-white/10 text-white border border-white/20 rounded-xl outline-none focus:border-cyan-400 cursor-pointer"
              />

              <button
                type="button"
                onClick={() => setSelectedMonth(getColomboDate().slice(0, 7))}
                className="text-[11px] font-bold px-2.5 py-1.5 bg-white/10 hover:bg-white/20 text-indigo-200 border border-white/15 rounded-xl transition-colors cursor-pointer"
              >
                Current Month
              </button>
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              <button
                type="button"
                onClick={handleExportMonthlyCsv}
                className="px-3.5 py-2 rounded-xl bg-teal-600 hover:bg-teal-500 text-white font-black text-xs flex items-center gap-1.5 shadow-sm transition-all cursor-pointer hover:scale-105 active:scale-95"
                title="Download complete spreadsheet of all employee days worked for this month"
              >
                <FileSpreadsheet className="w-4 h-4 text-white" />
                <span>Export Monthly CSV</span>
              </button>

              {onOpenPrintModal && (
                <button
                  type="button"
                  onClick={onOpenPrintModal}
                  className="px-3.5 py-2 rounded-xl bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-500 hover:to-purple-500 text-white font-black text-xs flex items-center gap-1.5 shadow-sm transition-all cursor-pointer hover:scale-105 active:scale-95"
                  title="Print or generate full verified attendance register report"
                >
                  <Printer className="w-4 h-4 text-cyan-300" />
                  <span>Print Monthly Register</span>
                </button>
              )}

              {onOpenManualModal && (
                <button
                  type="button"
                  onClick={() => onOpenManualModal()}
                  className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-black text-xs flex items-center gap-1.5 shadow-sm transition-all cursor-pointer hover:scale-105 active:scale-95"
                  title="Manually backfill or mark attendance for any employee"
                >
                  <UserCheck className="w-4 h-4 text-white" />
                  <span>+ Mark Attendance</span>
                </button>
              )}
            </div>
          </div>

          {/* 5 KPI Metric Cards for the Month */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3.5">
            <div className="p-4 rounded-2xl bg-indigo-50/70 border border-indigo-200/80">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-extrabold uppercase text-indigo-700">Total Staff</span>
                <Users className="w-4 h-4 text-indigo-500" />
              </div>
              <p className="text-2xl font-black text-indigo-950 mt-1">{monthlySummaries.length}</p>
              <p className="text-[10px] text-indigo-600 font-semibold mt-0.5">Active Company Employees</p>
            </div>

            <div className="p-4 rounded-2xl bg-blue-50/70 border border-blue-200/80">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-extrabold uppercase text-blue-700">Days Worked (Team)</span>
                <Calendar className="w-4 h-4 text-blue-500" />
              </div>
              <p className="text-2xl font-black text-blue-950 mt-1">{teamTotalDaysWorked}</p>
              <p className="text-[10px] text-blue-600 font-semibold mt-0.5">Total Days Logged</p>
            </div>

            <div className="p-4 rounded-2xl bg-teal-50/70 border border-teal-200/80">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-extrabold uppercase text-teal-700">Biometric / GPS</span>
                <Fingerprint className="w-4 h-4 text-teal-500" />
              </div>
              <p className="text-2xl font-black text-teal-950 mt-1">{teamTotalBiometricDays}</p>
              <p className="text-[10px] text-teal-600 font-semibold mt-0.5">Real-time Terminal Punches</p>
            </div>

            <div className="p-4 rounded-xl bg-amber-50/70 border border-amber-200">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold uppercase text-amber-800">Manually Marked</span>
                <UserCheck className="w-4 h-4 text-amber-600" />
              </div>
              <p className="text-2xl font-bold text-amber-950 mt-1 tabular-nums">{teamTotalManualDays}</p>
              <p className="text-[11px] text-amber-700 mt-0.5">HR entries</p>
            </div>

            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 col-span-2 sm:col-span-1">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold uppercase text-slate-600">Avg Days / Staff</span>
                <TrendingUp className="w-4 h-4 text-slate-500" />
              </div>
              <p className="text-2xl font-bold text-slate-900 mt-1 tabular-nums">{teamAvgDaysWorked}</p>
              <p className="text-[11px] text-slate-500 mt-0.5">This month</p>
            </div>
          </div>

          {/* Search & Department Filters */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 p-3 bg-slate-50 border border-slate-200/80 rounded-2xl">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Search staff name, employee ID, department, email..."
                value={monthSearch}
                onChange={(e) => setMonthSearch(e.target.value)}
                className="w-full text-xs font-semibold pl-9 pr-4 py-2 bg-white border border-slate-200 rounded-xl outline-none focus:border-indigo-500"
              />
            </div>

            <div className="flex items-center gap-2">
              <Filter className="w-3.5 h-3.5 text-slate-400" />
              <select
                value={monthDeptFilter}
                onChange={(e) => setMonthDeptFilter(e.target.value)}
                className="text-xs font-bold px-3 py-2 bg-white border border-slate-200 rounded-xl outline-none focus:border-indigo-500 cursor-pointer"
              >
                <option value="all">All Departments ({uniqueDepartments.length})</option>
                {uniqueDepartments.map((dept) => (
                  <option key={dept} value={dept}>{dept}</option>
                ))}
              </select>

              <span className="text-xs font-bold text-slate-500 px-2">
                {filteredMonthlySummaries.length} Staff
              </span>
            </div>
          </div>

          {/* All Staff Monthly Days Worked Table */}
          <div className="overflow-x-auto rounded-2xl border border-slate-200 shadow-2xs">
            <table className="w-full text-left text-xs text-slate-600">
              <thead className="bg-slate-50/80 text-[11px] uppercase tracking-wider text-slate-700 font-extrabold border-b border-slate-200">
                <tr>
                  <th className="py-3.5 px-3 w-10 text-center">#</th>
                  <th className="py-3.5 px-4">Employee Details</th>
                  <th className="py-3.5 px-4">Department &amp; Branch</th>
                  <th className="py-3.5 px-4 text-center">Total Days Worked ({formattedMonthLabel})</th>
                  <th className="py-3.5 px-3 text-center">Biometric / GPS</th>
                  <th className="py-3.5 px-3 text-center">Manually Marked</th>
                  <th className="py-3.5 px-3 text-center">WFH</th>
                  <th className="py-3.5 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white">
                {loading ? (
                  <tr>
                    <td colSpan={8} className="py-12 text-center text-slate-400">
                      <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2 text-indigo-600" />
                      Loading monthly staff attendance data...
                    </td>
                  </tr>
                ) : filteredMonthlySummaries.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-12 text-center text-slate-400 font-semibold">
                      No employees matched your filter criteria for {formattedMonthLabel}.
                    </td>
                  </tr>
                ) : (
                  filteredMonthlySummaries.map((emp: any, idx: number) => {
                    const days = Number(emp.total_days_worked) || 0;
                    const initials = (emp.employee_name || "Staff")
                      .split(" ")
                      .map((w: string) => w[0])
                      .slice(0, 2)
                      .join("")
                      .toUpperCase();

                    return (
                      <tr key={emp.user_id} className="hover:bg-indigo-50/30 transition-colors">
                        <td className="py-3.5 px-3 text-center font-mono text-[11px] text-slate-400 font-bold">
                          {idx + 1}
                        </td>
                        <td className="py-3.5 px-4">
                          <div className="flex items-center gap-3">
                            <div
                              className="w-9 h-9 rounded-xl flex items-center justify-center text-white text-xs font-black shadow-xs shrink-0"
                              style={{ backgroundColor: emp.avatar_color || "#4f46e5" }}
                            >
                              {initials}
                            </div>
                            <div>
                              <p className="font-extrabold text-slate-900">{emp.employee_name}</p>
                              <div className="flex items-center gap-2 text-[10px] text-slate-400 font-medium">
                                <span className="font-mono text-indigo-600 font-bold">{emp.employee_code || "No Code"}</span>
                                <span>•</span>
                                <span>{emp.employee_email}</span>
                              </div>
                            </div>
                          </div>
                        </td>
                        <td className="py-3.5 px-4">
                          <p className="font-bold text-slate-800">{emp.department || "General"}</p>
                          <p className="text-[10px] text-slate-400 flex items-center gap-1 mt-0.5">
                            <MapPin className="w-3 h-3 text-blue-500" />
                            {emp.branch_name || "Headquarters"}
                          </p>
                        </td>
                        <td className="py-3.5 px-4 text-center">
                          <div className="inline-flex flex-col items-center">
                            <span
                              className={clsx(
                                "px-3.5 py-1.5 rounded-xl font-black text-xs inline-flex items-center gap-1.5 shadow-2xs border transition-transform",
                                days > 0
                                  ? "bg-indigo-50 text-indigo-800 border-indigo-200 ring-2 ring-indigo-500/10"
                                  : "bg-slate-100 text-slate-400 border-slate-200"
                              )}
                            >
                              <Calendar className="w-3.5 h-3.5 text-indigo-600" />
                              <span>{days} {days === 1 ? "Day" : "Days"} Worked</span>
                            </span>
                          </div>
                        </td>
                        <td className="py-3.5 px-3 text-center">
                          {emp.biometric_days > 0 ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-teal-50 text-teal-800 text-[11px] font-bold border border-teal-200">
                              <Fingerprint className="w-3 h-3 text-teal-600" />
                              {emp.biometric_days} {emp.biometric_days === 1 ? "day" : "days"}
                            </span>
                          ) : (
                            <span className="text-slate-300 font-mono text-[11px]">0</span>
                          )}
                        </td>
                        <td className="py-3.5 px-3 text-center">
                          {emp.manual_days > 0 ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-50 text-amber-800 text-[11px] font-extrabold border border-amber-300 shadow-2xs">
                              ✍️ {emp.manual_days} {emp.manual_days === 1 ? "day" : "days"}
                            </span>
                          ) : (
                            <span className="text-slate-300 font-mono text-[11px]">0</span>
                          )}
                        </td>
                        <td className="py-3.5 px-3 text-center">
                          {emp.wfh_days > 0 ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-blue-50 text-blue-700 text-[11px] font-bold border border-blue-200">
                              🏠 {emp.wfh_days}
                            </span>
                          ) : (
                            <span className="text-slate-300 font-mono text-[11px]">0</span>
                          )}
                        </td>
                        <td className="py-3.5 px-4 text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            {onOpenManualModal && (
                              <button
                                type="button"
                                onClick={() => onOpenManualModal(emp.user_id, date)}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-800 font-bold text-[11px] border border-emerald-200 transition-all cursor-pointer shadow-2xs hover:scale-105 active:scale-95"
                                title={`Record or backfill attendance for ${emp.employee_name}`}
                              >
                                <UserCheck className="w-3.5 h-3.5 text-emerald-600" />
                                <span>+ Mark Day</span>
                              </button>
                            )}

                            <a
                              href={`/api/attendance/pdf?month=${encodeURIComponent(selectedMonth)}&userId=${encodeURIComponent(emp.user_id)}&scope=personal&auto=print`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-700 font-bold text-[11px] border border-indigo-200 transition-all cursor-pointer shadow-2xs"
                              title={`Print monthly attendance slip for ${emp.employee_name}`}
                            >
                              <Printer className="w-3 h-3 text-indigo-600" />
                              <span>Print</span>
                            </a>

                            <a
                              href={`/api/attendance/pdf?month=${encodeURIComponent(selectedMonth)}&userId=${encodeURIComponent(emp.user_id)}&scope=personal`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-[11px] transition-all cursor-pointer shadow-2xs hover:scale-105 active:scale-95"
                              title={`Download monthly attendance PDF report for ${emp.employee_name}`}
                            >
                              <Download className="w-3 h-3 text-cyan-400" />
                              <span>PDF</span>
                            </a>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : viewTab === "yearly" ? (
        /* ==================================================================== */
        /* TAB 3: ALL STAFF YEARLY / ANNUAL ATTENDANCE REGISTER                 */
        /* ==================================================================== */
        <div className="space-y-6">
          {/* Year Selector Bar & Quick Actions */}
          <div className="p-4 rounded-2xl bg-gradient-to-r from-slate-900 via-emerald-950 to-slate-900 text-white flex flex-col md:flex-row items-center justify-between gap-4 shadow-md">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-xs font-bold uppercase tracking-wider text-emerald-300">Selected Year:</span>
              <div className="flex items-center bg-white/10 rounded-xl p-1 border border-white/20">
                <button
                  type="button"
                  onClick={handlePrevYear}
                  className="p-1.5 hover:bg-white/20 rounded-lg transition-colors cursor-pointer"
                  title="Previous year"
                >
                  <ChevronLeft className="w-4 h-4 text-white" />
                </button>
                <span className="px-3 text-xs font-black text-white">{selectedYear} Annual Register</span>
                <button
                  type="button"
                  onClick={handleNextYear}
                  className="p-1.5 hover:bg-white/20 rounded-lg transition-colors cursor-pointer"
                  title="Next year"
                >
                  <ChevronRight className="w-4 h-4 text-white" />
                </button>
              </div>

              <input
                type="number"
                min="2020"
                max="2035"
                value={selectedYear}
                onChange={(e) => setSelectedYear(e.target.value)}
                className="w-20 text-xs font-bold px-3 py-1.5 bg-white/10 text-white border border-white/20 rounded-xl outline-none focus:border-cyan-400 cursor-pointer"
              />

              <button
                type="button"
                onClick={() => setSelectedYear(getColomboDate().slice(0, 4))}
                className="text-[11px] font-bold px-2.5 py-1.5 bg-white/10 hover:bg-white/20 text-emerald-200 border border-white/15 rounded-xl transition-colors cursor-pointer"
              >
                Current Year
              </button>
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              <button
                type="button"
                onClick={handleExportYearlyCsv}
                className="px-3.5 py-2 rounded-xl bg-teal-600 hover:bg-teal-500 text-white font-black text-xs flex items-center gap-1.5 shadow-sm transition-all cursor-pointer hover:scale-105 active:scale-95"
                title="Download complete annual spreadsheet of all employee days worked for this year"
              >
                <FileSpreadsheet className="w-4 h-4 text-white" />
                <span>Export Annual CSV</span>
              </button>

              {onOpenPrintModal && (
                <button
                  type="button"
                  onClick={onOpenPrintModal}
                  className="px-3.5 py-2 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white font-black text-xs flex items-center gap-1.5 shadow-sm transition-all cursor-pointer hover:scale-105 active:scale-95"
                  title="Print or generate full verified annual attendance register report"
                >
                  <Printer className="w-4 h-4 text-cyan-300" />
                  <span>Print Annual Register</span>
                </button>
              )}
            </div>
          </div>

          {/* 5 KPI Metric Cards for the Year */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3.5">
            <div className="p-4 rounded-2xl bg-emerald-50/70 border border-emerald-200/80">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-extrabold uppercase text-emerald-700">Total Staff</span>
                <Users className="w-4 h-4 text-emerald-500" />
              </div>
              <p className="text-2xl font-black text-emerald-950 mt-1">{yearlySummaries.length}</p>
              <p className="text-[10px] text-emerald-600 font-semibold mt-0.5">Audited Staff Members</p>
            </div>

            <div className="p-4 rounded-2xl bg-blue-50/70 border border-blue-200/80">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-extrabold uppercase text-blue-700">Annual Days (Team)</span>
                <Calendar className="w-4 h-4 text-blue-500" />
              </div>
              <p className="text-2xl font-black text-blue-950 mt-1">{teamYearTotalDaysWorked}</p>
              <p className="text-[10px] text-blue-600 font-semibold mt-0.5">Total Days Logged in {selectedYear}</p>
            </div>

            <div className="p-4 rounded-2xl bg-teal-50/70 border border-teal-200/80">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-extrabold uppercase text-teal-700">Biometric / GPS</span>
                <Fingerprint className="w-4 h-4 text-teal-500" />
              </div>
              <p className="text-2xl font-black text-teal-950 mt-1">{teamYearTotalBiometricDays}</p>
              <p className="text-[10px] text-teal-600 font-semibold mt-0.5">Biometric Terminal Punches</p>
            </div>

            <div className="p-4 rounded-2xl bg-amber-50/80 border border-amber-300">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-extrabold uppercase text-amber-800">Manually Marked</span>
                <span className="text-xs">✍️</span>
              </div>
              <p className="text-2xl font-black text-amber-950 mt-1">{teamYearTotalManualDays}</p>
              <p className="text-[10px] text-amber-700 font-bold mt-0.5">HR Manual Overrides</p>
            </div>

            <div className="p-4 rounded-2xl bg-purple-50/70 border border-purple-200/80 col-span-2 sm:col-span-1">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-extrabold uppercase text-purple-700">Avg Days / Staff</span>
                <Sparkles className="w-4 h-4 text-purple-500" />
              </div>
              <p className="text-2xl font-black text-purple-950 mt-1">{teamYearAvgDaysWorked}</p>
              <p className="text-[10px] text-purple-600 font-semibold mt-0.5">Average Days in {selectedYear}</p>
            </div>
          </div>

          {/* Search & Department Filters */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 p-3 bg-slate-50 border border-slate-200/80 rounded-2xl">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Search staff name, employee ID, department, email..."
                value={yearSearch}
                onChange={(e) => setYearSearch(e.target.value)}
                className="w-full text-xs font-semibold pl-9 pr-4 py-2 bg-white border border-slate-200 rounded-xl outline-none focus:border-emerald-500"
              />
            </div>

            <div className="flex items-center gap-2">
              <Filter className="w-3.5 h-3.5 text-slate-400" />
              <select
                value={yearDeptFilter}
                onChange={(e) => setYearDeptFilter(e.target.value)}
                className="text-xs font-bold px-3 py-2 bg-white border border-slate-200 rounded-xl outline-none focus:border-emerald-500 cursor-pointer"
              >
                <option value="all">All Departments</option>
                {uniqueDepartments.map((d) => (
                  <option key={d} value={d}>{d}</option>
                ))}
              </select>
            </div>
          </div>

          {/* Yearly Summary Table */}
          <div className="overflow-x-auto rounded-2xl border border-slate-200/80 shadow-2xs">
            <table className="w-full text-xs">
              <thead className="bg-slate-100/80 text-slate-700 border-b border-slate-200 text-left font-extrabold">
                <tr>
                  <th className="py-3 px-4">Employee</th>
                  <th className="py-3 px-3">Department &amp; Branch</th>
                  <th className="py-3 px-3 text-center">Annual Days Worked</th>
                  <th className="py-3 px-3 text-center">Biometric Punches</th>
                  <th className="py-3 px-3 text-center">Manual HR Overrides</th>
                  <th className="py-3 px-3 text-center">WFH / Late</th>
                  <th className="py-3 px-3 text-center">12-Month Distribution</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white">
                {filteredYearlySummaries.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-12 text-center text-slate-400">
                      No employee attendance records found for calendar year {selectedYear}.
                    </td>
                  </tr>
                ) : (
                  filteredYearlySummaries.map((emp) => (
                    <tr key={emp.user_id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-3">
                          <div
                            className="w-8 h-8 rounded-full flex items-center justify-center text-white font-black text-xs shrink-0 shadow-2xs"
                            style={{ backgroundColor: emp.avatar_color || "#10b981" }}
                          >
                            {(emp.employee_name || "E").slice(0, 2).toUpperCase()}
                          </div>
                          <div>
                            <p className="font-extrabold text-slate-900 text-xs">{emp.employee_name}</p>
                            <p className="text-[10px] text-slate-400">{emp.employee_code || "—"} · {emp.employee_email}</p>
                          </div>
                        </div>
                      </td>

                      <td className="py-3.5 px-3">
                        <p className="font-bold text-slate-800">{emp.department}</p>
                        <p className="text-[10px] text-slate-400">{emp.branch_name || "Headquarters"}</p>
                      </td>

                      <td className="py-3.5 px-3 text-center">
                        <span className="inline-flex items-center px-3 py-1 rounded-full text-xs font-black bg-emerald-100 text-emerald-800 border border-emerald-300 shadow-2xs">
                          {emp.total_days_worked} Days
                        </span>
                      </td>

                      <td className="py-3.5 px-3 text-center font-mono font-bold text-teal-700">
                        <span className="inline-flex items-center gap-1 bg-teal-50 px-2 py-0.5 rounded-lg border border-teal-200">
                          <Fingerprint className="w-3 h-3 text-teal-600" />
                          {emp.biometric_days}
                        </span>
                      </td>

                      <td className="py-3.5 px-3 text-center font-mono font-bold text-amber-700">
                        {emp.manual_days > 0 ? (
                          <span className="inline-flex items-center gap-1 bg-amber-50 px-2 py-0.5 rounded-lg border border-amber-300">
                            ✍️ {emp.manual_days}
                          </span>
                        ) : (
                          <span className="text-slate-300">—</span>
                        )}
                      </td>

                      <td className="py-3.5 px-3 text-center text-[11px] font-semibold text-slate-600">
                        <div className="flex items-center justify-center gap-1.5 flex-wrap">
                          {emp.wfh_days > 0 && (
                            <span className="px-1.5 py-0.5 rounded-md bg-blue-50 text-blue-700 text-[10px] border border-blue-200">
                              💻 {emp.wfh_days}
                            </span>
                          )}
                          {emp.late_days > 0 && (
                            <span className="px-1.5 py-0.5 rounded-md bg-amber-50 text-amber-700 text-[10px] border border-amber-200">
                              ⏰ {emp.late_days}
                            </span>
                          )}
                          {emp.wfh_days === 0 && emp.late_days === 0 && (
                            <span className="text-slate-300">—</span>
                          )}
                        </div>
                      </td>

                      <td className="py-3.5 px-3 text-center">
                        <div className="inline-flex items-end gap-1 px-2 py-1 rounded-xl bg-slate-50 border border-slate-200" title="Monthly Breakdown (Jan–Dec)">
                          {["J", "F", "M", "A", "M", "J", "J", "A", "S", "O", "N", "D"].map((mLetter, idx) => {
                            const dCount = emp.month_counts ? emp.month_counts[idx] : 0;
                            return (
                              <div key={idx} className="flex flex-col items-center gap-0.5" title={`Month ${idx + 1}: ${dCount} days worked`}>
                                <div
                                  className={clsx(
                                    "w-2 rounded-2xs transition-all",
                                    dCount > 18 ? "bg-emerald-500 h-5" :
                                    dCount > 10 ? "bg-teal-400 h-3.5" :
                                    dCount > 0 ? "bg-indigo-400 h-2" :
                                    "bg-slate-200 h-1"
                                  )}
                                />
                                <span className="text-[8px] text-slate-400 font-bold">{mLetter}</span>
                              </div>
                            );
                          })}
                        </div>
                      </td>

                      <td className="py-3.5 px-4 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          <a
                            href={`/api/attendance/pdf?year=${encodeURIComponent(selectedYear)}&userId=${encodeURIComponent(emp.user_id)}&scope=personal&auto=print`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-700 font-bold text-[11px] border border-indigo-200 transition-all cursor-pointer shadow-2xs"
                            title={`Print annual attendance slip for ${emp.employee_name}`}
                          >
                            <Printer className="w-3 h-3 text-indigo-600" />
                            <span>Print</span>
                          </a>
                          <a
                            href={`/api/attendance/pdf?year=${encodeURIComponent(selectedYear)}&userId=${encodeURIComponent(emp.user_id)}&scope=personal`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-[11px] transition-all cursor-pointer shadow-2xs"
                            title={`Download annual attendance PDF for ${emp.employee_name}`}
                          >
                            <Download className="w-3 h-3 text-cyan-400" />
                            <span>PDF</span>
                          </a>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        /* ==================================================================== */
        /* TAB 2: DAILY SHIFT LOGS & MULTI-BRANCH CONSOLE (ORIGINAL VIEW)       */
        /* ==================================================================== */
        <div className="space-y-6">
          <div className="flex items-center justify-between flex-wrap gap-3 pb-3 border-b border-slate-100">
            <div className="flex items-center gap-2.5 flex-wrap">
              <span className="text-xs font-extrabold text-slate-700 flex items-center gap-1.5">
                <Calendar className="w-4 h-4 text-indigo-600" />
                Audit Date:
              </span>
              <div className="flex items-center bg-white rounded-xl border border-slate-200 shadow-xs p-0.5">
                <button
                  type="button"
                  onClick={() => {
                    const d = new Date(date);
                    d.setDate(d.getDate() - 1);
                    setDate(d.toISOString().slice(0, 10));
                  }}
                  className="p-1.5 text-slate-600 hover:text-indigo-600 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
                  title="Previous Day"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <input
                  type="date"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className="text-xs font-bold px-2.5 py-1 bg-transparent text-slate-900 outline-none cursor-pointer"
                />
                <button
                  type="button"
                  onClick={() => {
                    const d = new Date(date);
                    d.setDate(d.getDate() + 1);
                    setDate(d.toISOString().slice(0, 10));
                  }}
                  className="p-1.5 text-slate-600 hover:text-indigo-600 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
                  title="Next Day"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setDate(getColomboDate())}
                  className={clsx(
                    "px-2.5 py-1.5 text-xs font-semibold rounded-lg transition-colors cursor-pointer",
                    date === getColomboDate()
                      ? "bg-blue-700 text-white"
                      : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                  )}
                >
                  Today
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const y = new Date();
                    y.setDate(y.getDate() - 1);
                    setDate(y.toISOString().slice(0, 10));
                  }}
                  className="px-2.5 py-1.5 text-xs font-medium bg-slate-100 text-slate-700 hover:bg-slate-200 rounded-lg transition-colors cursor-pointer"
                >
                  Yesterday
                </button>
              </div>

              <span className="text-xs font-medium text-slate-600 hidden sm:inline-block bg-slate-100 px-3 py-1.5 rounded-lg border border-slate-200">
                {new Date(date + "T00:00:00").toLocaleDateString("en-US", { weekday: "long", month: "short", day: "numeric", year: "numeric" })}
              </span>
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              {onOpenManualModal && (
                <button
                  type="button"
                  onClick={() => onOpenManualModal(undefined, date)}
                  className="px-3 py-1.5 bg-blue-700 hover:bg-blue-800 text-white font-semibold text-xs rounded-lg flex items-center gap-1.5 transition-colors cursor-pointer"
                  title={`Mark attendance for ${date}`}
                >
                  <UserCheck className="w-3.5 h-3.5" />
                  <span>Mark Attendance</span>
                </button>
              )}

              <button
                onClick={async () => {
                  try {
                    const res = await fetch("/api/attendance/auto-checkout", {
                      method: "POST",
                      headers: csrfHeaders(),
                      credentials: "include",
                      body: JSON.stringify({ force: true }),
                    });
                    if (res.ok) {
                      const d = await res.json();
                      alert(`05:15 PM Auto-Checkout completed. ${d.count || 0} employees checked out.`);
                      fetchAuditLogs(date);
                    }
                  } catch {
                    alert("Error triggering shift auto-checkout.");
                  }
                }}
                className="px-3 py-1.5 bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 font-medium text-xs rounded-lg flex items-center gap-1.5 transition-colors cursor-pointer"
                title="Run 5:15 PM shift auto-checkout"
              >
                <Clock3 className="w-3.5 h-3.5 text-slate-500" />
                <span>Auto Checkout</span>
              </button>

              <button
                onClick={async () => {
                  try {
                    const res = await fetch("/api/attendance/auto-absent-sweep", {
                      method: "POST",
                      headers: csrfHeaders(),
                      credentials: "include",
                    });
                    if (res.ok) {
                      const d = await res.json();
                      alert(d.message || "Absence sweep completed.");
                      fetchAuditLogs(date);
                    }
                  } catch {
                    alert("Error running absence sweep.");
                  }
                }}
                className="px-3 py-1.5 bg-white hover:bg-rose-50 text-rose-700 border border-slate-200 hover:border-rose-200 font-medium text-xs rounded-lg transition-colors cursor-pointer"
                title="Mark unapproved absences"
              >
                Sweep Absences
              </button>

              {onOpenPrintModal && (
                <button
                  type="button"
                  onClick={onOpenPrintModal}
                  className="px-3 py-1.5 bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 font-medium text-xs rounded-lg flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  <Calendar className="w-3.5 h-3.5 text-slate-500" />
                  <span>Month Report</span>
                </button>
              )}

              <a
                href={`/api/attendance/pdf?date=${encodeURIComponent(date)}&branch=${encodeURIComponent(branchFilter)}&type=${encodeURIComponent(typeFilter)}&auto=print`}
                target="_blank"
                rel="noopener noreferrer"
                className="px-3 py-1.5 bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 font-medium text-xs rounded-lg flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5 text-slate-500" />
                <span>Print</span>
              </a>

              <a
                href={`/api/attendance/pdf?date=${encodeURIComponent(date)}&branch=${encodeURIComponent(branchFilter)}&type=${encodeURIComponent(typeFilter)}`}
                target="_blank"
                rel="noopener noreferrer"
                className="px-3 py-1.5 bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 font-medium text-xs rounded-lg flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <Download className="w-3.5 h-3.5 text-slate-500" />
                <span>PDF</span>
              </a>
            </div>
          </div>

      {/* Multi-Branch Headcount Grid */}
      {branchSummaries.length > 0 && (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h4 className="text-xs font-semibold uppercase text-slate-500 tracking-wider flex items-center gap-1.5">
              <MapPin className="w-3.5 h-3.5 text-slate-500" />
              Company Branch Attendance Breakdown
            </h4>
            <span className="text-[11px] font-medium text-slate-600 bg-slate-100 px-2.5 py-0.5 rounded-md border border-slate-200">
              {branchSummaries.length} Branch{branchSummaries.length > 1 ? "es" : ""} Active
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {branchSummaries.map((b: any) => {
              const present = b.present_count || 0;
              const late = b.late_count || 0;
              const total = b.total_employees || 1;
              const pct = Math.round(((present + late) / total) * 100);

              return (
                <div
                  key={b.branch_name}
                  onClick={() => setBranchFilter(branchFilter === b.branch_name ? "all" : b.branch_name)}
                  className={`p-4 rounded-xl border transition-colors cursor-pointer shadow-xs ${
                    branchFilter === b.branch_name
                      ? "bg-slate-100 border-slate-400"
                      : "bg-white border-slate-200 hover:bg-slate-50"
                  }`}
                >
                  <div className="flex items-center justify-between mb-2">
                    <span className="font-semibold text-slate-900 text-sm flex items-center gap-1.5">
                      <MapPin className="w-3.5 h-3.5 text-slate-500" />
                      {b.branch_name}
                    </span>
                    <span className="text-[11px] font-medium text-slate-700 bg-slate-100 px-2 py-0.5 rounded-md border border-slate-200">
                      {pct}% Present
                    </span>
                  </div>

                  <div className="grid grid-cols-3 gap-1.5 text-center text-xs font-semibold my-2">
                    <div className="bg-slate-50 text-slate-800 p-1.5 rounded-lg border border-slate-200">
                      <div>{present}</div>
                      <div className="text-[10px] font-normal text-slate-500">Present</div>
                    </div>
                    <div className="bg-slate-50 text-slate-800 p-1.5 rounded-lg border border-slate-200">
                      <div>{late}</div>
                      <div className="text-[10px] font-normal text-slate-500">Late</div>
                    </div>
                    <div className="bg-slate-50 text-slate-800 p-1.5 rounded-lg border border-slate-200">
                      <div>{total}</div>
                      <div className="text-[10px] font-normal text-slate-500">Total Staff</div>
                    </div>
                  </div>

                  {/* Progress bar */}
                  <div className="w-full h-1.5 bg-slate-200 rounded-full overflow-hidden mt-2">
                    <div
                      className="h-full bg-slate-600 rounded-full transition-all duration-300"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Unrecorded Staff (Collapsible for clean layout) */}
      {unrecordedEmployees.length > 0 && onOpenManualModal && (
        <div className="bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 space-y-3">
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <div className="flex items-center gap-2 text-xs">
              <AlertCircle className="w-4 h-4 text-slate-500 shrink-0" />
              <span className="font-semibold text-slate-800">
                {unrecordedEmployees.length} unrecorded staff for {date}
              </span>
            </div>
            <button
              type="button"
              onClick={() => setShowUnrecorded((v) => !v)}
              className="text-xs font-medium text-slate-700 hover:text-slate-900 bg-white border border-slate-200 px-3 py-1 rounded-lg transition-colors cursor-pointer"
            >
              {showUnrecorded ? "Hide list" : "Show & mark"}
            </button>
          </div>
          {showUnrecorded && (
            <div className="flex flex-wrap gap-2 pt-2 border-t border-slate-200">
              {unrecordedEmployees.map((emp) => (
                <button
                  key={emp.id}
                  type="button"
                  onClick={() => onOpenManualModal(emp.id, date)}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-white hover:bg-slate-100 border border-slate-200 rounded-lg text-xs font-medium text-slate-800 transition-colors cursor-pointer"
                >
                  <span>{emp.name}</span>
                  <span className="text-[11px] text-slate-400">· {emp.department || "Staff"}</span>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Summary Metrics (Clean Ash / Slate) */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
        <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-200 shadow-xs">
          <p className="text-[10px] font-semibold text-slate-500 uppercase tracking-wider">Total Logged ({date})</p>
          <p className="text-xl font-bold text-slate-900 mt-1">{logs.length}</p>
        </div>
        <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-200 shadow-xs">
          <p className="text-[10px] font-semibold text-slate-500 uppercase tracking-wider">Real-Time GPS Logins</p>
          <p className="text-xl font-bold text-slate-900 mt-1">{realtimeCount}</p>
        </div>
        <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-200 shadow-xs">
          <p className="text-[10px] font-semibold text-slate-500 uppercase tracking-wider">Manual HR Overrides</p>
          <p className="text-xl font-bold text-slate-900 mt-1">{manualCount}</p>
        </div>
        <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-200 shadow-xs">
          <p className="text-[10px] font-semibold text-slate-500 uppercase tracking-wider">WFH Check-ins</p>
          <p className="text-xl font-bold text-slate-900 mt-1">{wfhCount}</p>
        </div>
        <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-200 shadow-xs">
          <p className="text-[10px] font-semibold text-slate-500 uppercase tracking-wider">Auto Checkout (5:15 PM)</p>
          <p className="text-xl font-bold text-slate-900 mt-1">{autoCheckoutCount}</p>
        </div>
      </div>

      {/* Filter Toolbar */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-1">
        <input
          type="text"
          placeholder="Search employee, branch, department, title..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="w-full sm:w-72 text-xs px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-lg outline-none focus:border-slate-400 font-medium"
        />

        <div className="flex items-center gap-2.5 w-full sm:w-auto flex-wrap">
          {/* Branch Filter Dropdown */}
          <div className="flex items-center gap-1.5">
            <span className="text-xs font-medium text-slate-500 flex items-center gap-1">
              <MapPin className="w-3.5 h-3.5 text-slate-400" /> Branch:
            </span>
            <select
              value={branchFilter}
              onChange={(e) => setBranchFilter(e.target.value)}
              className="text-xs font-medium px-3 py-2 bg-slate-50 border border-slate-200 text-slate-700 rounded-lg outline-none focus:border-slate-400"
            >
              <option value="all">All Branches</option>
              {uniqueBranches.map((bName) => (
                <option key={bName} value={bName}>
                  {bName}
                </option>
              ))}
            </select>
          </div>

          {/* Entry Type Filter */}
          <div className="flex items-center gap-1.5">
            <span className="text-xs font-medium text-slate-500">Entry Type:</span>
            <select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value)}
              className="text-xs font-medium px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg outline-none focus:border-slate-400 text-slate-700"
            >
              <option value="all">All Entry Types</option>
              <option value="realtime">Real-Time / Fingerprint</option>
              <option value="manual">Manual HR Override</option>
              <option value="wfh">Work From Home (WFH)</option>
            </select>
          </div>
        </div>
      </div>

      {/* Audit Log Table */}
      <div className="border border-slate-200 rounded-xl overflow-hidden shadow-xs">
        {loading ? (
          <div className="p-8 text-center text-xs text-slate-400 space-y-2">
            <Loader2 className="w-6 h-6 animate-spin mx-auto text-slate-500" />
            <p className="font-medium">Fetching attendance audit entries for {date}...</p>
          </div>
        ) : filteredLogs.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-400">
            No attendance audit records logged for {date} matching selected filters.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="bg-slate-100 text-slate-600 border-b border-slate-200 font-semibold text-[11px] uppercase tracking-wider">
                  <th className="py-3 px-4">Employee</th>
                  <th className="py-3 px-3">Branch Location</th>
                  <th className="py-3 px-3">Check-in Time</th>
                  <th className="py-3 px-3">Check-out Time</th>
                  <th className="py-3 px-4">Entry Source</th>
                  <th className="py-3 px-3">Shift Status</th>
                  <th className="py-3 px-4">Remarks</th>
                  <th className="py-3 px-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredLogs.map((log) => (
                  <tr key={log.id} className="hover:bg-slate-50 transition-colors">
                    <td className="py-3 px-4">
                      <p className="font-semibold text-slate-900 text-xs">{log.employee_name}</p>
                      <p className="text-[11px] text-slate-500">
                        {log.employee_code ? `${log.employee_code} · ` : ""}
                        {log.department} · {log.title}
                      </p>
                    </td>
                    <td className="py-3 px-3">
                      <span className="inline-flex items-center gap-1 text-[11px] font-medium bg-slate-100 text-slate-700 px-2 py-0.5 rounded-md border border-slate-200">
                        <MapPin className="w-3 h-3 text-slate-400 shrink-0" />
                        {log.branch_name || "Headquarters"}
                      </span>
                    </td>
                    <td className="py-3 px-3 font-mono font-medium text-slate-800 text-xs">
                      {log.check_in ? formatTimeDisplay(log.check_in) : "—"}
                    </td>
                    <td className="py-3 px-3 font-mono font-medium text-slate-700 text-xs">
                      {log.check_out ? (
                        log.check_out === "17:15" ? (
                          <span className="text-slate-600 font-sans text-[11px]">
                            05:15 PM (Auto Shift End)
                          </span>
                        ) : (
                          formatTimeDisplay(log.check_out)
                        )
                      ) : (
                        <span className="text-slate-500 font-sans text-[11px]">Pending</span>
                      )}
                    </td>
                    <td className="py-3 px-4">
                      {log.entry_type === "manual" ? (
                        <span className="inline-flex items-center px-2.5 py-0.5 rounded-md bg-slate-100 text-slate-700 text-[11px] font-medium border border-slate-200">
                          Manual HR Override
                        </span>
                      ) : log.entry_type === "wfh" ? (
                        <span className="inline-flex items-center px-2.5 py-0.5 rounded-md bg-slate-100 text-slate-700 text-[11px] font-medium border border-slate-200">
                          WFH Check-in
                        </span>
                      ) : log.is_biometric ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md bg-slate-100 text-slate-700 text-[11px] font-medium border border-slate-200">
                          <Fingerprint className="w-3 h-3 text-slate-500" /> Fingerprint Terminal
                        </span>
                      ) : (
                        <span className="inline-flex items-center px-2.5 py-0.5 rounded-md bg-slate-100 text-slate-700 text-[11px] font-medium border border-slate-200">
                          Real-Time GPS
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-3 font-semibold text-slate-800">
                      {log.status}
                    </td>
                    <td className="py-3 px-4 text-slate-500 text-[11px]">
                      <p className="font-medium text-slate-700">{log.location_name || "Office HQ"}</p>
                      {log.wfh_task_note && <p className="text-[10px] text-slate-400 italic truncate max-w-xs">{log.wfh_task_note}</p>}
                    </td>
                    <td className="py-3 px-3 text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        <a
                          href={`/api/attendance/pdf?date=${encodeURIComponent(log.date || date)}&userId=${encodeURIComponent(log.user_id)}&scope=personal&auto=print`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white hover:bg-slate-100 text-slate-700 font-medium text-[11px] border border-slate-200 transition-colors cursor-pointer"
                          title={`Print attendance slip for ${log.employee_name}`}
                        >
                          <Printer className="w-3 h-3 text-slate-500" />
                          <span>Print</span>
                        </a>
                        <a
                          href={`/api/attendance/pdf?date=${encodeURIComponent(log.date || date)}&userId=${encodeURIComponent(log.user_id)}&scope=personal`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-white font-medium text-[11px] transition-colors cursor-pointer"
                          title={`Download attendance PDF for ${log.employee_name}`}
                        >
                          <Download className="w-3 h-3" />
                          <span>PDF</span>
                        </a>
                        {onOpenManualModal && (
                          <button
                            type="button"
                            onClick={() => onOpenManualModal(log.user_id, log.date)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white hover:bg-slate-100 text-slate-700 font-medium text-[11px] border border-slate-200 transition-colors cursor-pointer"
                            title="Edit or adjust attendance record"
                          >
                            <Pencil className="w-3 h-3 text-slate-500" />
                            <span>Edit</span>
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  )}
    </div>
  </div>
  );
}

function PrintAttendanceRegisterModal({
  isOpen,
  onClose,
  userRole,
  userName,
  userId,
}: {
  isOpen: boolean;
  onClose: () => void;
  userRole?: string;
  userName?: string;
  userId?: string;
}) {
  const isEmployeeOnly = userRole === "employee";
  const [reportMode, setReportMode] = useState<"single" | "month" | "year" | "range">("single");

  // Full Month state
  const [selectedMonth, setSelectedMonth] = useState(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
  });

  // Full Year state
  const [selectedYear, setSelectedYear] = useState(() => String(new Date().getFullYear()));

  // Date Range state
  const [startDate, setStartDate] = useState(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-01`;
  });
  const [endDate, setEndDate] = useState(() => getColomboDate());

  // Single date state
  const [selectedDate, setSelectedDate] = useState(() => getColomboDate());

  // Filters & scope
  const [scope, setScope] = useState<"all" | "personal">(isEmployeeOnly ? "personal" : "all");
  const [selectedEmpId, setSelectedEmpId] = useState<string>(userId || "");
  const [branch, setBranch] = useState("all");
  const [type, setType] = useState("all");
  const [employees, setEmployees] = useState<any[]>([]);

  useEffect(() => {
    if (isOpen && !isEmployeeOnly) {
      fetch("/api/employees", { credentials: "include" })
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => {
          if (d?.employees) setEmployees(d.employees);
        })
        .catch(() => {});
    }
  }, [isOpen, isEmployeeOnly]);

  if (!isOpen) return null;

  const todayStr = getColomboDate();
  const yesterdayStr = (() => {
    const d = new Date();
    d.setDate(d.getDate() - 1);
    return getColomboDate(d);
  })();

  // Helper for pay cycle (25th to 24th)
  const setPayCyclePreset = () => {
    const now = new Date();
    const curY = now.getFullYear();
    const curM = now.getMonth();
    const curD = now.getDate();
    let startY = curY;
    let startM = curM;
    let endY = curY;
    let endM = curM;
    if (curD >= 25) {
      const next = new Date(curY, curM + 1, 1);
      endY = next.getFullYear();
      endM = next.getMonth();
    } else {
      const prev = new Date(curY, curM - 1, 1);
      startY = prev.getFullYear();
      startM = prev.getMonth();
    }
    setStartDate(`${startY}-${String(startM + 1).padStart(2, "0")}-25`);
    setEndDate(`${endY}-${String(endM + 1).padStart(2, "0")}-24`);
  };

  // Helper for last month
  const setLastMonthPreset = () => {
    const d = new Date();
    d.setDate(1);
    d.setMonth(d.getMonth() - 1);
    setSelectedMonth(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`);
  };

  // Helper for current month
  const setCurrentMonthPreset = () => {
    const d = new Date();
    setSelectedMonth(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`);
  };

  const daysSpan = (() => {
    if (reportMode === "single") return 1;
    if (reportMode === "month") {
      const [y, m] = selectedMonth.split("-").map(Number);
      return new Date(y, m, 0).getDate();
    }
    const s = new Date(startDate);
    const e = new Date(endDate);
    const diff = Math.round((e.getTime() - s.getTime()) / (1000 * 3600 * 24)) + 1;
    return isNaN(diff) || diff < 0 ? 0 : diff;
  })();

  const monthLabel = (() => {
    const [y, m] = selectedMonth.split("-").map(Number);
    if (!y || !m) return selectedMonth;
    return new Date(y, m - 1, 1).toLocaleDateString("en-US", { month: "long", year: "numeric" });
  })();

  const buildUrl = (opts?: { autoPrint?: boolean; format?: "csv" }) => {
    let url = `/api/attendance/pdf?`;
    if (reportMode === "year") {
      url += `year=${encodeURIComponent(selectedYear)}`;
    } else if (reportMode === "month") {
      url += `month=${encodeURIComponent(selectedMonth)}`;
    } else if (reportMode === "range") {
      url += `startDate=${encodeURIComponent(startDate)}&endDate=${encodeURIComponent(endDate)}`;
    } else {
      url += `date=${encodeURIComponent(selectedDate)}`;
    }
    url += `&branch=${encodeURIComponent(branch)}&type=${encodeURIComponent(type)}`;

    if (scope === "personal") {
      const filterId = selectedEmpId || userId || "";
      url += `&scope=personal&userId=${encodeURIComponent(filterId)}`;
    }
    if (opts?.autoPrint) {
      url += `&auto=print`;
    }
    if (opts?.format === "csv") {
      url += `&format=csv`;
    }
    return url;
  };

  const handlePrint = () => {
    window.open(buildUrl({ autoPrint: true }), "_blank", "noopener,noreferrer");
  };

  const handleDownloadPdf = () => {
    window.open(buildUrl({}), "_blank", "noopener,noreferrer");
  };

  const handleExportCsv = () => {
    window.open(buildUrl({ format: "csv" }), "_blank", "noopener,noreferrer");
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 animate-in fade-in">
      <div className="bg-white w-full max-w-xl rounded-3xl border border-slate-200 shadow-2xl overflow-hidden animate-in zoom-in-95 flex flex-col max-h-[92vh]">
        {/* Header */}
        <div className="p-5 sm:p-6 bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 text-white flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3.5">
            <div className="w-11 h-11 rounded-2xl bg-cyan-500/20 border border-cyan-400/40 text-cyan-300 flex items-center justify-center shadow-lg">
              <Printer className="w-6 h-6 animate-pulse" />
            </div>
            <div>
              <h2 className="text-base font-black text-white">Attendance Register &amp; Reports</h2>
              <p className="text-xs text-indigo-300">Generate verified full month, date range, or daily register</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-xl hover:bg-white/10 text-slate-300 hover:text-white transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content (Scrollable) */}
        <div className="p-5 sm:p-6 space-y-5 text-xs overflow-y-auto">
          {/* Mode Selector Tabs */}
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-2">Report Period Type</label>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 p-1 bg-slate-100 rounded-2xl border border-slate-200">
              <button
                type="button"
                onClick={() => setReportMode("single")}
                className={clsx(
                  "py-2 px-2.5 rounded-xl font-extrabold text-xs flex items-center justify-center gap-1.5 transition-all cursor-pointer",
                  reportMode === "single"
                    ? "bg-white text-indigo-700 shadow-sm border border-slate-200"
                    : "text-slate-600 hover:text-slate-900"
                )}
              >
                <Clock3 className="w-3.5 h-3.5" />
                <span>Single Day</span>
              </button>

              <button
                type="button"
                onClick={() => setReportMode("month")}
                className={clsx(
                  "py-2 px-2.5 rounded-xl font-extrabold text-xs flex items-center justify-center gap-1.5 transition-all cursor-pointer",
                  reportMode === "month"
                    ? "bg-white text-indigo-700 shadow-sm border border-slate-200"
                    : "text-slate-600 hover:text-slate-900"
                )}
              >
                <Calendar className="w-3.5 h-3.5" />
                <span>Full Month</span>
              </button>

              <button
                type="button"
                onClick={() => setReportMode("year")}
                className={clsx(
                  "py-2 px-2.5 rounded-xl font-extrabold text-xs flex items-center justify-center gap-1.5 transition-all cursor-pointer",
                  reportMode === "year"
                    ? "bg-white text-emerald-700 shadow-sm border border-slate-200"
                    : "text-slate-600 hover:text-slate-900"
                )}
              >
                <TrendingUp className="w-3.5 h-3.5" />
                <span>Full Year</span>
              </button>

              <button
                type="button"
                onClick={() => setReportMode("range")}
                className={clsx(
                  "py-2 px-2.5 rounded-xl font-extrabold text-xs flex items-center justify-center gap-1.5 transition-all cursor-pointer",
                  reportMode === "range"
                    ? "bg-white text-indigo-700 shadow-sm border border-slate-200"
                    : "text-slate-600 hover:text-slate-900"
                )}
              >
                <FileText className="w-3.5 h-3.5" />
                <span>Date Range</span>
              </button>
            </div>
          </div>

          {/* Mode 1: Full Month Controls */}
          {reportMode === "month" && (
            <div className="p-4 bg-indigo-50/50 rounded-2xl border border-indigo-100 space-y-3 animate-in fade-in-50">
              <div className="flex items-center justify-between">
                <label className="text-xs font-black text-indigo-950 uppercase tracking-wide">
                  Select Calendar Month
                </label>
                <span className="text-[11px] font-bold text-indigo-600 bg-indigo-100/80 px-2 py-0.5 rounded-md">
                  {daysSpan} Calendar Days
                </span>
              </div>

              <div className="flex items-center gap-2">
                <input
                  type="month"
                  value={selectedMonth}
                  onChange={(e) => setSelectedMonth(e.target.value)}
                  className="flex-1 text-xs font-bold px-3.5 py-2.5 bg-white border border-indigo-200 rounded-xl outline-none focus:border-indigo-500 shadow-2xs"
                />
              </div>

              <div className="flex items-center gap-1.5 flex-wrap pt-1">
                <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider mr-1">Quick Picks:</span>
                <button
                  type="button"
                  onClick={setCurrentMonthPreset}
                  className="px-2.5 py-1 rounded-lg bg-white border border-indigo-200 hover:bg-indigo-100 text-indigo-700 font-bold text-[11px] transition-all cursor-pointer"
                >
                  This Month
                </button>
                <button
                  type="button"
                  onClick={setLastMonthPreset}
                  className="px-2.5 py-1 rounded-lg bg-white border border-indigo-200 hover:bg-indigo-100 text-indigo-700 font-bold text-[11px] transition-all cursor-pointer"
                >
                  Last Month
                </button>
              </div>

              <p className="text-[11px] text-indigo-900/80 leading-relaxed pt-1">
                📅 <strong>Full Month Report:</strong> Automatically compiles all daily check-in/out records for <strong>{monthLabel}</strong> alongside an Executive Staff Hours &amp; Attendance Breakdown.
              </p>
            </div>
          )}

          {/* Mode: Full Year (Annual Register) Controls */}
          {reportMode === "year" && (
            <div className="p-4 bg-emerald-50/50 rounded-2xl border border-emerald-100 space-y-3 animate-in fade-in-50">
              <div className="flex items-center justify-between">
                <label className="text-xs font-black text-emerald-950 uppercase tracking-wide">
                  Select Calendar Year
                </label>
                <span className="text-[11px] font-bold text-emerald-700 bg-emerald-100 px-2 py-0.5 rounded-md">
                  Full 365 Days
                </span>
              </div>

              <div className="flex items-center gap-2">
                <input
                  type="number"
                  min="2020"
                  max="2035"
                  value={selectedYear}
                  onChange={(e) => setSelectedYear(e.target.value)}
                  className="flex-1 text-xs font-bold px-3.5 py-2.5 bg-white border border-emerald-200 rounded-xl outline-none focus:border-emerald-500 shadow-2xs"
                />
              </div>

              <div className="flex items-center gap-1.5 flex-wrap pt-1">
                <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider mr-1">Quick Picks:</span>
                <button
                  type="button"
                  onClick={() => setSelectedYear(String(new Date().getFullYear()))}
                  className="px-2.5 py-1 rounded-lg bg-white border border-emerald-200 hover:bg-emerald-100 text-emerald-700 font-bold text-[11px] transition-all cursor-pointer"
                >
                  This Year ({new Date().getFullYear()})
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedYear(String(new Date().getFullYear() - 1))}
                  className="px-2.5 py-1 rounded-lg bg-white border border-emerald-200 hover:bg-emerald-100 text-emerald-700 font-bold text-[11px] transition-all cursor-pointer"
                >
                  Last Year ({new Date().getFullYear() - 1})
                </button>
              </div>

              <p className="text-[11px] text-emerald-900/80 leading-relaxed pt-1">
                📈 <strong>Full Year Report:</strong> Automatically compiles all verified check-in/out records for calendar year <strong>{selectedYear}</strong> alongside the Official Executive Annual Attendance Register.
              </p>
            </div>
          )}

          {/* Mode 2: Custom Date Range Controls */}
          {reportMode === "range" && (
            <div className="p-4 bg-purple-50/50 rounded-2xl border border-purple-100 space-y-3 animate-in fade-in-50">
              <div className="flex items-center justify-between">
                <label className="text-xs font-black text-purple-950 uppercase tracking-wide">
                  Custom Date Range (From ➔ To)
                </label>
                <span className="text-[11px] font-bold text-purple-700 bg-purple-100 px-2 py-0.5 rounded-md">
                  Spans {daysSpan} Days
                </span>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">From Date</label>
                  <input
                    type="date"
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    className="w-full text-xs font-bold px-3 py-2 bg-white border border-purple-200 rounded-xl outline-none focus:border-purple-500 shadow-2xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">To Date</label>
                  <input
                    type="date"
                    value={endDate}
                    onChange={(e) => setEndDate(e.target.value)}
                    className="w-full text-xs font-bold px-3 py-2 bg-white border border-purple-200 rounded-xl outline-none focus:border-purple-500 shadow-2xs"
                  />
                </div>
              </div>

              <div className="flex items-center gap-1.5 flex-wrap pt-1">
                <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider mr-1">Presets:</span>
                <button
                  type="button"
                  onClick={setPayCyclePreset}
                  className="px-2.5 py-1 rounded-lg bg-white border border-purple-200 hover:bg-purple-100 text-purple-700 font-extrabold text-[11px] transition-all cursor-pointer shadow-2xs"
                  title="25th of previous month to 24th of current month"
                >
                  💼 Pay Cycle (25th – 24th)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const d = new Date();
                    d.setDate(d.getDate() - 30);
                    setStartDate(getColomboDate(d));
                    setEndDate(getColomboDate());
                  }}
                  className="px-2.5 py-1 rounded-lg bg-white border border-purple-200 hover:bg-purple-100 text-purple-700 font-bold text-[11px] transition-all cursor-pointer"
                >
                  Last 30 Days
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const d = new Date();
                    d.setDate(d.getDate() - 14);
                    setStartDate(getColomboDate(d));
                    setEndDate(getColomboDate());
                  }}
                  className="px-2.5 py-1 rounded-lg bg-white border border-purple-200 hover:bg-purple-100 text-purple-700 font-bold text-[11px] transition-all cursor-pointer"
                >
                  Last 14 Days
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const d = new Date();
                    d.setDate(d.getDate() - 7);
                    setStartDate(getColomboDate(d));
                    setEndDate(getColomboDate());
                  }}
                  className="px-2.5 py-1 rounded-lg bg-white border border-purple-200 hover:bg-purple-100 text-purple-700 font-bold text-[11px] transition-all cursor-pointer"
                >
                  Last 7 Days
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const d = new Date();
                    setStartDate(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-01`);
                    setEndDate(getColomboDate());
                  }}
                  className="px-2.5 py-1 rounded-lg bg-white border border-purple-200 hover:bg-purple-100 text-purple-700 font-bold text-[11px] transition-all cursor-pointer"
                >
                  Month-to-Date
                </button>
              </div>
            </div>
          )}

          {/* Mode 3: Single Day Controls */}
          {reportMode === "single" && (
            <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200 space-y-3 animate-in fade-in-50">
              <label className="block text-xs font-black text-slate-800 uppercase tracking-wide">
                Select Daily Register Date
              </label>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setSelectedDate(todayStr)}
                  className={clsx(
                    "px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer",
                    selectedDate === todayStr ? "bg-indigo-600 text-white shadow-xs" : "bg-white text-slate-700 border border-slate-200 hover:bg-slate-100"
                  )}
                >
                  Today ({todayStr})
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedDate(yesterdayStr)}
                  className={clsx(
                    "px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer",
                    selectedDate === yesterdayStr ? "bg-indigo-600 text-white shadow-xs" : "bg-white text-slate-700 border border-slate-200 hover:bg-slate-100"
                  )}
                >
                  Yesterday
                </button>
              </div>
              <input
                type="date"
                value={selectedDate}
                onChange={(e) => setSelectedDate(e.target.value)}
                className="w-full text-xs font-bold px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl outline-none focus:border-indigo-500"
              />
            </div>
          )}

          {/* Scope selection if manager/admin */}
          {!isEmployeeOnly && (
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">Report Scope</label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setScope("all")}
                  className={clsx(
                    "p-3 rounded-2xl border text-left transition-all cursor-pointer",
                    scope === "all" ? "border-indigo-600 bg-indigo-50/60 ring-2 ring-indigo-500/20" : "border-slate-200 bg-slate-50/50 hover:bg-slate-100/50"
                  )}
                >
                  <p className="font-extrabold text-slate-900">👥 All Staff Register</p>
                  <p className="text-[10px] text-slate-500 mt-0.5">Complete multi-branch company attendance sheet</p>
                </button>
                <button
                  type="button"
                  onClick={() => setScope("personal")}
                  className={clsx(
                    "p-3 rounded-2xl border text-left transition-all cursor-pointer",
                    scope === "personal" ? "border-indigo-600 bg-indigo-50/60 ring-2 ring-indigo-500/20" : "border-slate-200 bg-slate-50/50 hover:bg-slate-100/50"
                  )}
                >
                  <p className="font-extrabold text-slate-900">👤 Individual Employee Slip</p>
                  <p className="text-[10px] text-slate-500 mt-0.5">Single staff attendance report</p>
                </button>
              </div>

              {scope === "personal" && employees.length > 0 && (
                <div className="mt-2.5 p-3 bg-slate-50 border border-slate-200 rounded-xl animate-in fade-in-50">
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">Select Employee</label>
                  <select
                    value={selectedEmpId}
                    onChange={(e) => setSelectedEmpId(e.target.value)}
                    className="w-full text-xs font-bold px-3 py-2 bg-white border border-slate-300 rounded-xl outline-none focus:border-indigo-500 cursor-pointer"
                  >
                    {employees.map((emp) => (
                      <option key={emp.id} value={emp.id}>
                        {emp.name} ({emp.employee_code || "No Code"}) · {emp.department || "General"}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>
          )}

          {/* Filters: Branch & Punch Type */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Branch</label>
              <select
                value={branch}
                onChange={(e) => setBranch(e.target.value)}
                className="w-full text-xs font-bold px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl outline-none focus:border-indigo-500 cursor-pointer"
              >
                <option value="all">All Branches</option>
                <option value="Headquarters">Headquarters</option>
                <option value="Branch 1">Branch 1</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Punch Method</label>
              <select
                value={type}
                onChange={(e) => setType(e.target.value)}
                className="w-full text-xs font-bold px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl outline-none focus:border-indigo-500 cursor-pointer"
              >
                <option value="all">All Methods</option>
                <option value="realtime">Biometric &amp; GPS Only</option>
                <option value="manual">Manual HR Overrides</option>
                <option value="wfh">Work From Home (WFH)</option>
              </select>
            </div>
          </div>

          {/* Quick Direct Link Display */}
          <div className="p-3 bg-slate-50 rounded-2xl border border-slate-200/80">
            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">Report Direct URL</p>
            <p className="font-mono text-[10px] text-slate-600 break-all select-all bg-white p-2 rounded-lg border border-slate-200">
              {buildUrl({ autoPrint: true })}
            </p>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="p-4 bg-slate-50 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2.5 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2.5 rounded-xl text-slate-600 hover:text-slate-900 font-bold text-xs hover:bg-slate-200/70 transition-colors cursor-pointer"
          >
            Cancel
          </button>

          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={handleExportCsv}
              className="px-3.5 py-2.5 rounded-xl bg-teal-600 hover:bg-teal-500 text-white font-bold text-xs flex items-center gap-1.5 transition-all shadow-xs cursor-pointer"
              title="Export report directly as Microsoft Excel / CSV spreadsheet"
            >
              <FileSpreadsheet className="w-4 h-4 text-white" />
              <span>Export CSV</span>
            </button>

            <button
              type="button"
              onClick={handleDownloadPdf}
              className="px-3.5 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-900 text-white font-bold text-xs flex items-center gap-1.5 transition-all shadow-xs cursor-pointer"
              title="Open full report page to download or save as PDF"
            >
              <Download className="w-4 h-4 text-emerald-400" />
              <span>View / PDF</span>
            </button>

            <button
              type="button"
              onClick={handlePrint}
              className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-white font-black text-xs flex items-center gap-1.5 transition-all shadow-md shadow-indigo-950/20 cursor-pointer hover:scale-105 active:scale-95"
              title="Instantly open print dialog for this attendance sheet"
            >
              <Printer className="w-4 h-4 text-cyan-300" />
              <span>Print Sheet</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}


