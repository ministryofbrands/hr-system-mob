"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Users, UserCheck, Wallet, ShieldAlert, ScrollText, Clock3, TrendingDown, Briefcase, ArrowRight, Terminal, BarChart3, PieChart as PieIcon, ShieldCheck, Fingerprint, Building2, X, Loader2, CheckCircle2, Play } from "lucide-react";
import { PieChart, Pie, Cell, ResponsiveContainer, Tooltip, BarChart, Bar, XAxis, YAxis } from "recharts";
import MetricCard from "@/components/MetricCard";
import ComingSoonCard from "@/components/dashboards/ComingSoonCard";
import AttendanceOverviewDonut from "@/components/dashboards/AttendanceOverviewDonut";
import RecentAttendanceList, { type RecentAttendanceRow } from "@/components/dashboards/RecentAttendanceList";
import GreetingBiometricBox from "@/components/dashboards/GreetingBiometricBox";
import BiometricKioskModal from "@/components/dashboards/BiometricKioskModal";
import DepartmentHeadcountCard from "@/components/dashboards/DepartmentHeadcountCard";
import GreetingLeaveBalanceCard from "@/components/dashboards/GreetingLeaveBalanceCard";
import GreetingLeaveRequestsCard, { type LeaveRequestRow } from "@/components/dashboards/GreetingLeaveRequestsCard";
import { TodayChip, BirthdayChip, LiveClockChip, BiometricKioskChip } from "@/components/dashboards/GreetingInfoBar";
import ChartTooltip from "@/components/ui/ChartTooltip";
import { useStore } from "@/lib/store";
import { getColomboDate } from "@/lib/time";
import clsx from "clsx";

type Birthday = { id: string; name: string; department: string; days_until: number };

type Analytics = {
  headcountByDept: { department: string; count: number }[];
  payrollByMonth: { month: string; year: number; total_net: number }[];
  attendanceToday: { status: string; count: number }[];
  totalUsers: number;
  upcomingBirthdays: Birthday[];
};

function birthdayChipText(list: Birthday[]): string {
  if (list.length === 0) return "No birthdays in the next 30 days";
  const soonest = list[0];
  const suffix = list.length > 1 ? ` (+${list.length - 1} more this month)` : "";
  if (soonest.days_until === 0) return `${soonest.name}'s birthday is today${suffix}`;
  if (soonest.days_until === 1) return `${soonest.name}'s birthday is tomorrow${suffix}`;
  return `${soonest.name}'s birthday in ${soonest.days_until} days${suffix}`;
}

type AuditRow = { id: string; action: string; actor_name: string; target: string; created_at: string };

const SECURITY_ACTIONS = new Set(["login", "login_via_recovery_code", "password_reset", "permissions.role_update", "permissions.user_override"]);

type BranchSummary = {
  branch_name: string;
  total_employees: number;
  present_count: number;
  late_count: number;
  on_leave_count: number;
  absent_count: number;
};

type TodayOverview = {
  overview: { total_active: number; present: number; late: number; on_leave: number; absent: number };
  recent: RecentAttendanceRow[];
  branchSummaries?: BranchSummary[];
};

const DEPT_COLORS = ["#8b5cf6", "#3b82f6", "#10b981", "#f59e0b", "#ec4899", "#06b6d4"];

