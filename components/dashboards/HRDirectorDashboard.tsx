"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Users, Wallet, ShieldCheck, TrendingDown, LineChart, ArrowRight, PieChart as PieIcon, BarChart3, Plus, Gift, FileText, Download, Fingerprint, Clock3 } from "lucide-react";
import AddAllowanceBonusModal from "@/components/AddAllowanceBonusModal";
import { PieChart, Pie, Cell, ResponsiveContainer, Tooltip, BarChart, Bar, XAxis, YAxis } from "recharts";
import MetricCard from "@/components/MetricCard";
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
import { useStore } from "@/lib/store";
import { getColomboDate } from "@/lib/time";

type Birthday = { id: string; name: string; department: string; days_until: number };

type Analytics = {
  headcountByDept: { department: string; count: number }[];
  payrollByMonth: { month: string; year: number; total_net: number }[];
  totalUsers: number;
  upcomingBirthdays: Birthday[];
  headcountGrowth: GrowthPoint[];
  recruitmentSummary: RecruitmentSummary;
  attendanceToday?: { status: string; count: number }[];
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
  employee: { name: string } | null;
};

type TodayOverview = {
  overview: { total_active: number; present: number; late: number; on_leave: number; absent: number };
  recent: RecentAttendanceRow[];
};

const DEPT_COLORS = ["#6366f1", "#10b981", "#3b82f6", "#f59e0b", "#ec4899", "#8b5cf6"];

