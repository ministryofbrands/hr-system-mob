"use client";

import { useEffect, useState, useMemo } from "react";
import AppShell from "@/components/AppShell";
import MetricCard from "@/components/MetricCard";
import InteractiveMonitoringMap, { MonitoredEmployee } from "@/components/tracking/InteractiveMonitoringMap";
import { useStore } from "@/lib/store";
import { getColomboDate } from "@/lib/time";
import {
  Activity,
  MapPin,
  Clock,
  ShieldCheck,
  ShieldAlert,
  Users,
  Search,
  Filter,
  CheckCircle2,
  AlertCircle,
  Building2,
  Home,
  Globe,
  Radio,
  Zap,
  MousePointer,
  Keyboard,
  Mouse,
  RefreshCw,
  Eye,
  SlidersHorizontal,
} from "lucide-react";
import clsx from "clsx";

export default function EmployeeMonitoringPage() {
  const { profile } = useStore();
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<{
    date: string;
    totalEmployees: number;
    activeCount: number;
    idleCount: number;
    offlineCount: number;
    inOfficeCount: number;
    wfhCount: number;
    breachCount: number;
    hq: { lat: number; lng: number; name: string; radiusMeters: number; address?: string };
    employees: MonitoredEmployee[];
  } | null>(null);

  // Employee self-service data
  const [myActivity, setMyActivity] = useState<any>(null);

  // Filters
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [deptFilter, setDeptFilter] = useState("all");
  const [selectedEmp, setSelectedEmp] = useState<MonitoredEmployee | null>(null);

  const isHrOrAdmin =
    (profile as any)?.isPlatformAdmin ||
    ["super_admin", "system_admin", "hr_director", "hr_admin", "admin", "hr"].includes(profile.role);

  const fetchData = async () => {
    setLoading(true);
    try {
      if (isHrOrAdmin) {
        const res = await fetch("/api/attendance/activity-monitoring", { credentials: "include" });
        if (res.ok) {
          const json = await res.json();
          setData(json);
        }
      }
      const myRes = await fetch("/api/attendance/my-activity", { credentials: "include" });
      if (myRes.ok) {
        const myJson = await myRes.json();
        setMyActivity(myJson);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
    const interval = setInterval(fetchData, 15000); // 15-second refresh interval
    return () => clearInterval(interval);
  }, [isHrOrAdmin]);

  const filteredEmployees = useMemo(() => {
    if (!data?.employees) return [];
    return data.employees.filter((emp) => {
      if (statusFilter !== "all" && emp.activityStatus !== statusFilter) return false;
      if (deptFilter !== "all" && emp.department.toLowerCase() !== deptFilter.toLowerCase()) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        const matchName = emp.name.toLowerCase().includes(q);
        const matchEmail = emp.email.toLowerCase().includes(q);
        const matchDept = emp.department.toLowerCase().includes(q);
        if (!matchName && !matchEmail && !matchDept) return false;
      }
      return true;
    });
  }, [data, statusFilter, deptFilter, search]);

  const departments = Array.from(new Set((data?.employees || []).map((e) => e.department))).filter(Boolean);

  return (
    <AppShell>
      <div className="space-y-6 pb-12">
        {/* Page Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-6 rounded-3xl shadow-sm border border-slate-200">
          <div>
            <div className="flex items-center gap-2">
              <span className="p-2 rounded-xl bg-blue-50 text-blue-600">
                <Activity className="w-5 h-5" />
              </span>
              <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
                {isHrOrAdmin ? "Employee Activity & Real-Time Location Dashboard" : "My Activity & Location Transparency"}
              </h1>
            </div>
            <p className="text-xs text-slate-500 mt-1">
              {isHrOrAdmin
                ? "Enterprise monitoring console with real-time location integrity, activity signals, and automatic shift shutdown."
                : "Your personal working hours status, device permission, and automatic working-hours shutdown transparency."}
            </p>
          </div>

          <div className="flex items-center gap-3">
            <button
              onClick={fetchData}
              className="btn-press flex items-center gap-2 text-xs font-bold text-slate-700 bg-slate-100 hover:bg-slate-200 px-4 py-2.5 rounded-2xl transition-colors cursor-pointer"
            >
              <RefreshCw className={clsx("w-3.5 h-3.5 text-blue-600", loading && "animate-spin")} />
              <span>Refresh Data</span>
            </button>
          </div>
        </div>

        {/* HR / ADMIN EXECUTIVE MONITORING VIEW */}
        {isHrOrAdmin && (
          <div className="space-y-6">
            {/* Metric Cards Grid */}
            <div className="grid grid-cols-2 lg:grid-cols-6 gap-3.5">
              <MetricCard
                label="Total Monitored"
                value={String(data?.totalEmployees || 0)}
                sub="Active Personnel"
                delta="Registered Staff"
                progress={100}
                gradient="bg-blue-600"
                icon={Users}
                accent="border-t-blue-500"
              />
              <MetricCard
                label="Active Working"
                value={String(data?.activeCount || 0)}
                sub="🟢 Real-Time Input"
                delta="Actively Interacting"
                progress={data?.totalEmployees ? Math.round(((data?.activeCount || 0) / data.totalEmployees) * 100) : 0}
                gradient="bg-emerald-600"
                icon={Zap}
                accent="border-t-emerald-500"
              />
              <MetricCard
                label="Idle Employees"
                value={String(data?.idleCount || 0)}
                sub="🟡 No Input (3m+)"
                delta="Temporarily Inactive"
                progress={data?.totalEmployees ? Math.round(((data?.idleCount || 0) / data.totalEmployees) * 100) : 0}
                gradient="bg-amber-500"
                icon={Clock}
                accent="border-t-amber-500"
              />
              <MetricCard
                label="In Office HQ"
                value={String(data?.inOfficeCount || 0)}
                sub="🏢 Inside Perimeter"
                delta="HQ Geofence"
                progress={data?.totalEmployees ? Math.round(((data?.inOfficeCount || 0) / data.totalEmployees) * 100) : 0}
                gradient="bg-indigo-600"
                icon={Building2}
                accent="border-t-indigo-500"
              />
              <MetricCard
                label="WFH Approved"
                value={String(data?.wfhCount || 0)}
                sub="🏡 Remote Work"
                delta="WFH Mode"
                progress={data?.totalEmployees ? Math.round(((data?.wfhCount || 0) / data.totalEmployees) * 100) : 0}
                gradient="bg-cyan-600"
                icon={Home}
                accent="border-t-cyan-500"
              />
              <MetricCard
                label="Geofence Breaches"
                value={String(data?.breachCount || 0)}
                sub={data?.breachCount ? "🚨 Out-of-Bounds" : "Zero Alerts"}
                delta="Outside Office Area"
                progress={data?.breachCount ? 100 : 0}
                gradient="bg-rose-600"
                icon={ShieldAlert}
                accent="border-t-rose-500"
              />
            </div>

            {/* Interactive Live Employee Tracking Map */}
            {data?.hq && (
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
                    <MapPin className="w-4 h-4 text-blue-600" />
                    Live Employee Geographic Map ({data.employees.length} Located)
                  </h3>
                  <span className="text-xs text-slate-500 font-mono">
                    HQ: {data.hq.name} ({data.hq.radiusMeters}m Geofence Radius)
                  </span>
                </div>
                <InteractiveMonitoringMap
                  employees={data.employees}
                  hq={data.hq}
                  selectedEmployeeId={selectedEmp?.userId}
                  onSelectEmployee={setSelectedEmp}
                />
              </div>
            )}

            {/* Real-Time Live Employee Status Table */}
            <div className="bg-white rounded-3xl p-6 shadow-sm border border-slate-200 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-3 border-b border-slate-100">
                <div>
                  <h3 className="text-base font-extrabold text-slate-900 flex items-center gap-2">
                    <Activity className="w-4 h-4 text-emerald-600" />
                    Real-Time Employee Activity &amp; Location Roster
                  </h3>
                  <p className="text-xs text-slate-500">Live active/idle durations, exact distance from office, and tracking state</p>
                </div>

                <div className="flex items-center gap-2.5 flex-wrap">
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      placeholder="Filter employee..."
                      className="text-xs pl-8 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-xl outline-none focus:border-blue-500 text-slate-800 font-medium"
                    />
                  </div>

                  <select
                    value={deptFilter}
                    onChange={(e) => setDeptFilter(e.target.value)}
                    className="text-xs px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl outline-none focus:border-blue-500 text-slate-800 font-medium cursor-pointer"
                  >
                    <option value="all">All Departments</option>
                    {departments.map((d) => (
                      <option key={d} value={d}>{d}</option>
                    ))}
                  </select>

                  <select
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value)}
                    className="text-xs px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl outline-none focus:border-blue-500 text-slate-800 font-medium cursor-pointer"
                  >
                    <option value="all">All Statuses</option>
                    <option value="active">🟢 Active</option>
                    <option value="idle">🟡 Idle</option>
                    <option value="offline">🔴 Offline</option>
                  </select>
                </div>
              </div>

              {/* Table */}
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="bg-slate-50 text-slate-500 font-bold uppercase tracking-wider text-[10px] border-b border-slate-200">
                      <th className="p-3">Employee</th>
                      <th className="p-3">Arrangement</th>
                      <th className="p-3">Activity Status</th>
                      <th className="p-3">Active Duration</th>
                      <th className="p-3">Idle Duration</th>
                      <th className="p-3">Distance / Location</th>
                      <th className="p-3">Tracking State</th>
                      <th className="p-3 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 font-medium text-slate-800">
                    {filteredEmployees.map((emp) => {
                      const isSelected = selectedEmp?.userId === emp.userId;
                      return (
                        <tr
                          key={emp.userId}
                          className={clsx(
                            "hover:bg-slate-50/80 transition-colors",
                            isSelected && "bg-blue-50/70"
                          )}
                        >
                          <td className="p-3">
                            <div className="flex items-center gap-3">
                              <div
                                className="w-9 h-9 rounded-xl flex items-center justify-center text-white font-extrabold text-xs shadow-xs shrink-0"
                                style={{ backgroundColor: emp.avatarColor || "#2563eb" }}
                              >
                                {emp.name.slice(0, 2).toUpperCase()}
                              </div>
                              <div>
                                <p className="font-extrabold text-slate-900 text-xs">{emp.name}</p>
                                <p className="text-[11px] text-slate-500">{emp.title} • {emp.department}</p>
                              </div>
                            </div>
                          </td>

                          <td className="p-3">
                            <span className={clsx(
                              "inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-1 rounded-full border",
                              emp.workArrangement === "Office" ? "bg-blue-50 text-blue-700 border-blue-200" :
                              emp.workArrangement === "WFH" ? "bg-cyan-50 text-cyan-700 border-cyan-200" :
                              "bg-purple-50 text-purple-700 border-purple-200"
                            )}>
                              {emp.workArrangement === "Office" ? "🏢 Office" : emp.workArrangement === "WFH" ? "🏡 WFH" : "🌐 Other"}
                            </span>
                          </td>

                          <td className="p-3">
                            <span className={clsx(
                              "inline-flex items-center gap-1.5 text-[11px] font-bold px-2.5 py-1 rounded-full border",
                              emp.activityStatus === "active" ? "bg-emerald-50 text-emerald-700 border-emerald-300" :
                              emp.activityStatus === "idle" ? "bg-amber-50 text-amber-700 border-amber-300" :
                              "bg-slate-100 text-slate-600 border-slate-300"
                            )}>
                              <span className={clsx(
                                "w-2 h-2 rounded-full",
                                emp.activityStatus === "active" ? "bg-emerald-500 animate-pulse" :
                                emp.activityStatus === "idle" ? "bg-amber-500" : "bg-slate-400"
                              )} />
                              {emp.activityStatus === "active" ? "Active" : emp.activityStatus === "idle" ? "Idle" : "Offline"}
                            </span>
                          </td>

                          <td className="p-3 font-mono font-bold text-emerald-700">
                            {emp.activeDurationStr}
                          </td>

                          <td className="p-3 font-mono text-amber-700">
                            {emp.idleDurationStr}
                          </td>

                          <td className="p-3">
                            <div>
                              <p className="font-bold text-slate-900 text-[11px]">
                                {emp.distanceFromHqStr}
                                {emp.isOutOfOffice && (
                                  <span className="ml-1 text-[10px] bg-rose-100 text-rose-700 px-1.5 py-0.5 rounded font-extrabold">
                                    Breach
                                  </span>
                                )}
                              </p>
                              <p className="text-[10px] text-slate-400 truncate max-w-xs">{emp.locationName}</p>
                            </div>
                          </td>

                          <td className="p-3">
                            <span className={clsx(
                              "text-[10px] font-bold px-2 py-0.5 rounded-full border",
                              emp.trackingStatus === "active" ? "bg-emerald-50 text-emerald-700 border-emerald-300" :
                              emp.trackingStatus === "permission_denied" ? "bg-rose-50 text-rose-700 border-rose-300" :
                              emp.trackingStatus === "stale" ? "bg-amber-50 text-amber-700 border-amber-300" :
                              "bg-slate-100 text-slate-500 border-slate-300"
                            )}>
                              {emp.trackingStatus === "active" ? "🟢 Active" :
                               emp.trackingStatus === "permission_denied" ? "⚠️ Permission Denied" :
                               emp.trackingStatus === "stale" ? "🕒 Location Stale" :
                               "⏹️ Session Ended"}
                            </span>
                          </td>

                          <td className="p-3 text-right">
                            <button
                              onClick={() => setSelectedEmp(emp)}
                              className="btn-press p-1.5 rounded-xl bg-slate-100 hover:bg-blue-50 text-slate-600 hover:text-blue-600 transition-colors"
                              title="View Details"
                            >
                              <Eye className="w-4 h-4" />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* EMPLOYEE SELF-SERVICE VIEW */}
        {myActivity && (
          <div className="bg-white rounded-3xl p-6 shadow-sm border border-slate-200 space-y-6">
            {/* Status Banner */}
            <div className={clsx(
              "p-5 rounded-2xl border flex items-center justify-between gap-4",
              myActivity.trackingStatus === "active"
                ? "bg-emerald-50/90 border-emerald-200 text-emerald-950"
                : "bg-slate-100 border-slate-200 text-slate-900"
            )}>
              <div className="flex items-center gap-3">
                <div className={clsx(
                  "w-12 h-12 rounded-2xl flex items-center justify-center text-white text-xl font-bold shadow-md",
                  myActivity.trackingStatus === "active" ? "bg-emerald-600" : "bg-slate-600"
                )}>
                  {myActivity.trackingStatus === "active" ? <Radio className="w-6 h-6 animate-pulse" /> : <ShieldCheck className="w-6 h-6" />}
                </div>
                <div>
                  <h3 className="font-extrabold text-base">
                    {myActivity.trackingStatus === "active"
                      ? "🟢 Real-Time Working Hours Activity Active"
                      : "⏹️ Tracking Session Cleanly Ended"}
                  </h3>
                  <p className="text-xs opacity-80 mt-0.5">
                    {myActivity.trackingStatus === "active"
                      ? "Tracking is active during your authorized shift hours (08:00 AM - 05:15 PM). Clean shutdown occurs automatically when shift ends."
                      : "No monitoring occurs outside authorized shift hours. Your privacy and boundary are guaranteed."}
                  </p>
                </div>
              </div>

              <span className="text-xs font-mono font-extrabold px-3 py-1 rounded-xl bg-white shadow-2xs border border-slate-200">
                {myActivity.workArrangement} Mode
              </span>
            </div>

            {/* Employee Stats Grid */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
              <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200">
                <p className="text-xs text-slate-500 font-medium">Active Working Duration</p>
                <p className="text-xl font-black text-emerald-600 mt-1 font-mono">{myActivity.activeDurationStr}</p>
                <p className="text-[10px] text-slate-400 mt-0.5">Measured via active system signals</p>
              </div>

              <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200">
                <p className="text-xs text-slate-500 font-medium">Idle Duration</p>
                <p className="text-xl font-black text-amber-600 mt-1 font-mono">{myActivity.idleDurationStr}</p>
                <p className="text-[10px] text-slate-400 mt-0.5">No input threshold (3m)</p>
              </div>

              <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200">
                <p className="text-xs text-slate-500 font-medium">Distance from HQ</p>
                <p className="text-xl font-black text-blue-600 mt-1 font-mono">{myActivity.distanceFromHqStr}</p>
                <p className="text-[10px] text-slate-400 mt-0.5">Geodesic distance to office</p>
              </div>

              <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200">
                <p className="text-xs text-slate-500 font-medium">Device GPS Accuracy</p>
                <p className="text-xl font-black text-purple-600 mt-1 font-mono">
                  {myActivity.accuracyMeters != null ? `±${Math.round(myActivity.accuracyMeters)}m` : "N/A"}
                </p>
                <p className="text-[10px] text-slate-400 mt-0.5">Device HTML5 Geolocation API</p>
              </div>
            </div>

            {/* Interaction Signals Summary */}
            <div className="p-4 rounded-2xl bg-blue-50/60 border border-blue-100 text-xs text-slate-800 space-y-2">
              <h4 className="font-bold text-blue-900 flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-blue-600" />
                Privacy &amp; Interaction Signal Summary (No Content or Screen Captured)
              </h4>
              <div className="grid grid-cols-4 gap-2 font-mono text-[11px] pt-1">
                <div className="p-2 bg-white rounded-xl border border-blue-200">
                  <span className="text-slate-500 block">Mouse Activity:</span>
                  <span className="font-bold text-slate-900">{myActivity.mouseCount} signals</span>
                </div>
                <div className="p-2 bg-white rounded-xl border border-blue-200">
                  <span className="text-slate-500 block">Keyboard Activity:</span>
                  <span className="font-bold text-slate-900">{myActivity.keyboardCount} signals</span>
                </div>
                <div className="p-2 bg-white rounded-xl border border-blue-200">
                  <span className="text-slate-500 block">Scrolling Activity:</span>
                  <span className="font-bold text-slate-900">{myActivity.scrollCount} signals</span>
                </div>
                <div className="p-2 bg-white rounded-xl border border-blue-200">
                  <span className="text-slate-500 block">System Interactions:</span>
                  <span className="font-bold text-slate-900">{myActivity.systemActionCount} signals</span>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Selected Employee Detail Modal */}
        {selectedEmp && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 animate-in fade-in">
            <div className="bg-white rounded-3xl p-6 max-w-lg w-full shadow-2xl border border-slate-200 space-y-4">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div className="flex items-center gap-3">
                  <div
                    className="w-10 h-10 rounded-xl flex items-center justify-center text-white font-extrabold text-sm shadow-sm"
                    style={{ backgroundColor: selectedEmp.avatarColor || "#2563eb" }}
                  >
                    {selectedEmp.name.slice(0, 2).toUpperCase()}
                  </div>
                  <div>
                    <h3 className="font-extrabold text-slate-900 text-sm">{selectedEmp.name}</h3>
                    <p className="text-xs text-slate-500">{selectedEmp.title} • {selectedEmp.department}</p>
                  </div>
                </div>
                <button
                  onClick={() => setSelectedEmp(null)}
                  className="text-slate-400 hover:text-slate-600 p-1.5 rounded-full hover:bg-slate-100"
                >
                  ✕
                </button>
              </div>

              <div className="space-y-3 text-xs">
                <div className="grid grid-cols-2 gap-2.5 p-3 bg-slate-50 rounded-2xl border border-slate-200">
                  <div>
                    <span className="text-slate-400 block text-[10px]">Arrangement:</span>
                    <span className="font-bold text-slate-900">{selectedEmp.workArrangement}</span>
                  </div>
                  <div>
                    <span className="text-slate-400 block text-[10px]">Activity Status:</span>
                    <span className="font-bold text-slate-900">{selectedEmp.activityStatus}</span>
                  </div>
                  <div>
                    <span className="text-slate-400 block text-[10px]">Active Duration:</span>
                    <span className="font-bold text-emerald-600 font-mono">{selectedEmp.activeDurationStr}</span>
                  </div>
                  <div>
                    <span className="text-slate-400 block text-[10px]">Idle Duration:</span>
                    <span className="font-bold text-amber-600 font-mono">{selectedEmp.idleDurationStr}</span>
                  </div>
                  <div>
                    <span className="text-slate-400 block text-[10px]">Distance from Office:</span>
                    <span className="font-bold text-blue-600 font-mono">{selectedEmp.distanceFromHqStr}</span>
                  </div>
                  <div>
                    <span className="text-slate-400 block text-[10px]">GPS Accuracy:</span>
                    <span className="font-bold text-slate-900 font-mono">{selectedEmp.accuracyMeters ? `±${Math.round(selectedEmp.accuracyMeters)}m` : "N/A"}</span>
                  </div>
                </div>

                <div className="p-3 bg-blue-50/70 rounded-2xl border border-blue-100">
                  <p className="font-bold text-blue-900 text-xs">Current Location Name:</p>
                  <p className="text-blue-800 text-xs mt-0.5 font-medium">{selectedEmp.locationName}</p>
                </div>
              </div>

              <div className="pt-2 flex justify-end">
                <button
                  onClick={() => setSelectedEmp(null)}
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 font-bold rounded-xl text-slate-700 text-xs"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </AppShell>
  );
}
