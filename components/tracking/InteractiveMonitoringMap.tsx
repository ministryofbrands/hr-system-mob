"use client";

import { useEffect, useRef, useState } from "react";
import "leaflet/dist/leaflet.css";

export type MonitoredEmployee = {
  userId: string;
  name: string;
  email: string;
  department: string;
  title: string;
  avatarColor: string;
  avatarUrl: string | null;
  phone: string;
  checkIn: string | null;
  checkOut: string | null;
  attendanceStatus: string;
  isCheckedIn: boolean;
  isCheckedOut: boolean;
  workArrangement: "Office" | "WFH" | "Other";
  wfhTaskNote: string | null;
  activityStatus: "active" | "idle" | "offline";
  trackingStatus: "active" | "permission_denied" | "stale" | "ended";
  lastActiveAt: string | null;
  lastLocationPingAt: string | null;
  activeDurationStr: string;
  idleDurationStr: string;
  activeDurationSeconds: number;
  idleDurationSeconds: number;
  mouseCount: number;
  keyboardCount: number;
  scrollCount: number;
  systemActionCount: number;
  lat: number | null;
  lng: number | null;
  accuracyMeters: number | null;
  distanceFromHqMeters: number | null;
  distanceFromHqStr: string;
  locationName: string;
  isOutOfOffice: boolean;
  isInOffice: boolean;
};

type Props = {
  employees: MonitoredEmployee[];
  hq: { lat: number; lng: number; name: string; radiusMeters: number; address?: string };
  selectedEmployeeId?: string | null;
  onSelectEmployee?: (emp: MonitoredEmployee) => void;
};

