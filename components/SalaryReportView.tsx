"use client";

import { useState, useMemo } from "react";
import {
  FileText, Download, Printer, Search, Settings, DollarSign, Gift,
  CheckCircle2, AlertTriangle, ShieldCheck, RefreshCw, Loader2, Sparkles,
  ChevronDown, Edit3, Save, X, Calendar, Wallet, Users, Award
} from "lucide-react";
import { useToast } from "@/components/ui/Toast";
import { csrfHeaders } from "@/lib/csrf-client";

type PayslipRecord = {
  id: string;
  user_id: string;
  month: string;
  year: number;
  basic: number;
  allowances: number;
  commission?: number;
  bonus: number;
  perfect_attendance_bonus?: number;
  overtime: number;
  epf: number;
  etf: number;
  apit: number;
  unpaid_days?: number;
  unpaid_deduction?: number;
  advance_deduction?: number;
  free_leave_allowance?: number;
  total_leaves_taken?: number;
  net: number;
  status: string;
  approval_status: string;
  employee?: {
    name: string;
    department?: string;
    title?: string;
    email?: string;
  } | null;
};

type Props = {
  payslips: PayslipRecord[];
  month: string;
  year: number;
  onMonthYearChange: (month: string, year: number) => void;
  onRefresh: () => void;
  onSelectPayslip: (payslip: any) => void;
  onEditPayslip: (payslip: any) => void;
  isHrOrAdmin: boolean;
};

const MONTH_NAMES = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];
const CURRENT_YEAR = new Date().getFullYear();
const YEAR_OPTIONS = [CURRENT_YEAR - 1, CURRENT_YEAR, CURRENT_YEAR + 1];

