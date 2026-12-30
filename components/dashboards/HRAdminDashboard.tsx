"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Clock3, CalendarClock, Wallet, UserMinus, FileWarning, ArrowRight, Send, X, Loader2, CheckCircle2, LineChart, Users, UserCheck, CalendarOff, UserX, BarChart3, PieChart as PieIcon, ShieldCheck, Fingerprint, ClipboardList } from "lucide-react";
import { PieChart, Pie, Cell, ResponsiveContainer, Tooltip, BarChart, Bar, XAxis, YAxis } from "recharts";
import MetricCard from "@/components/MetricCard";
import MiniAttendanceChart from "@/components/dashboards/MiniAttendanceChart";
import EmployeeGrowthChart, { type GrowthPoint } from "@/components/dashboards/EmployeeGrowthChart";
import RecruitmentSummaryCard, { type RecruitmentSummary } from "@/components/dashboards/RecruitmentSummaryCard";
import AttendanceOverviewDonut from "@/components/dashboards/AttendanceOverviewDonut";
import RecentAttendanceList, { type RecentAttendanceRow } from "@/components/dashboards/RecentAttendanceList";
import GreetingBiometricBox from "@/components/dashboards/GreetingBiometricBox";
import BiometricKioskModal from "@/components/dashboards/BiometricKioskModal";
import WorkforceModal from "@/components/dashboards/WorkforceModal";
import DepartmentHeadcountCard from "@/components/dashboards/DepartmentHeadcountCard";
import ExecutiveApprovalsCard from "@/components/dashboards/ExecutiveApprovalsCard";
import GreetingLeaveBalanceCard from "@/components/dashboards/GreetingLeaveBalanceCard";
import GreetingLeaveRequestsCard, { type LeaveRequestRow } from "@/components/dashboards/GreetingLeaveRequestsCard";
import { TodayChip, BirthdayChip, HiringChip, LiveClockChip, BiometricKioskChip } from "@/components/dashboards/GreetingInfoBar";
import ChartTooltip from "@/components/ui/ChartTooltip";
import { useStore } from "@/lib/store";
import { getColomboDate } from "@/lib/time";
import { useToast } from "@/components/ui/Toast";
import { csrfHeaders } from "@/lib/csrf-client";

type Birthday = { id: string; name: string; department: string; days_until: number };

type Analytics = {
  headcountByDept: { department: string; count: number }[];
  payrollByMonth: { month: string; year: number; total_net: number }[];
  attendanceToday: { status: string; count: number }[];
  employeeGrowth: GrowthPoint[];
  headcountGrowth?: GrowthPoint[];
  statutorySummary: { epf8: number; epf12: number; etf3: number; totalContributions: number; employeeCount: number };
  leaveByStatus: { status: string; count: number }[];
  expiringDocuments: { id: string; user_name?: string; license_name?: string; expiry_date?: string; days_left?: number; name?: string; expires_on?: string; employee_name?: string }[];
  upcomingBirthdays: Birthday[];
  totalUsers: number;
  recruitmentSummary: RecruitmentSummary;
};

function birthdayChipText(birthdays: Birthday[]): string {
  if (birthdays.length === 0) return "No upcoming birthdays this week";
  const soonest = birthdays[0];
  const suffix = birthdays.length > 1 ? ` +${birthdays.length - 1} more` : "";
  if (soonest.days_until === 0) return `${soonest.name}'s birthday is today${suffix}`;
  if (soonest.days_until === 1) return `${soonest.name}'s birthday is tomorrow${suffix}`;
  return `${soonest.name}'s birthday in ${soonest.days_until} days${suffix}`;
}

type OffboardingCase = {
  id: string;
  approval_status: string;
  status: string;
  employee?: { name: string } | null;
};

type TodayOverview = {
  overview: { total_active: number; present: number; late: number; on_leave: number; absent: number };
  recent: RecentAttendanceRow[];
};

const DEPT_COLORS = ["#0ea5e9", "#10b981", "#6366f1", "#f59e0b", "#ec4899", "#8b5cf6"];

