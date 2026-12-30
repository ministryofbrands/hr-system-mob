"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, Clock3, FileText, UserCog, Wallet, CalendarDays, Briefcase, PieChart as PieIcon, BarChart3, User, CreditCard } from "lucide-react";
import { PieChart, Pie, Cell, ResponsiveContainer, Tooltip, BarChart, Bar, XAxis, YAxis } from "recharts";
import MetricCard from "@/components/MetricCard";
import ApplyLeaveModal from "@/components/ApplyLeaveModal";
import GreetingLeaveBalanceCard from "@/components/dashboards/GreetingLeaveBalanceCard";
import GreetingBiometricBox from "@/components/dashboards/GreetingBiometricBox";
import BiometricKioskModal from "@/components/dashboards/BiometricKioskModal";
import { TodayChip, BirthdayChip, LiveClockChip, BiometricKioskChip } from "@/components/dashboards/GreetingInfoBar";
import ChartTooltip from "@/components/ui/ChartTooltip";
import { useStore } from "@/lib/store";
import { getColomboDate } from "@/lib/time";
import { daysUntilNextBirthday, formatBirthdayCountdown } from "@/lib/birthdays";

type Range = "week" | "month";

function getGreeting(hour: number) {
  if (hour < 5) return "Working late";
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  if (hour < 21) return "Good evening";
  return "Working late";
}

