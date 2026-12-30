"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import {
  MapPin, RefreshCw, Search, Users, Building2, Home,
  Compass, ArrowLeft, Filter, Phone, Mail, Clock, ShieldCheck,
  LocateFixed, Radio, AlertTriangle, ShieldAlert, Lock, X, CheckCircle2, Shield
} from "lucide-react";
import Link from "next/link";
import AppShell from "@/components/AppShell";
import { useToast } from "@/components/ui/Toast";
import { useStore } from "@/lib/store";
import { csrfHeaders } from "@/lib/csrf-client";
import { acquireDeviceLocation } from "@/lib/browserLocation";
import type { EmployeeLocation } from "@/components/EmployeeLocationMap";
import { colorForName } from "@/lib/avatarColor";

const EmployeeLocationMap = dynamic(() => import("@/components/EmployeeLocationMap"), {
  ssr: false,
  loading: () => (
    <div className="w-full h-full min-h-[500px] rounded-3xl bg-slate-100 flex flex-col items-center justify-center text-slate-400 gap-3 border border-slate-200">
      <div className="w-10 h-10 border-4 border-blue-600 border-t-transparent rounded-full animate-spin" />
      <p className="text-sm font-semibold text-slate-600">Loading OpenStreetMap Real-Time GPS Canvas...</p>
    </div>
  ),
});

const OfficeLocationPicker = dynamic(() => import("@/components/OfficeLocationPicker"), {
  ssr: false,
});

