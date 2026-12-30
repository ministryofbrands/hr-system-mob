"use client";

import { useState, useEffect, useMemo } from "react";
import Link from "next/link";
import {
  Wallet, X, Printer, Download, RefreshCw, Loader2, ReceiptText,
  CheckCircle2, TrendingUp, Landmark, PiggyBank, BarChart3,
  FileText, ChevronDown, ChevronUp, Building2, Gift, Plus, Send, Edit3,
  BadgePercent, ScrollText,
} from "lucide-react";
import AddAllowanceBonusModal from "@/components/AddAllowanceBonusModal";
import EditEmployeePayrollModal from "@/components/EditEmployeePayrollModal";
import SalaryReportView from "@/components/SalaryReportView";
import {
  BarChart, Bar, XAxis, YAxis, ResponsiveContainer, Tooltip,
  CartesianGrid, Cell, PieChart, Pie, Legend, LineChart, Line,
  ReferenceLine,
} from "recharts";
import AppShell from "@/components/AppShell";
import EmptyState from "@/components/ui/EmptyState";
import ChartTooltip from "@/components/ui/ChartTooltip";
import { useToast } from "@/components/ui/Toast";
import { useStore, type Payslip } from "@/lib/store";
import { csrfHeaders } from "@/lib/csrf-client";
import { speakPayrollCelebration } from "@/lib/voice-greeting";
import MetricCard from "@/components/MetricCard";
import MiniBarChart from "@/components/charts/MiniBarChart";
import HeartbeatTrend from "@/components/charts/HeartbeatTrend";
import { getBrandChartPalette, chartColor, statusColor } from "@/lib/chartColors";
import { numberToWordsLKR } from "@/lib/numberToWords";

/* ------------------------------------------------------------------ */
/*  Small helpers                                                       */
/* ------------------------------------------------------------------ */

function Row({ label, value, negative }: { label: string; value: string; negative?: boolean }) {
  return (
    <div className="flex items-center justify-between py-2 border-b border-slate-100 last:border-0">
      <span className="text-sm text-slate-500">{label}</span>
      <span className={`text-sm font-medium ${negative ? "text-red-500" : "text-slate-900"}`}>{value}</span>
    </div>
  );
}

const MONTH_NAMES = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];
const CURRENT_YEAR = new Date().getFullYear();
const YEAR_OPTIONS = [CURRENT_YEAR - 1, CURRENT_YEAR, CURRENT_YEAR + 1];