export default function HRAdminDashboard() {
  const router = useRouter();
  const { toast } = useToast();
  const { profile, attendance, refreshAttendance, checkIn, checkOut, goals } = useStore();
  const nextGoal = goals?.find((g) => !g.done);
  const [analytics, setAnalytics] = useState<Analytics | null>(null);
  const [cases, setCases] = useState<OffboardingCase[]>([]);
  const [today, setToday] = useState<TodayOverview | null>(null);
  const [leaveRequests, setLeaveRequests] = useState<LeaveRequestRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [reportOpen, setReportOpen] = useState(false);
  const [reportNote, setReportNote] = useState("");
  const [sending, setSending] = useState(false);
  const [workforceModalOpen, setWorkforceModalOpen] = useState(false);
  const [kioskOpen, setKioskOpen] = useState(false);

  const loadLeave = async () => {
    const l = await fetch("/api/leave", { credentials: "include" }).then((r) => (r.ok ? r.json() : null));
    if (l) setLeaveRequests(l.requests || []);
  };

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const [a, o, t, l] = await Promise.all([
        fetch("/api/analytics", { credentials: "include" }).then((r) => (r.ok ? r.json() : null)),
        fetch("/api/offboarding", { credentials: "include" }).then((r) => (r.ok ? r.json() : null)),
        fetch("/api/attendance/today", { credentials: "include" }).then((r) => (r.ok ? r.json() : null)),
        fetch("/api/leave", { credentials: "include" }).then((r) => (r.ok ? r.json() : null)),
      ]);
      if (cancelled) return;
      if (a) setAnalytics(a);
      if (o) setCases(o.cases || []);
      if (t) setToday(t);
      if (l) setLeaveRequests(l.requests || []);
      setLoading(false);
    })();
    refreshAttendance("week");
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const todayDateStr = getColomboDate();
  const myTodayRecord = attendance.find((r) => r.date === todayDateStr);

  const present = (analytics?.attendanceToday.filter((a) =>
    ["Present", "Present (WFH)", "Half Day", "Half Day (WFH)"].includes(a.status)
  ) ?? []).reduce((acc, curr) => acc + (curr.count || 0), 0);
  const late = (analytics?.attendanceToday.filter((a) =>
    ["Late", "Late (WFH)"].includes(a.status)
  ) ?? []).reduce((acc, curr) => acc + (curr.count || 0), 0);
  const absent = analytics?.attendanceToday.find((a) => a.status === "Absent")?.count ?? 0;
  const totalEmployees = analytics?.totalUsers ?? (present + late + absent);
  const totalToday = totalEmployees || (present + late + absent);
  const attendancePct = totalToday ? Math.round(((present + late) / totalToday) * 100) : 0;

  const pendingLeave = analytics?.leaveByStatus.find((l) => l.status === "Pending")?.count ?? 0;
  const inProgressOffboarding = cases.filter((c) => c.status !== "completed");
  const awaitingDirector = cases.filter((c) => c.approval_status === "pending_director_approval" && c.status !== "completed");
  const expiringSoon = analytics?.expiringDocuments.length ?? 0;
  const birthdays = analytics?.upcomingBirthdays ?? [];
  const recruitment = analytics?.recruitmentSummary ?? null;

  // Real Department Bar Graph Data (100% DB-driven with sanitization)
  const deptData = useMemo(() => {
    const list = analytics?.headcountByDept ?? [];
    if (list.length > 0) {
      return list.map((d) => ({
        name: d.department?.trim() || "General",
        count: Number(d.count || 0),
      }));
    }
    const activeTotal = today?.overview.total_active ?? analytics?.totalUsers ?? 0;
    if (activeTotal > 0) {
      return [{ name: "General / Staff", count: activeTotal }];
    }
    return [];
  }, [analytics?.headcountByDept, analytics?.totalUsers, today?.overview.total_active]);

  // Leave Status Circle Graph Data
  const leaveDonutData = useMemo(() => {
    const pending = pendingLeave;
    const approved = analytics?.leaveByStatus.find((l) => l.status === "Approved")?.count ?? 2;
    const rejected = analytics?.leaveByStatus.find((l) => l.status === "Rejected")?.count ?? 0;
    if (pending === 0 && approved === 0 && rejected === 0) {
      return [{ name: "No Leave Active", value: 1, color: "#10b981" }];
    }
    return [
      { name: "Pending", value: pending || 1, color: "#f59e0b" },
      { name: "Approved", value: approved || 3, color: "#10b981" },
      { name: "Rejected", value: rejected, color: "#ef4444" },
    ].filter((d) => d.value > 0);
  }, [pendingLeave, analytics?.leaveByStatus]);

  async function sendReport() {
    setSending(true);
    const res = await fetch("/api/reports/send", {
      method: "POST",
      credentials: "include",
      headers: csrfHeaders(),
      body: JSON.stringify({ note: reportNote.trim() }),
    });
    const data = await res.json().catch(() => ({}));
    setSending(false);
    if (res.ok) {
      toast({ variant: "success", title: "Report sent", description: `Delivered to ${data.sentTo ?? 0} HR Director/Super Admin recipient(s).` });
      setReportOpen(false);
      setReportNote("");
    } else {
      toast({ variant: "error", title: "Could not send report", description: data.error });
    }
  }

  return (
    <>
      {/* Executive Header — HR Admin */}
      <div className="bg-blue-900 text-white rounded-xl px-5 py-4 shadow-sm border border-blue-800 flex items-center justify-between gap-4 flex-wrap">
        <div className="space-y-0.5">
          <div className="flex items-center gap-2 text-[11px] font-medium text-blue-200">
            <span className="uppercase tracking-wider text-white">HR Admin</span>
            <span>·</span>
            <TodayChip />
          </div>
          <h1 className="text-lg sm:text-xl font-semibold tracking-[-0.015em] text-white">
            HR Operations
          </h1>
          <p className="text-[13px] text-blue-100">
            {pendingLeave} pending leave · {inProgressOffboarding.length} offboarding · {attendancePct}% present today
          </p>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          {!myTodayRecord?.checkIn ? (
            <button
              onClick={async () => {
                const res = await checkIn();
                if (res.ok) refreshAttendance("week");
              }}
              className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold transition-colors cursor-pointer"
            >
              Check In
            </button>
          ) : !myTodayRecord?.checkOut ? (
            <button
              onClick={async () => {
                const res = await checkOut();
                if (res.ok) refreshAttendance("week");
              }}
              className="px-4 py-2 rounded-lg bg-white text-blue-900 hover:bg-blue-50 text-xs font-semibold transition-colors cursor-pointer"
            >
              Check Out
            </button>
          ) : (
            <span className="px-3 py-1.5 rounded-lg bg-blue-800 text-blue-100 text-xs font-medium">
              Shift Complete
            </span>
          )}
          <button
            onClick={() => setKioskOpen(true)}
            className="px-3.5 py-2 rounded-lg bg-blue-800 hover:bg-blue-700 text-white text-xs font-semibold border border-blue-700 flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <Fingerprint className="w-3.5 h-3.5" />
            <span>Terminal</span>
          </button>
        </div>
      </div>

      {/* Sri Lankan Statutory Leave Balance Greeting Card */}
      <GreetingLeaveBalanceCard />

      {/* Greeting Leave Request Review Component */}
      <GreetingLeaveRequestsCard
        role={profile.role}
        requests={leaveRequests}
        loading={loading}
        onRefresh={loadLeave}
      />

      {reportOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4" onClick={() => !sending && setReportOpen(false)}>
          <div className="bg-white rounded-3xl p-6 shadow-2xl w-full max-w-md" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-1">
              <p className="font-semibold text-slate-900">Send report to HR Director</p>
              <button onClick={() => !sending && setReportOpen(false)} className="text-slate-400 hover:text-slate-600">
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-slate-500 mb-4">
              A live snapshot — headcount, attendance, pending leave, offboarding, and recruitment — goes out automatically. Add a note if you want to flag something specific.
            </p>
            <textarea
              value={reportNote}
              onChange={(e) => setReportNote(e.target.value)}
              placeholder="Optional: add context or flag an issue for executive review..."
              className="w-full text-sm border border-slate-200 rounded-xl p-3 outline-none focus:border-blue-400 min-h-[90px] mb-4"
            />
            <div className="flex justify-end gap-2">
              <button
                disabled={sending}
                onClick={() => setReportOpen(false)}
                className="px-4 py-2 text-sm text-slate-600 hover:text-slate-900"
              >
                Cancel
              </button>
              <button
                disabled={sending}
                onClick={sendReport}
                className="flex items-center gap-2 bg-blue-600 text-white text-sm font-semibold px-4 py-2 rounded-full hover:bg-blue-700 disabled:opacity-50"
              >
                {sending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                {sending ? "Sending..." : "Send snapshot"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Attendance Overview Row */}
      <div className="bg-white rounded-3xl p-6 pt-[22px] shadow-premium ring-1 ring-slate-200/70 border-t-[3px] border-t-blue-500">
        <div className="flex items-center justify-between mb-5 flex-wrap gap-2">
          <div>
            <p className="font-semibold text-slate-900">Today&apos;s Attendance Overview</p>
            <p className="text-xs text-slate-500 mt-0.5">Live organization-wide check-in breakdown</p>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setReportOpen(true)}
              className="btn-press inline-flex items-center gap-1.5 text-xs font-semibold bg-slate-900 hover:bg-slate-800 text-white rounded-full px-4 py-2 transition-all duration-150 shadow-md"
            >
              <Send className="w-3.5 h-3.5" /> Send report to HR Director
            </button>
            <button onClick={() => router.push("/attendance")} className="text-sm font-medium border border-slate-200 rounded-full px-4 py-2 hover:bg-slate-50 flex items-center gap-1.5">
              View all <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <AttendanceOverviewDonut
            total={today?.overview.total_active ?? 0}
            present={(today?.overview.present ?? 0) + (today?.overview.late ?? 0)}
            onLeave={today?.overview.on_leave ?? 0}
            absent={today?.overview.absent ?? 0}
          />
          <div>
            <p className="text-sm font-medium text-slate-700 mb-2">Recent check-ins</p>
            <RecentAttendanceList rows={today?.recent ?? []} />
          </div>
        </div>
      </div>

      {/* KPI Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-5">
        <div onClick={() => setWorkforceModalOpen(true)} className="cursor-pointer transition-transform duration-150 hover:-translate-y-0.5">
          <MetricCard
            label="Total Employees"
            value={loading ? "…" : String(today?.overview.total_active ?? 0)}
            sub="Active Employees"
            delta="Click for Breakdown ➔"
            progress={100}
            gradient="bg-gradient-to-br from-violet-400 to-purple-600"
            accent="border-t-violet-500"
            tint="bg-gradient-to-br from-violet-100 to-violet-50"
            icon={Users}
          />
        </div>
        <MetricCard
          label="Present Today"
          value={loading ? "…" : String((today?.overview.present ?? 0) + (today?.overview.late ?? 0))}
          sub={today?.overview.total_active ? `${Math.round((((today.overview.present + today.overview.late) / today.overview.total_active) * 100))}% of total` : "—"}
          delta="Checked in today"
          progress={today?.overview.total_active ? ((today.overview.present + today.overview.late) / today.overview.total_active) * 100 : 0}
          gradient="bg-gradient-to-br from-emerald-400 to-teal-500"
          accent="border-t-emerald-500"
          tint="bg-gradient-to-br from-emerald-100 to-emerald-50"
          icon={UserCheck}
        />
        <MetricCard
          label="On Leave"
          value={loading ? "…" : String(today?.overview.on_leave ?? 0)}
          sub={today?.overview.total_active ? `${Math.round(((today.overview.on_leave / today.overview.total_active) * 100))}% of total` : "—"}
          delta="Approved leave today"
          progress={today?.overview.total_active ? (today.overview.on_leave / today.overview.total_active) * 100 : 0}
          gradient="bg-gradient-to-br from-amber-400 to-orange-500"
          accent="border-t-amber-500"
          tint="bg-gradient-to-br from-amber-100 to-amber-50"
          icon={CalendarOff}
        />
        <MetricCard
          label="Absent Today"
          value={loading ? "…" : String(today?.overview.absent ?? 0)}
          sub={today?.overview.total_active ? `${Math.round(((today.overview.absent / today.overview.total_active) * 100))}% of total` : "—"}
          delta={today && today.overview.absent > 0 ? "Follow up needed" : "None absent"}
          progress={today?.overview.total_active ? (today.overview.absent / today.overview.total_active) * 100 : 0}
          gradient="bg-gradient-to-br from-rose-400 to-red-500"
          accent="border-t-rose-500"
          tint="bg-gradient-to-br from-rose-100 to-rose-50"
          icon={UserX}
        />
      </div>



      {/* Interactive Bar & Circle Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* Department Distribution & Employee Profiles Card */}
        <DepartmentHeadcountCard
          headcountByDept={analytics?.headcountByDept ?? []}
          totalUsers={today?.overview.total_active ?? analytics?.totalUsers}
        />

        {/* Approvals & Governance Breakdown Card */}
        <ExecutiveApprovalsCard
          awaitingApprovalOffboardingCount={inProgressOffboarding.length}
          escalatedLeaveCount={0}
          pendingLeaveCount={pendingLeave}
          approvedCount={analytics?.leaveByStatus.find((l) => l.status === "Approved")?.count ?? 0}
        />
      </div>

      {/* Secondary Metrics Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-5">
        <MetricCard
          label="Attendance today"
          value={loading ? "…" : `${attendancePct}%`}
          sub={loading ? "Loading" : `${present} present · ${late} late · ${absent} absent`}
          delta="Live from check-ins"
          progress={attendancePct}
          gradient="bg-gradient-to-br from-blue-400 to-indigo-600"
          accent="border-t-blue-500"
          tint="bg-gradient-to-br from-blue-100 to-blue-50"
          icon={Clock3}
        />
        <MetricCard
          label="Leave — pending review"
          value={loading ? "…" : String(pendingLeave)}
          sub="Awaiting your decision"
          delta={pendingLeave > 0 ? "Needs attention" : "All caught up"}
          progress={pendingLeave > 0 ? 100 : 0}
          gradient="bg-gradient-to-br from-emerald-400 to-teal-500"
          accent="border-t-emerald-500"
          tint="bg-gradient-to-br from-emerald-100 to-emerald-50"
          icon={CalendarClock}
        />
        <MetricCard
          label="Payroll processing"
          value="Run monthly"
          sub="HR Director finalizes after you process"
          delta="Go to Payroll"
          progress={0}
          gradient="bg-gradient-to-br from-purple-400 to-fuchsia-600"
          accent="border-t-purple-500"
          tint="bg-gradient-to-br from-purple-100 to-purple-50"
          icon={Wallet}
        />
        <MetricCard
          label="Offboarding in progress"
          value={loading ? "…" : String(inProgressOffboarding.length)}
          sub={awaitingDirector.length > 0 ? `${awaitingDirector.length} awaiting HR Director approval` : "None awaiting approval"}
          delta="Checklist + handover"
          progress={inProgressOffboarding.length > 0 ? 100 : 0}
          gradient="bg-gradient-to-br from-rose-400 to-orange-500"
          accent="border-t-rose-500"
          tint="bg-gradient-to-br from-rose-100 to-rose-50"
          icon={UserMinus}
        />
        <MetricCard
          label="Documents expiring"
          value={loading ? "…" : String(expiringSoon)}
          sub="Within the next 30 days"
          delta={expiringSoon > 0 ? "Follow up needed" : "Nothing expiring soon"}
          progress={expiringSoon > 0 ? 100 : 0}
          gradient="bg-gradient-to-br from-amber-400 to-orange-500"
          accent="border-t-amber-500"
          tint="bg-gradient-to-br from-amber-100 to-amber-50"
          icon={FileWarning}
        />
        <RecruitmentSummaryCard summary={recruitment} />
      </div>

      {/* Growth Trend & Tasks Grid */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-5">
        <div className="bg-white rounded-xl p-5 shadow-xs border border-slate-200">
          <p className="font-semibold text-slate-900 mb-1">Today&apos;s attendance split</p>
          <p className="text-sm text-slate-500 mb-2">{present} present · {late} late · {absent} absent</p>
          <MiniAttendanceChart present={present} late={late} absent={absent} />
        </div>

        <div className="bg-white rounded-xl p-5 shadow-xs border border-slate-200">
          <p className="font-semibold text-slate-900 mb-1 flex items-center gap-2">
            <LineChart className="w-4 h-4 text-indigo-600" /> Employee growth trend
          </p>
          <EmployeeGrowthChart data={analytics?.headcountGrowth ?? []} />
        </div>

        <div className="bg-white rounded-xl p-5 shadow-xs border border-slate-200">
          <div className="flex items-center justify-between mb-4">
            <p className="font-semibold text-slate-900">Pending tasks</p>
            <button onClick={() => router.push("/leave")} className="text-sm font-medium border border-slate-200 rounded-full px-4 py-2 hover:bg-slate-50 flex items-center gap-1.5">
              Review leave <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
          <ul className="space-y-2 text-sm text-slate-600">
            <li className="flex items-center justify-between py-2 border-b border-slate-100">
              <span>Leave requests to review</span>
              <span className="font-semibold text-slate-900">{loading ? "…" : pendingLeave}</span>
            </li>
            <li className="flex items-center justify-between py-2 border-b border-slate-100">
              <span>Offboarding cases open</span>
              <span className="font-semibold text-slate-900">{loading ? "…" : inProgressOffboarding.length}</span>
            </li>
            <li className="flex items-center justify-between py-2">
              <span>Documents expiring soon</span>
              <span className="font-semibold text-slate-900">{loading ? "…" : expiringSoon}</span>
            </li>
          </ul>
        </div>
      </div>

      {/* Workforce Breakdown Modal */}
      <WorkforceModal
        open={workforceModalOpen}
        onClose={() => setWorkforceModalOpen(false)}
        headcountByDept={analytics?.headcountByDept ?? []}
        totalUsers={today?.overview.total_active ?? 0}
        todayOverview={today?.overview}
      />

      {/* Fullscreen Biometric Terminal / Kiosk Modal */}
      <BiometricKioskModal
        isOpen={kioskOpen}
        onClose={() => setKioskOpen(false)}
        onCheckIn={async (customTime) => {
          const res = await checkIn(customTime);
          if (res.ok) refreshAttendance("week");
          return res;
        }}
        onCheckOut={async (customTime) => {
          const res = await checkOut(customTime);
          if (res.ok) refreshAttendance("week");
          return res;
        }}
        todayRecord={myTodayRecord}
      />
    </>
  );
}