export default function InteractiveMonitoringMap({ employees, hq, selectedEmployeeId, onSelectEmployee }: Props) {
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapInstanceRef = useRef<any>(null);
  const markersLayerRef = useRef<any>(null);
  const hqLayerRef = useRef<any>(null);
  const [mapReady, setMapReady] = useState(false);

  // Filter states
  const [deptFilter, setDeptFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [arrFilter, setArrFilter] = useState("all");
  const [searchQuery, setSearchQuery] = useState("");

  // Initialize Leaflet Map
  useEffect(() => {
    if (!mapContainerRef.current || mapInstanceRef.current) return;
    let isMounted = true;

    async function initMap() {
      const L = await import("leaflet");
      if (!isMounted || !mapContainerRef.current) return;

      delete (L.Icon.Default.prototype as any)._getIconUrl;
      L.Icon.Default.mergeOptions({
        iconRetinaUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png",
        iconUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png",
        shadowUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png",
      });

      const map = L.map(mapContainerRef.current, {
        center: [hq.lat, hq.lng],
        zoom: 14,
        zoomControl: false,
      });

      L.control.zoom({ position: "topright" }).addTo(map);

      L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
        maxZoom: 19,
      }).addTo(map);

      const markersLayer = L.featureGroup().addTo(map);
      const hqLayer = L.featureGroup().addTo(map);

      mapInstanceRef.current = map;
      markersLayerRef.current = markersLayer;
      hqLayerRef.current = hqLayer;
      setMapReady(true);
    }

    initMap();

    return () => {
      isMounted = false;
      if (mapInstanceRef.current) {
        mapInstanceRef.current.remove();
        mapInstanceRef.current = null;
      }
    };
  }, [hq.lat, hq.lng]);

  // Render Office HQ & Geofence Perimeter Ring
  useEffect(() => {
    if (!mapReady || !mapInstanceRef.current || !hqLayerRef.current) return;

    async function renderHQ() {
      const L = await import("leaflet");
      const hqLayer = hqLayerRef.current;
      hqLayer.clearLayers();

      const hqIcon = L.divIcon({
        className: "custom-hq-marker",
        html: `
          <div style="position: relative; width: 44px; height: 44px; display: flex; items-center; justify-content: center;">
            <div style="position: absolute; inset: 0; background: rgba(37, 99, 235, 0.2); border-radius: 50%; animation: ping 2s cubic-bezier(0, 0, 0.2, 1) infinite;"></div>
            <div style="width: 38px; height: 38px; background: linear-gradient(135deg, #1e3a8a, #2563eb); border: 3px solid #ffffff; border-radius: 12px; box-shadow: 0 10px 25px -5px rgba(37, 99, 235, 0.5); display: flex; align-items: center; justify-content: center; font-size: 20px;">
              🏢
            </div>
          </div>
        `,
        iconSize: [44, 44],
        iconAnchor: [22, 22],
      });

      const hqMarker = L.marker([hq.lat, hq.lng], { icon: hqIcon });
      hqMarker.bindPopup(`
        <div style="padding: 10px; font-family: sans-serif; font-size: 12px; line-height: 1.4;">
          <div style="font-weight: 800; font-size: 14px; color: #0f172a; margin-bottom: 4px;">🏢 Registered Company Office HQ</div>
          <div style="color: #475569; font-weight: 600;">${hq.name}</div>
          ${hq.address ? `<div style="color: #64748b; font-size: 11px; margin-top: 2px;">${hq.address}</div>` : ""}
          <div style="margin-top: 8px; font-size: 11px; font-weight: 700; color: #2563eb; background: #eff6ff; padding: 4px 8px; border-radius: 6px; display: inline-block;">
            📍 Official Geofence Radius: ${hq.radiusMeters} meters
          </div>
        </div>
      `);
      hqMarker.addTo(hqLayer);

      L.circle([hq.lat, hq.lng], {
        radius: hq.radiusMeters,
        color: "#2563eb",
        fillColor: "#3b82f6",
        fillOpacity: 0.12,
        weight: 2,
        dashArray: "6, 6",
      }).addTo(hqLayer);
    }

    renderHQ();
  }, [mapReady, hq]);

  // Filtered employees
  const filteredEmployees = employees.filter((emp) => {
    if (emp.lat == null || emp.lng == null) return false;
    if (deptFilter !== "all" && emp.department.toLowerCase() !== deptFilter.toLowerCase()) return false;
    if (statusFilter !== "all" && emp.activityStatus !== statusFilter) return false;
    if (arrFilter !== "all" && emp.workArrangement.toLowerCase() !== arrFilter.toLowerCase()) return false;
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      const matchName = emp.name.toLowerCase().includes(q);
      const matchEmail = emp.email.toLowerCase().includes(q);
      const matchDept = emp.department.toLowerCase().includes(q);
      if (!matchName && !matchEmail && !matchDept) return false;
    }
    return true;
  });

  const departments = Array.from(new Set(employees.map((e) => e.department))).filter(Boolean);

  // Render Employee Markers
  useEffect(() => {
    if (!mapReady || !mapInstanceRef.current || !markersLayerRef.current) return;

    async function renderMarkers() {
      const L = await import("leaflet");
      const markersLayer = markersLayerRef.current;
      markersLayer.clearLayers();

      filteredEmployees.forEach((emp) => {
        if (emp.lat == null || emp.lng == null) return;

        const isSelected = selectedEmployeeId === emp.userId;
        const color = emp.isOutOfOffice
          ? "#ef4444" // Red: Breach
          : emp.workArrangement === "WFH"
          ? "#06b6d4" // Cyan: WFH
          : emp.activityStatus === "idle"
          ? "#f59e0b" // Amber: Idle
          : "#10b981"; // Green: Active Office

        const statusBadge = emp.isOutOfOffice
          ? "🚨 Geofence Breach"
          : emp.workArrangement === "WFH"
          ? "🏡 WFH Approved"
          : emp.activityStatus === "idle"
          ? "🟡 Idle"
          : "🟢 Active";

        const iconHtml = `
          <div style="position: relative; width: 40px; height: 40px; display: flex; align-items: center; justify-content: center; cursor: pointer;">
            ${isSelected ? `<div style="position: absolute; inset: -4px; background: rgba(37, 99, 235, 0.4); border-radius: 50%; animation: ping 1.5s cubic-bezier(0, 0, 0.2, 1) infinite;"></div>` : ""}
            <div style="width: 36px; height: 36px; background: ${color}; border: 3px solid #ffffff; border-radius: 50%; box-shadow: 0 4px 12px rgba(0,0,0,0.25); display: flex; align-items: center; justify-content: center; color: #ffffff; font-weight: 800; font-size: 13px; text-transform: uppercase;">
              ${emp.name.slice(0, 2)}
            </div>
          </div>
        `;

        const customIcon = L.divIcon({
          className: "custom-emp-marker",
          html: iconHtml,
          iconSize: [40, 40],
          iconAnchor: [20, 20],
        });

        const marker = L.marker([emp.lat, emp.lng], { icon: customIcon });

        const popupContent = `
          <div style="padding: 12px; font-family: sans-serif; font-size: 12px; line-height: 1.5; max-width: 240px;">
            <div style="display: flex; align-items: center; gap: 8px; margin-bottom: 6px;">
              <div style="width: 28px; height: 28px; border-radius: 50%; background: ${emp.avatarColor || "#2563eb"}; color: white; display: flex; align-items: center; justify-content: center; font-weight: bold; font-size: 11px;">
                ${emp.name.slice(0, 2)}
              </div>
              <div>
                <div style="font-weight: 800; font-size: 13px; color: #0f172a;">${emp.name}</div>
                <div style="font-size: 11px; color: #64748b;">${emp.title} • ${emp.department}</div>
              </div>
            </div>

            <div style="margin: 8px 0; padding: 6px 8px; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px;">
              <div style="font-weight: 700; color: #334155; display: flex; justify-content: space-between;">
                <span>Status:</span> <span style="color: ${color}; font-weight: 800;">${statusBadge}</span>
              </div>
              <div style="font-size: 11px; color: #64748b; margin-top: 2px;">
                📍 ${emp.locationName}
              </div>
              <div style="font-size: 11px; color: #64748b; margin-top: 2px;">
                📏 Distance from HQ: <strong>${emp.distanceFromHqStr}</strong>
              </div>
              ${emp.accuracyMeters != null ? `<div style="font-size: 10px; color: #94a3b8; margin-top: 1px;">Accuracy: ±${Math.round(emp.accuracyMeters)} meters</div>` : ""}
            </div>

            <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 4px; font-size: 10px; color: #475569;">
              <div>⚡ Active: <strong>${emp.activeDurationStr}</strong></div>
              <div>🕒 Idle: <strong>${emp.idleDurationStr}</strong></div>
              <div>Check-in: <strong>${emp.checkIn || "N/A"}</strong></div>
              <div>Tracking: <strong>${emp.trackingStatus}</strong></div>
            </div>
          </div>
        `;

        marker.bindPopup(popupContent);
        marker.on("click", () => onSelectEmployee?.(emp));
        marker.addTo(markersLayer);
      });
    }

    renderMarkers();
  }, [mapReady, filteredEmployees, selectedEmployeeId, onSelectEmployee]);

  return (
    <div className="relative w-full h-[520px] rounded-3xl overflow-hidden shadow-xl border border-slate-200 bg-slate-900">
      {/* Map Header Overlay Controls */}
      <div className="absolute top-3 left-3 right-14 z-20 flex items-center gap-2 flex-wrap pointer-events-auto">
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Search employee or department..."
          className="bg-slate-900/90 text-white placeholder:text-slate-400 text-xs px-3 py-2 rounded-xl border border-slate-700/80 outline-none focus:border-blue-500 shadow-md min-w-[180px]"
        />

        <select
          value={deptFilter}
          onChange={(e) => setDeptFilter(e.target.value)}
          className="bg-slate-900/90 text-white text-xs px-3 py-2 rounded-xl border border-slate-700/80 outline-none focus:border-blue-500 shadow-md cursor-pointer"
        >
          <option value="all">All Departments</option>
          {departments.map((d) => (
            <option key={d} value={d}>{d}</option>
          ))}
        </select>

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="bg-slate-900/90 text-white text-xs px-3 py-2 rounded-xl border border-slate-700/80 outline-none focus:border-blue-500 shadow-md cursor-pointer"
        >
          <option value="all">All Activity Statuses</option>
          <option value="active">🟢 Active Only</option>
          <option value="idle">🟡 Idle Only</option>
          <option value="offline">🔴 Offline Only</option>
        </select>

        <select
          value={arrFilter}
          onChange={(e) => setArrFilter(e.target.value)}
          className="bg-slate-900/90 text-white text-xs px-3 py-2 rounded-xl border border-slate-700/80 outline-none focus:border-blue-500 shadow-md cursor-pointer"
        >
          <option value="all">All Work Arrangements</option>
          <option value="office">🏢 Office Only</option>
          <option value="wfh">🏡 WFH Only</option>
          <option value="other">🌐 Other Only</option>
        </select>
      </div>

      {/* Map Legend Overlay */}
      <div className="absolute bottom-3 left-3 z-20 bg-slate-900/90 text-white p-2.5 rounded-2xl border border-slate-700/80 text-[11px] shadow-xl flex items-center gap-3 flex-wrap">
        <span className="font-extrabold text-slate-300">Legend:</span>
        <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-full bg-emerald-500 inline-block"></span> Active Office</span>
        <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-full bg-cyan-500 inline-block"></span> WFH Approved</span>
        <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-full bg-amber-500 inline-block"></span> Idle</span>
        <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-full bg-rose-500 inline-block"></span> Geofence Breach</span>
        <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-md bg-blue-700 inline-block"></span> Office HQ</span>
      </div>

      {/* Leaflet Map Canvas */}
      <div ref={mapContainerRef} className="w-full h-full z-10" />
    </div>
  );
}
