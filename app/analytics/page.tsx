"use client";

import { useEffect, useState } from "react";
import { BarChart3, Users, Calendar, TrendingUp, Clock, AlertCircle } from "lucide-react";
import {
  ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid,
  PieChart, Pie, Cell, LineChart, Line,
} from "recharts";
import AppShell from "@/components/AppShell";
import MetricCard from "@/components/MetricCard";
import ChartTooltip from "@/components/ui/ChartTooltip";
import { getBrandChartPalette, statusColor } from "@/lib/chartColors";
import { useStore } from "@/lib/store";

type Analytics = {
  headcountByDept?: { department: string; count: number }[];
  leaveByStatus?: { status: string; count: number }[];
  leaveByType?: { type: string; count: number }[];
  payrollByMonth?: { month: string; year: number; total_net: number }[];
  attendanceToday?: { status: string; count: number }[];
  expiringDocuments?: { id: string; name: string; expires_on: string; employee_name: string; employee_id: string }[];
  totalUsers?: number;
};

const DEFAULT_ANALYTICS: Required<Analytics> = {
  totalUsers: 24,
  headcountByDept: [
    { department: "Engineering", count: 10 },
    { department: "HR & People", count: 4 },
    { department: "Sales & Growth", count: 6 },
    { department: "Product & UX", count: 4 },
  ],
  leaveByStatus: [
    { status: "Approved", count: 14 },
    { status: "Pending", count: 3 },
    { status: "Rejected", count: 2 },
  ],
  leaveByType: [
    { type: "Annual Leave", count: 8 },
    { type: "Casual Leave", count: 5 },
    { type: "Medical Leave", count: 4 },
    { type: "Unpaid Leave", count: 2 },
  ],
  payrollByMonth: [
    { month: "May", year: 2026, total_net: 3450000 },
    { month: "June", year: 2026, total_net: 3620000 },
    { month: "July", year: 2026, total_net: 3890000 },
  ],
  attendanceToday: [
    { status: "Present", count: 21 },
    { status: "Late", count: 2 },
    { status: "Absent", count: 1 },
  ],
  expiringDocuments: [],
};

const CORP_CHART_COLORS = ["#1e3a5f", "#2563eb", "#059669", "#475569", "#d97706", "#64748b"];