export default function AttendanceMapPage() {
  const { profile } = useStore();
  const { toast } = useToast();
  const [locations, setLocations] = useState<EmployeeLocation[]>([]);
  const [unlocated, setUnlocated] = useState<any[]>([]);
  const [hq, setHq] = useState({ lat: 6.9034, lng: 79.8542, name: "Head Office (Colombo 03)", radiusMeters: 500, address: "Colombo 03" });
  const [selectedDate, setSelectedDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [syncingGps, setSyncingGps] = useState(false);
  const [query, setQuery] = useState("");
  const [selectedDept, setSelectedDept] = useState("all");
  const [selectedStatus, setSelectedStatus] = useState("all");
  const [selectedEmployeeId, setSelectedEmployeeId] = useState<string | null>(null);
  const [mobileTab, setMobileTab] = useState<"map" | "roster">("map");
  const [showOfficeSetupModal, setShowOfficeSetupModal] = useState(false);
  const [savingOffice, setSavingOffice] = useState(false);
  const [officeForm, setOfficeForm] = useState<{
    office_name?: string;
    office_lat?: number;
    office_lng?: number;
    geofence_radius_meters?: number;
    address?: string;
  }>({});

  const canManageOffice =
    profile?.role === "super_admin" ||
    (profile as any)?.isPlatformAdmin ||
    !profile?.company;

  const loadLocations = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);

    try {
      const res = await fetch(`/api/attendance/map?date=${selectedDate}`, { credentials: "include" });
      if (res.ok) {
        const data = await res.json();
        setLocations(data.locations || []);
        setUnlocated(data.unlocatedEmployees || []);
        if (data.hq) {
          setHq(data.hq);
          setOfficeForm((prev) => ({
            office_name: prev.office_name || data.hq.name,
            office_lat: prev.office_lat ?? data.hq.lat,
            office_lng: prev.office_lng ?? data.hq.lng,
            geofence_radius_meters: prev.geofence_radius_meters ?? data.hq.radiusMeters,
            address: prev.address || data.hq.address,
          }));
        }
      } else {
        toast({ variant: "error", title: "Could not load map data" });
      }
    } catch {
      toast({ variant: "error", title: "Network error loading map data" });
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [selectedDate, toast]);

  useEffect(() => {
    loadLocations();
  }, [loadLocations]);

  // Sync current user's live physical GPS from browser
  const broadcastMyGps = useCallback(async () => {
    setSyncingGps(true);
    try {
      const loc = await acquireDeviceLocation();
      const res = await fetch("/api/attendance/ping-location", {
        method: "POST",
        headers: csrfHeaders(),
        body: JSON.stringify({
          lat: loc.lat,
          lng: loc.lng,
          accuracy: loc.accuracyMeters || 10,
          locationName: loc.name || "Live Physical GPS",
        }),
      });
      if (res.ok) {
        toast({
          variant: "success",
          title: loc.source === "gps" ? "GPS Location Broadcasted" : "Location Estimated via Network",
          description: `Lat: ${loc.lat.toFixed(4)}, Lng: ${loc.lng.toFixed(4)}${loc.accuracyMeters ? ` • ±${loc.accuracyMeters}m` : ""}`,
        });
        await loadLocations(true);
        setSelectedEmployeeId(profile.id);
      } else {
        toast({ variant: "error", title: "Could not save live GPS coordinates" });
      }
    } catch (err: any) {
      toast({
        variant: "error",
        title: "Could not acquire location",
        description: err?.message || "Please allow location access in your browser.",
      });
    } finally {
      setSyncingGps(false);
    }
  }, [loadLocations, profile.id, toast]);

  // Departments list for filter dropdown
  const departments = useMemo(() => {
    const all = [...locations, ...unlocated];
    return Array.from(new Set(all.map((l) => l.department).filter(Boolean))).sort();
  }, [locations, unlocated]);

  // Filtered located employees (shown on map)
  const filteredLocations = useMemo(() => {
    return locations.filter((loc) => {
      const matchesQuery =
        !query ||
        loc.name.toLowerCase().includes(query.toLowerCase()) ||
        loc.department.toLowerCase().includes(query.toLowerCase()) ||
        loc.title.toLowerCase().includes(query.toLowerCase()) ||
        loc.email.toLowerCase().includes(query.toLowerCase());

      const matchesDept = selectedDept === "all" || loc.department === selectedDept;

      const matchesStatus =
        selectedStatus === "all" ||
        (selectedStatus === "office" && !loc.wfhMode && !loc.isOutOfOffice) ||
        (selectedStatus === "breach" && loc.isOutOfOffice) ||
        (selectedStatus === "wfh" && loc.wfhMode);

      return matchesQuery && matchesDept && matchesStatus;
    });
  }, [locations, query, selectedDept, selectedStatus]);

  // Filtered unlocated employees (in roster)
  const filteredUnlocated = useMemo(() => {
    if (selectedStatus === "breach" || selectedStatus === "office" || selectedStatus === "wfh") return [];
    return unlocated.filter((u) => {
      const matchesQuery =
        !query ||
        u.name.toLowerCase().includes(query.toLowerCase()) ||
        u.department.toLowerCase().includes(query.toLowerCase()) ||
        u.title.toLowerCase().includes(query.toLowerCase()) ||
        u.email.toLowerCase().includes(query.toLowerCase());

      const matchesDept = selectedDept === "all" || u.department === selectedDept;
      return matchesQuery && matchesDept;
    });
  }, [unlocated, query, selectedDept, selectedStatus]);

  const breachList = locations.filter((l) => l.isOutOfOffice);
  const inOfficeCount = locations.filter((l) => !l.wfhMode && !l.isOutOfOffice).length;
  const wfhCount = locations.filter((l) => l.wfhMode).length;
  const totalEmployees = locations.length + unlocated.length;

  const isAuthorizedRole =
    profile?.role === "hr_director" ||
    profile?.role === "hr_admin" ||
    profile?.role === "super_admin";

  if (!loading && !isAuthorizedRole) {
    return (
      <AppShell>
        <div className="min-h-[400px] flex flex-col items-center justify-center text-center p-8 bg-white rounded-3xl border border-slate-200 shadow-sm max-w-lg mx-auto my-12">
          <div className="w-14 h-14 rounded-2xl bg-amber-50 border border-amber-200 text-amber-600 flex items-center justify-center mb-4">
            <ShieldAlert className="w-7 h-7" />
          </div>
          <h2 className="text-lg font-bold text-slate-900 mb-1">Access Restricted</h2>
          <p className="text-xs text-slate-600 mb-6">
            The Real-Time Workforce Live Location Map is strictly accessible to the <strong>HR Director</strong>, <strong>HR Admin</strong>, and <strong>System Administrator</strong>.
          </p>
          <Link
            href="/attendance"
            className="btn-press text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 px-5 py-2.5 rounded-xl shadow-xs"
          >
            Return to Attendance Portal
          </Link>
        </div>
      </AppShell>
    );
  }

  return (
    <AppShell>
      {/* Top Title & Control Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 bg-white rounded-3xl p-4 sm:p-6 shadow-premium ring-1 ring-slate-200/70 border-t-[3px] border-t-blue-600">
        <div className="space-y-1">
          <div className="flex items-center gap-2 flex-wrap">
            <Link
              href="/attendance"
              className="btn-press text-xs font-semibold text-slate-500 hover:text-blue-600 flex items-center gap-1 bg-slate-100 hover:bg-blue-50 px-3 py-1.5 rounded-full transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5" /> Back to Attendance
            </Link>
            <span className="inline-flex items-center gap-1.5 bg-blue-50 text-blue-700 text-xs font-bold px-3 py-1 rounded-full border border-blue-200">
              <span className="w-2 h-2 rounded-full bg-blue-500 animate-pulse" />
              Real GPS Geofencing
            </span>
          </div>
          <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 tracking-tight flex items-center gap-2">
            <MapPin className="w-5 h-5 sm:w-6 sm:h-6 text-blue-600 shrink-0" />
            <span>Live Office Geofence &amp; Locations</span>
          </h1>
          <p className="text-xs text-slate-500">
            Real physical GPS tracking mapped against <strong>{hq.name}</strong> ({hq.radiusMeters}m geofence perimeter).
          </p>
        </div>

        {/* Action Controls */}
        <div className="grid grid-cols-2 sm:flex sm:items-center gap-2 w-full lg:w-auto">
          {canManageOffice ? (
            <button
              type="button"
              onClick={() => {
                setOfficeForm({
                  office_name: hq.name,
                  office_lat: hq.lat,
                  office_lng: hq.lng,
                  geofence_radius_meters: hq.radiusMeters,
                  address: hq.address,
                });
                setShowOfficeSetupModal(true);
              }}
              className="col-span-2 sm:col-span-1 btn-press text-xs font-bold bg-slate-900 hover:bg-slate-800 text-white px-3.5 py-2 rounded-xl flex items-center justify-center gap-1.5 shadow-sm border border-slate-700 transition-colors"
            >
              <Lock className="w-3.5 h-3.5 text-amber-400" />
              <span>🏢 Fix Permanent Office</span>
            </button>
          ) : (
            <div
              className="col-span-2 sm:col-span-1 text-xs font-bold text-slate-700 bg-slate-100 border border-slate-200 px-3.5 py-2 rounded-xl flex items-center justify-center gap-1.5 shadow-2xs"
              title="Permanent office GPS location is locked by the System Administrator"
            >
              <Lock className="w-3.5 h-3.5 text-amber-600" />
              <span>Office Locked (System Admin)</span>
            </div>
          )}

          <button
            type="button"
            onClick={broadcastMyGps}
            disabled={syncingGps}
            className="col-span-2 sm:col-span-1 btn-press text-xs font-bold bg-indigo-600 hover:bg-indigo-700 text-white px-3.5 py-2 rounded-xl flex items-center justify-center gap-1.5 shadow-sm disabled:opacity-60 transition-colors"
          >
            <LocateFixed className={`w-3.5 h-3.5 ${syncingGps ? "animate-spin" : ""}`} />
            <span>{syncingGps ? "Reading GPS..." : "📍 Broadcast GPS"}</span>
          </button>

          <input
            type="date"
            value={selectedDate}
            onChange={(e) => setSelectedDate(e.target.value)}
            className="text-xs font-semibold text-slate-700 bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 outline-none focus:border-blue-400 shadow-2xs"
          />

          <button
            type="button"
            onClick={() => loadLocations(true)}
            disabled={refreshing}
            className="btn-press text-xs font-bold bg-blue-600 hover:bg-blue-700 text-white px-3.5 py-2 rounded-xl flex items-center justify-center gap-1.5 shadow-sm disabled:opacity-60 transition-colors"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? "animate-spin" : ""}`} />
            <span>{refreshing ? "Updating..." : "Refresh"}</span>
          </button>
        </div>
      </div>

      {/* Geofence Breach Alert Banner */}
      {breachList.length > 0 && (
        <div className="bg-red-500 text-white rounded-2xl p-4 shadow-lg flex items-center justify-between gap-4 flex-wrap animate-in fade-in duration-200">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-white/20 flex items-center justify-center text-xl shrink-0">
              🚨
            </div>
            <div>
              <h4 className="font-extrabold text-sm tracking-tight">
                Out-of-Office Geofence Alert ({breachList.length} Employee{breachList.length === 1 ? "" : "s"} Outside Office Area)
              </h4>
              <p className="text-xs text-red-100">
                {breachList
                  .map((b) => {
                    const dist =
                      b.distanceFromHqMeters != null
                        ? b.distanceFromHqMeters > 1000
                          ? `${(b.distanceFromHqMeters / 1000).toFixed(1)} km`
                          : `${b.distanceFromHqMeters} m`
                        : "Distance unknown";
                    return `${b.name} (${dist} away)`;
                  })
                  .join(", ")}
              </p>
            </div>
          </div>
          <span className="text-xs bg-white text-red-700 font-extrabold px-3 py-1.5 rounded-full shadow-xs">
            HR Alert Triggered
          </span>
        </div>
      )}

      {/* Metrics Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-2xl p-4 shadow-sm border border-slate-200 flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
            <Users className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-medium text-slate-500">Total Workforce</p>
            <p className="text-xl font-bold text-slate-900">{loading ? "…" : `${totalEmployees} Employees`}</p>
          </div>
        </div>

        <div className="bg-white rounded-2xl p-4 shadow-sm border border-slate-200 flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
            <Building2 className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-medium text-slate-500">Inside Office Geofence</p>
            <p className="text-xl font-bold text-slate-900">{loading ? "…" : inOfficeCount}</p>
          </div>
        </div>

        <div className="bg-white rounded-2xl p-4 shadow-sm border border-slate-200 flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-xl bg-red-50 text-red-600 flex items-center justify-center shrink-0">
            <ShieldAlert className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-medium text-slate-500">Out of Office Breaches</p>
            <p className="text-xl font-bold text-red-600">{loading ? "…" : breachList.length}</p>
          </div>
        </div>

        <div className="bg-white rounded-2xl p-4 shadow-sm border border-slate-200 flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
            <Home className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-medium text-slate-500">Approved WFH</p>
            <p className="text-xl font-bold text-slate-900">{loading ? "…" : wfhCount}</p>
          </div>
        </div>
      </div>

      {/* Mobile Segmented View Switcher (Visible on mobile/tablets only) */}
      <div className="flex lg:hidden items-center p-1 bg-slate-100 rounded-2xl border border-slate-200 shadow-inner">
        <button
          type="button"
          onClick={() => setMobileTab("map")}
          className={`flex-1 py-2.5 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-all ${
            mobileTab === "map"
              ? "bg-white text-blue-700 shadow-sm border border-slate-200/80"
              : "text-slate-600 hover:text-slate-900"
          }`}
        >
          <MapPin className="w-3.5 h-3.5" />
          <span>🗺️ Live Map ({filteredLocations.length})</span>
        </button>
        <button
          type="button"
          onClick={() => setMobileTab("roster")}
          className={`flex-1 py-2.5 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-all ${
            mobileTab === "roster"
              ? "bg-white text-blue-700 shadow-sm border border-slate-200/80"
              : "text-slate-600 hover:text-slate-900"
          }`}
        >
          <Users className="w-3.5 h-3.5" />
          <span>👥 Workforce Roster ({filteredLocations.length + filteredUnlocated.length})</span>
        </button>
      </div>

      {/* Main Map & Interactive List Container */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-6 items-start">
        {/* Left/Center: Real-Time OpenStreetMap (8 cols on desktop, full width on mobile when map tab active) */}
        <div
          className={`lg:col-span-8 bg-white rounded-3xl p-3 sm:p-4 shadow-premium border border-slate-200 flex flex-col gap-3 min-h-[420px] sm:min-h-[560px] h-[460px] sm:h-[620px] lg:h-[660px] ${
            mobileTab !== "map" ? "hidden lg:flex" : "flex"
          }`}
        >
          {loading ? (
            <div className="w-full h-full rounded-2xl bg-slate-100 flex flex-col items-center justify-center text-slate-400 gap-3">
              <div className="w-8 h-8 border-3 border-blue-600 border-t-transparent rounded-full animate-spin" />
              <p className="text-xs font-semibold text-slate-500">Connecting to OpenStreetMap Real-Time Canvas...</p>
            </div>
          ) : (
            <EmployeeLocationMap
              locations={filteredLocations}
              hq={hq}
              currentUserId={profile?.id}
              selectedEmployeeId={selectedEmployeeId}
              onSelectEmployee={(emp) => {
                setSelectedEmployeeId(emp.userId);
                setMobileTab("map");
              }}
            />
          )}
        </div>

        {/* Right: Real Employee Roster (4 cols on desktop, full width on mobile when roster tab active) */}
        <div
          className={`lg:col-span-4 bg-white rounded-3xl p-4 sm:p-5 shadow-premium border border-slate-200 flex flex-col gap-3.5 max-h-[660px] overflow-hidden ${
            mobileTab !== "roster" ? "hidden lg:flex" : "flex"
          }`}
        >
          <div>
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                <Users className="w-4 h-4 text-blue-600" />
                Employee GPS Roster ({filteredLocations.length + filteredUnlocated.length})
              </h3>
              {selectedEmployeeId && (
                <button
                  type="button"
                  onClick={() => setSelectedEmployeeId(null)}
                  className="text-[11px] font-bold text-blue-600 hover:text-blue-800"
                >
                  Clear Selection
                </button>
              )}
            </div>

            {/* Search Input */}
            <div className="relative mb-2">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search employee or department..."
                className="w-full text-xs pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-xl outline-none focus:border-blue-400"
              />
            </div>

            {/* Department & Status Filters */}
            <div className="grid grid-cols-2 gap-2">
              <select
                value={selectedDept}
                onChange={(e) => setSelectedDept(e.target.value)}
                className="text-xs bg-slate-50 border border-slate-200 rounded-xl px-2.5 py-1.5 outline-none focus:border-blue-400 text-slate-700"
              >
                <option value="all">All Departments</option>
                {departments.map((dept) => (
                  <option key={dept} value={dept}>{dept}</option>
                ))}
              </select>

              <select
                value={selectedStatus}
                onChange={(e) => setSelectedStatus(e.target.value)}
                className="text-xs bg-slate-50 border border-slate-200 rounded-xl px-2.5 py-1.5 outline-none focus:border-blue-400 text-slate-700"
              >
                <option value="all">All Statuses</option>
                <option value="breach">🚨 Out of Office Breach</option>
                <option value="office">In-Office Geofence</option>
                <option value="wfh">Approved WFH</option>
              </select>
            </div>
          </div>

          {/* Scrollable Employee Cards List */}
          <div className="flex-1 overflow-y-auto space-y-2 pr-1">
            {filteredLocations.length === 0 && filteredUnlocated.length === 0 ? (
              <div className="text-center py-8 text-xs text-slate-400">
                No employees match your search filter.
              </div>
            ) : (
              <>
                {/* 1. Real GPS Located Employees */}
                {filteredLocations.map((emp) => {
                  const isSelected = selectedEmployeeId === emp.userId;
                  const isBreach = !!emp.isOutOfOffice;
                  const isMe = profile?.id === emp.userId;
                  const distStr = emp.distanceFromHqMeters != null
                    ? emp.distanceFromHqMeters > 1000
                      ? `${(emp.distanceFromHqMeters / 1000).toFixed(1)} km`
                      : `${emp.distanceFromHqMeters} m`
                    : "";

                  return (
                    <div
                      key={emp.attendanceId || emp.userId}
                      onClick={() => setSelectedEmployeeId(emp.userId)}
                      className={`p-3 rounded-2xl border transition-all cursor-pointer ${
                        isBreach
                          ? "bg-red-50/80 border-red-300 ring-1 ring-red-400/30"
                          : isSelected
                          ? "bg-blue-50/80 border-blue-400 shadow-sm ring-2 ring-blue-500/20"
                          : "bg-slate-50/70 border-slate-200/80 hover:bg-white hover:border-slate-300"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 mb-1.5">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div
                            className="w-8 h-8 rounded-full flex items-center justify-center text-white text-xs font-bold shrink-0 shadow-xs overflow-hidden"
                            style={{ backgroundColor: emp.avatarColor || colorForName(emp.name) }}
                          >
                            {emp.avatarUrl ? (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img src={emp.avatarUrl} alt={emp.name} className="w-full h-full object-cover" />
                            ) : (
                              emp.name.slice(0, 1).toUpperCase()
                            )}
                          </div>
                          <div className="min-w-0">
                            <p className="text-xs font-bold text-slate-900 truncate">
                              {emp.name} {isMe && <span className="text-blue-600 font-semibold">(You)</span>}
                            </p>
                            <p className="text-[10px] text-slate-500 truncate">{emp.title} · {emp.department}</p>
                          </div>
                        </div>

                        <span
                          className={`text-[10px] font-extrabold px-2.5 py-0.5 rounded-full shrink-0 border ${
                            !emp.isCheckedIn
                              ? "bg-rose-100 text-rose-800 border-rose-300 shadow-xs"
                              : isBreach
                              ? "bg-rose-500 text-white border-rose-600 animate-pulse shadow-sm"
                              : emp.wfhMode
                              ? "bg-blue-600 text-white border-blue-700 shadow-sm"
                              : "bg-emerald-500 text-white border-emerald-600 shadow-sm"
                          }`}
                        >
                          {!emp.isCheckedIn
                            ? "🔴 ABSENT (Not Checked In)"
                            : isBreach
                            ? "Outside Office"
                            : emp.wfhMode
                            ? "WFH Approved"
                            : "Inside Office"}
                        </span>
                      </div>

                      {/* Location Name Row */}
                      <div className="text-[10px] text-slate-700 bg-white/90 rounded-xl px-2.5 py-1.5 mb-2 border border-slate-100 flex items-center justify-between gap-2 shadow-xs">
                        <span className="truncate font-semibold flex items-center gap-1.5">
                          <span>📍</span>
                          <span className="truncate">{emp.locationName || emp.workCity || "Worksite Location"}</span>
                        </span>
                        <span className={`font-extrabold text-[10px] px-2 py-0.5 rounded-md ${isBreach ? "bg-rose-50 text-rose-700 border border-rose-200" : "bg-emerald-50 text-emerald-700 border border-emerald-200"}`}>
                          {isBreach ? "Outside" : "Inside"}
                        </span>
                      </div>

                      <div className="pt-2 border-t border-slate-200/60 flex items-center justify-between text-[11px] text-slate-600">
                        <span className="text-[10px] font-medium">
                          {emp.checkIn ? (
                            <span className="text-emerald-700 font-bold">Checked In: {emp.checkIn}</span>
                          ) : (
                            <span className="text-amber-700 font-bold">⚠️ Not Checked In Yet (Live GPS Online)</span>
                          )}
                        </span>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectedEmployeeId(emp.userId);
                              setMobileTab("map");
                            }}
                            className="text-slate-600 hover:text-blue-600 font-bold flex items-center gap-1 hover:underline text-[11px]"
                          >
                            <MapPin className="w-3 h-3 text-blue-600" /> Pinpoint
                          </button>
                          <a
                            href={`https://www.google.com/maps/dir/?api=1&destination=${emp.lat},${emp.lng}`}
                            target="_blank"
                            rel="noreferrer"
                            onClick={(e) => e.stopPropagation()}
                            className="btn-press text-[11px] font-extrabold text-white bg-blue-600 hover:bg-blue-700 px-2.5 py-1 rounded-lg shadow-xs flex items-center gap-1 transition-colors"
                          >
                            🗺️ Track &amp; Directions ↗
                          </a>
                        </div>
                      </div>
                    </div>
                  );
                })}

                {/* 2. Unlocated Employees (No GPS check-in yet) */}
                {filteredUnlocated.map((emp) => (
                  <div
                    key={emp.userId}
                    className="p-3 rounded-2xl border border-dashed border-slate-200 bg-slate-50/40 opacity-70"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div
                          className="w-7 h-7 rounded-full flex items-center justify-center text-white text-xs font-bold shrink-0"
                          style={{ backgroundColor: emp.avatarColor || colorForName(emp.name) }}
                        >
                          {emp.name.slice(0, 1).toUpperCase()}
                        </div>
                        <div className="min-w-0">
                          <p className="text-xs font-medium text-slate-700 truncate">{emp.name}</p>
                          <p className="text-[10px] text-slate-400 truncate">{emp.title} · {emp.department}</p>
                        </div>
                      </div>

                      <span className="text-[10px] bg-slate-100 text-slate-500 px-2 py-0.5 rounded-full font-medium">
                        No GPS / Offline
                      </span>
                    </div>
                  </div>
                ))}
              </>
            )}
          </div>
        </div>
      </div>

      {/* Super Admin Permanent Office Setup Modal */}
      {showOfficeSetupModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 animate-in fade-in duration-200">
          <div className="relative w-full max-w-4xl bg-white rounded-3xl shadow-2xl border border-slate-200 overflow-hidden text-slate-900 max-h-[90vh] flex flex-col">
            {/* Header */}
            <div className="bg-slate-900 text-white p-5 flex items-center justify-between border-b border-slate-800 shrink-0">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-amber-500/20 border border-amber-400/30 flex items-center justify-center text-xl">
                  🔒
                </div>
                <div>
                  <h3 className="font-extrabold text-base tracking-tight flex items-center gap-2">
                    <span>Fix Permanent Office Location</span>
                    <span className="text-[10px] uppercase font-mono px-2 py-0.5 bg-amber-500/20 text-amber-300 rounded-full font-bold border border-amber-500/30">
                      Super Admin Lock
                    </span>
                  </h3>
                  <p className="text-xs text-slate-400">
                    Defines the permanent office headquarters coordinates. All employee distance metrics and geofence alerts are calculated against this point.
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setShowOfficeSetupModal(false)}
                className="text-slate-400 hover:text-white p-1.5 rounded-full hover:bg-white/10 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Body with OfficeLocationPicker */}
            <div className="p-6 overflow-y-auto space-y-4 flex-1">
              <div className="bg-blue-50 border border-blue-200 rounded-2xl p-3.5 text-xs text-blue-900 flex items-start gap-2.5">
                <Shield className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
                <p>
                  <strong>Permanent Enforcement:</strong> Once saved by Super Admin, this location is stored in the company database and cannot be modified by standard employees.
                </p>
              </div>

              <OfficeLocationPicker
                value={{
                  office_name: officeForm.office_name,
                  office_lat: officeForm.office_lat,
                  office_lng: officeForm.office_lng,
                  geofence_radius_meters: officeForm.geofence_radius_meters,
                  address: officeForm.address,
                }}
                onChange={(patch) => setOfficeForm((prev) => ({ ...prev, ...patch }))}
                canWrite={canManageOffice}
              />
            </div>

            {/* Footer Actions */}
            <div className="bg-slate-50 border-t border-slate-200 p-4 flex items-center justify-between gap-3 shrink-0">
              <div className="text-xs text-slate-500 font-medium">
                Target: <strong>{officeForm.office_name || "Office HQ"}</strong> ({officeForm.geofence_radius_meters || 500}m radius)
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowOfficeSetupModal(false)}
                  disabled={savingOffice}
                  className="btn-press text-xs font-semibold text-slate-600 hover:text-slate-800 bg-white hover:bg-slate-100 border border-slate-200 px-4 py-2 rounded-xl transition-colors cursor-pointer"
                >
                  Cancel
                </button>

                <button
                  type="button"
                  disabled={savingOffice}
                  onClick={async () => {
                    setSavingOffice(true);
                    try {
                      const res = await fetch("/api/company-settings/profile", {
                        method: "PUT",
                        headers: csrfHeaders(),
                        body: JSON.stringify({
                          office_name: officeForm.office_name || hq.name,
                          office_lat: Number(officeForm.office_lat),
                          office_lng: Number(officeForm.office_lng),
                          geofence_radius_meters: Number(officeForm.geofence_radius_meters) || 500,
                          address: officeForm.address || "",
                        }),
                      });

                      const data = await res.json();
                      if (res.ok) {
                        toast({
                          variant: "success",
                          title: "🔒 Permanent Office Location Saved",
                          description: `${officeForm.office_name || "Headquarters"} is permanently locked at (${Number(officeForm.office_lat).toFixed(4)}, ${Number(officeForm.office_lng).toFixed(4)}) with ${officeForm.geofence_radius_meters || 500}m radius.`,
                        });
                        setShowOfficeSetupModal(false);
                        await loadLocations(true);
                      } else {
                        toast({
                          variant: "error",
                          title: "Could not save office location",
                          description: data.error || "Save operation failed.",
                        });
                      }
                    } catch (err: any) {
                      toast({
                        variant: "error",
                        title: "Network error",
                        description: err?.message || "Could not connect to server.",
                      });
                    } finally {
                      setSavingOffice(false);
                    }
                  }}
                  className="btn-press text-xs font-bold text-white bg-slate-900 hover:bg-slate-800 disabled:opacity-50 px-5 py-2 rounded-xl shadow-md flex items-center gap-2 transition-all cursor-pointer"
                >
                  <Lock className="w-3.5 h-3.5 text-amber-400" />
                  <span>{savingOffice ? "Saving..." : "🔒 Save & Lock Permanent Office Location"}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}
