"use client";

import { useEffect, useState, useMemo } from "react";
import AppShell from "@/components/AppShell";
import MetricCard from "@/components/MetricCard";
import { useStore } from "@/lib/store";
import { getColomboDate } from "@/lib/time";
import {
  MousePointer,
  Home,
  Clock,
  ShieldCheck,
  ShieldAlert,
  Users,
  Search,
  RefreshCw,
  Eye,
  Calendar,
  Zap,
  CheckCircle2,
  FileText,
  AlertCircle,
  X,
} from "lucide-react";
import clsx from "clsx";

type WfhRosterEmployee = {
  userId: string;
  employeeId: string;
  name: string;
  email: string;
  department: string;
  title: string;
  avatarColor: string;
  wfhDate: string;
  scheduledHours: string;
  checkIn: string | null;
  checkOut: string | null;
  status: "Active" | "Idle" | "Offline";
  wfhSessionStart: string | null;
  wfhSessionEnd: string | null;
  lastMouseActivityAt: string | null;
  lastInteractionAt: string | null;
  totalActiveSeconds: number;
  totalIdleSeconds: number;
  totalActiveTimeStr: string;
  totalIdleTimeStr: string;
  sessionDurationStr: string;
  mouseClicks: number;
  mouseMoves: number;
  keystrokes: number;
  scrolls: number;
  wfhTaskNote: string | null;
};