export default function HRDirectorDashboard() {
  const router = useRouter();
  const { profile, attendance, refreshAttendance, checkIn, checkOut, goals } = useStore();
  const nextGoal = goals?.find((g) => !g.done);
  const [analytics, setAnalytics] = useState<Analytics | null>(null);
  const [cases, setCases] = useState<OffboardingCase[]>([]);
  const [leave, setLeave] = useState<LeaveRequestRow[]>([]);
  const [today, setToday] = useState<TodayOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [bonusModalOpen, setBonusModalOpen] = useState(false);
  const [workforceModalOpen, setWorkforceModalOpen] = useState(false);
  const [kioskOpen, setKioskOpen] = useState(false);

  const loadLeave = async () => {
    const l = await fetch("/api/leave", { credentials: "include" }).then((r) => (r.ok ? r.json() : null));
    if (l) setLeave(l.requests || []);
  };

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const [a, o, l, t] = await Promise.all([
        fetch("/api/analytics", { credentials: "include" }).then((r) => (r.ok ? r.json() : null)),
        fetch("/api/offboarding", { credentials: "include" }).then((r) => (r.ok ? r.json() : null)),
        fetch("/api/leave", { credentials: "include" }).then((r) => (r.ok ? r.json() : null)),
        fetch("/api/attendance/today", { credentials: "include" }).then((r) => (r.ok ? r.json() : null)),
      ]);
      if (cancelled) return;
      if (a) setAnalytics(a);
      if (o) setCases(o.cases || []);
      if (l) setLeave(l.requests || []);
      if (t) setToday(t);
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

  const topDepts = (analytics?.headcountByDept ?? []).slice(0, 3);
  const latestPayroll = analytics?.payrollByMonth?.find((p) => (p as any).is_finalized) || analytics?.payrollByMonth?.[0];
  const isFinalized = (latestPayroll as any)?.is_finalized ?? false;
  const awaitingApprovalOffboarding = cases.filter((c) => c.approval_status === "pending_director_approval" && c.status !== "completed");
  const completedOffboarding = cases.filter((c) => c.status === "completed");
  const escalatedLeave = leave.filter((r) => r.escalated && r.status === "Pending");
  const pendingApprovalsTotal = awaitingApprovalOffboarding.length + escalatedLeave.length;

  const attritionRate = useMemo(() => {
    const activeUsers = analytics?.totalUsers ?? 0;
    // Attrition = departed / (active + departed), guard divide-by-zero
    const total = activeUsers + completedOffboarding.length;
    if (!total || !completedOffboarding.length) return 0;
    return Math.round((completedOffboarding.length / total) * 1000) / 10;
  }, [completedOffboarding.length, analytics?.totalUsers]);

  const birthdays = analytics?.upcomingBirthdays ?? [];
  const recruitment = analytics?.recruitmentSummary ?? null;

  // Real Department distribution data (100% DB-driven with sanitization)
  const deptData = useMemo(() => {
    const list = analytics?.headcountByDept ?? [];
    if (list.length > 0) {
      return list.map((d) => ({
        name: d.department?.trim() || "General",
        count: Number(d.count || 0),
      }));
    }
    if (analytics?.totalUsers && analytics.totalUsers > 0) {
      return [{ name: "General / Staff", count: analytics.totalUsers }];
    }
    return [];
  }, [analytics?.headcountByDept, analytics?.totalUsers]);

  // Executive approvals donut data
  const approvalsDonutData = useMemo(() => {
    const termCount = awaitingApprovalOffboarding.length;
    const leaveCount = escalatedLeave.length;
    if (termCount === 0 && leaveCount === 0) {
      return [{ name: "All Clear", value: 1, color: "#10b981" }];
    }
    return [
      { name: "Terminations", value: termCount, color: "#f59e0b" },
      { name: "Escalated Leave", value: leaveCount, color: "#ef4444" },
    ].filter((d) => d.value > 0);
  }, [awaitingApprovalOffboarding.length, escalatedLeave.length]);

  return (
    <>
      {/* Executive Header — HR Director */}
      <div className="bg-slate-800 text-white rounded-xl px-5 py-4 shadow-sm border border-slate-700 flex items-center justify-between gap-4 flex-wrap">
        <div className="space-y-0.5">
          <div className="flex items-center gap-2 text-[11px] font-medium text-slate-400">
            <span className="uppercase tracking-wider text-slate-200">HR Director</span>
            <span>·</span>
            <TodayChip />
          </div>
          <h1 className="text-lg sm:text-xl font-semibold tracking-[-0.015em] text-white">
            Workforce &amp; Approvals
          </h1>
          <p className="text-[13px] text-slate-300">
            {pendingApprovalsTotal > 0
              ? `${pendingApprovalsTotal} pending approval${pendingApprovalsTotal === 1 ? "" : "s"} · ${analytics?.totalUsers ?? 0} active employees`
              : `${analytics?.totalUsers ?? 0} active employees · No pending approvals`}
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
              className="px-4 py-2 rounded-lg bg-white text-slate-900 hover:bg-slate-100 text-xs font-semibold transition-colors cursor-pointer"
            >
              Check Out
            </button>
          ) : (
            <span className="px-3 py-1.5 rounded-lg bg-slate-700 text-slate-200 text-xs font-medium">
              Shift Complete
            </span>
          )}
          <button
            onClick={() => setKioskOpen(true)}
            className="px-3.5 py-2 rounded-lg bg-slate-700 hover:bg-slate-600 text-white text-xs font-semibold border border-slate-600 flex items-center gap-1.5 transition-colors cursor-pointer"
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
        requests={leave}
        loading={loading}
        onRefresh={loadLeave}
      />

      {/* Attendance Overview Row */}
      <div className="bg-white rounded-xl p-5 shadow-xs border border-slate-200">
        <div className="flex items-center justify-between mb-4 flex-wrap gap-2">
          <div>
            <p className="font-semibold text-sm text-slate-900">Today&apos;s Attendance</p>
            <p className="text-xs text-slate-500 mt-0.5">Organization-wide check-in status</p>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setBonusModalOpen(true)}
              className="inline-flex items-center gap-1.5 text-xs font-semibold bg-slate-900 hover:bg-slate-800 text-white rounded-lg px-3.5 py-2 transition-colors cursor-pointer"
            >
              <Gift className="w-3.5 h-3.5" /> Add Allowance / Bonus
            </button>
            <button onClick={() => router.push("/attendance")} className="text-xs font-medium border border-slate-200 rounded-lg px-3.5 py-2 hover:bg-slate-50 flex items-center gap-1.5 cursor-pointer">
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

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-5">
        <div onClick={() => setWorkforceModalOpen(true)} className="cursor-pointer transition-transform duration-150 hover:-translate-y-0.5">
          <MetricCard
            label="Workforce"
            value={loading ? "…" : String(analytics?.totalUsers ?? 0)}
            sub={
              topDepts.length
                ? `Depts: ${topDepts.map((d) => d.department).join(", ")}`
                : analytics?.totalUsers
                ? "Active employees"
                : "No employees yet — add staff to begin"
            }
            delta="Click for Breakdown ➔"
            progress={100}
            gradient="bg-gradient-to-br from-indigo-400 to-blue-600"
            accent="border-t-indigo-500"
            tint="bg-gradient-to-br from-indigo-100 to-indigo-50"
            icon={Users}
          />
        </div>
        <MetricCard
          label="Payroll summary"
          value={
            loading
              ? "…"
              : latestPayroll && isFinalized
              ? `LKR ${Number(latestPayroll.total_net).toLocaleString()}`
              : "LKR 0"
          }
          sub={
            latestPayroll
              ? `${latestPayroll.month} ${latestPayroll.year} · ${isFinalized ? "Finalized" : "Pending Finalization"}`
              : "No payroll cycle finalized yet"
          }
          delta={
            latestPayroll && isFinalized
              ? "Real finalized net payroll payout"
              : "Finalize payroll to reveal executive payout"
          }
          progress={isFinalized ? 100 : 0}
          gradient="bg-gradient-to-br from-purple-400 to-fuchsia-600"
          accent="border-t-purple-500"
          tint="bg-gradient-to-br from-purple-100 to-purple-50"
          icon={Wallet}
        />
        <MetricCard
          label="Pending executive approvals"
          value={loading ? "…" : String(pendingApprovalsTotal)}
          sub={`${awaitingApprovalOffboarding.length} termination · ${escalatedLeave.length} escalated leave`}
          delta={pendingApprovalsTotal > 0 ? "Needs your sign-off" : "All clear"}
          progress={pendingApprovalsTotal > 0 ? 100 : 0}
          gradient="bg-gradient-to-br from-amber-400 to-orange-500"
          accent="border-t-amber-500"
          tint="bg-gradient-to-br from-amber-100 to-amber-50"
          icon={ShieldCheck}
        />
        <MetricCard
          label="Attrition"
          value={loading ? "…" : `${attritionRate}%`}
          sub={
            completedOffboarding.length === 0
              ? "No departures recorded"
              : `${completedOffboarding.length} departure${completedOffboarding.length === 1 ? "" : "s"} on record`
          }
          delta={
            attritionRate === 0
              ? "All clear — no departures logged"
              : `${attritionRate}% all-time attrition rate`
          }
          progress={Math.min(attritionRate, 100)}
          gradient="bg-gradient-to-br from-rose-400 to-red-500"
          accent="border-t-rose-500"
          tint="bg-gradient-to-br from-rose-100 to-rose-50"
          icon={TrendingDown}
        />
      </div>

      {/* Visual Charts Grid — Bar Graph & Circle Graphs */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* Department Distribution & Employee Profiles Card */}
        <DepartmentHeadcountCard
          headcountByDept={analytics?.headcountByDept ?? []}
          totalUsers={analytics?.totalUsers}
        />

        {/* Executive Approvals Breakdown Card */}
        <ExecutiveApprovalsCard
          awaitingApprovalOffboardingCount={awaitingApprovalOffboarding.length}
          escalatedLeaveCount={escalatedLeave.length}
          pendingLeaveCount={leave.filter((r) => r.status === "Pending" && !r.escalated).length}
          approvedCount={leave.filter((r) => r.status === "Approved").length}
        />
      </div>

      {/* Headcount Growth & Recruitment Row */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="bg-white rounded-xl p-5 shadow-xs border border-slate-200">
          <p className="font-semibold text-sm text-slate-900 mb-1 flex items-center gap-2">
            <LineChart className="w-4 h-4 text-slate-600" /> Employee Growth Trend
          </p>
          <EmployeeGrowthChart data={analytics?.headcountGrowth ?? []} />
        </div>
        <RecruitmentSummaryCard summary={recruitment} />
      </div>

      {/* Pending Items Lists Row */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
        <div className="bg-white rounded-xl p-5 shadow-xs border border-slate-200">
          <div className="flex items-center justify-between mb-4">
            <p className="font-semibold text-sm text-slate-900">Terminations awaiting approval</p>
            <button onClick={() => router.push("/offboarding")} className="text-xs font-medium border border-slate-200 rounded-lg px-3 py-1.5 hover:bg-slate-50 flex items-center gap-1.5 cursor-pointer">
              Review <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
          {awaitingApprovalOffboarding.length === 0 ? (
            <p className="text-xs text-slate-500 py-6 text-center">Nothing waiting on you.</p>
          ) : (
            <ul className="space-y-2 text-sm text-slate-600">
              {awaitingApprovalOffboarding.slice(0, 5).map((c) => (
                <li key={c.id} className="flex items-center justify-between py-2 border-b border-slate-100 last:border-0">
                  <span>{c.employee?.name ?? "Employee"}</span>
                  <span className="text-xs text-amber-700 font-medium">Awaiting your approval</span>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="bg-white rounded-xl p-5 shadow-xs border border-slate-200">
          <div className="flex items-center justify-between mb-4">
            <p className="font-semibold text-sm text-slate-900">Escalated leave (&gt;5 days)</p>
            <button onClick={() => router.push("/leave")} className="text-xs font-medium border border-slate-200 rounded-lg px-3 py-1.5 hover:bg-slate-50 flex items-center gap-1.5 cursor-pointer">
              Review <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
          {escalatedLeave.length === 0 ? (
            <p className="text-xs text-slate-500 py-6 text-center">No escalated requests right now.</p>
          ) : (
            <ul className="space-y-2 text-sm text-slate-600">
              {escalatedLeave.slice(0, 5).map((r) => (
                <li key={r.id} className="flex items-center justify-between py-2 border-b border-slate-100 last:border-0">
                  <span>{r.applicant?.name ?? "Employee"}</span>
                  <span className="text-xs text-amber-600 font-medium">{r.days} days</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      {/* Workforce Breakdown Modal */}
      <WorkforceModal
        open={workforceModalOpen}
        onClose={() => setWorkforceModalOpen(false)}
        headcountByDept={analytics?.headcountByDept ?? []}
        totalUsers={analytics?.totalUsers ?? 0}
        todayOverview={today?.overview}
      />

      {/* Add Allowance & Bonus Modal */}
      <AddAllowanceBonusModal
        open={bonusModalOpen}
        onClose={() => setBonusModalOpen(false)}
        onSuccess={() => {
          fetch("/api/analytics", { credentials: "include" })
            .then((r) => r.ok && r.json())
            .then((a) => a && setAnalytics(a));
        }}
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
