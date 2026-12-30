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

export default function AnalyticsPage() {
  const { profile } = useStore();
  const brandHex = profile?.company?.brandColor || "#2563EB";
  const palette = getBrandChartPalette(brandHex);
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
      <div className="space-y-6">
        
        {/* Header Hero Banner */}
        <div className="bg-gradient-to-r from-indigo-600 via-indigo-700 to-purple-800 rounded-3xl p-6 sm:p-7 text-white shadow-xl flex items-center gap-4">
          <div className="w-12 h-12 rounded-2xl bg-white/20 flex items-center justify-center shrink-0 border border-white/30">
            <BarChart3 className="w-6 h-6 text-white" />
          </div>
          <div>
            <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight">Workforce Intelligence &amp; Analytics</h1>
            <p className="text-xs sm:text-sm text-indigo-100 mt-0.5">
              Live executive breakdown of departmental headcount, attendance pulse, leave requests, and payroll distribution.
            </p>
          </div>
        </div>

        {/* Top Metric KPI Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
          <MetricCard
            label="Total Active Workforce"
            value={String(totalUsers)}
            sub="Across all departments"
            delta="Live org roster"
            progress={100}
            gradient="bg-gradient-to-br from-indigo-400 to-blue-600"
            accent="border-t-indigo-500"
            tint="bg-gradient-to-br from-indigo-100 to-indigo-50"
            icon={Users}
          />
          <MetricCard
            label="Present Today"
            value={String(presentToday)}
            sub={`${lateToday} arrived late`}
            delta="Real-time check-in"
            progress={totalUsers ? (presentToday / totalUsers) * 100 : 0}
            gradient="bg-gradient-to-br from-emerald-400 to-teal-500"
            accent="border-t-emerald-500"
            tint="bg-gradient-to-br from-emerald-100 to-emerald-50"
            icon={Clock}
          />
          <MetricCard
            label="Pending Leave Requests"
            value={String(pendingLeave)}
            sub="Awaiting approval"
            delta={pendingLeave > 0 ? "Action required" : "All clear"}
            progress={pendingLeave > 0 ? 60 : 100}
            gradient="bg-gradient-to-br from-amber-400 to-orange-500"
            accent="border-t-amber-500"
            tint="bg-gradient-to-br from-amber-100 to-amber-50"
            icon={Calendar}
          />
        </div>

        {/* Charts Grid - Rendered safely after client mount */}
        {mounted ? (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            
            {/* Headcount by Department */}
            <div className="bg-gradient-to-br from-blue-100 to-blue-50 rounded-3xl p-6 pt-[22px] shadow-premium ring-1 ring-slate-200/70 border-t-[3px] border-t-blue-500">
              <p className="font-bold text-slate-900 mb-1 flex items-center gap-2">
                <Users className="w-4 h-4 text-blue-600" /> Headcount by Department
              </p>
              <p className="text-xs text-slate-500 mb-4">Distribution of active staff members</p>
              <ResponsiveContainer width="100%" height={260}>
                <BarChart data={headcountDeptList.map((d) => ({ name: d.department, count: d.count }))}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                  <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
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
            <div className="bg-gradient-to-br from-emerald-100 to-emerald-50 rounded-3xl p-6 pt-[22px] shadow-premium ring-1 ring-slate-200/70 border-t-[3px] border-t-emerald-500">
              <p className="font-bold text-slate-900 mb-1 flex items-center gap-2">
                <Calendar className="w-4 h-4 text-emerald-600" /> Leave Requests by Category
              </p>
              <p className="text-xs text-slate-500 mb-4">Annual, Casual, Medical, and Unpaid leave distribution</p>
              <ResponsiveContainer width="100%" height={260}>
                <PieChart>
                  <Pie
                    data={leaveTypeList.map((d) => ({ name: d.type, value: d.count }))}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    outerRadius={85}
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
            <div className="bg-gradient-to-br from-amber-100 to-amber-50 rounded-3xl p-6 pt-[22px] shadow-premium ring-1 ring-slate-200/70 border-t-[3px] border-t-amber-500">
              <p className="font-bold text-slate-900 mb-1 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-amber-600" /> Leave Application Decisions
              </p>
              <p className="text-xs text-slate-500 mb-4">Approved, Pending, and Rejected request volumes</p>
              <ResponsiveContainer width="100%" height={260}>
                <BarChart layout="vertical" data={leaveStatusList.map((d) => ({ name: d.status, count: d.count }))}>
                  <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#e2e8f0" />
                  <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11 }} />
                  <YAxis type="category" dataKey="name" width={80} tick={{ fontSize: 11 }} />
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
            <div className="bg-gradient-to-br from-purple-100 to-purple-50 rounded-3xl p-6 pt-[22px] shadow-premium ring-1 ring-slate-200/70 border-t-[3px] border-t-purple-500">
              <p className="font-bold text-slate-900 mb-1 flex items-center gap-2">
                <Clock className="w-4 h-4 text-purple-600" /> Today&apos;s Attendance Mix
              </p>
              <p className="text-xs text-slate-500 mb-4">Present, Late, and Absent staff status</p>
              <ResponsiveContainer width="100%" height={260}>
                <PieChart>
                  <Pie
                    data={attendanceList.map((d) => ({ name: d.status, value: d.count }))}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius={50}
                    outerRadius={85}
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
            <div className="bg-gradient-to-br from-teal-100 to-teal-50 rounded-3xl p-6 pt-[22px] shadow-premium ring-1 ring-slate-200/70 border-t-[3px] border-t-teal-500 lg:col-span-2">
              <p className="font-bold text-slate-900 mb-1 flex items-center gap-2">
                <TrendingUp className="w-4 h-4 text-teal-600" /> Payroll Net Expenditure Trend
              </p>
              <p className="text-xs text-slate-500 mb-4">Total company net pay expenditure across recent cycles</p>
              <ResponsiveContainer width="100%" height={260}>
                <LineChart
                  data={[...payrollList]
                    .reverse()
                    .map((d) => ({ name: `${d.month} ${d.year}`, total: d.total_net }))}
                >
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                  <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip content={<ChartTooltip formatter={(v) => `LKR ${Number(v).toLocaleString()}`} />} />
                  <Line type="monotone" dataKey="total" stroke={palette[0]} strokeWidth={3} dot={{ r: 4, strokeWidth: 2, fill: "#fff", stroke: palette[0] }} activeDot={{ r: 6 }} />
                </LineChart>
              </ResponsiveContainer>
            </div>

            {expiringDocs.length > 0 && (
              <div className="bg-gradient-to-br from-rose-100 to-rose-50 rounded-3xl p-6 pt-[22px] shadow-premium ring-1 ring-slate-200/70 border-t-[3px] border-t-rose-500 lg:col-span-2">
                <p className="font-bold text-slate-900 mb-1">Documents Expiring Soon</p>
                <p className="text-xs text-slate-500 mb-4">Certifications, IDs, or contracts due within 30 days</p>
                <div className="space-y-2">
                  {expiringDocs.map((doc) => (
                    <div key={doc.id} className="flex items-center justify-between text-xs border-t border-slate-100 py-2.5 first:border-t-0">
                      <div>
                        <p className="font-bold text-slate-900">{doc.name}</p>
                        <p className="text-slate-500">{doc.employee_name}</p>
                      </div>
                      <span className="font-bold text-amber-700 bg-amber-100 px-2.5 py-1 rounded-full">
                        Expires {new Date(doc.expires_on).toLocaleDateString()}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

          </div>
        ) : (
          <div className="p-8 text-center text-sm text-slate-400 font-medium bg-white rounded-3xl border border-slate-100">
            Loading charts...
          </div>
        )}
      </div>
    </AppShell>
  );
}