export default function WfhMonitoringPage() {
  const { profile } = useStore();
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<{
    date: string;
    totalWfhEmployees: number;
    activeCount: number;
    idleCount: number;
    offlineCount: number;
    totalWfhActiveHoursStr: string;
    wfhEmployees: WfhRosterEmployee[];
  } | null>(null);

  // Filter & Search states
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [deptFilter, setDeptFilter] = useState("all");

  // Timeline Drill-down Modal state
  const [selectedEmp, setSelectedEmp] = useState<WfhRosterEmployee | null>(null);
  const [timelineLoading, setTimelineLoading] = useState(false);
  const [timelineData, setTimelineData] = useState<any>(null);

  const isHrOrAdmin =
    (profile as any)?.isPlatformAdmin ||
    ["super_admin", "system_admin", "hr_director", "hr_admin", "admin", "hr"].includes(profile.role);

  const fetchData = async () => {
    if (!isHrOrAdmin) return;
    setLoading(true);
    try {
      const res = await fetch("/api/wfh-monitoring/dashboard", { credentials: "include" });
      if (res.ok) {
        const json = await res.json();
        setData(json);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
    const interval = setInterval(fetchData, 15000); // 15s live refresh
    return () => clearInterval(interval);
  }, [isHrOrAdmin]);

  const openTimelineModal = async (emp: WfhRosterEmployee) => {
    setSelectedEmp(emp);
    setTimelineLoading(true);
    setTimelineData(null);
    try {
      const res = await fetch(`/api/wfh-monitoring/timeline?userId=${emp.userId}&date=${emp.wfhDate}`, { credentials: "include" });
      if (res.ok) {
        const json = await res.json();
        setTimelineData(json);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setTimelineLoading(false);
    }
  };

  const filteredEmployees = useMemo(() => {
    if (!data?.wfhEmployees) return [];
    return data.wfhEmployees.filter((emp) => {
      if (statusFilter !== "all" && emp.status !== statusFilter) return false;
      if (deptFilter !== "all" && emp.department.toLowerCase() !== deptFilter.toLowerCase()) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        const matchName = emp.name.toLowerCase().includes(q);
        const matchId = emp.employeeId.toLowerCase().includes(q);
        const matchDept = emp.department.toLowerCase().includes(q);
        if (!matchName && !matchId && !matchDept) return false;
      }
      return true;
    });
  }, [data, statusFilter, deptFilter, search]);

  const departments = Array.from(new Set((data?.wfhEmployees || []).map((e) => e.department))).filter(Boolean);

  if (!isHrOrAdmin) {
    return (
      <AppShell>
        <div className="p-8 max-w-xl mx-auto text-center space-y-4">
          <div className="w-16 h-16 rounded-3xl bg-rose-50 text-rose-600 border border-rose-200 flex items-center justify-center mx-auto shadow-md">
            <ShieldAlert className="w-8 h-8" />
          </div>
          <h2 className="text-xl font-extrabold text-slate-900">Access Restricted</h2>
          <p className="text-xs text-slate-500">
            The WFH Mouse &amp; Activity Monitoring Dashboard is restricted to authorized HR Directors and Administration personnel.
          </p>
        </div>
      </AppShell>
    );
  }

  return (
    <AppShell>
      <div className="space-y-5 pb-10">
        {/* Clean Executive Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-gradient-to-r from-[#1e3a5f] to-[#274c77] text-white p-5 rounded-xl shadow-xs">
          <div className="flex items-center gap-3.5">
            <div className="w-10 h-10 rounded-lg bg-white/10 border border-white/15 flex items-center justify-center shrink-0 text-blue-100">
              <MousePointer className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-lg font-bold text-white tracking-tight">
                WFH Activity Monitoring
              </h1>
              <p className="text-xs text-blue-100/80 mt-0.5">
                Activity signals for approved Work-From-Home staff during shift hours
              </p>
            </div>
          </div>

          <button
            onClick={fetchData}
            className="flex items-center gap-1.5 text-xs font-semibold text-[#1e3a5f] bg-white hover:bg-blue-50 px-3.5 py-2 rounded-lg transition-colors cursor-pointer shrink-0"
          >
            <RefreshCw className={clsx("w-3.5 h-3.5", loading && "animate-spin")} />
            <span>Refresh</span>
          </button>
        </div>

        {/* WFH Executive Metric Cards Grid */}
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-3.5">
          <MetricCard
            label="WFH Approved"
            value={String(data?.totalWfhEmployees || 0)}
            sub="Official WFH shift"
            delta="Enabled"
            progress={100}
            gradient="bg-slate-700"
            tint="bg-slate-100"
            icon={Home}
          />
          <MetricCard
            label="Active Workers"
            value={String(data?.activeCount || 0)}
            sub="Real-time input"
            delta="Active"
            progress={data?.totalWfhEmployees ? Math.round(((data?.activeCount || 0) / data.totalWfhEmployees) * 100) : 0}
            gradient="bg-emerald-600"
            tint="bg-emerald-50"
            icon={Zap}
          />
          <MetricCard
            label="Idle Workers"
            value={String(data?.idleCount || 0)}
            sub="No input (3m+)"
            delta="Idle"
            progress={data?.totalWfhEmployees ? Math.round(((data?.idleCount || 0) / data.totalWfhEmployees) * 100) : 0}
            gradient="bg-amber-500"
            tint="bg-amber-50"
            icon={Clock}
          />
          <MetricCard
            label="Offline / Ended"
            value={String(data?.offlineCount || 0)}
            sub="Shift completed"
            delta="Offline"
            progress={data?.totalWfhEmployees ? Math.round(((data?.offlineCount || 0) / data.totalWfhEmployees) * 100) : 0}
            gradient="bg-slate-700"
            tint="bg-slate-100"
            icon={CheckCircle2}
          />
          <MetricCard
            label="Total WFH Active"
            value={data?.totalWfhActiveHoursStr || "0m"}
            sub="Combined hours"
            delta="Aggregate"
            progress={100}
            gradient="bg-blue-600"
            tint="bg-blue-50"
            icon={MousePointer}
          />
        </div>

        {/* Live WFH Roster Table */}
        <div className="bg-white rounded-xl p-5 shadow-xs border border-slate-200 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-3 border-b border-slate-100">
            <div>
              <h3 className="text-base font-extrabold text-slate-900 flex items-center gap-2">
                <Home className="w-4 h-4 text-cyan-600" />
                Approved WFH Employee Activity Roster
              </h3>
              <p className="text-xs text-slate-500">
                Mouse movement, clicks, keystrokes, and active/idle durations for WFH staff
              </p>
            </div>

            <div className="flex items-center gap-2.5 flex-wrap">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search WFH staff..."
                  className="text-xs pl-8 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-xl outline-none focus:border-cyan-500 text-slate-800 font-medium"
                />
              </div>

              <select
                value={deptFilter}
                onChange={(e) => setDeptFilter(e.target.value)}
                className="text-xs px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl outline-none focus:border-cyan-500 text-slate-800 font-medium cursor-pointer"
              >
                <option value="all">All Departments</option>
                {departments.map((d) => (
                  <option key={d} value={d}>{d}</option>
                ))}
              </select>

              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="text-xs px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl outline-none focus:border-cyan-500 text-slate-800 font-medium cursor-pointer"
              >
                <option value="all">All Statuses</option>
                <option value="Active">Active</option>
                <option value="Idle">Idle</option>
                <option value="Offline">Offline</option>
              </select>
            </div>
          </div>

          {/* Table */}
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="bg-slate-50 text-slate-500 font-bold uppercase tracking-wider text-[10px] border-b border-slate-200">
                  <th className="p-3">Employee &amp; ID</th>
                  <th className="p-3">Department</th>
                  <th className="p-3">Scheduled WFH Hours</th>
                  <th className="p-3">Status</th>
                  <th className="p-3">Last Mouse Activity</th>
                  <th className="p-3">Active Duration</th>
                  <th className="p-3">Idle Duration</th>
                  <th className="p-3">Session Duration</th>
                  <th className="p-3 text-right">Timeline</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-medium text-slate-800">
                {filteredEmployees.map((emp) => (
                  <tr key={emp.userId} className="hover:bg-cyan-50/40 transition-colors">
                    <td className="p-3">
                      <div className="flex items-center gap-3">
                        <div
                          className="w-9 h-9 rounded-xl flex items-center justify-center text-white font-extrabold text-xs shadow-xs shrink-0"
                          style={{ backgroundColor: emp.avatarColor || "#06b6d4" }}
                        >
                          {emp.name.slice(0, 2).toUpperCase()}
                        </div>
                        <div>
                          <p className="font-extrabold text-slate-900 text-xs">{emp.name}</p>
                          <p className="text-[10px] text-cyan-700 font-mono font-bold">{emp.employeeId}</p>
                        </div>
                      </div>
                    </td>

                    <td className="p-3">
                      <span className="text-slate-700 font-medium">{emp.department}</span>
                      <span className="block text-[10px] text-slate-400">{emp.title}</span>
                    </td>

                    <td className="p-3 font-mono font-bold text-slate-700">
                      {emp.scheduledHours}
                    </td>

                    <td className="p-3">
                      <span className={clsx(
                        "inline-flex items-center gap-1.5 text-[11px] font-bold px-2.5 py-1 rounded-full border",
                        emp.status === "Active" ? "bg-emerald-50 text-emerald-700 border-emerald-300" :
                        emp.status === "Idle" ? "bg-amber-50 text-amber-700 border-amber-300" :
                        "bg-slate-100 text-slate-600 border-slate-300"
                      )}>
                        <span className={clsx(
                          "w-2 h-2 rounded-full",
                          emp.status === "Active" ? "bg-emerald-500 animate-pulse" :
                          emp.status === "Idle" ? "bg-amber-500" : "bg-slate-400"
                        )} />
                        {emp.status}
                      </span>
                    </td>

                    <td className="p-3 font-mono text-[11px] text-slate-600">
                      {emp.lastMouseActivityAt
                        ? new Date(emp.lastMouseActivityAt).toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false })
                        : "No Signal"}
                    </td>

                    <td className="p-3 font-mono font-bold text-emerald-700">
                      {emp.totalActiveTimeStr}
                    </td>

                    <td className="p-3 font-mono text-amber-700">
                      {emp.totalIdleTimeStr}
                    </td>

                    <td className="p-3 font-mono text-blue-700 font-bold">
                      {emp.sessionDurationStr}
                    </td>

                    <td className="p-3 text-right">
                      <button
                        onClick={() => openTimelineModal(emp)}
                        className="btn-press flex items-center gap-1 text-xs font-bold text-cyan-700 bg-cyan-50 hover:bg-cyan-100 border border-cyan-200 px-3 py-1.5 rounded-xl transition-colors cursor-pointer ml-auto"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>Timeline</span>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Interactive WFH Activity Timeline Modal */}
        {selectedEmp && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/75 animate-in fade-in">
            <div className="bg-white rounded-3xl p-6 sm:p-7 max-w-xl w-full shadow-2xl border border-slate-200 space-y-5 max-h-[90vh] flex flex-col">
              <div className="flex items-center justify-between border-b border-slate-100 pb-4 shrink-0">
                <div className="flex items-center gap-3">
                  <div
                    className="w-11 h-11 rounded-2xl flex items-center justify-center text-white font-extrabold text-base shadow-md"
                    style={{ backgroundColor: selectedEmp.avatarColor || "#06b6d4" }}
                  >
                    {selectedEmp.name.slice(0, 2).toUpperCase()}
                  </div>
                  <div>
                    <h3 className="font-extrabold text-slate-900 text-base">{selectedEmp.name} — WFH Timeline</h3>
                    <p className="text-xs text-slate-500">{selectedEmp.employeeId} • {selectedEmp.department} ({selectedEmp.wfhDate})</p>
                  </div>
                </div>
                <button
                  onClick={() => setSelectedEmp(null)}
                  className="text-slate-400 hover:text-slate-600 p-1.5 rounded-full hover:bg-slate-100 transition-colors"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Timeline Disclaimer Callout */}
              <div className="bg-amber-50 border border-amber-200 rounded-2xl p-3.5 text-xs text-amber-900 flex items-start gap-2.5 shrink-0">
                <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                <div>
                  <span className="font-extrabold block">Official Activity Signal Disclaimer:</span>
                  <span className="text-amber-800 text-[11px] leading-snug">
                    Activity signals represent basic mouse and keyboard interaction metrics and are strictly intended as activity signals, not definitive proof of continuous manual labor.
                  </span>
                </div>
              </div>

              {/* Chronological Timeline Container */}
              <div className="overflow-y-auto flex-1 space-y-3 pr-2">
                {timelineLoading ? (
                  <div className="p-8 text-center text-slate-400 text-xs flex items-center justify-center gap-2">
                    <RefreshCw className="w-4 h-4 animate-spin text-cyan-600" /> Loading WFH timeline events...
                  </div>
                ) : (
                  (timelineData?.timeline || []).map((item: any) => (
                    <div key={item.id} className="flex items-start gap-3 p-3 rounded-2xl bg-slate-50 border border-slate-200 text-xs">
                      <span className="text-xl shrink-0 mt-0.5">{item.icon}</span>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-extrabold text-slate-900 text-xs">{item.label}</span>
                          <span className="font-mono text-xs font-bold text-slate-600 bg-white px-2 py-0.5 rounded border border-slate-200">
                            {item.timeStr}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-500 mt-0.5">{item.description}</p>
                      </div>
                    </div>
                  ))
                )}
              </div>

              <div className="pt-3 border-t border-slate-100 flex justify-end shrink-0">
                <button
                  onClick={() => setSelectedEmp(null)}
                  className="px-5 py-2.5 bg-slate-100 hover:bg-slate-200 font-bold rounded-2xl text-slate-700 text-xs transition-colors"
                >
                  Close Timeline
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </AppShell>
  );
}