function MonthYearPicker({
  month, year, onChange,
}: {
  month: string; year: number; onChange: (month: string, year: number) => void;
}) {
  return (
    <div className="flex items-center gap-2">
      <select value={month} onChange={(e) => onChange(e.target.value, year)}
        className="text-sm border border-slate-200 rounded-xl px-2.5 py-1.5 outline-none focus:border-blue-400 bg-white">
        {MONTH_NAMES.map((m) => <option key={m} value={m}>{m}</option>)}
      </select>
      <select value={year} onChange={(e) => onChange(month, Number(e.target.value))}
        className="text-sm border border-slate-200 rounded-xl px-2.5 py-1.5 outline-none focus:border-blue-400 bg-white">
        {YEAR_OPTIONS.map((y) => <option key={y} value={y}>{y}</option>)}
      </select>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Admin — Process & Finalize payroll                                  */
/* ------------------------------------------------------------------ */

function AdminPayrollSync({
  canFinalize, month, year, onMonthYearChange, onRefresh,
}: {
  canFinalize: boolean; month: string; year: number;
  onMonthYearChange: (month: string, year: number) => void;
  onRefresh?: () => void;
}) {
  const { toast } = useToast();
  const [busy, setBusy] = useState<"sync" | "finalize" | null>(null);
  const [result, setResult] = useState<{
    month: string; year: number; synced: number; skipped: number; skippedNames: string[];
  } | null>(null);
  const [cycleType, setCycleType] = useState<"monthly" | "daily">("monthly");

  async function runSync() {
    setBusy("sync");
    setResult(null);
    const res = await fetch("/api/payroll", {
      method: "POST", credentials: "include",
      headers: csrfHeaders(), body: JSON.stringify({ month, year }),
    });
    const data = await res.json();
    setBusy(null);
    if (res.ok) {
      setResult(data);
      toast({ variant: "success", title: "Payroll processed", description: `Processed ${data.synced} payslip${data.synced === 1 ? "" : "s"} for ${data.month} ${data.year} — pending HR Director finalization.` });
      speakPayrollCelebration();
      onRefresh?.();
    } else {
      toast({ variant: "error", title: "Payroll processing failed", description: data.error });
    }
  }

  async function runFinalize() {
    setBusy("finalize");
    const res = await fetch("/api/payroll", {
      method: "PATCH", credentials: "include",
      headers: csrfHeaders(), body: JSON.stringify({ month, year }),
    });
    const data = await res.json();
    setBusy(null);
    if (res.ok) {
      toast({ variant: "success", title: "Payroll finalized", description: `${data.finalized} payslip(s) for ${month} ${year} are now finalized and visible to employees.` });
      speakPayrollCelebration();
      onRefresh?.();
    } else {
      toast({ variant: "error", title: "Could not finalize payroll", description: data.error });
    }
  }

  return (
    <div className="bg-white rounded-xl p-5 border border-slate-200 border-t-4 border-t-blue-700 shadow-sm space-y-4">
      <div className="flex items-center justify-between gap-4 flex-wrap">
        <div>
          <div className="flex items-center gap-3 flex-wrap mb-1">
            <h2 className="text-base font-bold text-slate-900">Payroll Processing</h2>
            <div className="flex items-center bg-slate-100 border border-slate-200 rounded-lg p-0.5 text-xs">
              <button type="button" onClick={() => setCycleType("monthly")}
                className={`px-2.5 py-1 rounded-md font-semibold transition-colors cursor-pointer ${cycleType === "monthly" ? "bg-blue-700 text-white" : "text-slate-600 hover:text-slate-900"}`}>
                Monthly Cycle
              </button>
              <button type="button" onClick={() => setCycleType("daily")}
                className={`px-2.5 py-1 rounded-md font-semibold transition-colors cursor-pointer ${cycleType === "daily" ? "bg-blue-700 text-white" : "text-slate-600 hover:text-slate-900"}`}>
                Daily Salary
              </button>
            </div>
          </div>
          <p className="text-xs text-slate-500">
            {cycleType === "monthly"
              ? "Process monthly payroll from base salary and finalize to issue payslips."
              : "Generate daily wage breakdown (base salary ÷ 30 days) for daily-rated staff."}
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap shrink-0">
          <MonthYearPicker month={month} year={year} onChange={onMonthYearChange} />
          <button onClick={runSync} disabled={busy !== null}
            className="flex items-center gap-1.5 bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold px-3.5 py-2 rounded-lg disabled:opacity-50 transition-colors cursor-pointer">
            {busy === "sync" ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
            {cycleType === "daily" ? "Generate Daily" : "Process Payroll"}
          </button>
          <Link
            href="/salary-deductions"
            className="flex items-center gap-1.5 bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 text-xs font-medium px-3 py-2 rounded-lg transition-colors"
          >
            <BadgePercent className="w-3.5 h-3.5 text-slate-500" />
            Cut Rules
          </Link>
          <Link
            href="/accountant/bank-payroll-advice"
            className="flex items-center gap-1.5 bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 text-xs font-medium px-3 py-2 rounded-lg transition-colors"
          >
            <FileText className="w-3.5 h-3.5 text-slate-500" />
            Bank Advice
          </Link>
          {canFinalize && (
            <button onClick={runFinalize} disabled={busy !== null}
              className="flex items-center gap-1.5 bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold px-3.5 py-2 rounded-lg disabled:opacity-50 transition-colors cursor-pointer">
              {busy === "finalize" ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
              Finalize {month} {year}
            </button>
          )}
        </div>
      </div>
      {result && (
        <div className="mt-4 pt-4 border-t border-slate-100 text-xs text-slate-500">
          <p>
            {result.month} {result.year}: processed <span className="font-semibold text-emerald-600">{result.synced}</span> employees
            {result.skipped > 0 && <> · skipped <span className="font-semibold text-amber-600">{result.skipped}</span> (no base salary set)</>}
          </p>
          {result.skippedNames.length > 0 && (
            <p className="mt-1 text-slate-500">Skipped: {result.skippedNames.join(", ")}</p>
          )}
        </div>
      )}
    </div>
  );
}


/* ------------------------------------------------------------------ */
/*  Admin — Department payroll bar chart + analytics (uses all payslips)*/
/* ------------------------------------------------------------------ */

type CyclePayslip = {
  id: string; user_id: string; month: string; year: number;
  allowances: number; bonus: number; overtime: number; net: number; basic: number;
  epf: number; etf: number; apit: number; status: string;
  employee: { name: string; department: string } | null;
};

function AdminPayrollCharts({ month, year, brandColor }: { month: string; year: number; brandColor?: string }) {
  const [allPayslips, setAllPayslips] = useState<CyclePayslip[]>([]);
  const [loading, setLoading] = useState(true);
  const [expanded, setExpanded] = useState(true);
  const palette = getBrandChartPalette(brandColor);

  useEffect(() => {
    (async () => {
      setLoading(true);
      const res = await fetch("/api/payroll?scope=all", { credentials: "include" });
      if (res.ok) {
        const data = await res.json();
        setAllPayslips(data.payslips || []);
      }
      setLoading(false);
    })();
  }, [month, year]);

  const cyclePayslips = useMemo(
    () => allPayslips.filter((p) => p.month === month && p.year === year),
    [allPayslips, month, year]
  );

  // Department-level totals for bar chart
  const deptData = useMemo(() => {
    const map: Record<string, { dept: string; gross: number; net: number; count: number }> = {};
    for (const p of cyclePayslips) {
      const dept = p.employee?.department || "Unknown";
      if (!map[dept]) map[dept] = { dept, gross: 0, net: 0, count: 0 };
      const gross =
        (p.basic || 0) +
        (p.allowances || 0) +
        ((p as any).commission || 0) +
        (p.bonus || 0) +
        ((p as any).perfect_attendance_bonus || (p as any).perfectAttendanceBonus || 0) +
        (p.overtime || 0) +
        ((p as any).qualification_allowance || (p as any).qualificationAllowance || 0);
      map[dept].gross += gross;
      map[dept].net += p.net || 0;
      map[dept].count += 1;
    }
    return Object.values(map).sort((a, b) => b.gross - a.gross);
  }, [cyclePayslips]);

  // Earnings vs Deductions pie data for current cycle
  const totalGross = cyclePayslips.reduce(
    (s, p) =>
      s +
      (p.basic || 0) +
      (p.allowances || 0) +
      ((p as any).commission || 0) +
      (p.bonus || 0) +
      ((p as any).perfect_attendance_bonus || (p as any).perfectAttendanceBonus || 0) +
      (p.overtime || 0) +
      ((p as any).qualification_allowance || (p as any).qualificationAllowance || 0),
    0
  );
  const totalDeductions = cyclePayslips.reduce((s, p) => s + (p.epf || 0) + (p.etf || 0) + (p.apit || 0), 0);
  const totalNet = cyclePayslips.reduce((s, p) => s + (p.net || 0), 0);

  const earningsBreakdown = useMemo(() => [
    { name: "Basic", value: cyclePayslips.reduce((s, p) => s + (p.basic || 0), 0) },
    { name: "Allowances", value: cyclePayslips.reduce((s, p) => s + (p.allowances || 0) + ((p as any).qualification_allowance || (p as any).qualificationAllowance || 0), 0) },
    { name: "Commissions", value: cyclePayslips.reduce((s, p) => s + ((p as any).commission || 0), 0) },
    { name: "Bonus", value: cyclePayslips.reduce((s, p) => s + (p.bonus || 0) + ((p as any).perfect_attendance_bonus || (p as any).perfectAttendanceBonus || 0), 0) },
    { name: "Overtime", value: cyclePayslips.reduce((s, p) => s + (p.overtime || 0), 0) },
  ].filter((d) => d.value > 0), [cyclePayslips]);

  // Monthly net-pay trend for last 12 months across company
  const trendData = useMemo(() => {
    const monthOrder: Record<string, number> = {};
    MONTH_NAMES.forEach((m, i) => { monthOrder[m] = i; });
    const map: Record<string, { label: string; total: number; year: number; monthIdx: number }> = {};
    for (const p of allPayslips) {
      const key = `${p.month} ${p.year}`;
      if (!map[key]) map[key] = { label: `${p.month.slice(0, 3)} '${String(p.year).slice(-2)}`, total: 0, year: p.year, monthIdx: monthOrder[p.month] ?? 0 };
      map[key].total += p.net || 0;
    }
    return Object.values(map)
      .sort((a, b) => a.year !== b.year ? a.year - b.year : a.monthIdx - b.monthIdx)
      .slice(-12);
  }, [allPayslips]);

  if (loading) return null;
  if (cyclePayslips.length === 0) return (
    <div className="bg-white rounded-3xl p-6 shadow-premium ring-1 ring-slate-200/70 border-t-[3px] border-t-indigo-400 text-center text-sm text-slate-500">
      No payslips found for {month} {year}. Run &amp; finalize payroll first.
    </div>
  );

  const fmt = (v: number | string) => `LKR ${Number(v).toLocaleString()}`;

  return (
    <div className="space-y-5">
      {/* Summary KPI row */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        {[
          { label: "Total gross payroll", value: fmt(totalGross), border: "border-t-indigo-600" },
          { label: "Total deductions", value: fmt(totalDeductions), border: "border-t-rose-600" },
          { label: "Total net pay", value: fmt(totalNet), border: "border-t-emerald-600" },
        ].map((kpi) => (
          <div key={kpi.label} className={`bg-white rounded-xl p-4 border border-slate-200 border-t-4 ${kpi.border} shadow-sm`}>
            <p className="text-xs font-medium text-slate-500 mb-1">{kpi.label}</p>
            <p className="text-xl font-bold text-slate-900 tabular-nums">{kpi.value}</p>
          </div>
        ))}
      </div>

      {/* Statutory Payroll Rules (Compact) */}
      <div className="bg-white rounded-xl p-4 border border-slate-200 border-l-4 border-l-emerald-600 shadow-sm space-y-2.5">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <h3 className="font-semibold text-xs text-slate-900 uppercase tracking-wider">Statutory Payroll Rules</h3>
          <span className="text-[11px] font-mono text-slate-500">Shop &amp; Office Act No. 19 of 1954</span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
          <div className="bg-slate-50 rounded-lg p-3 border border-slate-200 space-y-0.5">
            <span className="font-semibold text-slate-900 block">EPF &amp; ETF (Day 1)</span>
            <p className="text-slate-600">
              EPF (<strong>12% + 8%</strong>) and ETF (<strong>3%</strong>) apply from Day 1, including probation.
            </p>
          </div>
          <div className="bg-slate-50 rounded-lg p-3 border border-slate-200 space-y-0.5">
            <span className="font-semibold text-slate-900 block">Payment Deadline</span>
            <p className="text-slate-600">
              Section 19: Monthly salary due <strong>on or before the 10th</strong> of the following month.
            </p>
          </div>
          <div className="bg-slate-50 rounded-lg p-3 border border-slate-200 space-y-0.5">
            <span className="font-semibold text-slate-900 block">Overtime &amp; NOPAY</span>
            <p className="text-slate-600">
              OT = <strong>(Basic / 200) × 1.5</strong> · NOPAY = <strong>Basic / 30</strong> per day.
            </p>
          </div>
        </div>
      </div>

      {/* Charts row */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
        {/* Department bar chart */}
        <div className="bg-white rounded-xl p-5 shadow-sm border border-slate-200 border-t-4 border-t-indigo-600">
          <div className="flex items-center gap-2 mb-1">
            <BarChart3 className="w-4 h-4 text-indigo-500" />
            <p className="font-semibold text-slate-900">Payroll by department</p>
          </div>
          <p className="text-xs text-slate-500 mb-4">Gross vs net pay — {month} {year}</p>
          {deptData.length === 0 ? (
            <p className="text-sm text-slate-400 text-center py-8">No department data.</p>
          ) : (
            <div style={{ height: 240 }}>
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={deptData} margin={{ top: 4, right: 8, left: -8, bottom: 0 }} barCategoryGap="28%">
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                  <XAxis dataKey="dept" tick={{ fontSize: 11, fill: "#94a3b8" }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fontSize: 11, fill: "#94a3b8" }} axisLine={false} tickLine={false} width={38}
                    tickFormatter={(v) => `${(v / 1000).toFixed(0)}k`} />
                  <Tooltip content={<ChartTooltip formatter={fmt} />} cursor={{ fill: "#f8fafc" }} />
                  <Legend wrapperStyle={{ fontSize: 11, paddingTop: 8 }} />
                  <Bar dataKey="gross" name="Gross" radius={[5, 5, 0, 0]} fill={palette[0]} />
                  <Bar dataKey="net" name="Net" radius={[5, 5, 0, 0]} fill={palette[2]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        {/* Earnings breakdown pie — side-by-side layout */}
        <div className="bg-white rounded-3xl p-6 shadow-premium ring-1 ring-slate-200/70 border-t-[3px] border-t-purple-500">
          <div className="flex items-center gap-2 mb-1">
            <PiggyBank className="w-4 h-4 text-purple-500" />
            <p className="font-semibold text-slate-900">Earnings breakdown</p>
          </div>
          <p className="text-xs text-slate-500 mb-4">Composition of gross pay — {month} {year}</p>
          {earningsBreakdown.length === 0 ? (
            <p className="text-sm text-slate-400 text-center py-8">No earnings data.</p>
          ) : (
            <div className="flex items-center gap-4">
              {/* Donut — no inline labels */}
              <div style={{ width: 160, height: 160, flexShrink: 0 }}>
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={earningsBreakdown}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={46}
                      outerRadius={72}
                      paddingAngle={earningsBreakdown.length > 1 ? 3 : 0}
                      startAngle={90}
                      endAngle={-270}
                      label={false}
                      labelLine={false}
                    >
                      {earningsBreakdown.map((_, i) => (
                        <Cell key={i} fill={palette[i % palette.length]} stroke="transparent" />
                      ))}
                    </Pie>
                    <Tooltip
                      formatter={(v: number | string) => [
                        `LKR ${Number(v).toLocaleString()}`,
                      ]}
                      contentStyle={{ borderRadius: 12, fontSize: 12, border: "1px solid #e2e8f0", boxShadow: "0 4px 16px rgba(15,23,42,0.08)" }}
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>

              {/* Custom legend */}
              <div className="flex-1 min-w-0 space-y-2.5">
                {earningsBreakdown.map((item, i) => {
                  const pct = totalGross > 0 ? (item.value / totalGross) * 100 : 0;
                  const color = palette[i % palette.length];
                  return (
                    <div key={item.name}>
                      <div className="flex items-center justify-between mb-1">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: color }} />
                          <span className="text-xs font-medium text-slate-700 truncate">{item.name}</span>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-full text-white" style={{ backgroundColor: color }}>
                            {pct.toFixed(1)}%
                          </span>
                          <span className="text-xs text-slate-500">LKR {item.value.toLocaleString()}</span>
                        </div>
                      </div>
                      <div className="h-1.5 rounded-full bg-slate-100 overflow-hidden">
                        <div
                          className="h-full rounded-full transition-all duration-700"
                          style={{ width: `${pct}%`, backgroundColor: color }}
                        />
                      </div>
                    </div>
                  );
                })}
                {/* Deductions summary row */}
                <div className="pt-2 mt-1 border-t border-slate-100">
                  <div className="flex items-center justify-between">
                    <span className="text-xs text-slate-500">Total deductions</span>
                    <span className="text-xs font-semibold text-red-500">− LKR {totalDeductions.toLocaleString()}</span>
                  </div>
                  <div className="flex items-center justify-between mt-0.5">
                    <span className="text-xs font-semibold text-slate-700">Net pay</span>
                    <span className="text-xs font-bold text-emerald-600">LKR {totalNet.toLocaleString()}</span>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Company net-pay trend (line chart) */}
      {trendData.length > 1 && (
        <div className="bg-white rounded-3xl p-6 shadow-premium ring-1 ring-slate-200/70 border-t-[3px] border-t-teal-500">
          <div className="flex items-center gap-2 mb-1">
            <TrendingUp className="w-4 h-4 text-teal-500" />
            <p className="font-semibold text-slate-900">Company payroll trend</p>
          </div>
          <p className="text-xs text-slate-500 mb-4">Total net pay per cycle — last 12 months</p>
          <div style={{ height: 200 }}>
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={trendData} margin={{ top: 4, right: 16, left: -8, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                <XAxis dataKey="label" tick={{ fontSize: 11, fill: "#94a3b8" }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 11, fill: "#94a3b8" }} axisLine={false} tickLine={false} width={42}
                  tickFormatter={(v) => `${(v / 1000).toFixed(0)}k`} />
                <Tooltip content={<ChartTooltip formatter={fmt} />} />
                <ReferenceLine y={trendData.reduce((s, d) => s + d.total, 0) / trendData.length}
                  stroke="#cbd5e1" strokeDasharray="4 3" label={{ value: "avg", position: "insideLeft", fontSize: 10, fill: "#94a3b8" }} />
                <Line type="monotone" dataKey="total" name="Net Payroll" stroke={palette[0]}
                  strokeWidth={2.5} dot={{ r: 4, fill: "#fff", stroke: palette[0], strokeWidth: 2 }}
                  activeDot={{ r: 6 }} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Payslip detail modal (Virtusa / IFS Enterprise Corporate Style)      */
/* ------------------------------------------------------------------ */

function PayslipModal({ payslip, onClose }: { payslip: Payslip; onClose: () => void }) {
  const { profile } = useStore();
  const companyName = profile?.company?.name || "NexaHR Enterprise";
  const companyLegalName = (profile?.company as any)?.legalName || companyName;

  const employeeName =
    (payslip as any).employee?.name ||
    (payslip as any).userName ||
    (payslip as any).employee_name ||
    (payslip as any).user?.name ||
    ((payslip as any).user_id === profile?.id ? profile?.name : null) ||
    profile?.name ||
    "Staff Member";

  const employeeTitle =
    (payslip as any).employee?.title ||
    (payslip as any).user?.title ||
    ((payslip as any).user_id === profile?.id ? profile?.title : null) ||
    "Staff Member";

  const employeeDept =
    (payslip as any).employee?.department ||
    (payslip as any).user?.department ||
    ((payslip as any).user_id === profile?.id ? profile?.department : null) ||
    "General Department";

  const empId = (payslip as any).user_id ? `EMP-${(payslip as any).user_id.slice(0, 6).toUpperCase()}` : "EMP-001";
  const epfNo = (payslip as any).user?.epfNumber || (profile as any)?.epfNumber || `EPF-${empId.slice(4)}`;
  const nicNo = (payslip as any).user?.nicNumber || (profile as any)?.nicNumber || (profile as any)?.passportNumber || "N/A";
  const dateOfJoining = (profile as any)?.dateOfJoining || "01/01/2024";

  const commission = (payslip as any).commission || 0;
  const attendanceBonus = (payslip as any).perfect_attendance_bonus || (payslip as any).perfectAttendanceBonus || 0;
  const advanceDeduction = (payslip as any).advance_deduction || (payslip as any).advanceDeduction || 0;
  const shortDeduction = (payslip as any).short_deduction || (payslip as any).shortDeduction || 0;
  const totalLeavesTaken = (payslip as any).total_leaves_taken ?? (payslip as any).unpaidDays ?? (payslip as any).unpaid_days ?? 0;
  const qualificationAllowance = (payslip as any).qualification_allowance || (payslip as any).qualificationAllowance || 0;
  const disciplinaryDeduction = (payslip as any).disciplinary_deduction || (payslip as any).disciplinaryDeduction || 0;
  const unpaidDeduction = (payslip as any).unpaid_deduction || (payslip as any).unpaidDeduction || 0;

  const gross =
    payslip.basic + payslip.allowances + commission + payslip.bonus + attendanceBonus + payslip.overtime + qualificationAllowance;
  const deductions =
    payslip.epf + payslip.etf + payslip.apit + disciplinaryDeduction + unpaidDeduction + advanceDeduction + shortDeduction;
  
  const epfEmployer = (payslip as any).epf_employer || Math.round(payslip.basic * 0.12);
  const etfEmployer = (payslip as any).etf_employer || payslip.etf || Math.round(payslip.basic * 0.03);

  const payslipNo = `PAY-${payslip.month.slice(0, 3).toUpperCase()}${payslip.year}-${payslip.id.slice(0, 6).toUpperCase()}`;
  const issueDate = new Date().toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
  const isPaid = payslip.status === "Paid" || (payslip as any).approval_status === "finalized";
  const netInWords = numberToWordsLKR(payslip.net);
  const isDemo = payslip.id.startsWith("demo-");
  const totalEmployerStatutory = epfEmployer + etfEmployer;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/80 animate-in fade-in duration-200">
      <div className="relative bg-white rounded-xl w-full max-w-4xl shadow-2xl overflow-hidden text-slate-900 max-h-[96vh] flex flex-col font-sans border-2 border-slate-800">
        {/* Official Government-Style Header */}
        <div className="p-6 border-b-2 border-slate-800 bg-slate-50 shrink-0">
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              {profile?.company?.logoUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={profile.company.logoUrl}
                  alt={companyName}
                  className="w-14 h-14 rounded-lg object-contain border border-slate-300 shrink-0 bg-white p-1"
                />
              ) : (
                <div className="w-14 h-14 rounded-lg bg-slate-900 text-white flex items-center justify-center font-bold text-2xl shrink-0">
                  {(companyName || "M")[0].toUpperCase()}
                </div>
              )}
              <div>
                <p className="text-[10px] font-bold uppercase tracking-widest text-slate-500">
                  Official Statutory Pay Slip · Shop &amp; Office Employees Act No. 19 of 1954
                </p>
                <h2 className="text-xl font-bold text-slate-900 tracking-tight uppercase">{companyName}</h2>
                <p className="text-xs text-slate-600">{companyLegalName}</p>
                <div className="flex items-center gap-3 mt-1 text-[11px] text-slate-500 font-mono">
                  <span>EPF Reg: EPF/84920/LK</span>
                  <span>|</span>
                  <span>ETF Reg: ETF/3910/LK</span>
                </div>
              </div>
            </div>

            <div className="text-left sm:text-right w-full sm:w-auto border-t sm:border-t-0 pt-3 sm:pt-0 border-slate-200">
              <span
                className={`inline-block px-2.5 py-0.5 rounded text-[11px] font-bold tracking-wider uppercase mb-1 border ${
                  isPaid
                    ? "bg-emerald-50 text-emerald-800 border-emerald-300"
                    : "bg-amber-50 text-amber-800 border-amber-300"
                }`}
              >
                {isPaid ? "FINALIZED & PAID" : "PROVISIONAL"}
              </span>
              <h1 className="text-lg font-bold text-slate-900 tracking-wide uppercase">PAY SLIP / SALARY ADVICE</h1>
              <p className="text-xs font-mono text-slate-600">Ref: {payslipNo}</p>
              <p className="text-xs font-bold text-slate-900 mt-0.5">
                Pay Period: {payslip.month} {payslip.year}
              </p>
            </div>
          </div>
        </div>

        {/* Scrollable Official Document Body */}
        <div className="p-6 space-y-5 overflow-y-auto flex-1 text-xs">
          {/* Employee & Statutory Details Table */}
          <div className="border border-slate-300 rounded-lg overflow-hidden">
            <div className="bg-slate-100 border-b border-slate-300 text-slate-900 px-3.5 py-1.5 text-[11px] font-bold uppercase tracking-wider">
              Employee &amp; Statutory Particulars
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-slate-200 bg-white">
              <div className="p-3 space-y-2">
                <div>
                  <span className="text-[10px] font-semibold text-slate-400 uppercase block">Employee Name</span>
                  <p className="font-bold text-slate-900">{employeeName}</p>
                </div>
                <div>
                  <span className="text-[10px] font-semibold text-slate-400 uppercase block">Designation</span>
                  <p className="text-slate-700">{employeeTitle}</p>
                </div>
              </div>

              <div className="p-3 space-y-2">
                <div>
                  <span className="text-[10px] font-semibold text-slate-400 uppercase block">Employee ID</span>
                  <p className="font-mono font-semibold text-slate-900">{empId}</p>
                </div>
                <div>
                  <span className="text-[10px] font-semibold text-slate-400 uppercase block">Department</span>
                  <p className="text-slate-700">{employeeDept}</p>
                </div>
              </div>

              <div className="p-3 space-y-2">
                <div>
                  <span className="text-[10px] font-semibold text-slate-400 uppercase block">EPF Member No</span>
                  <p className="font-mono font-semibold text-slate-900">{epfNo}</p>
                </div>
                <div>
                  <span className="text-[10px] font-semibold text-slate-400 uppercase block">NIC / Passport No</span>
                  <p className="font-mono text-slate-700">{nicNo}</p>
                </div>
              </div>

              <div className="p-3 space-y-2">
                <div>
                  <span className="text-[10px] font-semibold text-slate-400 uppercase block">Date of Joining</span>
                  <p className="font-mono text-slate-900">{dateOfJoining}</p>
                </div>
                <div>
                  <span className="text-[10px] font-semibold text-slate-400 uppercase block">Payment Mode &amp; Date</span>
                  <p className="text-slate-700">Bank Transfer · {issueDate}</p>
                </div>
              </div>
            </div>
          </div>

          {/* Two-Column Official Earnings & Deductions Ledger */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Column 1: Earnings */}
            <div className="border border-slate-300 rounded-lg overflow-hidden flex flex-col justify-between">
              <div>
                <div className="bg-slate-100 border-b border-slate-300 text-slate-900 px-3.5 py-2 flex items-center justify-between text-[11px] font-bold uppercase tracking-wider">
                  <span>Earnings</span>
                  <span>Amount (LKR)</span>
                </div>
                <div className="divide-y divide-slate-200">
                  <div className="flex items-center justify-between px-3.5 py-2">
                    <span className="text-slate-700">Basic Monthly Salary</span>
                    <span className="font-mono font-semibold text-slate-900 tabular-nums">
                      {payslip.basic.toLocaleString("en-LK", { minimumFractionDigits: 2 })}
                    </span>
                  </div>
                  {payslip.allowances > 0 && (
                    <div className="flex items-center justify-between px-3.5 py-2">
                      <span className="text-slate-700">Fixed &amp; General Allowances</span>
                      <span className="font-mono font-semibold text-slate-900 tabular-nums">
                        {payslip.allowances.toLocaleString("en-LK", { minimumFractionDigits: 2 })}
                      </span>
                    </div>
                  )}
                  {qualificationAllowance > 0 && (
                    <div className="flex items-center justify-between px-3.5 py-2">
                      <span className="text-slate-700">Qualification Allowance</span>
                      <span className="font-mono font-semibold text-slate-900 tabular-nums">
                        {qualificationAllowance.toLocaleString("en-LK", { minimumFractionDigits: 2 })}
                      </span>
                    </div>
                  )}
                  {payslip.overtime > 0 && (
                    <div className="flex items-center justify-between px-3.5 py-2">
                      <span className="text-slate-700">Overtime (OT)</span>
                      <span className="font-mono font-semibold text-slate-900 tabular-nums">
                        {payslip.overtime.toLocaleString("en-LK", { minimumFractionDigits: 2 })}
                      </span>
                    </div>
                  )}
                  {commission > 0 && (
                    <div className="flex items-center justify-between px-3.5 py-2">
                      <span className="text-slate-700">Sales / Performance Commission</span>
                      <span className="font-mono font-semibold text-slate-900 tabular-nums">
                        {commission.toLocaleString("en-LK", { minimumFractionDigits: 2 })}
                      </span>
                    </div>
                  )}
                  {attendanceBonus > 0 && (
                    <div className="flex items-center justify-between px-3.5 py-2">
                      <span className="text-slate-700">Attendance Bonus</span>
                      <span className="font-mono font-semibold text-slate-900 tabular-nums">
                        {attendanceBonus.toLocaleString("en-LK", { minimumFractionDigits: 2 })}
                      </span>
                    </div>
                  )}
                  {payslip.bonus > 0 && (
                    <div className="flex items-center justify-between px-3.5 py-2">
                      <span className="text-slate-700">Special / Annual Bonus</span>
                      <span className="font-mono font-semibold text-slate-900 tabular-nums">
                        {payslip.bonus.toLocaleString("en-LK", { minimumFractionDigits: 2 })}
                      </span>
                    </div>
                  )}
                </div>
              </div>
              <div className="bg-slate-100 border-t-2 border-slate-300 px-3.5 py-2.5 flex items-center justify-between font-bold text-slate-900">
                <span className="uppercase text-[11px] tracking-wider">Total Gross Earnings</span>
                <span className="font-mono text-sm tabular-nums">
                  LKR {gross.toLocaleString("en-LK", { minimumFractionDigits: 2 })}
                </span>
              </div>
            </div>

            {/* Column 2: Deductions */}
            <div className="border border-slate-300 rounded-lg overflow-hidden flex flex-col justify-between">
              <div>
                <div className="bg-slate-100 border-b border-slate-300 text-slate-900 px-3.5 py-2 flex items-center justify-between text-[11px] font-bold uppercase tracking-wider">
                  <span>Deductions</span>
                  <span>Amount (LKR)</span>
                </div>
                <div className="divide-y divide-slate-200">
                  {payslip.epf > 0 && (
                    <div className="flex items-center justify-between px-3.5 py-2">
                      <span className="text-slate-700">EPF Employee Contribution (8%)</span>
                      <span className="font-mono font-semibold text-rose-700 tabular-nums">
                        {payslip.epf.toLocaleString("en-LK", { minimumFractionDigits: 2 })}
                      </span>
                    </div>
                  )}
                  {payslip.apit > 0 && (
                    <div className="flex items-center justify-between px-3.5 py-2">
                      <span className="text-slate-700">APIT Income Tax</span>
                      <span className="font-mono font-semibold text-rose-700 tabular-nums">
                        {payslip.apit.toLocaleString("en-LK", { minimumFractionDigits: 2 })}
                      </span>
                    </div>
                  )}
                  {advanceDeduction > 0 && (
                    <div className="flex items-center justify-between px-3.5 py-2">
                      <span className="text-slate-700">Salary Advance Recovery</span>
                      <span className="font-mono font-semibold text-rose-700 tabular-nums">
                        {advanceDeduction.toLocaleString("en-LK", { minimumFractionDigits: 2 })}
                      </span>
                    </div>
                  )}
                  {unpaidDeduction > 0 && (
                    <div className="flex items-center justify-between px-3.5 py-2">
                      <span className="text-slate-700">No-Pay / Unpaid Leave ({totalLeavesTaken}d)</span>
                      <span className="font-mono font-semibold text-rose-700 tabular-nums">
                        {unpaidDeduction.toLocaleString("en-LK", { minimumFractionDigits: 2 })}
                      </span>
                    </div>
                  )}
                  {shortDeduction > 0 && (
                    <div className="flex items-center justify-between px-3.5 py-2">
                      <span className="text-slate-700">Cash / Till Shortage</span>
                      <span className="font-mono font-semibold text-rose-700 tabular-nums">
                        {shortDeduction.toLocaleString("en-LK", { minimumFractionDigits: 2 })}
                      </span>
                    </div>
                  )}
                  {disciplinaryDeduction > 0 && (
                    <div className="flex items-center justify-between px-3.5 py-2">
                      <span className="text-slate-700">Disciplinary Deduction</span>
                      <span className="font-mono font-semibold text-rose-700 tabular-nums">
                        {disciplinaryDeduction.toLocaleString("en-LK", { minimumFractionDigits: 2 })}
                      </span>
                    </div>
                  )}
                  {deductions === 0 && (
                    <div className="px-3.5 py-3 text-slate-400 italic text-center">No deductions for this period.</div>
                  )}
                </div>
              </div>
              <div className="bg-slate-100 border-t-2 border-slate-300 px-3.5 py-2.5 flex items-center justify-between font-bold text-rose-800">
                <span className="uppercase text-[11px] tracking-wider">Total Deductions</span>
                <span className="font-mono text-sm tabular-nums">
                  LKR {deductions.toLocaleString("en-LK", { minimumFractionDigits: 2 })}
                </span>
              </div>
            </div>
          </div>

          {/* Employer Statutory Contributions Table */}
          <div className="border border-slate-300 rounded-lg overflow-hidden">
            <div className="bg-slate-100 border-b border-slate-300 px-3.5 py-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-700">
              Employer Statutory Contributions (EPF Act No. 15 of 1958 &amp; ETF Act No. 46 of 1980)
            </div>
            <div className="grid grid-cols-3 divide-x divide-slate-200 bg-white text-center">
              <div className="p-2.5">
                <span className="text-[10px] font-semibold text-slate-500 uppercase block">Employer EPF (12%)</span>
                <p className="font-mono font-bold text-slate-900 mt-0.5 tabular-nums">
                  LKR {epfEmployer.toLocaleString("en-LK", { minimumFractionDigits: 2 })}
                </p>
              </div>
              <div className="p-2.5">
                <span className="text-[10px] font-semibold text-slate-500 uppercase block">Employer ETF (3%)</span>
                <p className="font-mono font-bold text-slate-900 mt-0.5 tabular-nums">
                  LKR {etfEmployer.toLocaleString("en-LK", { minimumFractionDigits: 2 })}
                </p>
              </div>
              <div className="p-2.5">
                <span className="text-[10px] font-semibold text-slate-500 uppercase block">Total Employer Remittance</span>
                <p className="font-mono font-bold text-slate-900 mt-0.5 tabular-nums">
                  LKR {totalEmployerStatutory.toLocaleString("en-LK", { minimumFractionDigits: 2 })}
                </p>
              </div>
            </div>
          </div>

          {/* Net Payable Salary Summary */}
          <div className="p-4 rounded-lg bg-slate-50 text-slate-900 border-2 border-slate-800 space-y-2">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <div>
                <span className="text-[11px] font-bold uppercase tracking-widest text-slate-700 block">
                  Net Payable Salary
                </span>
                <p className="text-[11px] text-slate-500">Gross Earnings minus Total Deductions</p>
              </div>
              <span className="text-2xl sm:text-3xl font-bold font-mono text-slate-900 tabular-nums">
                LKR {payslip.net.toLocaleString("en-LK", { minimumFractionDigits: 2 })}
              </span>
            </div>
            <div className="pt-2 border-t border-slate-300 text-xs text-slate-700">
              <span className="font-semibold text-slate-900">Amount in Words: </span>
              {netInWords}
            </div>
          </div>

          {/* Official Verification & Signatory Footer */}
          <div className="pt-4 border-t border-slate-200 grid grid-cols-1 sm:grid-cols-3 gap-6 text-xs text-slate-600 items-end">
            <div className="sm:col-span-2">
              <p className="font-bold text-slate-800 mb-0.5">Official Verification</p>
              <p className="text-[11px] text-slate-500 leading-relaxed">
                This pay slip is electronically generated by {companyName} Payroll System under statutory compliance with Sri Lanka Labour Law.
                {isDemo ? " (Sample / Demo Pay Slip for preview)" : ""}
              </p>
            </div>
            <div className="text-right">
              <div className="border-b border-slate-400 w-44 ml-auto mb-1" />
              <p className="font-bold text-slate-800 text-xs">Authorized Signatory</p>
              <p className="text-[11px] font-mono text-slate-500">Issued: {issueDate}</p>
            </div>
          </div>
        </div>

        {/* Footer Actions Bar */}
        <div className="p-4 bg-slate-50 border-t border-slate-200 flex items-center justify-between gap-3 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-slate-800 text-xs font-semibold transition-colors cursor-pointer"
          >
            Close
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="flex items-center gap-1.5 px-4 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-slate-800 text-xs font-semibold transition-colors cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print Pay Slip</span>
            </button>

            <a
              href={
                isDemo
                  ? `/api/payroll/${payslip.id}/pdf?download=1&name=${encodeURIComponent(employeeName)}&title=${encodeURIComponent(employeeTitle)}&dept=${encodeURIComponent(employeeDept)}&month=${encodeURIComponent(payslip.month)}&year=${payslip.year}&basic=${payslip.basic}&allowances=${payslip.allowances}&qual=${qualificationAllowance}&bonus=${payslip.bonus}&ot=${payslip.overtime}&epf=${payslip.epf}&etf=${payslip.etf}&apit=${payslip.apit}&unpaidDays=${totalLeavesTaken}&unpaidDed=${unpaidDeduction}&net=${payslip.net}`
                  : `/api/payroll/${payslip.id}/pdf?download=1`
              }
              target="_blank"
              rel="noopener noreferrer"
              download={`Payslip_${payslip.month}_${payslip.year}.pdf`}
              className="flex items-center gap-1.5 bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold px-4 py-2 rounded-lg transition-colors cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Download A4 PDF</span>
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Main Page                                                           */
/* ------------------------------------------------------------------ */

import { useSearchParams } from "next/navigation";
import { Suspense } from "react";

const DEMO_PAYSLIPS: Payslip[] = [
  {
    id: "demo-2026-12",
    month: "December",
    year: 2026,
    basic: 125000,
    allowances: 25000,
    qualificationAllowance: 5000,
    bonus: 15000,
    overtime: 8500,
    epf: 10000,
    etf: 3750,
    apit: 4200,
    disciplinaryDeduction: 0,
    unpaidDays: 0,
    unpaidDeduction: 0,
    net: 164300,
    status: "Paid",
  },
  {
    id: "demo-2026-11",
    month: "November",
    year: 2026,
    basic: 125000,
    allowances: 25000,
    qualificationAllowance: 5000,
    bonus: 0,
    overtime: 6000,
    epf: 10000,
    etf: 3750,
    apit: 4200,
    disciplinaryDeduction: 0,
    unpaidDays: 0,
    unpaidDeduction: 0,
    net: 146800,
    status: "Paid",
  },
  {
    id: "demo-2026-10",
    month: "October",
    year: 2026,
    basic: 125000,
    allowances: 20000,
    qualificationAllowance: 5000,
    bonus: 5000,
    overtime: 4500,
    epf: 10000,
    etf: 3750,
    apit: 4200,
    disciplinaryDeduction: 0,
    unpaidDays: 1,
    unpaidDeduction: 4167,
    net: 141133,
    status: "Paid",
  },
];

function PayrollContent() {
  const { payslips, profile } = useStore();
  const displayPayslips = payslips.length > 0 ? payslips : DEMO_PAYSLIPS;
  const isUsingDemoPayslips = payslips.length === 0;
  const searchParams = useSearchParams();
  const targetId = searchParams.get("id");
  const brandColor = profile?.company?.brandColor;
  const palette = getBrandChartPalette(brandColor);

  const { toast } = useToast();
  const [selected, setSelected] = useState<Payslip | null>(null);
  const [showAdminCharts, setShowAdminCharts] = useState(true);
  const [bonusModalOpen, setBonusModalOpen] = useState(false);

  // HR Director Editing Modal state
  const [editingPayslip, setEditingPayslip] = useState<any | null>(null);
  const [editModalOpen, setEditModalOpen] = useState(false);

  // All employee payslips for HR Director
  const [allPayslips, setAllPayslips] = useState<any[]>([]);
  const [loadingAll, setLoadingAll] = useState(false);

  const now = new Date();
  const [cycleMonth, setCycleMonth] = useState(MONTH_NAMES[now.getMonth()]);
  const [cycleYear, setCycleYear] = useState(now.getFullYear());

  const latest = displayPayslips[0];
  const paidCount = displayPayslips.filter((p) => p.status === "Paid").length;
  const avgNet = displayPayslips.length ? Math.round(displayPayslips.reduce((s, p) => s + p.net, 0) / displayPayslips.length) : 0;
  const avgDeductions = displayPayslips.length
    ? Math.round(displayPayslips.reduce((s, p) => s + p.epf + p.etf + p.apit, 0) / displayPayslips.length)
    : 0;

  const isHrOrAdmin = profile.role === "hr_admin" || profile.role === "hr_director" || profile.role === "super_admin";

  const fetchAllPayslips = async () => {
    if (!isHrOrAdmin) return;
    setLoadingAll(true);
    try {
      const res = await fetch("/api/payroll?scope=all", { credentials: "include" });
      if (res.ok) {
        const data = await res.json();
        setAllPayslips(data.payslips || []);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoadingAll(false);
    }
  };

  useEffect(() => {
    fetchAllPayslips();
  }, [isHrOrAdmin, cycleMonth, cycleYear]);

  // Auto-open target payslip modal when targetId parameter is in URL
  useEffect(() => {
    if (!targetId) return;
    const match = payslips.find((p) => p.id === targetId) || allPayslips.find((p) => p.id === targetId);
    if (match) {
      setSelected(match);
    }
  }, [targetId, payslips, allPayslips]);

  const initialTab = searchParams.get("tab") === "salary-report" ? "salary-report" : "overview";
  const [activeTab, setActiveTab] = useState<"overview" | "salary-report">(initialTab);

  useEffect(() => {
    if (searchParams.get("tab") === "salary-report") {
      setActiveTab("salary-report");
    }
  }, [searchParams]);

  const historyChart = useMemo(
    () => [...displayPayslips].reverse().slice(-8).map((p) => ({ label: `${p.month.slice(0, 3)} ${p.year}`, value: p.net })),
    [displayPayslips]
  );

  const breakdownChart = useMemo(() => {
    if (!latest) return [];
    return [
      { label: "Basic", value: latest.basic },
      { label: "Allowances", value: latest.allowances },
      { label: "Bonus", value: latest.bonus },
      { label: "Overtime", value: latest.overtime },
      { label: "EPF", value: latest.epf },
      { label: "ETF", value: latest.etf },
      { label: "APIT", value: latest.apit },
    ].filter((d) => d.value > 0);
  }, [latest]);

  const cycleFilteredPayslips = useMemo(
    () => allPayslips.filter((p) => p.month === cycleMonth && p.year === cycleYear),
    [allPayslips, cycleMonth, cycleYear]
  );

  const demoEmployeePayslips = useMemo(() => {
    const empBase = [
      { id: "demo-emp-1", user_id: "mc0001", name: "Iresha Prabhanjali", title: "HR Director", dept: "Human Resources", basic: 165000, allowances: 35000, qual: 10000, bonus: 20000, ot: 0, epf: 13200, etf: 4950, apit: 8500, unpaidDays: 0, unpaidDed: 0, net: 208300 },
      { id: "demo-emp-2", user_id: "mc0002", name: "Sahasra Deshan", title: "Creative Lead", dept: "META CRAZE", basic: 125000, allowances: 25000, qual: 5000, bonus: 15000, ot: 8500, epf: 10000, etf: 3750, apit: 4200, unpaidDays: 0, unpaidDed: 0, net: 164300 },
      { id: "demo-emp-3", user_id: "mc0003", name: "Imadu Deshan", title: "Production Executive", dept: "Media & Production", basic: 95000, allowances: 18000, qual: 0, bonus: 5000, ot: 6500, epf: 7600, etf: 2850, apit: 1800, unpaidDays: 1, unpaidDed: 3167, net: 111933 },
      { id: "demo-emp-4", user_id: "mc0004", name: "Thamindu Bandara", title: "Marketing Specialist", dept: "Marketing", basic: 105000, allowances: 20000, qual: 5000, bonus: 10000, ot: 4000, epf: 8400, etf: 3150, apit: 2500, unpaidDays: 0, unpaidDed: 0, net: 133100 },
    ];
    return empBase.map((e) => ({
      id: e.id,
      user_id: e.user_id,
      month: cycleMonth,
      year: cycleYear,
      basic: e.basic,
      allowances: e.allowances,
      qualificationAllowance: e.qual,
      qualification_allowance: e.qual,
      bonus: e.bonus,
      overtime: e.ot,
      epf: e.epf,
      etf: e.etf,
      apit: e.apit,
      disciplinaryDeduction: 0,
      unpaidDays: e.unpaidDays,
      unpaid_days: e.unpaidDays,
      unpaidDeduction: e.unpaidDed,
      unpaid_deduction: e.unpaidDed,
      net: e.net,
      status: "Paid" as const,
      approval_status: "finalized",
      employee: { name: e.name, title: e.title, department: e.dept },
    }));
  }, [cycleMonth, cycleYear]);

  const displayedCyclePayslips = cycleFilteredPayslips.length > 0 ? cycleFilteredPayslips : demoEmployeePayslips;
  const isUsingDemoEmployeePayslips = cycleFilteredPayslips.length === 0;

  return (
    <AppShell>
      {/* ---- Main Navigation Tab Bar ---- */}
      <div className="flex items-center justify-between gap-4 border-b border-slate-200 pb-3 mb-6 flex-wrap">
        <div className="flex items-center gap-2 bg-slate-100/80 p-1 rounded-2xl ring-1 ring-slate-200">
          <button
            type="button"
            onClick={() => setActiveTab("overview")}
            className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
              activeTab === "overview"
                ? "bg-white text-slate-900 shadow-xs ring-1 ring-slate-200"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            <Wallet className="w-4 h-4 text-indigo-600" />
            Payroll Overview &amp; Invoices
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("salary-report")}
            className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
              activeTab === "salary-report"
                ? "bg-white text-slate-900 shadow-xs ring-1 ring-slate-200"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            <ScrollText className="w-4 h-4 text-emerald-600" />
            Salary &amp; Attendance Report
          </button>
        </div>

        {isHrOrAdmin && activeTab === "overview" && (
          <button
            onClick={() => setBonusModalOpen(true)}
            className="flex items-center gap-1.5 bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold px-3.5 py-2 rounded-lg transition-colors cursor-pointer"
          >
            <Gift className="w-3.5 h-3.5" /> Add Allowance / Bonus
          </button>
        )}
      </div>

      {activeTab === "salary-report" ? (
        <SalaryReportView
          payslips={allPayslips.length > 0 ? allPayslips : (payslips as any[])}
          month={cycleMonth}
          year={cycleYear}
          onMonthYearChange={(m, y) => {
            setCycleMonth(m);
            setCycleYear(y);
          }}
          onRefresh={fetchAllPayslips}
          onSelectPayslip={(p) => setSelected(p)}
          onEditPayslip={(p) => {
            setEditingPayslip(p);
            setEditModalOpen(true);
          }}
          isHrOrAdmin={isHrOrAdmin}
        />
      ) : (
        <div className="space-y-6">
          {/* ---- Admin: Process payroll ---- */}
          {isHrOrAdmin && (
            <div className="space-y-4">
              <AdminPayrollSync
                canFinalize={profile.role === "hr_director" || profile.role === "super_admin"}
                month={cycleMonth} year={cycleYear}
                onMonthYearChange={(m, y) => { setCycleMonth(m); setCycleYear(y); }}
                onRefresh={fetchAllPayslips}
              />

              {/* HR Director Individual Employee Salary & Invoice Table */}
              <div className="bg-white rounded-xl p-5 shadow-sm border border-slate-200 space-y-4">
            <div className="flex items-center justify-between flex-wrap gap-3 pb-3 border-b border-slate-100">
              <div>
                <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                  <FileText className="w-4 h-4 text-blue-600" /> Employee Salary Invoices &amp; Processing
                  {isUsingDemoEmployeePayslips && (
                    <span className="text-[11px] font-medium px-2 py-0.5 rounded bg-blue-50 text-blue-700 border border-blue-200">
                      Demo Samples
                    </span>
                  )}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Edit base salary, allowances, bonus, deductions, and deliver PDF invoices.
                </p>
              </div>

              <button
                onClick={async () => {
                  const res = await fetch("/api/payroll", {
                    method: "PATCH",
                    credentials: "include",
                    headers: csrfHeaders(),
                    body: JSON.stringify({ month: cycleMonth, year: cycleYear }),
                  });
                  if (res.ok) {
                    toast({
                      variant: "success",
                      title: "All Invoices Sent to Employees",
                      description: `Finalized & issued salary invoices for ${cycleMonth} ${cycleYear}.`,
                    });
                    fetchAllPayslips();
                  } else {
                    toast({ variant: "error", title: "Could not finalize invoices" });
                  }
                }}
                className="inline-flex items-center gap-1.5 text-xs font-semibold px-3.5 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white transition-colors cursor-pointer"
              >
                <Send className="w-3.5 h-3.5" /> Send Finalized Invoices ({cycleMonth} {cycleYear})
              </button>
            </div>

            {loadingAll ? (
              <div className="py-8 text-center text-slate-400">
                <Loader2 className="w-5 h-5 animate-spin mx-auto mb-2 text-indigo-600" /> Loading employee payroll records...
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-500 font-semibold uppercase text-[10px] tracking-wider bg-slate-50">
                      <th className="py-3 px-4 rounded-l-xl">Employee</th>
                      <th className="py-3 px-4">Cycle</th>
                      <th className="py-3 px-4">Basic Salary</th>
                      <th className="py-3 px-4">Allowances &amp; Bonus</th>
                      <th className="py-3 px-4 text-rose-600">Half-Day / Leave Deduction</th>
                      <th className="py-3 px-4">Net Payable</th>
                      <th className="py-3 px-4">Invoice Status</th>
                      <th className="py-3 px-4 text-right rounded-r-xl">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {displayedCyclePayslips.map((p) => {
                      const empName = p.employee?.name || "Employee";
                      const isFinalized = p.approval_status === "finalized" || p.status === "Paid";
                      return (
                        <tr key={p.id} className="hover:bg-slate-50/80 transition-colors">
                          <td className="py-3.5 px-4 font-bold text-slate-900">
                            {empName}
                            <div className="text-[11px] font-normal text-slate-500">{p.employee?.department || "General"}</div>
                          </td>
                          <td className="py-3.5 px-4 text-slate-700 font-semibold">{p.month} {p.year}</td>
                          <td className="py-3.5 px-4 font-semibold text-slate-800">LKR {Number(p.basic).toLocaleString()}</td>
                          <td className="py-3.5 px-4 text-emerald-600 font-semibold">
                            + LKR {(Number(p.allowances || 0) + Number(p.bonus || 0) + Number(p.overtime || 0)).toLocaleString()}
                          </td>
                          <td className="py-3.5 px-4 text-rose-600 font-semibold">
                            − LKR {Number(p.unpaid_deduction || 0).toLocaleString()}
                            {Number(p.unpaid_days || 0) > 0 && (
                              <span className="text-[10px] text-slate-400 block font-normal">({p.unpaid_days} day(s))</span>
                            )}
                          </td>
                          <td className="py-3.5 px-4 font-extrabold text-slate-900">LKR {Number(p.net).toLocaleString()}</td>
                          <td className="py-3.5 px-4">
                            <span className={`inline-flex items-center gap-1 text-[10px] font-extrabold px-2.5 py-1 rounded-full ${
                              isFinalized ? "bg-emerald-100 text-emerald-800" : "bg-amber-100 text-amber-800"
                            }`}>
                              {isFinalized ? "Finalized & Delivered" : "Draft / Pending HR"}
                            </span>
                          </td>
                          <td className="py-3.5 px-4 text-right">
                            <div className="flex items-center justify-end gap-1.5">
                              {!isFinalized && (
                                <button
                                  onClick={() => {
                                    setEditingPayslip(p);
                                    setEditModalOpen(true);
                                  }}
                                  className="px-2.5 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold transition-colors inline-flex items-center gap-1"
                                >
                                  <Edit3 className="w-3.5 h-3.5" /> Edit
                                </button>
                              )}
                              <button
                                onClick={() => setSelected(p)}
                                className="px-2.5 py-1.5 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-xs font-bold transition-colors inline-flex items-center gap-1"
                              >
                                <FileText className="w-3.5 h-3.5" /> PDF Invoice
                              </button>
                              {!isFinalized && (
                                <button
                                  onClick={async () => {
                                    const res = await fetch(`/api/payroll/${p.id}`, {
                                      method: "PATCH",
                                      credentials: "include",
                                      headers: csrfHeaders(),
                                      body: JSON.stringify({ send_invoice: true }),
                                    });
                                    if (res.ok) {
                                      toast({
                                        variant: "success",
                                        title: "Invoice Sent to Employee",
                                        description: `Sent finalized invoice to ${empName}.`,
                                      });
                                      fetchAllPayslips();
                                    }
                                  }}
                                  className="px-2.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition-colors inline-flex items-center gap-1"
                                >
                                  <Send className="w-3.5 h-3.5" /> Send Invoice
                                </button>
                              )}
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
            </div>
          )}




      {/* ---- Admin analytics charts ---- */}
      {isHrOrAdmin && (
        <div className="rounded-xl overflow-hidden">
          <button
            onClick={() => setShowAdminCharts((v) => !v)}
            className="w-full flex items-center justify-between px-5 py-3.5 bg-slate-800 hover:bg-slate-900 text-white font-semibold text-sm rounded-xl transition-colors cursor-pointer"
          >
            <div className="flex items-center gap-2">
              <BarChart3 className="w-4 h-4" />
              Payroll Analytics — {cycleMonth} {cycleYear}
            </div>
            {showAdminCharts ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </button>
          {showAdminCharts && (
            <div className="pt-4">
              <AdminPayrollCharts month={cycleMonth} year={cycleYear} brandColor={brandColor} />
            </div>
          )}
        </div>
      )}

      {/* ---- Personal metric cards ---- */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <MetricCard label="Latest net pay" value={latest ? `LKR ${latest.net.toLocaleString()}` : "—"}
          sub={latest ? `Basic: LKR ${latest.basic.toLocaleString()} · ${latest.month} ${latest.year}` : "No payslips yet"} delta="Most recent cycle"
          progress={100} gradient="bg-slate-800"
          accent="border-t-slate-800" icon={Wallet} />
        <MetricCard label="Paid payslips" value={`${paidCount} / ${displayPayslips.length}`} sub="All time"
          delta={paidCount === displayPayslips.length && displayPayslips.length > 0 ? "Fully settled" : "Some pending"}
          progress={displayPayslips.length ? (paidCount / displayPayslips.length) * 100 : 0}
          gradient="bg-emerald-600"
          accent="border-t-emerald-600" icon={CheckCircle2} />
        <MetricCard label="Average net pay" value={`LKR ${avgNet.toLocaleString()}`} sub="Across your history"
          delta="Rolling average" progress={100} gradient="bg-blue-600"
          accent="border-t-blue-600" icon={TrendingUp} />
        <MetricCard label="Avg. deductions" value={`LKR ${avgDeductions.toLocaleString()}`} sub="EPF + ETF + APIT"
          delta="Per cycle" progress={100} gradient="bg-amber-600"
          accent="border-t-amber-600" icon={Landmark} />
      </div>

      {/* ---- Personal charts: heartbeat trend + breakdown bar ---- */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
        <div className="bg-white rounded-xl p-5 shadow-sm border border-slate-200 border-t-4 border-t-blue-600">
          <p className="font-semibold text-slate-900 mb-1">Net pay pulse</p>
          <p className="text-xs text-slate-500 mb-2">Last {historyChart.length || 0} pay cycles</p>
          <HeartbeatTrend data={historyChart} color={palette[0]} valueFormatter={(v) => `LKR ${Number(v).toLocaleString()}`} height={190} gradientId="netPayPulse" />
        </div>
        <div className="bg-white rounded-xl p-5 shadow-sm border border-slate-200 border-t-4 border-t-indigo-600">
          <p className="font-semibold text-slate-900 mb-1 flex items-center gap-2">
            <PiggyBank className="w-4 h-4 text-indigo-600" /> Latest payslip breakdown
          </p>
          <p className="text-xs text-slate-500 mb-2">Earnings and deductions, most recent cycle</p>
          <MiniBarChart data={breakdownChart} height={190} valueFormatter={(v) => `LKR ${Number(v).toLocaleString()}`} />
        </div>
      </div>

      {/* ---- Payslips list ---- */}
      <div className="bg-white rounded-xl p-5 shadow-sm border border-slate-200 border-t-4 border-t-slate-700">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <p className="font-semibold text-slate-900">Payslips</p>
            {isUsingDemoPayslips && (
              <span className="text-[11px] font-medium px-2 py-0.5 rounded bg-blue-50 text-blue-700 border border-blue-200">
                Demo Samples
              </span>
            )}
          </div>
          <span className="text-xs text-slate-400">{displayPayslips.length} records</span>
        </div>
        <div className="space-y-2">
          {displayPayslips.map((p) => (
            <button key={p.id} onClick={() => setSelected(p)}
              className="w-full flex items-center justify-between gap-4 p-3.5 rounded-lg border border-slate-200 hover:border-blue-300 hover:bg-slate-50 transition-colors duration-150 text-left group cursor-pointer">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-lg bg-slate-100 flex items-center justify-center shrink-0">
                  <ReceiptText className="w-4 h-4 text-slate-600" />
                </div>
                <div>
                  <p className="text-sm font-semibold text-slate-900">{p.month} {p.year}</p>
                  <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                    Basic: LKR {p.basic.toLocaleString()} · Net Pay: <strong className="text-slate-800">LKR {p.net.toLocaleString()}</strong>
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <span className={`text-xs font-medium px-2.5 py-1 rounded ${p.status === "Paid" ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-700"}`}>
                  {p.status}
                </span>
                {!p.id.startsWith("demo-") && (
                  <div className="flex items-center gap-1.5 opacity-0 group-hover:opacity-100 transition-opacity duration-150">
                    <a href={`/api/payroll/${p.id}/pdf`} onClick={(e) => e.stopPropagation()}
                      className="w-7 h-7 rounded-lg bg-slate-100 hover:bg-slate-200 flex items-center justify-center transition-colors duration-150" title="Download PDF">
                      <Download className="w-3.5 h-3.5 text-slate-700" />
                    </a>
                    <a href={`/api/payroll/${p.id}/pdf?invoice=true`} onClick={(e) => e.stopPropagation()}
                      className="w-7 h-7 rounded-lg bg-slate-100 hover:bg-slate-200 flex items-center justify-center transition-colors duration-150" title="Export Invoice">
                      <FileText className="w-3.5 h-3.5 text-slate-700" />
                    </a>
                  </div>
                )}
              </div>
            </button>
          ))}
        </div>
      </div>
      </div>
      )}

      {/* ---- Payslip detail modal ---- */}
      {selected && <PayslipModal payslip={selected} onClose={() => setSelected(null)} />}

      {/* ---- Allowance & Bonus Modal ---- */}
      <AddAllowanceBonusModal
        open={bonusModalOpen}
        onClose={() => setBonusModalOpen(false)}
        onSuccess={() => {
          fetchAllPayslips();
        }}
      />

      {/* ---- HR Director Edit Employee Payroll Modal ---- */}
      <EditEmployeePayrollModal
        open={editModalOpen}
        payslip={editingPayslip}
        onClose={() => {
          setEditModalOpen(false);
          setEditingPayslip(null);
        }}
        onSuccess={() => {
          fetchAllPayslips();
        }}
      />
    </AppShell>
  );
}

export default function PayrollPage() {
  return (
    <Suspense fallback={<div className="p-8 text-center text-sm text-slate-400 font-medium bg-white rounded-3xl border border-slate-100">Loading payroll dashboard...</div>}>
      <PayrollContent />
    </Suspense>
  );
}