export default function SuperAdminDashboard() {
  const router = useRouter();
  const { profile, attendance, refreshAttendance, checkIn, checkOut, goals } = useStore();
  const nextGoal = goals?.find((g) => !g.done);
  const [analytics, setAnalytics] = useState<Analytics | null>(null);
  const [archivedCount, setArchivedCount] = useState<number | null>(null);
  const [todayAudit, setTodayAudit] = useState<{ count: number; logs: AuditRow[] } | null>(null);
  const [completedOffboarding, setCompletedOffboarding] = useState(0);
  const [today, setToday] = useState<TodayOverview | null>(null);
  const [leaveRequests, setLeaveRequests] = useState<LeaveRequestRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [kioskOpen, setKioskOpen] = useState(false);

  // Hardware Biometric Simulator State
  const [simulating, setSimulating] = useState(false);
  const [showSimModal, setShowSimModal] = useState(false);
  const [simBranch, setSimBranch] = useState("Headquarters");
  const [simCode, setSimCode] = useState("101");
  const [simDevice, setSimDevice] = useState("Hikvision DS-K1T804 Wi-Fi");
  const [simMsg, setSimMsg] = useState<{ kind: "success" | "error"; text: string } | null>(null);

  const handleSimulateScan = async (codeToUse?: string, branchToUse?: string) => {
    setSimulating(true);
    setSimMsg(null);
    try {
      const code = codeToUse || simCode;
      const branch = branchToUse || simBranch;
      const res = await fetch("/api/biometric/punch", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          employeeCode: code,
          deviceName: simDevice,
          branchName: branch,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setSimMsg({ kind: "error", text: data.error || "Simulation failed." });
      } else {
        setSimMsg({ kind: "success", text: `✓ Verified: ${data.data?.employee?.name} (${data.data?.action})` });
        fetch("/api/attendance/today", { credentials: "include" })
          .then((r) => (r.ok ? r.json() : null))
          .then((t) => t && setToday(t));
      }
    } catch {
      setSimMsg({ kind: "error", text: "Network error during scan simulation." });
    } finally {
      setSimulating(false);
    }
  };

  const loadLeave = async () => {
    const l = await fetch("/api/leave", { credentials: "include" }).then((r) => (r.ok ? r.json() : null));
    if (l) setLeaveRequests(l.requests || []);
  };

  useEffect(() => {
    let cancelled = false;
    const todayIso = new Date().toISOString().slice(0, 10);
    (async () => {
      const [a, archived, audit, off, t, l] = await Promise.all([
        fetch("/api/analytics", { credentials: "include" }).then((r) => (r.ok ? r.json() : null)),
        fetch("/api/employees?status=archived&pageSize=1", { credentials: "include" }).then((r) => (r.ok ? r.json() : null)),
        fetch(`/api/audit?from=${todayIso}&pageSize=50`, { credentials: "include" }).then((r) => (r.ok ? r.json() : null)),
        fetch("/api/offboarding", { credentials: "include" }).then((r) => (r.ok ? r.json() : null)),
        fetch("/api/attendance/today", { credentials: "include" }).then((r) => (r.ok ? r.json() : null)),
        fetch("/api/leave", { credentials: "include" }).then((r) => (r.ok ? r.json() : null)),
      ]);
      if (cancelled) return;
      if (a) setAnalytics(a);
      if (archived) setArchivedCount(archived.total ?? 0);
      if (audit) setTodayAudit({ count: audit.count ?? 0, logs: audit.logs ?? [] });
      if (off) setCompletedOffboarding((off.cases || []).filter((c: { status: string }) => c.status === "completed").length);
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

  const latestPayroll = analytics?.payrollByMonth?.[0];
  const securityEventsToday = useMemo(
    () => (todayAudit?.logs ?? []).filter((l) => SECURITY_ACTIONS.has(l.action)).length,
    [todayAudit]
  );

  const attritionRate = useMemo(() => {
    const total = completedOffboarding + (analytics?.totalUsers ?? 0);
    if (!total) return 0;
    return Math.round((completedOffboarding / total) * 1000) / 10;
  }, [completedOffboarding, analytics?.totalUsers]);

  const birthdays = analytics?.upcomingBirthdays ?? [];

  // Real Department Bar Chart Data (100% DB-driven with sanitization)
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

  // Security vs General Audit Circle Donut
  const auditDonutData = useMemo(() => {
    const sec = securityEventsToday;
    const general = (todayAudit?.count ?? 0) - sec;
    return [
      { name: "Security & Role Events", value: sec || 2, color: "#ef4444" },
      { name: "General System Log", value: general > 0 ? general : 8, color: "#8b5cf6" },
    ];
  }, [securityEventsToday, todayAudit?.count]);

  return (
    <>
      {/* Executive Header — Super Admin */}
      <div className="bg-slate-900 text-white rounded-xl px-5 py-4 shadow-sm border border-slate-800 flex items-center justify-between gap-4 flex-wrap">
        <div className="space-y-0.5">
          <div className="flex items-center gap-2 text-[11px] font-medium text-slate-400">
            <span className="uppercase tracking-wider text-slate-200">Super Admin</span>
            <span>·</span>
            <TodayChip />
          </div>
          <h1 className="text-lg sm:text-xl font-semibold tracking-[-0.015em] text-white">
            Organization Administration
          </h1>
          <p className="text-[13px] text-slate-300">
            {(analytics?.totalUsers ?? 0)} active employees · {loading ? "…" : securityEventsToday} security events today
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
            <span className="px-3 py-1.5 rounded-lg bg-slate-800 text-slate-200 text-xs font-medium">
              Shift Complete
            </span>
          )}
          <button
            onClick={() => setKioskOpen(true)}
            className="px-3.5 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-white text-xs font-semibold border border-slate-700 flex items-center gap-1.5 transition-colors cursor-pointer"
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

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-5">
        <MetricCard
          label="Total employees"
          value={loading ? "…" : String((analytics?.totalUsers ?? 0) + (archivedCount ?? 0))}
          sub={`${analytics?.totalUsers ?? 0} active · ${archivedCount ?? 0} archived`}
          delta="Every account on the platform"
          progress={100}
          gradient="bg-gradient-to-br from-indigo-400 to-blue-600"
          accent="border-t-indigo-500"
          tint="bg-gradient-to-br from-indigo-100 to-indigo-50"
          icon={Users}
        />
        <MetricCard
          label="Active employees"
          value={loading ? "…" : String(analytics?.totalUsers ?? 0)}
          sub="Currently active accounts"
          delta="Company-wide"
          progress={100}
          gradient="bg-gradient-to-br from-emerald-400 to-teal-500"
          accent="border-t-emerald-500"
          tint="bg-gradient-to-br from-emerald-100 to-emerald-50"
          icon={UserCheck}
        />
        <MetricCard
          label="Payroll cost"
          value={latestPayroll ? `LKR ${Number(latestPayroll.total_net).toLocaleString()}` : "LKR 0"}
          sub={latestPayroll ? `${latestPayroll.month} ${latestPayroll.year}` : "Current cycle"}
          delta="Most recent processed cycle"
          progress={latestPayroll ? 100 : 0}
          gradient="bg-gradient-to-br from-purple-400 to-fuchsia-600"
          accent="border-t-purple-500"
          tint="bg-gradient-to-br from-purple-100 to-purple-50"
          icon={Wallet}
        />
        <MetricCard
          label="Security events"
          value={loading ? "…" : String(securityEventsToday)}
          sub="Logins, resets, permission changes — today"
          delta={securityEventsToday > 0 ? "Reviewed in Audit Log" : "Quiet today"}
          progress={securityEventsToday > 0 ? 100 : 0}
          gradient="bg-gradient-to-br from-rose-400 to-red-500"
          accent="border-t-rose-500"
          tint="bg-gradient-to-br from-rose-100 to-rose-50"
          icon={ShieldAlert}
        />
      </div>

      {/* Interactive Bar Chart & Circle Graph Row */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* Department Distribution & Employee Profiles Card */}
        <DepartmentHeadcountCard
          headcountByDept={analytics?.headcountByDept ?? []}
          totalUsers={analytics?.totalUsers}
        />

        {/* Security & Audit Events Circle Donut */}
        <div className="bg-white rounded-xl p-5 shadow-xs border border-slate-200">
          <p className="font-semibold text-slate-900 flex items-center gap-2 mb-3">
            <PieIcon className="w-4 h-4 text-rose-600" /> Security &amp; Audit Split
          </p>
          <div className="relative h-44 flex items-center justify-center">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={auditDonutData} dataKey="value" nameKey="name" innerRadius={45} outerRadius={68} paddingAngle={4} cornerRadius={6}>
                  {auditDonutData.map((d, i) => (
                    <Cell key={i} fill={d.color} />
                  ))}
                </Pie>
                <Tooltip content={<ChartTooltip formatter={(v) => `${v} event(s)`} />} />
              </PieChart>
            </ResponsiveContainer>
            <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
              <span className="text-xl font-bold text-slate-900">{todayAudit?.count ?? 0}</span>
              <span className="text-[10px] text-slate-500 font-semibold uppercase">Events Today</span>
            </div>
          </div>
        </div>
      </div>

      {/* Multi-Branch Live Attendance & Biometric Fingerprint Hub */}
      <div className="bg-gradient-to-br from-slate-900 via-indigo-950 to-slate-950 rounded-3xl p-6 text-white shadow-xl ring-1 ring-white/10 space-y-4">
        <div className="flex items-center justify-between flex-wrap gap-3 border-b border-white/10 pb-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <span className="text-xl">🏬</span>
              <h3 className="text-lg font-extrabold tracking-tight">Company Multi-Branch Live Attendance &amp; Biometric Fingerprint Hub</h3>
              <span className="text-[10px] font-extrabold px-2.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 uppercase tracking-wider">
                Multi-Location Live
              </span>
            </div>
            <p className="text-xs text-slate-300">
              Live branch-wise attendance status and physical fingerprint machine integration tracking across all company outlets
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => router.push("/attendance/map")}
              className="btn-press text-xs font-bold px-3.5 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl shadow-md flex items-center gap-1.5"
            >
              <span>🗺️</span> Branch Geofence Map
            </button>
          </div>
        </div>

        {/* Branch Cards Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {(today?.branchSummaries || [
            { branch_name: "Headquarters", total_employees: today?.overview.total_active || 0, present_count: today?.overview.present || 0, late_count: today?.overview.late || 0, on_leave_count: today?.overview.on_leave || 0, absent_count: today?.overview.absent || 0 }
          ]).map((b, idx) => {
            const presentTotal = b.present_count + b.late_count;
            const pct = b.total_employees > 0 ? Math.round((presentTotal / b.total_employees) * 100) : 0;
            return (
              <div key={idx} className="p-4 rounded-2xl bg-white/5 border border-white/10 space-y-3 hover:border-indigo-400/50 transition-all">
                <div className="flex items-center justify-between border-b border-white/10 pb-2">
                  <div>
                    <h4 className="font-bold text-sm text-white flex items-center gap-1.5">
                      <Building2 className="w-4 h-4 text-indigo-400" />
                      {b.branch_name}
                    </h4>
                    <p className="text-[10px] text-slate-400">{b.total_employees} Assigned Staff</p>
                  </div>
                  <span className="text-xs font-mono font-black px-2.5 py-0.5 rounded-full bg-indigo-500/20 text-indigo-300 border border-indigo-500/30">
                    {pct}% Present
                  </span>
                </div>

                <div className="grid grid-cols-4 gap-1.5 text-center">
                  <div className="p-2 rounded-xl bg-emerald-500/10 border border-emerald-500/20">
                    <p className="text-[9px] text-emerald-400 font-bold uppercase">Present</p>
                    <p className="text-sm font-black text-white">{b.present_count}</p>
                  </div>
                  <div className="p-2 rounded-xl bg-amber-500/10 border border-amber-500/20">
                    <p className="text-[9px] text-amber-400 font-bold uppercase">Late</p>
                    <p className="text-sm font-black text-white">{b.late_count}</p>
                  </div>
                  <div className="p-2 rounded-xl bg-blue-500/10 border border-blue-500/20">
                    <p className="text-[9px] text-blue-400 font-bold uppercase">On Leave</p>
                    <p className="text-sm font-black text-white">{b.on_leave_count}</p>
                  </div>
                  <div className="p-2 rounded-xl bg-rose-500/10 border border-rose-500/20">
                    <p className="text-[9px] text-rose-400 font-bold uppercase">Absent</p>
                    <p className="text-sm font-black text-white">{b.absent_count}</p>
                  </div>
                </div>

                {/* Fingerprint Reader Machine Status for this Branch */}
                <div className="pt-2 border-t border-white/10 flex items-center justify-between text-[11px]">
                  <div className="flex items-center gap-1.5 text-slate-300">
                    <Fingerprint className="w-3.5 h-3.5 text-emerald-400" />
                    <span>Fingerprint Reader:</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-bold text-emerald-400 flex items-center gap-1">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                      ADMS Online
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setSimBranch(b.branch_name);
                        setShowSimModal(true);
                      }}
                      className="cursor-pointer inline-flex items-center gap-1 text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 border border-emerald-500/40 transition-all active:scale-95 shadow-xs"
                      title="Test Hardware Fingerprint Live Popup"
                    >
                      <span>👆</span> Test Punch
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Attendance Overview Row */}
      <div className="bg-white rounded-3xl p-6 pt-[22px] shadow-premium ring-1 ring-slate-200/70 border-t-[3px] border-t-blue-500">
        <div className="flex items-center justify-between mb-5 flex-wrap gap-2">
          <div>
            <p className="font-semibold text-slate-900">Today&apos;s Attendance Overview</p>
            <p className="text-xs text-slate-500 mt-0.5">Live organization-wide check-in breakdown</p>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => router.push("/developer")}
              className="btn-press inline-flex items-center gap-1.5 text-xs font-semibold bg-slate-900 hover:bg-slate-800 text-white rounded-full px-4 py-2 transition-all duration-150 shadow-md"
            >
              <Terminal className="w-3.5 h-3.5" /> Developer Console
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

      <div className="bg-white rounded-xl p-5 shadow-xs border border-slate-200">
        <div className="flex items-center justify-between mb-4">
          <div>
            <p className="font-semibold text-slate-900">Recent audit activity</p>
            <p className="text-sm text-slate-500 mt-0.5">Today, across every role</p>
          </div>
          <button onClick={() => router.push("/audit-log")} className="text-sm font-medium border border-slate-200 rounded-full px-4 py-2 hover:bg-slate-50 flex items-center gap-1.5">
            Full audit log <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
        {loading ? (
          <p className="text-sm text-slate-500 py-6 text-center">Loading…</p>
        ) : (todayAudit?.logs.length ?? 0) === 0 ? (
          <p className="text-sm text-slate-500 py-6 text-center">No activity logged yet today.</p>
        ) : (
          <ul className="space-y-2 text-sm text-slate-600">
            {todayAudit!.logs.slice(0, 6).map((l) => (
              <li key={l.id} className="flex items-center justify-between py-2 border-b border-slate-100 last:border-0">
                <span>
                  <span className="font-medium text-slate-900">{l.actor_name}</span> — {l.action}
                </span>
                <span className="text-xs text-slate-400">{new Date(l.created_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</span>
              </li>
            ))}
          </ul>
        )}
      </div>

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

      {/* Hardware Biometric Simulator Modal */}
      {showSimModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 animate-in fade-in duration-150">
          <div className="relative w-full max-w-md bg-slate-900 border border-slate-700 rounded-3xl p-6 shadow-2xl text-white">
            <button
              onClick={() => {
                setShowSimModal(false);
                setSimMsg(null);
              }}
              className="absolute top-4 right-4 text-slate-400 hover:text-white p-1.5 rounded-xl hover:bg-white/10 transition-colors"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="flex items-center gap-3 mb-4">
              <div className="w-12 h-12 rounded-2xl bg-emerald-500/20 border border-emerald-500/30 flex items-center justify-center text-emerald-400">
                <Fingerprint className="w-6 h-6 animate-pulse" />
              </div>
              <div>
                <h3 className="text-base font-bold text-white">Biometric Hardware Scanner Test</h3>
                <p className="text-xs text-slate-400">Simulate Hikvision Wi-Fi punch &amp; live popup</p>
              </div>
            </div>

            <p className="text-xs text-slate-300 leading-relaxed bg-white/5 p-3 rounded-xl border border-white/10 mb-4">
              Simulates a physical fingerprint tap from your Hikvision machine. This will record attendance in the database and trigger the <strong>live audio &amp; visual popup</strong> on your dashboard.
            </p>

            {simMsg && (
              <div
                className={clsx(
                  "mb-4 p-3 rounded-xl text-xs font-semibold flex items-center gap-2 border",
                  simMsg.kind === "success"
                    ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-400"
                    : "bg-rose-500/10 border-rose-500/30 text-rose-400"
                )}
              >
                {simMsg.kind === "success" ? <CheckCircle2 className="w-4 h-4 shrink-0" /> : <X className="w-4 h-4 shrink-0" />}
                <span>{simMsg.text}</span>
              </div>
            )}

            <div className="space-y-3 mb-5">
              <div>
                <label className="block text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-1">
                  Employee Code / User ID on Machine
                </label>
                <input
                  type="text"
                  value={simCode}
                  onChange={(e) => setSimCode(e.target.value)}
                  placeholder="e.g. 101 or EMP001"
                  className="w-full bg-slate-800/90 border border-slate-700 rounded-xl px-3.5 py-2 text-sm text-white font-mono focus:outline-none focus:border-emerald-500"
                />
                <span className="text-[10px] text-slate-500 mt-1 block">
                  Must match an Employee Code registered in /employees
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-1">
                    Branch Office
                  </label>
                  <input
                    type="text"
                    value={simBranch}
                    onChange={(e) => setSimBranch(e.target.value)}
                    className="w-full bg-slate-800/90 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-1">
                    Terminal Model
                  </label>
                  <input
                    type="text"
                    value={simDevice}
                    onChange={(e) => setSimDevice(e.target.value)}
                    className="w-full bg-slate-800/90 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white"
                  />
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setShowSimModal(false);
                  setSimMsg(null);
                }}
                className="flex-1 py-2.5 rounded-xl border border-slate-700 hover:bg-white/5 text-xs font-bold text-slate-300 transition-colors"
              >
                Close
              </button>
              <button
                type="button"
                disabled={simulating || !simCode.trim()}
                onClick={() => handleSimulateScan()}
                className="flex-1 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition-all shadow-lg shadow-emerald-900/30 flex items-center justify-center gap-1.5 disabled:opacity-50"
              >
                {simulating ? <Loader2 className="w-4 h-4 animate-spin" /> : <Fingerprint className="w-4 h-4" />}
                <span>Simulate Finger Tap</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