// Self-service dashboard for the Employee portal — own data only
export default function EmployeeDashboard() {
  const router = useRouter();
  const { leaveBalance, leaveRequests, payslips, profile, attendance, refreshAttendance, checkIn, checkOut, goals } = useStore();
  const range: Range = "week";
  const [leaveModalOpen, setLeaveModalOpen] = useState(false);
  const [kioskOpen, setKioskOpen] = useState(false);
  const nextGoal = goals.find((g) => !g.done);

  useEffect(() => {
    refreshAttendance(range);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const firstName = (profile.name || "there").split(" ")[0];
  const greeting = useMemo(() => `${getGreeting(new Date().getHours())}, ${firstName}`, [firstName]);
  const myLeaveRequests = leaveRequests.filter((r) => r.userId === profile.id);
  const pendingCount = myLeaveRequests.filter((r) => r.status === "Pending").length;
  const latestPayslip = payslips[0];

  const bars = useMemo(() => {
    if (!attendance || attendance.length === 0) {
      return [
        { label: "Mon", value: 100 },
        { label: "Tue", value: 100 },
        { label: "Wed", value: 75 },
        { label: "Thu", value: 100 },
        { label: "Fri", value: 100 },
      ];
    }
    const slice = attendance.slice(0, 7).reverse();
    return slice.map((r) => ({
      label: new Date(r.date).toLocaleDateString("en-US", { weekday: "short" }).slice(0, 3),
      value: r.status === "Absent" ? 0 : r.status === "Late" ? 75 : 100,
    }));
  }, [attendance]);

  const avgAttendance = bars.length ? Math.round(bars.reduce((s, b) => s + b.value, 0) / bars.length) : 100;
  const birthdayDays = profile.dateOfBirth ? daysUntilNextBirthday(profile.dateOfBirth) : null;
  const todayDateStr = getColomboDate();
  const myTodayRecord = attendance.find((r) => r.date === todayDateStr);

  // Leave Allowance Circle Donut Data
  const leaveDonutData = useMemo(() => {
    const totalAllowance = 28;
    const remaining = Math.max(0, leaveBalance);
    const used = Math.max(0, totalAllowance - remaining);
    return [
      { name: "Remaining Leave", value: remaining, color: "#10b981" },
      { name: "Used Leave", value: used, color: "#6366f1" },
    ];
  }, [leaveBalance]);

  return (
    <>
      {/* Executive Header — Employee Portal */}
      <div className="bg-indigo-900 text-white rounded-xl px-5 py-4 shadow-sm border border-indigo-800 flex items-center justify-between gap-4 flex-wrap">
        <div className="space-y-0.5">
          <div className="flex items-center gap-2 text-[11px] font-medium text-indigo-200">
            <span className="uppercase tracking-wider text-white">Employee Portal</span>
            <span>·</span>
            <TodayChip />
          </div>
          <h1 className="text-lg sm:text-xl font-semibold tracking-[-0.015em] text-white">My Workspace</h1>
          <p className="text-[13px] text-indigo-100">
            {leaveBalance} leave days remaining · {avgAttendance}% attendance score
          </p>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          {!myTodayRecord?.checkIn ? (
            <button
              onClick={async () => {
                const res = await checkIn();
                if (res.ok) refreshAttendance(range);
              }}
              className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold transition-colors cursor-pointer"
            >
              Check In
            </button>
          ) : !myTodayRecord?.checkOut ? (
            <button
              onClick={async () => {
                const res = await checkOut();
                if (res.ok) refreshAttendance(range);
              }}
              className="px-4 py-2 rounded-lg bg-white text-indigo-900 hover:bg-indigo-50 text-xs font-semibold transition-colors cursor-pointer"
            >
              Check Out
            </button>
          ) : (
            <span className="px-3 py-1.5 rounded-lg bg-indigo-800 text-indigo-100 text-xs font-medium">
              Shift Complete
            </span>
          )}
          <button
            onClick={() => setKioskOpen(true)}
            className="px-3.5 py-2 rounded-lg bg-indigo-800 hover:bg-indigo-700 text-white text-xs font-semibold border border-indigo-700 transition-colors cursor-pointer"
          >
            Terminal
          </button>
        </div>
      </div>

      {/* Sri Lankan Statutory Leave Balance Greeting Card */}
      <GreetingLeaveBalanceCard />

      {/* KPI Cards Row */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
        <MetricCard
          label="Leave balance"
          value={`${leaveBalance} days`}
          sub={pendingCount > 0 ? `${pendingCount} request${pendingCount > 1 ? "s" : ""} in review` : "No pending requests"}
          delta="21 day annual allowance"
          progress={(leaveBalance / 28) * 100}
          gradient="bg-gradient-to-br from-emerald-400 to-teal-500"
          accent="border-t-emerald-500"
          tint="bg-gradient-to-br from-emerald-100 to-emerald-50"
          icon={CalendarDays}
        />
        <MetricCard
          label="Attendance"
          value={`${avgAttendance}%`}
          sub={`This ${range}`}
          delta={avgAttendance >= 90 ? "On track" : "Below target"}
          progress={avgAttendance}
          gradient="bg-gradient-to-br from-blue-400 to-indigo-600"
          accent="border-t-blue-500"
          tint="bg-gradient-to-br from-blue-100 to-blue-50"
          icon={Clock3}
        />
        <MetricCard
          label="Salary"
          value={latestPayslip ? `LKR ${latestPayslip.net.toLocaleString()}` : "LKR 0"}
          sub={latestPayslip ? `${latestPayslip.month} ${latestPayslip.year} · ${latestPayslip.status}` : "Current cycle"}
          delta={latestPayslip ? "Paid on time" : "Awaiting first cycle"}
          progress={latestPayslip ? 100 : 0}
          gradient="bg-gradient-to-br from-purple-400 to-fuchsia-600"
          accent="border-t-purple-500"
          tint="bg-gradient-to-br from-purple-100 to-purple-50"
          icon={Wallet}
        />
      </div>

      {/* Interactive Charts Row — Bar Graph & Circle Graph */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* Attendance Bar Graph */}
        <div className="lg:col-span-2 bg-white rounded-xl p-5 shadow-xs border border-slate-200">
          <div className="flex items-center justify-between mb-4">
            <div>
              <p className="font-semibold text-slate-900 flex items-center gap-2">
                <BarChart3 className="w-4 h-4 text-blue-600" /> Attendance Trend ({range})
              </p>
              <p className="text-sm text-slate-500 mt-0.5">Live check-in performance rate</p>
            </div>
            <button
              onClick={() => router.push("/attendance")}
              className="text-sm font-medium border border-slate-200 rounded-full px-4 py-2 hover:bg-slate-50 transition-colors duration-150"
            >
              View details
            </button>
          </div>
          <div className="h-44 mt-2">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={bars} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                <XAxis dataKey="label" tick={{ fontSize: 11, fill: "#475569" }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 10, fill: "#94a3b8" }} axisLine={false} tickLine={false} width={28} />
                <Tooltip content={<ChartTooltip formatter={(v) => `${v}% status score`} />} cursor={{ fill: "#f1f5f9" }} />
                <Bar dataKey="value" name="Attendance Score" radius={[8, 8, 0, 0]} barSize={38} fill="#3b82f6" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Leave Balance Donut Circle Chart */}
        <div className="bg-white rounded-xl p-5 shadow-xs border border-slate-200">
          <p className="font-semibold text-slate-900 flex items-center gap-2 mb-3">
            <PieIcon className="w-4 h-4 text-emerald-600" /> Annual Leave Allowance
          </p>
          <div className="relative h-44 flex items-center justify-center">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={leaveDonutData} dataKey="value" nameKey="name" innerRadius={45} outerRadius={68} paddingAngle={4} cornerRadius={6}>
                  {leaveDonutData.map((d, i) => (
                    <Cell key={i} fill={d.color} />
                  ))}
                </Pie>
                <Tooltip content={<ChartTooltip formatter={(v) => `${v} day(s)`} />} />
              </PieChart>
            </ResponsiveContainer>
            <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
              <span className="text-xl font-bold text-slate-900">{leaveBalance}</span>
              <span className="text-[10px] text-slate-500 font-semibold uppercase">Days Left</span>
            </div>
          </div>
        </div>
      </div>

      {/* Quick Actions Row */}
      <div className="bg-white rounded-xl p-5 shadow-xs border border-slate-200">
        <p className="font-semibold text-slate-900 mb-4">Quick actions</p>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          <button
            onClick={() => setLeaveModalOpen(true)}
            className="flex items-center gap-3 p-3.5 rounded-2xl hover:bg-slate-50 transition-colors duration-150 text-left border border-slate-200/60 bg-white/70 shadow-sm"
          >
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-emerald-400 to-teal-500 flex items-center justify-center shrink-0 shadow-sm">
              <CalendarDays className="w-4 h-4 text-white" />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-medium text-slate-900 truncate">Apply for leave</p>
              <p className="text-xs text-slate-500 truncate">Request time off</p>
            </div>
          </button>

          <button
            onClick={() => router.push("/payroll")}
            className="flex items-center gap-3 p-3.5 rounded-2xl hover:bg-slate-50 transition-colors duration-150 text-left border border-slate-200/60 bg-white/70 shadow-sm"
          >
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-blue-400 to-indigo-600 flex items-center justify-center shrink-0 shadow-sm">
              <FileText className="w-4 h-4 text-white" />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-medium text-slate-900 truncate">View payslip</p>
              <p className="text-xs text-slate-500 truncate">
                {latestPayslip ? `${latestPayslip.month} ${latestPayslip.year}` : "View history"}
              </p>
            </div>
          </button>

          <button
            onClick={() => router.push("/profile")}
            className="flex items-center gap-3 p-3.5 rounded-2xl hover:bg-slate-50 transition-colors duration-150 text-left border border-slate-200/60 bg-white/70 shadow-sm"
          >
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-purple-400 to-fuchsia-600 flex items-center justify-center shrink-0 shadow-sm">
              <UserCog className="w-4 h-4 text-white" />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-medium text-slate-900 truncate">Update profile</p>
              <p className="text-xs text-slate-500 truncate">Contact details</p>
            </div>
          </button>

          <button
            onClick={() => router.push("/attendance")}
            className="flex items-center gap-3 p-3.5 rounded-2xl hover:bg-slate-50 transition-colors duration-150 text-left border border-slate-200/60 bg-white/70 shadow-sm"
          >
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-cyan-400 to-blue-600 flex items-center justify-center shrink-0 shadow-sm">
              <Clock3 className="w-4 h-4 text-white" />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-medium text-slate-900 truncate">Attendance log</p>
              <p className="text-xs text-slate-500 truncate">Personal history</p>
            </div>
          </button>
        </div>
      </div>

      <ApplyLeaveModal open={leaveModalOpen} onClose={() => setLeaveModalOpen(false)} />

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
        todayRecord={myTodayRecord}
      />
    </>
  );
}
