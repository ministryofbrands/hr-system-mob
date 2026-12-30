"use client";

import { useEffect, useState, useMemo } from "react";
import {
  Clock,
  Calendar,
  UserCheck,
  X,
  Check,
  Loader2,
  AlertCircle,
  MapPin,
  Zap,
  RotateCcw,
  Sparkles,
  Info,
  CalendarDays,
} from "lucide-react";
import { csrfHeaders } from "@/lib/csrf-client";

type EmployeeOption = {
  id: string;
  name: string;
  department: string;
  email: string;
  employee_code?: string;
  branch_name?: string;
};

type Props = {
  isOpen: boolean;
  onClose: () => void;
  onSuccess?: () => void;
  initialUserId?: string;
  initialDate?: string;
};

function getRelativeDateStr(daysAgo: number): string {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  return d.toISOString().slice(0, 10);
}

export default function ManualAttendanceModal({
  isOpen,
  onClose,
  onSuccess,
  initialUserId,
  initialDate,
}: Props) {
  const [employees, setEmployees] = useState<EmployeeOption[]>([]);
  const [loadingEmps, setLoadingEmps] = useState(false);
  const [selectedUserId, setSelectedUserId] = useState(initialUserId || "");
  const [date, setDate] = useState(() => initialDate || new Date().toISOString().slice(0, 10));
  const [status, setStatus] = useState("Present");
  const [checkInTime, setCheckInTime] = useState("08:30");
  const [checkOutTime, setCheckOutTime] = useState("17:00");
  const [note, setNote] = useState("");

  // Existing record check state
  const [existingRecord, setExistingRecord] = useState<any | null>(null);
  const [checkingRecord, setCheckingRecord] = useState(false);

  // Overtime (OT) Feature States
  const [isOvertime, setIsOvertime] = useState(false);
  const [otHours, setOtHours] = useState("2.0");
  const [otRate, setOtRate] = useState("1.5");
  const [otReason, setOtReason] = useState("HR Director Approved Over-working");

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Quick Date options
  const quickDates = useMemo(
    () => [
      { label: "Today", dateStr: getRelativeDateStr(0) },
      { label: "Yesterday", dateStr: getRelativeDateStr(1) },
      { label: "2 Days Ago", dateStr: getRelativeDateStr(2) },
      { label: "3 Days Ago", dateStr: getRelativeDateStr(3) },
    ],
    []
  );

  // Initial load
  useEffect(() => {
    if (!isOpen) return;
    if (initialUserId) setSelectedUserId(initialUserId);
    if (initialDate) setDate(initialDate);

    setLoadingEmps(true);
    fetch("/api/employees", { credentials: "include" })
      .then((r) => (r.ok ? r.json() : { employees: [] }))
      .then((d) => {
        setEmployees(d.employees || []);
        if (d.employees && d.employees.length > 0 && !selectedUserId && !initialUserId) {
          setSelectedUserId(d.employees[0].id);
        }
      })
      .catch(() => {})
      .finally(() => setLoadingEmps(false));
  }, [isOpen, initialUserId, initialDate]);

  // Lookup existing attendance record whenever selectedUserId or date changes
  useEffect(() => {
    if (!isOpen || !selectedUserId || !date) {
      setExistingRecord(null);
      return;
    }

    setCheckingRecord(true);
    fetch(`/api/attendance/manual-mark?userId=${encodeURIComponent(selectedUserId)}&date=${encodeURIComponent(date)}`, {
      credentials: "include",
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data?.record) {
          const rec = data.record;
          setExistingRecord(rec);
          setStatus(rec.status || "Present");
          if (rec.check_in) setCheckInTime(rec.check_in);
          if (rec.check_out) setCheckOutTime(rec.check_out);
          if (rec.notes) setNote(rec.notes);
          if (rec.ot_hours && Number(rec.ot_hours) > 0) {
            setIsOvertime(true);
            setOtHours(String(rec.ot_hours));
            if (rec.ot_rate) setOtRate(String(rec.ot_rate));
          } else {
            setIsOvertime(false);
          }
        } else {
          setExistingRecord(null);
        }
      })
      .catch(() => {
        setExistingRecord(null);
      })
      .finally(() => setCheckingRecord(false));
  }, [isOpen, selectedUserId, date]);

  if (!isOpen) return null;

  // Preset Shift configurations
  const applyPreset = (presetType: "full_day" | "overtime" | "late" | "half_day" | "absent" | "wfh") => {
    switch (presetType) {
      case "full_day":
        setStatus("Present");
        setCheckInTime("08:30");
        setCheckOutTime("17:00");
        setIsOvertime(false);
        break;
      case "overtime":
        setStatus("Present (Overtime)");
        setCheckInTime("08:30");
        setCheckOutTime("19:00");
        setIsOvertime(true);
        setOtHours("2.0");
        setOtRate("1.5");
        break;
      case "late":
        setStatus("Late");
        setCheckInTime("09:25");
        setCheckOutTime("17:00");
        setIsOvertime(false);
        break;
      case "half_day":
        setStatus("Half Day");
        setCheckInTime("08:30");
        setCheckOutTime("12:30");
        setIsOvertime(false);
        break;
      case "absent":
        setStatus("Absent");
        setCheckInTime("");
        setCheckOutTime("");
        setIsOvertime(false);
        break;
      case "wfh":
        setStatus("Present (WFH)");
        setCheckInTime("08:30");
        setCheckOutTime("17:00");
        setIsOvertime(false);
        break;
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedUserId || !date || !status) return;
    setSubmitting(true);
    setError(null);

    try {
      const res = await fetch("/api/attendance/manual-mark", {
        method: "POST",
        headers: csrfHeaders(),
        credentials: "include",
        body: JSON.stringify({
          userId: selectedUserId,
          date,
          status,
          checkInTime: status === "Absent" ? null : checkInTime,
          checkOutTime: status === "Absent" ? null : checkOutTime,
          note: note.trim() || undefined,
          wfhMode: status.includes("WFH"),
          // Overtime Parameters
          isOvertime: isOvertime || status.includes("Overtime"),
          otHours: isOvertime || status.includes("Overtime") ? Number(otHours) || 0 : 0,
          otRate: otRate || "1.5",
          otReason: otReason || "Approved Over-working",
        }),
      });

      const data = await res.json();
      if (res.ok) {
        onSuccess?.();
        onClose();
      } else {
        setError(data.error || "Could not record manual attendance.");
      }
    } catch {
      setError("Network error recording manual attendance.");
    } finally {
      setSubmitting(false);
    }
  };

  const isPastDate = date < new Date().toISOString().slice(0, 10);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/60 animate-in fade-in overflow-hidden">
      <div className="bg-white rounded-2xl max-w-[425px] w-full shadow-2xl border border-slate-200 flex flex-col max-h-[85vh] overflow-hidden animate-in zoom-in-95">
        {/* Header - Stays pinned at top */}
        <div className="flex items-center justify-between px-4 pt-3.5 pb-2.5 border-b border-slate-100 shrink-0 bg-white">
          <div className="flex items-center gap-2">
            <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-emerald-500 to-teal-600 flex items-center justify-center text-white shadow-sm shrink-0">
              <UserCheck className="w-3.5 h-3.5" />
            </div>
            <div>
              <h3 className="font-extrabold text-slate-900 text-sm leading-tight">Manual Attendance</h3>
              <p className="text-[10px] text-slate-500 leading-tight">Record or backfill attendance entries</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="text-slate-400 hover:text-slate-600 p-1 rounded-lg hover:bg-slate-100 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Form with scrollable body and fixed footer */}
        <form onSubmit={handleSubmit} className="flex flex-col flex-1 min-h-0 overflow-hidden">
          {/* Scrollable Form Body */}
          <div className="flex-1 overflow-y-auto px-4 py-3 space-y-2.5 text-xs">
            {/* Existing Record Found Status Indicator */}
            {checkingRecord ? (
              <div className="bg-slate-50 border border-slate-200 p-2 rounded-xl text-[10.5px] text-slate-500 flex items-center gap-2">
                <Loader2 className="w-3 h-3 animate-spin text-emerald-600" />
                <span>Checking records for {date}...</span>
              </div>
            ) : existingRecord ? (
              <div className="bg-purple-50 border border-purple-200 p-2.5 rounded-xl text-[11px] text-purple-900 flex items-start gap-2">
                <Info className="w-3.5 h-3.5 text-purple-600 shrink-0 mt-0.5" />
                <div className="space-y-0.5">
                  <p className="font-bold">Existing Attendance Found ({date})</p>
                  <p className="text-[10.5px] text-purple-700 leading-snug">
                    Marked as <span className="font-bold">{existingRecord.status}</span> ({existingRecord.hours || 0} hrs
                    {existingRecord.check_in ? `, In: ${existingRecord.check_in}` : ""}
                    {existingRecord.check_out ? `, Out: ${existingRecord.check_out}` : ""}).
                    Saving will update this record.
                  </p>
                </div>
              </div>
            ) : (
              <div className="bg-emerald-50/80 border border-emerald-200 p-2 rounded-xl text-[10.5px] text-emerald-900 flex items-center gap-2">
                <Sparkles className="w-3 h-3 text-emerald-600 shrink-0" />
                <span>
                  {isPastDate ? (
                    <>Back-filling <strong>previous date</strong> ({date}). A new record will be created.</>
                  ) : (
                    <>New attendance entry for {date}.</>
                  )}
                </span>
              </div>
            )}

            {error && (
              <div className="bg-rose-50 border border-rose-200 text-rose-700 text-[11px] p-2 rounded-xl flex items-center gap-2">
                <AlertCircle className="w-3.5 h-3.5 text-rose-500 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            {/* Employee Selection */}
            <div>
              <label className="block font-bold text-slate-700 text-[11px] mb-1">
                Select Employee <span className="text-rose-500">*</span>
              </label>
              {loadingEmps ? (
                <div className="p-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-400 flex items-center gap-2 text-[11px]">
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-blue-600" /> Loading employees...
                </div>
              ) : employees.length === 0 ? (
                <div className="p-2 bg-amber-50 border border-amber-200 rounded-xl text-amber-800 text-[11px]">
                  No active company employees found.
                </div>
              ) : (
                <select
                  required
                  value={selectedUserId}
                  onChange={(e) => setSelectedUserId(e.target.value)}
                  className="w-full text-xs py-2 px-2.5 bg-slate-50 border border-slate-200 rounded-xl outline-none focus:border-emerald-500 font-semibold text-slate-800"
                >
                  {employees.map((emp) => (
                    <option key={emp.id} value={emp.id}>
                      {emp.name} ({emp.department || "Staff"}) — {emp.email}
                    </option>
                  ))}
                </select>
              )}
            </div>

            {/* Quick Date Chips */}
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="font-bold text-slate-700 text-[11px] flex items-center gap-1">
                  <CalendarDays className="w-3 h-3 text-emerald-600" />
                  Attendance Date <span className="text-rose-500">*</span>
                </label>
                {isPastDate && (
                  <span className="text-[9.5px] font-bold text-amber-700 bg-amber-100 px-1.5 py-0.2 rounded-full border border-amber-200">
                    Previous Date
                  </span>
                )}
              </div>

              {/* Quick date chips - fully wrapped, zero horizontal scrollbar */}
              <div className="flex flex-wrap items-center gap-1 mb-1.5">
                {quickDates.map((qd) => (
                  <button
                    key={qd.label}
                    type="button"
                    onClick={() => setDate(qd.dateStr)}
                    className={`px-2 py-0.5 rounded-lg text-[9.5px] font-bold border transition-all cursor-pointer ${
                      date === qd.dateStr
                        ? "bg-emerald-600 text-white border-emerald-600 shadow-xs"
                        : "bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100"
                    }`}
                  >
                    {qd.label} ({qd.dateStr.slice(5)})
                  </button>
                ))}
              </div>

              <input
                type="date"
                required
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full text-xs py-1.5 px-2.5 bg-slate-50 border border-slate-200 rounded-xl outline-none focus:border-emerald-500 font-bold text-slate-800"
              />
            </div>

            {/* 1-Click Shift Presets */}
            <div>
              <label className="block font-bold text-slate-700 text-[11px] mb-1">Quick Presets (1-Click Fill):</label>
              <div className="flex flex-wrap gap-1">
                <button
                  type="button"
                  onClick={() => applyPreset("full_day")}
                  className="px-2 py-0.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 font-bold rounded-lg border border-emerald-200 transition-all text-[10px] cursor-pointer"
                >
                  🟢 Full Day (8:30-17:00)
                </button>
                <button
                  type="button"
                  onClick={() => applyPreset("overtime")}
                  className="px-2 py-0.5 bg-amber-50 hover:bg-amber-100 text-amber-800 font-bold rounded-lg border border-amber-300 transition-all text-[10px] cursor-pointer"
                >
                  ⚡ OT + 2h
                </button>
                <button
                  type="button"
                  onClick={() => applyPreset("late")}
                  className="px-2 py-0.5 bg-amber-50 hover:bg-amber-100 text-amber-700 font-bold rounded-lg border border-amber-200 transition-all text-[10px] cursor-pointer"
                >
                  🟡 Late (09:25)
                </button>
                <button
                  type="button"
                  onClick={() => applyPreset("half_day")}
                  className="px-2 py-0.5 bg-purple-50 hover:bg-purple-100 text-purple-700 font-bold rounded-lg border border-purple-200 transition-all text-[10px] cursor-pointer"
                >
                  🟣 Half Day
                </button>
                <button
                  type="button"
                  onClick={() => applyPreset("wfh")}
                  className="px-2 py-0.5 bg-cyan-50 hover:bg-cyan-100 text-cyan-800 font-bold rounded-lg border border-cyan-200 transition-all text-[10px] cursor-pointer"
                >
                  🏠 WFH
                </button>
                <button
                  type="button"
                  onClick={() => applyPreset("absent")}
                  className="px-2 py-0.5 bg-rose-50 hover:bg-rose-100 text-rose-700 font-bold rounded-lg border border-rose-200 transition-all text-[10px] cursor-pointer"
                >
                  🔴 Absent
                </button>
              </div>
            </div>

            {/* Attendance Status Selector */}
            <div>
              <label className="block font-bold text-slate-700 text-[11px] mb-1">Attendance Status</label>
              <select
                value={status}
                onChange={(e) => {
                  const val = e.target.value;
                  setStatus(val);
                  if (val.includes("Overtime")) setIsOvertime(true);
                }}
                className="w-full text-xs py-1.5 px-2.5 bg-slate-50 border border-slate-200 rounded-xl outline-none focus:border-emerald-500 font-semibold text-slate-800"
              >
                <option value="Present">Present (On Time)</option>
                <option value="Present (Overtime)">⚡ Present + Overtime (OT)</option>
                <option value="Late">Late Morning</option>
                <option value="Half Day">Half Day</option>
                <option value="Present (WFH)">Present (WFH)</option>
                <option value="Half Day (WFH)">Half Day (WFH)</option>
                <option value="On Leave">On Leave</option>
                <option value="Absent">Absent</option>
              </select>
            </div>

            {/* Check-In and Check-Out Times */}
            {status !== "Absent" && status !== "On Leave" && (
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block font-bold text-slate-700 text-[11px] mb-0.5">Check-in</label>
                  <input
                    type="time"
                    value={checkInTime}
                    onChange={(e) => setCheckInTime(e.target.value)}
                    className="w-full text-xs py-1.5 px-2 bg-slate-50 border border-slate-200 rounded-xl outline-none focus:border-emerald-500 font-medium text-slate-800"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 text-[11px] mb-0.5">Check-out</label>
                  <input
                    type="time"
                    value={checkOutTime}
                    onChange={(e) => setCheckOutTime(e.target.value)}
                    className="w-full text-xs py-1.5 px-2 bg-slate-50 border border-slate-200 rounded-xl outline-none focus:border-emerald-500 font-medium text-slate-800"
                  />
                </div>
              </div>
            )}

            {/* OVERTIME (OT) MARKING SECTION */}
            {status !== "Absent" && status !== "On Leave" && (
              <div className="p-2.5 bg-amber-50/80 border border-amber-200 rounded-xl space-y-2">
                <div className="flex items-center justify-between">
                  <label className="flex items-center gap-1.5 cursor-pointer text-[11px] font-extrabold text-amber-950">
                    <input
                      type="checkbox"
                      checked={isOvertime || status.includes("Overtime")}
                      onChange={(e) => setIsOvertime(e.target.checked)}
                      className="w-3.5 h-3.5 rounded text-amber-600 focus:ring-amber-500"
                    />
                    <Zap className="w-3.5 h-3.5 text-amber-600 fill-amber-500" />
                    Overtime (OT) / Over-Working
                  </label>
                  <span className="text-[9px] font-bold bg-amber-200/60 text-amber-900 px-1.5 py-0.2 rounded-full border border-amber-300">
                    HR Override
                  </span>
                </div>

                {(isOvertime || status.includes("Overtime")) && (
                  <div className="space-y-2 pt-1.5 border-t border-amber-200/60 animate-in fade-in">
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="block font-bold text-amber-900 text-[10px] mb-0.5">OT Hours</label>
                        <input
                          type="number"
                          step="0.5"
                          min="0.5"
                          max="12"
                          value={otHours}
                          onChange={(e) => setOtHours(e.target.value)}
                          className="w-full text-xs py-1 px-2 bg-white border border-amber-300 rounded-lg outline-none focus:border-amber-500 font-bold text-slate-900"
                          placeholder="e.g. 2.0"
                        />
                      </div>

                      <div>
                        <label className="block font-bold text-amber-900 text-[10px] mb-0.5">OT Rate</label>
                        <select
                          value={otRate}
                          onChange={(e) => setOtRate(e.target.value)}
                          className="w-full text-xs py-1 px-1.5 bg-white border border-amber-300 rounded-lg outline-none focus:border-amber-500 font-bold text-slate-900"
                        >
                          <option value="1.5">1.5x (Normal)</option>
                          <option value="2.0">2.0x (Holiday)</option>
                          <option value="2.5">2.5x (Special)</option>
                        </select>
                      </div>
                    </div>

                    <div>
                      <input
                        type="text"
                        value={otReason}
                        onChange={(e) => setOtReason(e.target.value)}
                        placeholder="Overtime authorization reason..."
                        className="w-full text-[11px] py-1 px-2 bg-white border border-amber-300 rounded-lg outline-none focus:border-amber-500 font-medium text-slate-900"
                      />
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Reason / HR Audit Note */}
            <div>
              <label className="block font-bold text-slate-700 text-[11px] mb-0.5">Reason / HR Audit Note</label>
              <textarea
                rows={1}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Reason or audit note..."
                className="w-full text-xs py-1.5 px-2.5 bg-slate-50 border border-slate-200 rounded-xl outline-none focus:border-emerald-500 font-medium text-slate-800"
              />
            </div>

            {/* Location Mapping Indicator Callout */}
            <div className="p-2 bg-emerald-50/80 border border-emerald-200 rounded-xl flex items-center gap-2 text-[10.5px] text-emerald-950">
              <MapPin className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
              <p className="leading-snug">
                {status.includes("WFH") ? (
                  <>Tagged as <span className="font-bold text-blue-700">🔵 WFH Approved</span>.</>
                ) : status === "Absent" ? (
                  <>Tagged as <span className="font-bold text-rose-700">🔴 Absent</span>.</>
                ) : (
                  <>Tagged as <span className="font-bold text-emerald-700">🟢 [Manual HR Entry] Office HQ</span> in Audit Logs.</>
                )}
              </p>
            </div>
          </div>

          {/* Sticky/Fixed Footer at bottom of card */}
          <div className="px-4 py-2.5 flex items-center justify-end gap-2 border-t border-slate-100 shrink-0 bg-white">
            <button
              type="button"
              onClick={onClose}
              className="px-3 py-1.5 rounded-lg text-slate-600 text-xs font-bold hover:bg-slate-100 transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting || !selectedUserId}
              className="btn-press flex items-center gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold px-3.5 py-1.5 rounded-lg text-xs shadow-md shadow-emerald-600/20 transition-all disabled:opacity-50 cursor-pointer"
            >
              {submitting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
              <span>{existingRecord ? "Update Attendance" : "Save Attendance"}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
