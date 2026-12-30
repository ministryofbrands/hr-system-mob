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
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 overflow-hidden">
      <div className="bg-white rounded-xl max-w-lg w-full shadow-xl border border-slate-200 flex flex-col max-h-[88vh] overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-200 shrink-0 bg-white">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-[#1e3a5f]/10 text-[#1e3a5f] flex items-center justify-center shrink-0">
              <UserCheck className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-semibold text-slate-900 text-sm leading-tight">Manual Attendance</h3>
              <p className="text-[11px] text-slate-500 leading-tight">Record or update employee attendance</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="text-slate-400 hover:text-slate-700 p-1.5 rounded-lg hover:bg-slate-100 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="flex flex-col flex-1 min-h-0 overflow-hidden">
          <div className="flex-1 overflow-y-auto px-5 py-4 space-y-3.5 text-xs">
            {checkingRecord ? (
              <div className="bg-slate-50 border border-slate-200 p-2.5 rounded-lg text-[11px] text-slate-500 flex items-center gap-2">
                <Loader2 className="w-3.5 h-3.5 animate-spin text-slate-600" />
                <span>Checking existing record for {date}...</span>
              </div>
            ) : existingRecord ? (
              <div className="bg-blue-50/70 border border-blue-200 p-3 rounded-lg text-[11px] text-slate-800 flex items-start gap-2">
                <Info className="w-3.5 h-3.5 text-blue-600 shrink-0 mt-0.5" />
                <div className="space-y-0.5">
                  <p className="font-semibold text-slate-900">Existing Record Found ({date})</p>
                  <p className="text-slate-600">
                    Marked as <span className="font-semibold">{existingRecord.status}</span> ({existingRecord.hours || 0} hrs
                    {existingRecord.check_in ? `, In: ${existingRecord.check_in}` : ""}
                    {existingRecord.check_out ? `, Out: ${existingRecord.check_out}` : ""}). Saving will update this entry.
                  </p>
                </div>
              </div>
            ) : (
              <div className="bg-slate-50 border border-slate-200 p-2.5 rounded-lg text-[11px] text-slate-600 flex items-center gap-2">
                <Info className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                <span>
                  {isPastDate ? `Back-filling attendance for ${date}.` : `Creating attendance entry for ${date}.`}
                </span>
              </div>
            )}

            {error && (
              <div className="bg-rose-50 border border-rose-200 text-rose-700 text-xs p-2.5 rounded-lg flex items-center gap-2">
                <AlertCircle className="w-3.5 h-3.5 text-rose-600 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            {/* Employee Selection */}
            <div>
              <label className="block font-medium text-slate-700 text-xs mb-1">
                Employee <span className="text-rose-600">*</span>
              </label>
              {loadingEmps ? (
                <div className="p-2.5 bg-slate-50 border border-slate-200 rounded-lg text-slate-500 flex items-center gap-2 text-xs">
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-slate-600" /> Loading employees...
                </div>
              ) : employees.length === 0 ? (
                <div className="p-2.5 bg-amber-50 border border-amber-200 rounded-lg text-amber-800 text-xs">
                  No active employees found.
                </div>
              ) : (
                <select
                  required
                  value={selectedUserId}
                  onChange={(e) => setSelectedUserId(e.target.value)}
                  className="w-full text-xs py-2 px-3 bg-slate-50 border border-slate-200 rounded-lg outline-none focus:border-[#1e3a5f] font-medium text-slate-800"
                >
                  {employees.map((emp) => (
                    <option key={emp.id} value={emp.id}>
                      {emp.name} ({emp.department || "Staff"}) — {emp.email}
                    </option>
                  ))}
                </select>
              )}
            </div>

            {/* Date */}
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="font-medium text-slate-700 text-xs flex items-center gap-1.5">
                  <CalendarDays className="w-3.5 h-3.5 text-slate-500" />
                  Date <span className="text-rose-600">*</span>
                </label>
                {isPastDate && (
                  <span className="text-[10px] font-medium text-slate-600 bg-slate-100 px-2 py-0.5 rounded border border-slate-200">
                    Previous Date
                  </span>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-1.5 mb-2">
                {quickDates.map((qd) => (
                  <button
                    key={qd.label}
                    type="button"
                    onClick={() => setDate(qd.dateStr)}
                    className={`px-2.5 py-1 rounded-md text-[11px] font-medium border transition-colors cursor-pointer ${
                      date === qd.dateStr
                        ? "bg-[#1e3a5f] text-white border-[#1e3a5f]"
                        : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100"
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
                className="w-full text-xs py-2 px-3 bg-slate-50 border border-slate-200 rounded-lg outline-none focus:border-[#1e3a5f] font-medium text-slate-800"
              />
            </div>

            {/* Quick Presets */}
            <div>
              <label className="block font-medium text-slate-700 text-xs mb-1">Quick Presets</label>
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => applyPreset("full_day")}
                  className="px-2.5 py-1 bg-slate-50 hover:bg-slate-100 text-slate-700 font-medium rounded-md border border-slate-200 transition-colors text-[11px] cursor-pointer"
                >
                  Full Day (08:30–17:00)
                </button>
                <button
                  type="button"
                  onClick={() => applyPreset("overtime")}
                  className="px-2.5 py-1 bg-slate-50 hover:bg-slate-100 text-slate-700 font-medium rounded-md border border-slate-200 transition-colors text-[11px] cursor-pointer"
                >
                  OT +2h
                </button>
                <button
                  type="button"
                  onClick={() => applyPreset("late")}
                  className="px-2.5 py-1 bg-slate-50 hover:bg-slate-100 text-slate-700 font-medium rounded-md border border-slate-200 transition-colors text-[11px] cursor-pointer"
                >
                  Late (09:25)
                </button>
                <button
                  type="button"
                  onClick={() => applyPreset("half_day")}
                  className="px-2.5 py-1 bg-slate-50 hover:bg-slate-100 text-slate-700 font-medium rounded-md border border-slate-200 transition-colors text-[11px] cursor-pointer"
                >
                  Half Day
                </button>
                <button
                  type="button"
                  onClick={() => applyPreset("wfh")}
                  className="px-2.5 py-1 bg-slate-50 hover:bg-slate-100 text-slate-700 font-medium rounded-md border border-slate-200 transition-colors text-[11px] cursor-pointer"
                >
                  WFH
                </button>
                <button
                  type="button"
                  onClick={() => applyPreset("absent")}
                  className="px-2.5 py-1 bg-slate-50 hover:bg-slate-100 text-slate-700 font-medium rounded-md border border-slate-200 transition-colors text-[11px] cursor-pointer"
                >
                  Absent
                </button>
              </div>
            </div>

            {/* Attendance Status Selector */}
            <div>
              <label className="block font-medium text-slate-700 text-xs mb-1">Status</label>
              <select
                value={status}
                onChange={(e) => {
                  const val = e.target.value;
                  setStatus(val);
                  if (val.includes("Overtime")) setIsOvertime(true);
                }}
                className="w-full text-xs py-2 px-3 bg-slate-50 border border-slate-200 rounded-lg outline-none focus:border-[#1e3a5f] font-medium text-slate-800"
              >
                <option value="Present">Present (On Time)</option>
                <option value="Present (Overtime)">Present + Overtime (OT)</option>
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
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 text-xs mb-1">Check-in Time</label>
                  <input
                    type="time"
                    value={checkInTime}
                    onChange={(e) => setCheckInTime(e.target.value)}
                    className="w-full text-xs py-2 px-3 bg-slate-50 border border-slate-200 rounded-lg outline-none focus:border-[#1e3a5f] font-medium text-slate-800"
                  />
                </div>

                <div>
                  <label className="block font-medium text-slate-700 text-xs mb-1">Check-out Time</label>
                  <input
                    type="time"
                    value={checkOutTime}
                    onChange={(e) => setCheckOutTime(e.target.value)}
                    className="w-full text-xs py-2 px-3 bg-slate-50 border border-slate-200 rounded-lg outline-none focus:border-[#1e3a5f] font-medium text-slate-800"
                  />
                </div>
              </div>
            )}

            {/* Overtime Section */}
            {status !== "Absent" && status !== "On Leave" && (
              <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg space-y-2.5">
                <div className="flex items-center justify-between">
                  <label className="flex items-center gap-2 cursor-pointer text-xs font-medium text-slate-800">
                    <input
                      type="checkbox"
                      checked={isOvertime || status.includes("Overtime")}
                      onChange={(e) => setIsOvertime(e.target.checked)}
                      className="w-3.5 h-3.5 rounded text-[#1e3a5f]"
                    />
                    Include Overtime (OT)
                  </label>
                </div>

                {(isOvertime || status.includes("Overtime")) && (
                  <div className="space-y-2 pt-2 border-t border-slate-200">
                    <div className="grid grid-cols-2 gap-2.5">
                      <div>
                        <label className="block font-medium text-slate-600 text-[11px] mb-1">OT Hours</label>
                        <input
                          type="number"
                          step="0.5"
                          min="0.5"
                          max="12"
                          value={otHours}
                          onChange={(e) => setOtHours(e.target.value)}
                          className="w-full text-xs py-1.5 px-2.5 bg-white border border-slate-200 rounded-lg outline-none focus:border-[#1e3a5f] font-medium text-slate-900"
                          placeholder="2.0"
                        />
                      </div>

                      <div>
                        <label className="block font-medium text-slate-600 text-[11px] mb-1">OT Rate</label>
                        <select
                          value={otRate}
                          onChange={(e) => setOtRate(e.target.value)}
                          className="w-full text-xs py-1.5 px-2 bg-white border border-slate-200 rounded-lg outline-none focus:border-[#1e3a5f] font-medium text-slate-900"
                        >
                          <option value="1.5">1.5x (Normal)</option>
                          <option value="2.0">2.0x (Holiday)</option>
                          <option value="2.5">2.5x (Special)</option>
                        </select>
                      </div>
                    </div>

                    <input
                      type="text"
                      value={otReason}
                      onChange={(e) => setOtReason(e.target.value)}
                      placeholder="Overtime authorization reason..."
                      className="w-full text-xs py-1.5 px-2.5 bg-white border border-slate-200 rounded-lg outline-none focus:border-[#1e3a5f] text-slate-900"
                    />
                  </div>
                )}
              </div>
            )}

            {/* Note */}
            <div>
              <label className="block font-medium text-slate-700 text-xs mb-1">HR Note</label>
              <textarea
                rows={2}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Optional reason or audit note..."
                className="w-full text-xs py-2 px-3 bg-slate-50 border border-slate-200 rounded-lg outline-none focus:border-[#1e3a5f] text-slate-800 resize-none"
              />
            </div>
          </div>

          {/* Sticky Footer */}
          <div className="px-5 py-3 flex items-center justify-end gap-2 border-t border-slate-200 shrink-0 bg-slate-50">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-2 rounded-lg text-slate-600 text-xs font-medium hover:bg-slate-200/70 transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting || !selectedUserId}
              className="flex items-center gap-1.5 bg-[#1e3a5f] hover:bg-[#274c77] text-white font-semibold px-4 py-2 rounded-lg text-xs transition-colors disabled:opacity-50 cursor-pointer"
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