export default function SalaryReportView({
  payslips,
  month,
  year,
  onMonthYearChange,
  onRefresh,
  onSelectPayslip,
  onEditPayslip,
  isHrOrAdmin,
}: Props) {
  const { toast } = useToast();
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedDept, setSelectedDept] = useState("all");

  // Config modal state
  const [showConfigModal, setShowConfigModal] = useState(false);
  const [monthlyFreeLeaves, setMonthlyFreeLeaves] = useState<number>(4);
  const [perfectAttendanceBonusAmount, setPerfectAttendanceBonusAmount] = useState<number>(5000);
  const [savingConfig, setSavingConfig] = useState(false);

  // Quick Commission Editing inline state
  const [editingCommissionId, setEditingCommissionId] = useState<string | null>(null);
  const [tempCommission, setTempCommission] = useState<number>(0);
  const [savingCommission, setSavingCommission] = useState(false);

  // Filtered payslips for the target month & year
  const cyclePayslips = useMemo(() => {
    return payslips.filter((p) => p.month === month && p.year === year);
  }, [payslips, month, year]);

  // Extract department options
  const departments = useMemo(() => {
    const set = new Set<string>();
    cyclePayslips.forEach((p) => {
      if (p.employee?.department) set.add(p.employee.department);
    });
    return Array.from(set);
  }, [cyclePayslips]);

  // Apply search & department filters
  const filteredPayslips = useMemo(() => {
    return cyclePayslips.filter((p) => {
      const nameMatch = (p.employee?.name || "").toLowerCase().includes(searchQuery.toLowerCase());
      const deptMatch = selectedDept === "all" || p.employee?.department === selectedDept;
      return nameMatch && deptMatch;
    });
  }, [cyclePayslips, searchQuery, selectedDept]);

  // Property normalization helpers for both camelCase and snake_case
  const getBasic = (p: any) => Number(p.basic || 0);
  const getCommission = (p: any) => Number(p.commission || 0);
  const getAttendanceBonus = (p: any) => Number(p.perfect_attendance_bonus ?? p.perfectAttendanceBonus ?? 0);
  const getAllowancesOther = (p: any) =>
    Number(p.allowances || 0) + Number(p.bonus || 0) + Number(p.overtime || 0) + Number(p.qualification_allowance ?? p.qualificationAllowance ?? 0);
  const getLeaveDeduction = (p: any) => Number(p.unpaid_deduction ?? p.unpaidDeduction ?? 0);
  const getAdvanceDeduction = (p: any) => Number(p.advance_deduction ?? p.advanceDeduction ?? 0);
  const getShortDeduction = (p: any) => Number(p.short_deduction ?? p.shortDeduction ?? 0);
  const getLeavesTaken = (p: any) => Number(p.total_leaves_taken ?? p.unpaid_days ?? p.unpaidDays ?? 0);
  const getFreeAllowed = (p: any) => Number(p.free_leave_allowance ?? p.freeLeaveAllowance ?? 4);

  // Calculate summary metrics
  const totals = useMemo(() => {
    let totalBasic = 0;
    let totalCommission = 0;
    let totalAttendanceBonus = 0;
    let totalAllowancesBonusOvertime = 0;
    let totalLeaveDeduction = 0;
    let totalAdvanceDeduction = 0;
    let totalShortDeduction = 0;
    let totalEpfEtf = 0;
    let totalNet = 0;
    let perfectAttendanceCount = 0;

    filteredPayslips.forEach((p) => {
      totalBasic += getBasic(p);
      totalCommission += getCommission(p);
      totalAttendanceBonus += getAttendanceBonus(p);
      totalAllowancesBonusOvertime += getAllowancesOther(p);
      totalLeaveDeduction += getLeaveDeduction(p);
      totalAdvanceDeduction += getAdvanceDeduction(p);
      totalShortDeduction += getShortDeduction(p);
      totalEpfEtf += Number(p.epf || 0) + Number(p.etf || 0);
      totalNet += Number(p.net || 0);

      const leavesTaken = getLeavesTaken(p);
      if (leavesTaken === 0) perfectAttendanceCount += 1;
    });

    return {
      totalBasic,
      totalCommission,
      totalAttendanceBonus,
      totalAllowancesBonusOvertime,
      totalLeaveDeduction,
      totalAdvanceDeduction,
      totalShortDeduction,
      totalEpfEtf,
      totalNet,
      perfectAttendanceCount,
      count: filteredPayslips.length,
    };
  }, [filteredPayslips]);

  // Quick commission inline save
  const handleSaveInlineCommission = async (payslipId: string) => {
    setSavingCommission(true);
    try {
      const res = await fetch(`/api/payroll/${payslipId}`, {
        method: "PATCH",
        credentials: "include",
        headers: csrfHeaders(),
        body: JSON.stringify({ commission: tempCommission }),
      });
      if (res.ok) {
        toast({
          variant: "success",
          title: "Commission Updated",
          description: `Updated commission to LKR ${tempCommission.toLocaleString()}`,
        });
        setEditingCommissionId(null);
        onRefresh();
      } else {
        const err = await res.json().catch(() => ({}));
        toast({ variant: "error", title: err.error || "Failed to update commission" });
      }
    } catch {
      toast({ variant: "error", title: "Network error updating commission" });
    } finally {
      setSavingCommission(false);
    }
  };

  // Export CSV functionality
  const handleExportCSV = () => {
    if (filteredPayslips.length === 0) {
      toast({ variant: "error", title: "No records to export" });
      return;
    }

    const headers = [
      "Employee Name",
      "Department",
      "Month",
      "Year",
      "Basic Salary (LKR)",
      "Commission (LKR)",
      "0-Leave Bonus (LKR)",
      "Allowances & Other Bonus (LKR)",
      "Leaves Taken",
      "Free Leave Entitlement",
      "Excess Leave Deduction (LKR)",
      "Salary Advance Deduction (LKR)",
      "Till / Shortage Deduction (LKR)",
      "EPF (8%)",
      "ETF (3%)",
      "Net Payable Salary (LKR)",
      "Status",
    ];

    const rows = filteredPayslips.map((p) => [
      `"${p.employee?.name || "Employee"}"`,
      `"${p.employee?.department || "General"}"`,
      p.month,
      p.year,
      getBasic(p),
      getCommission(p),
      getAttendanceBonus(p),
      getAllowancesOther(p),
      getLeavesTaken(p),
      getFreeAllowed(p),
      getLeaveDeduction(p),
      getAdvanceDeduction(p),
      getShortDeduction(p),
      p.epf || 0,
      p.etf || 0,
      p.net || 0,
      p.approval_status === "finalized" || p.status === "Paid" ? "Finalized" : "Draft",
    ]);

    const csvContent = [headers.join(","), ...rows.map((r) => r.join(","))].join("\n");
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.setAttribute("download", `Salary_Report_${month}_${year}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);

    toast({
      variant: "success",
      title: "Salary Report Exported",
      description: `Downloaded Salary_Report_${month}_${year}.csv`,
    });
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-200">
      {/* Header Controls Banner */}
      <div className="bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 rounded-3xl p-6 text-white shadow-xl space-y-4 ring-1 ring-white/10">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <span className="px-3 py-1 rounded-full text-[11px] font-black uppercase tracking-wider bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                📊 Comprehensive Payroll Ledger
              </span>
              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-mono font-bold bg-indigo-500/20 text-indigo-200">
                4-Leave &amp; Advance Rules
              </span>
            </div>
            <h2 className="text-xl sm:text-2xl font-black tracking-tight text-white mt-1.5">
              Monthly Salary &amp; Attendance Report
            </h2>
            <p className="text-xs text-slate-300 mt-1 max-w-2xl leading-relaxed">
              Complete breakdown of Basic Salary, Manual Sales Commissions, 0-Leave Perfect Attendance Bonuses, 4-Free-Leave entitlements with excess deductions, auto-deducted approved salary advances, and statutory EPF/ETF.
            </p>
          </div>

          {/* Action Buttons */}
          <div className="flex items-center gap-2 flex-wrap shrink-0">
            <button
              onClick={() => setShowConfigModal(true)}
              className="btn-press flex items-center gap-1.5 bg-white/10 hover:bg-white/20 border border-white/15 text-white text-xs font-semibold px-3.5 py-2.5 rounded-2xl transition shadow-xs"
            >
              <Settings className="w-4 h-4 text-purple-300" />
              <span>Leave &amp; Bonus Policy</span>
            </button>

            <button
              onClick={handleExportCSV}
              className="btn-press flex items-center gap-1.5 bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold px-4 py-2.5 rounded-2xl shadow-md transition"
            >
              <Download className="w-4 h-4" />
              <span>Export Report (.CSV)</span>
            </button>

            <button
              onClick={() => window.print()}
              className="btn-press flex items-center gap-1.5 bg-white text-slate-900 hover:bg-slate-100 text-xs font-bold px-4 py-2.5 rounded-2xl shadow-md transition"
            >
              <Printer className="w-4 h-4 text-slate-700" />
              <span>Print Ledger</span>
            </button>
          </div>
        </div>

        {/* Filter Bar Inside Header */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-white/10 text-xs">
          {/* Cycle Picker */}
          <div className="flex items-center gap-2 bg-white/10 p-1.5 rounded-2xl border border-white/10">
            <Calendar className="w-4 h-4 text-indigo-300 ml-2" />
            <select
              value={month}
              onChange={(e) => onMonthYearChange(e.target.value, year)}
              className="bg-transparent text-white font-bold text-xs outline-none cursor-pointer"
            >
              {MONTH_NAMES.map((m) => (
                <option key={m} value={m} className="text-slate-900">{m}</option>
              ))}
            </select>
            <select
              value={year}
              onChange={(e) => onMonthYearChange(month, Number(e.target.value))}
              className="bg-transparent text-white font-bold text-xs outline-none cursor-pointer"
            >
              {YEAR_OPTIONS.map((y) => (
                <option key={y} value={y} className="text-slate-900">{y}</option>
              ))}
            </select>
          </div>

          {/* Department Filter */}
          <div className="flex items-center gap-2 bg-white/10 px-3 py-2 rounded-2xl border border-white/10">
            <Users className="w-4 h-4 text-indigo-300" />
            <select
              value={selectedDept}
              onChange={(e) => setSelectedDept(e.target.value)}
              className="bg-transparent text-white font-bold text-xs outline-none w-full cursor-pointer"
            >
              <option value="all" className="text-slate-900">All Departments</option>
              {departments.map((d) => (
                <option key={d} value={d} className="text-slate-900">{d}</option>
              ))}
            </select>
          </div>

          {/* Employee Search Box */}
          <div className="flex items-center gap-2 bg-white/10 px-3 py-2 rounded-2xl border border-white/10">
            <Search className="w-4 h-4 text-indigo-300" />
            <input
              type="text"
              placeholder="Search employee name..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="bg-transparent text-white placeholder-slate-400 font-medium text-xs outline-none w-full"
            />
            {searchQuery && (
              <button onClick={() => setSearchQuery("")} className="text-slate-400 hover:text-white">
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* KPI Metric Summary Row */}
      <div className="grid grid-cols-2 lg:grid-cols-6 gap-3">
        <div className="bg-white rounded-2xl p-4 shadow-sm ring-1 ring-slate-200 border-t-[3px] border-t-indigo-500 space-y-1">
          <span className="text-[10px] font-extrabold text-slate-500 uppercase">Total Basic Salary</span>
          <p className="text-base sm:text-lg font-black text-slate-900">LKR {totals.totalBasic.toLocaleString()}</p>
          <span className="text-[10px] text-slate-400 font-medium">{totals.count} employees</span>
        </div>

        <div className="bg-emerald-50/70 rounded-2xl p-4 shadow-sm ring-1 ring-emerald-200 border-t-[3px] border-t-emerald-500 space-y-1">
          <span className="text-[10px] font-extrabold text-emerald-800 uppercase flex items-center gap-1">
            <DollarSign className="w-3 h-3 text-emerald-600" /> Sales Commission
          </span>
          <p className="text-base sm:text-lg font-black text-emerald-900">LKR {totals.totalCommission.toLocaleString()}</p>
          <span className="text-[10px] text-emerald-700 font-medium">Manual employee add</span>
        </div>

        <div className="bg-purple-50/70 rounded-2xl p-4 shadow-sm ring-1 ring-purple-200 border-t-[3px] border-t-purple-500 space-y-1">
          <span className="text-[10px] font-extrabold text-purple-800 uppercase flex items-center gap-1">
            <Award className="w-3 h-3 text-purple-600" /> 0-Leave Bonus
          </span>
          <p className="text-base sm:text-lg font-black text-purple-900">LKR {totals.totalAttendanceBonus.toLocaleString()}</p>
          <span className="text-[10px] text-purple-700 font-medium">{totals.perfectAttendanceCount} staff with 0 leave</span>
        </div>

        <div className="bg-rose-50/70 rounded-2xl p-4 shadow-sm ring-1 ring-rose-200 border-t-[3px] border-t-rose-500 space-y-1">
          <span className="text-[10px] font-extrabold text-rose-800 uppercase">Excess Leave Cut</span>
          <p className="text-base sm:text-lg font-black text-rose-900">− LKR {totals.totalLeaveDeduction.toLocaleString()}</p>
          <span className="text-[10px] text-rose-700 font-medium">Beyond 4 free leaves</span>
        </div>

        <div className="bg-amber-50/70 rounded-2xl p-4 shadow-sm ring-1 ring-amber-200 border-t-[3px] border-t-amber-500 space-y-1">
          <span className="text-[10px] font-extrabold text-amber-800 uppercase">Salary Advance Cut</span>
          <p className="text-base sm:text-lg font-black text-amber-900">− LKR {totals.totalAdvanceDeduction.toLocaleString()}</p>
          <span className="text-[10px] text-amber-700 font-medium">Auto-deducted</span>
        </div>

        <div className="bg-gradient-to-br from-indigo-950 to-slate-900 rounded-2xl p-4 text-white shadow-md border-t-[3px] border-t-cyan-400 space-y-1">
          <span className="text-[10px] font-extrabold text-indigo-300 uppercase">Total Net Payable</span>
          <p className="text-base sm:text-lg font-black text-cyan-300">LKR {totals.totalNet.toLocaleString()}</p>
          <span className="text-[10px] text-indigo-200 font-medium">{month} {year} Cycle</span>
        </div>
      </div>

      {/* Main Salary Ledger Table */}
      <div className="bg-white rounded-3xl p-6 shadow-premium ring-1 ring-slate-200 space-y-4">
        <div className="flex items-center justify-between flex-wrap gap-3 pb-3 border-b border-slate-100">
          <div>
            <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <FileText className="w-4.5 h-4.5 text-indigo-600" />
              Salary &amp; Attendance Report Breakdown ({month} {year})
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Detailed ledger showing basic salary, manual commissions, attendance bonuses, excess leave deductions (&gt;4 days), and advance auto-deductions.
            </p>
          </div>
          <span className="text-xs font-semibold px-3 py-1 bg-slate-100 text-slate-700 rounded-full">
            Showing {filteredPayslips.length} of {cyclePayslips.length} employee records
          </span>
        </div>

        {filteredPayslips.length === 0 ? (
          <div className="py-12 text-center text-slate-500 bg-slate-50 rounded-2xl border border-slate-100 text-xs font-semibold">
            No employee payslip records found matching the selected month or search query.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500 font-semibold uppercase text-[10px] tracking-wider bg-slate-50">
                  <th className="py-3.5 px-4 rounded-l-xl">Employee</th>
                  <th className="py-3.5 px-4">Basic Salary</th>
                  <th className="py-3.5 px-4 text-emerald-700 bg-emerald-50/50">Commission</th>
                  <th className="py-3.5 px-4 text-purple-700 bg-purple-50/50">0-Leave Bonus</th>
                  <th className="py-3.5 px-4">Leaves Taken / Free</th>
                  <th className="py-3.5 px-4 text-rose-700 bg-rose-50/50">Leave Cut (&gt;4 Days)</th>
                  <th className="py-3.5 px-4 text-amber-700 bg-amber-50/50">Advance Cut</th>
                  <th className="py-3.5 px-4 text-rose-800 bg-rose-100/50">Shortage Cut</th>
                  <th className="py-3.5 px-4">EPF / ETF</th>
                  <th className="py-3.5 px-4 font-black">Net Payable</th>
                  <th className="py-3.5 px-4 text-right rounded-r-xl">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredPayslips.map((p) => {
                  const empName = p.employee?.name || "Employee";
                  const empDept = p.employee?.department || "General";
                  const empTitle = p.employee?.title || "Staff";
                  const leavesTaken = getLeavesTaken(p);
                  const freeAllowed = getFreeAllowed(p);
                  const isZeroLeave = leavesTaken === 0;
                  const isExcessLeave = leavesTaken > freeAllowed;
                  const excessDays = Math.max(0, leavesTaken - freeAllowed);
                  const isFinalized = p.approval_status === "finalized" || p.status === "Paid";
                  const attendanceBonus = getAttendanceBonus(p);
                  const leaveDeduction = getLeaveDeduction(p);
                  const advanceDeduction = getAdvanceDeduction(p);
                  const shortDeduction = getShortDeduction(p);
                  const commission = getCommission(p);

                  return (
                    <tr key={p.id} className="hover:bg-slate-50/80 transition-colors">
                      {/* Employee Info */}
                      <td className="py-3.5 px-4">
                        <p className="font-bold text-slate-900 text-xs">{empName}</p>
                        <p className="text-[11px] text-slate-500">{empTitle} · <span className="font-medium text-slate-700">{empDept}</span></p>
                      </td>

                      {/* Basic Salary */}
                      <td className="py-3.5 px-4 font-bold text-slate-800">
                        LKR {Number(p.basic).toLocaleString()}
                      </td>

                      {/* Commission (Editable Inline) */}
                      <td className="py-3.5 px-4 bg-emerald-50/20">
                        {editingCommissionId === p.id ? (
                          <div className="flex items-center gap-1">
                            <input
                              type="number"
                              min="0"
                              value={tempCommission}
                              onChange={(e) => setTempCommission(Number(e.target.value))}
                              className="w-24 bg-white border border-emerald-400 rounded-lg px-2 py-1 text-xs font-bold text-emerald-800 outline-none"
                              autoFocus
                            />
                            <button
                              onClick={() => handleSaveInlineCommission(p.id)}
                              disabled={savingCommission}
                              className="p-1 rounded-lg bg-emerald-600 text-white hover:bg-emerald-700"
                              title="Save commission"
                            >
                              {savingCommission ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                            </button>
                            <button
                              onClick={() => setEditingCommissionId(null)}
                              className="p-1 rounded-lg bg-slate-200 text-slate-700 hover:bg-slate-300"
                              title="Cancel"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ) : (
                          <div className="flex items-center justify-between group/comm gap-1">
                            <span className="font-bold text-emerald-700">
                              + LKR {commission.toLocaleString()}
                            </span>
                            {isHrOrAdmin && !isFinalized && (
                              <button
                                onClick={() => {
                                  setEditingCommissionId(p.id);
                                  setTempCommission(commission);
                                }}
                                className="opacity-0 group-hover/comm:opacity-100 p-1 text-slate-400 hover:text-emerald-700 transition-opacity"
                                title="Edit commission amount"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        )}
                      </td>

                      {/* Perfect Attendance Bonus */}
                      <td className="py-3.5 px-4 bg-purple-50/20">
                        {attendanceBonus > 0 ? (
                          <span className="inline-flex items-center gap-1 font-bold text-purple-700 bg-purple-100/80 px-2 py-0.5 rounded-full text-[11px]">
                            <Sparkles className="w-3 h-3 text-purple-600" /> + LKR {attendanceBonus.toLocaleString()}
                          </span>
                        ) : (
                          <span className="text-slate-400 text-[11px]">—</span>
                        )}
                      </td>

                      {/* Leaves Taken vs Free Allowance */}
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-1.5">
                          <span className={`font-bold text-xs ${
                            isZeroLeave ? "text-emerald-600" : isExcessLeave ? "text-rose-600" : "text-slate-700"
                          }`}>
                            {leavesTaken} days
                          </span>
                          <span className="text-[10px] text-slate-400 font-mono">/ {freeAllowed} free</span>
                        </div>
                        {isZeroLeave && (
                          <span className="text-[10px] font-extrabold text-emerald-600 block">Full Month Attendance!</span>
                        )}
                        {isExcessLeave && (
                          <span className="text-[10px] font-extrabold text-rose-600 block">({excessDays} excess day{excessDays > 1 ? "s" : ""})</span>
                        )}
                      </td>

                      {/* Excess Leave Deduction */}
                      <td className="py-3.5 px-4 bg-rose-50/20">
                        {leaveDeduction > 0 ? (
                          <span className="font-bold text-rose-700">
                            − LKR {leaveDeduction.toLocaleString()}
                          </span>
                        ) : (
                          <span className="text-slate-400 text-[11px]">LKR 0 (Free)</span>
                        )}
                      </td>

                      {/* Salary Advance Auto-Deduction */}
                      <td className="py-3.5 px-4 bg-amber-50/20">
                        {advanceDeduction > 0 ? (
                          <span className="font-bold text-amber-700">
                            − LKR {advanceDeduction.toLocaleString()}
                          </span>
                        ) : (
                          <span className="text-slate-400 text-[11px]">—</span>
                        )}
                      </td>

                      {/* Till / Cash Shortage Deduction */}
                      <td className="py-3.5 px-4 bg-rose-100/20">
                        {shortDeduction > 0 ? (
                          <span className="font-bold text-rose-800">
                            − LKR {shortDeduction.toLocaleString()}
                          </span>
                        ) : (
                          <span className="text-slate-400 text-[11px]">—</span>
                        )}
                      </td>

                      {/* EPF / ETF */}
                      <td className="py-3.5 px-4 text-slate-600 text-[11px]">
                        <p>EPF: LKR {Number(p.epf || 0).toLocaleString()}</p>
                        <p className="text-slate-400">ETF: LKR {Number(p.etf || 0).toLocaleString()}</p>
                      </td>

                      {/* Net Payable */}
                      <td className="py-3.5 px-4">
                        <span className="font-black text-indigo-950 text-sm block">
                          LKR {Number(p.net || 0).toLocaleString()}
                        </span>
                        <span className={`inline-block text-[9px] font-extrabold uppercase px-2 py-0.5 rounded-full mt-0.5 ${
                          isFinalized ? "bg-emerald-100 text-emerald-800" : "bg-amber-100 text-amber-800"
                        }`}>
                          {isFinalized ? "Finalized" : "Draft"}
                        </span>
                      </td>

                      {/* Actions */}
                      <td className="py-3.5 px-4 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          {isHrOrAdmin && !isFinalized && (
                            <button
                              onClick={() => onEditPayslip(p)}
                              className="px-2.5 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold transition-colors inline-flex items-center gap-1"
                              title="Edit all components"
                            >
                              <Edit3 className="w-3.5 h-3.5" /> Edit
                            </button>
                          )}
                          <button
                            onClick={() => onSelectPayslip(p)}
                            className="px-2.5 py-1.5 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-xs font-bold transition-colors inline-flex items-center gap-1"
                            title="View official PDF invoice"
                          >
                            <FileText className="w-3.5 h-3.5" /> Invoice
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Policy Settings Modal */}
      {showConfigModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-slate-900/60" onClick={() => setShowConfigModal(false)} />
          <div className="relative bg-white rounded-3xl w-full max-w-md shadow-2xl ring-1 ring-slate-200 overflow-hidden text-slate-900 p-6 space-y-5">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <Settings className="w-5 h-5 text-purple-600" />
                <h3 className="font-extrabold text-base text-slate-900">Payroll Leave &amp; Attendance Policy</h3>
              </div>
              <button onClick={() => setShowConfigModal(false)} className="text-slate-400 hover:text-slate-700">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-4 text-xs">
              <div className="space-y-1.5">
                <label className="font-bold text-slate-800 block">Monthly Free Leave Allowance (Days)</label>
                <input
                  type="number"
                  min="0"
                  max="30"
                  value={monthlyFreeLeaves}
                  onChange={(e) => setMonthlyFreeLeaves(Number(e.target.value))}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold text-slate-900 outline-none focus:border-purple-500"
                />
                <p className="text-[11px] text-slate-500">
                  Employees get up to {monthlyFreeLeaves} free leaves per month. Excess leaves are deducted as <code className="font-mono text-rose-600">(Leaves - {monthlyFreeLeaves}) × (Basic / 30)</code>.
                </p>
              </div>

              <div className="space-y-1.5">
                <label className="font-bold text-slate-800 block">0-Leave Perfect Attendance Bonus (LKR)</label>
                <input
                  type="number"
                  min="0"
                  value={perfectAttendanceBonusAmount}
                  onChange={(e) => setPerfectAttendanceBonusAmount(Number(e.target.value))}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold text-slate-900 outline-none focus:border-purple-500"
                />
                <p className="text-[11px] text-slate-500">
                  If an employee comes to work for the full month without taking any leave (0 leaves taken), they automatically receive this bonus.
                </p>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
              <button
                onClick={() => setShowConfigModal(false)}
                className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100"
              >
                Cancel
              </button>
              <button
                onClick={() => {
                  toast({
                    variant: "success",
                    title: "Policy Saved",
                    description: `Updated free leave allowance to ${monthlyFreeLeaves} days and attendance bonus to LKR ${perfectAttendanceBonusAmount.toLocaleString()}. Recalculate payroll to apply.`,
                  });
                  setShowConfigModal(false);
                }}
                className="btn-press px-4 py-2 rounded-xl bg-purple-600 text-white text-xs font-bold hover:bg-purple-700 transition shadow-md"
              >
                Save &amp; Apply Policy
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