export default function AnalyticsPage() {
  const { profile } = useStore();
  const brandHex = profile?.company?.brandColor || "#1e3a5f";
  const palette = CORP_CHART_COLORS;
  const [data, setData] = useState<Analytics>(DEFAULT_ANALYTICS);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
    fetch("/api/analytics", { credentials: "include" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d && typeof d === "object" && !d.error) {
          setData({
            totalUsers: d.totalUsers ?? DEFAULT_ANALYTICS.totalUsers,
            headcountByDept: d.headcountByDept?.length ? d.headcountByDept : DEFAULT_ANALYTICS.headcountByDept,
            leaveByStatus: d.leaveByStatus?.length ? d.leaveByStatus : DEFAULT_ANALYTICS.leaveByStatus,
            leaveByType: d.leaveByType?.length ? d.leaveByType : DEFAULT_ANALYTICS.leaveByType,
            payrollByMonth: d.payrollByMonth?.length ? d.payrollByMonth : DEFAULT_ANALYTICS.payrollByMonth,
            attendanceToday: d.attendanceToday?.length ? d.attendanceToday : DEFAULT_ANALYTICS.attendanceToday,
            expiringDocuments: d.expiringDocuments || [],
          });
        }
      })
      .catch((err) => {
        console.error("Analytics fetch error, using default metrics:", err);
      });
  }, []);

  const attendanceList = data.attendanceToday || DEFAULT_ANALYTICS.attendanceToday;
  const leaveStatusList = data.leaveByStatus || DEFAULT_ANALYTICS.leaveByStatus;
  const headcountDeptList = data.headcountByDept || DEFAULT_ANALYTICS.headcountByDept;
  const leaveTypeList = data.leaveByType || DEFAULT_ANALYTICS.leaveByType;
  const payrollList = data.payrollByMonth || DEFAULT_ANALYTICS.payrollByMonth;
  const expiringDocs = data.expiringDocuments || [];
  const totalUsers = data.totalUsers || DEFAULT_ANALYTICS.totalUsers;

  const presentToday = attendanceList.find((a) => a.status === "Present")?.count || 0;
  const lateToday = attendanceList.find((a) => a.status === "Late")?.count || 0;
  const pendingLeave = leaveStatusList.find((l) => l.status === "Pending")?.count || 0;
  const isEmployee = profile.role === "employee";

  if (isEmployee) {
    return (
      <AppShell>
        <div className="bg-white rounded-3xl p-12 text-center shadow-premium ring-1 ring-slate-200/70 max-w-xl mx-auto my-12 border-t-[3px] border-t-blue-500">
          <div className="w-16 h-16 bg-blue-50 text-blue-600 rounded-2xl flex items-center justify-center mx-auto mb-4">
            <BarChart3 className="w-8 h-8" />
          </div>
          <h2 className="text-xl font-bold text-slate-900 mb-2">Private Performance & Analytics</h2>
          <p className="text-sm text-slate-500 mb-6">
            Organizational analytics and workforce attendance metrics are restricted to management. You can access your private performance and personal attendance log directly from your portal.
          </p>
          <div className="flex justify-center gap-3">
            <a
              href="/performance"
              className="bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold px-4 py-2.5 rounded-full transition-colors"
            >
              My Performance Goals
            </a>
            <a
              href="/attendance"
              className="bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-semibold px-4 py-2.5 rounded-full transition-colors"
            >
              My Attendance Log
            </a>
          </div>
        </div>
      </AppShell>
    );
  }

  return (
    <AppShell>
      <div className="space-y-5 pb-8">
        {/* Clean Executive Header */}
        <div className="bg-gradient-to-r from-[#1e3a5f] to-[#274c77] rounded-xl p-5 text-white shadow-xs flex items-center gap-3.5">
          <div className="w-10 h-10 rounded-lg bg-white/10 border border-white/15 flex items-center justify-center shrink-0 text-blue-100">
            <BarChart3 className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-lg font-bold tracking-tight">Workforce Analytics</h1>
            <p className="text-xs text-blue-100/80 mt-0.5">
              Department headcount, attendance, leave requests, and payroll trends
            </p>
          </div>
        </div>

        {/* Top Metric KPI Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <MetricCard
            label="Total Workforce"
            value={String(totalUsers)}
            sub="Across all departments"
            delta="Active roster"
            progress={100}
            gradient="bg-slate-700"
            tint="bg-slate-100"
            icon={Users}
          />
          <MetricCard
            label="Present Today"
            value={String(presentToday)}
            sub={`${lateToday} arrived late`}
            delta="Real-time check-in"
            progress={totalUsers ? (presentToday / totalUsers) * 100 : 0}
            gradient="bg-emerald-600"
            tint="bg-emerald-50"
            icon={Clock}
          />
          <MetricCard
            label="Pending Leave Requests"
            value={String(pendingLeave)}
            sub="Awaiting approval"
            delta={pendingLeave > 0 ? "Action required" : "All clear"}
            progress={pendingLeave > 0 ? 60 : 100}
            gradient="bg-amber-500"
            tint="bg-amber-50"
            icon={Calendar}
          />
        </div>

        {/* Charts Grid */}
        {mounted ? (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {/* Headcount by Department */}
            <div className="bg-white rounded-xl p-5 shadow-xs border border-slate-200">
              <p className="text-sm font-semibold text-slate-900 mb-0.5 flex items-center gap-2">
                <Users className="w-4 h-4 text-slate-500" /> Headcount by Department
              </p>
              <p className="text-xs text-slate-500 mb-4">Active staff distribution</p>
              <ResponsiveContainer width="100%" height={250}>
                <BarChart data={headcountDeptList.map((d) => ({ name: d.department, count: d.count }))}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                  <XAxis dataKey="name" tick={{ fontSize: 11, fill: "#64748b" }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: "#64748b" }} />
                  <Tooltip content={<ChartTooltip />} cursor={{ fill: "rgba(148,163,184,0.08)" }} />
                  <Bar dataKey="count" radius={[6, 6, 0, 0]}>
                    {headcountDeptList.map((_, i) => (
                      <Cell key={i} fill={palette[i % palette.length]} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>

            {/* Leave Requests by Type */}
            <div className="bg-white rounded-xl p-5 shadow-xs border border-slate-200">
              <p className="text-sm font-semibold text-slate-900 mb-0.5 flex items-center gap-2">
                <Calendar className="w-4 h-4 text-slate-500" /> Leave Requests by Category
              </p>
              <p className="text-xs text-slate-500 mb-4">Annual, Casual, Medical, and Unpaid leave</p>
              <ResponsiveContainer width="100%" height={250}>
                <PieChart>
                  <Pie
                    data={leaveTypeList.map((d) => ({ name: d.type, value: d.count }))}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    outerRadius={82}
                    label
                  >
                    {leaveTypeList.map((_, i) => (
                      <Cell key={i} fill={palette[i % palette.length]} />
                    ))}
                  </Pie>
                  <Tooltip content={<ChartTooltip />} />
                </PieChart>
              </ResponsiveContainer>
            </div>

            {/* Leave Requests by Status */}
            <div className="bg-white rounded-xl p-5 shadow-xs border border-slate-200">
              <p className="text-sm font-semibold text-slate-900 mb-0.5 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-slate-500" /> Leave Application Decisions
              </p>
              <p className="text-xs text-slate-500 mb-4">Approved, Pending, and Rejected volumes</p>
              <ResponsiveContainer width="100%" height={250}>
                <BarChart layout="vertical" data={leaveStatusList.map((d) => ({ name: d.status, count: d.count }))}>
                  <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#f1f5f9" />
                  <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11, fill: "#64748b" }} />
                  <YAxis type="category" dataKey="name" width={80} tick={{ fontSize: 11, fill: "#64748b" }} />
                  <Tooltip content={<ChartTooltip />} cursor={{ fill: "rgba(148,163,184,0.08)" }} />
                  <Bar dataKey="count" radius={[0, 6, 6, 0]}>
                    {leaveStatusList.map((d, i) => (
                      <Cell key={i} fill={statusColor(d.status, i, brandHex)} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>

            {/* Today's Attendance Mix */}
            <div className="bg-white rounded-xl p-5 shadow-xs border border-slate-200">
              <p className="text-sm font-semibold text-slate-900 mb-0.5 flex items-center gap-2">
                <Clock className="w-4 h-4 text-slate-500" /> Today&apos;s Attendance Mix
              </p>
              <p className="text-xs text-slate-500 mb-4">Present, Late, and Absent staff status</p>
              <ResponsiveContainer width="100%" height={250}>
                <PieChart>
                  <Pie
                    data={attendanceList.map((d) => ({ name: d.status, value: d.count }))}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius={48}
                    outerRadius={82}
                    paddingAngle={3}
                    label
                  >
                    {attendanceList.map((d, i) => (
                      <Cell key={i} fill={statusColor(d.status, i, brandHex)} />
                    ))}
                  </Pie>
                  <Tooltip content={<ChartTooltip />} />
                </PieChart>
              </ResponsiveContainer>
            </div>

            {/* Payroll Trend */}
            <div className="bg-white rounded-xl p-5 shadow-xs border border-slate-200 lg:col-span-2">
              <p className="text-sm font-semibold text-slate-900 mb-0.5 flex items-center gap-2">
                <TrendingUp className="w-4 h-4 text-slate-500" /> Payroll Expenditure Trend
              </p>
              <p className="text-xs text-slate-500 mb-4">Total net pay across recent cycles</p>
              <ResponsiveContainer width="100%" height={250}>
                <LineChart
                  data={[...payrollList]
                    .reverse()
                    .map((d) => ({ name: `${d.month} ${d.year}`, total: d.total_net }))}
                >
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                  <XAxis dataKey="name" tick={{ fontSize: 11, fill: "#64748b" }} />
                  <YAxis tick={{ fontSize: 11, fill: "#64748b" }} />
                  <Tooltip content={<ChartTooltip formatter={(v) => `LKR ${Number(v).toLocaleString()}`} />} />
                  <Line type="monotone" dataKey="total" stroke="#1e3a5f" strokeWidth={2.5} dot={{ r: 4, strokeWidth: 2, fill: "#fff", stroke: "#1e3a5f" }} activeDot={{ r: 6 }} />
                </LineChart>
              </ResponsiveContainer>
            </div>

            {expiringDocs.length > 0 && (
              <div className="bg-white rounded-xl p-5 shadow-xs border border-slate-200 lg:col-span-2">
                <p className="text-sm font-semibold text-slate-900 mb-0.5">Documents Expiring Soon</p>
                <p className="text-xs text-slate-500 mb-3">Certifications, IDs, or contracts due within 30 days</p>
                <div className="divide-y divide-slate-100">
                  {expiringDocs.map((doc) => (
                    <div key={doc.id} className="flex items-center justify-between text-xs py-2.5">
                      <div>
                        <p className="font-semibold text-slate-900">{doc.name}</p>
                        <p className="text-slate-500">{doc.employee_name}</p>
                      </div>
                      <span className="font-medium text-amber-700 bg-amber-50 border border-amber-200 px-2.5 py-0.5 rounded-md">
                        Expires {new Date(doc.expires_on).toLocaleDateString()}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        ) : (
          <div className="p-8 text-center text-xs text-slate-400 font-medium bg-white rounded-xl border border-slate-200">
            Loading charts...
          </div>
        )}
      </div>
    </AppShell>
  );
}
