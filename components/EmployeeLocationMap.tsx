"use client";

import { useEffect, useRef, useState } from "react";
import "leaflet/dist/leaflet.css";

export type EmployeeLocation = {
  attendanceId: string;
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
  status: string;
  isCheckedIn: boolean;
  wfhMode: boolean;
  wfhTaskNote: string | null;
  lat: number;
  lng: number;
  distanceFromHqMeters?: number;
  isOutOfOffice?: boolean;
  isInOffice?: boolean;
  isExactGps: boolean;
  locationName?: string;
  workCity?: string;
  lastPingAt?: string | null;
};

type Props = {
  locations: EmployeeLocation[];
  hq: { lat: number; lng: number; name: string; radiusMeters: number; address?: string };
  selectedEmployeeId?: string | null;
  currentUserId?: string | null;
  onSelectEmployee?: (emp: EmployeeLocation) => void;
};

export default function EmployeeLocationMap({ locations, hq, selectedEmployeeId, currentUserId, onSelectEmployee }: Props) {
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapInstanceRef = useRef<any>(null);
  const markersLayerRef = useRef<any>(null);
  const hqLayerRef = useRef<any>(null);
  const [mapReady, setMapReady] = useState(false);

  // Initialize Leaflet Map
  useEffect(() => {
    if (!mapContainerRef.current || mapInstanceRef.current) return;

    let isMounted = true;

    async function initMap() {
      const L = await import("leaflet");
      if (!isMounted || !mapContainerRef.current) return;

      // Fix standard leaflet icon path issues in Next.js
      delete (L.Icon.Default.prototype as any)._getIconUrl;
      L.Icon.Default.mergeOptions({
        iconRetinaUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png",
        iconUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png",
        shadowUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png",
      });

      const map = L.map(mapContainerRef.current, {
        center: [hq.lat, hq.lng],
        zoom: 15,
        zoomControl: false,
      });

      L.control.zoom({ position: "topright" }).addTo(map);

      // Add OpenStreetMap Tile Layer
      L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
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

  // Render HQ & Geofence Circle
  useEffect(() => {
    if (!mapReady || !mapInstanceRef.current || !hqLayerRef.current) return;

    async function drawHQ() {
      const L = await import("leaflet");
      const hqLayer = hqLayerRef.current;
      hqLayer.clearLayers();

      // Office geofence circle
      const circle = L.circle([hq.lat, hq.lng], {
        radius: hq.radiusMeters,
        color: "#2563eb",
        fillColor: "#3b82f6",
        fillOpacity: 0.16,
        weight: 2.5,
        dashArray: "6, 6",
      });

      // Office HQ Marker Pin
      const hqIcon = L.divIcon({
        className: "custom-hq-pin",
        html: `
          <div style="
            background: linear-gradient(135deg, #1e293b, #0f172a);
            color: white;
            padding: 7px 14px;
            border-radius: 9999px;
            font-size: 11px;
            font-weight: 700;
            display: flex;
            align-items: center;
            gap: 6px;
            box-shadow: 0 4px 14px rgba(15, 23, 42, 0.4);
            border: 2px solid #3b82f6;
            white-space: nowrap;
            transform: translate(-50%, -50%);
          ">
            <span>🏢</span>
            <span>${hq.name}</span>
          </div>
        `,
        iconSize: [160, 32],
        iconAnchor: [80, 16],
      });

      const hqMarker = L.marker([hq.lat, hq.lng], { icon: hqIcon }).bindPopup(`
        <div style="font-family: inherit; padding: 4px; min-width: 220px;">
          <h4 style="font-weight: 700; font-size: 14px; margin: 0 0 4px; color: #0f172a;">🏢 ${hq.name}</h4>
          <p style="font-size: 12px; color: #64748b; margin: 0 0 6px;">${hq.address || "Official Company Worksite"}</p>
          <div style="display: flex; gap: 6px; flex-wrap: wrap;">
            <span style="background: #eff6ff; color: #1d4ed8; font-size: 11px; font-weight: 600; padding: 2px 8px; border-radius: 9999px; border: 1px solid #bfdbfe;">
              📍 Geofence Radius: ${hq.radiusMeters}m
            </span>
          </div>
        </div>
      `);

      hqLayer.addLayer(circle);
      hqLayer.addLayer(hqMarker);
    }

    drawHQ();
  }, [mapReady, hq]);

  // Render Real Employee Markers
  useEffect(() => {
    if (!mapReady || !mapInstanceRef.current || !markersLayerRef.current) return;

    async function drawMarkers() {
      const L = await import("leaflet");
      const markersLayer = markersLayerRef.current;
      markersLayer.clearLayers();

      const bounds = L.latLngBounds([[hq.lat, hq.lng]]);

      locations.forEach((emp) => {
        const isSelected = selectedEmployeeId === emp.userId;
        const isMe = currentUserId === emp.userId;
        const isBreach = !!emp.isOutOfOffice;

        // Status Colors: Breach (Red Alert), WFH (Blue), Present in Geofence (Emerald Green)
        const isInsideOffice = !isBreach && !emp.wfhMode;
        const ringColor = isBreach
          ? "#ef4444" // Out of Office Area: Bright Red
          : emp.wfhMode
          ? "#3b82f6" // Remote / WFH: Blue
          : "#10b981"; // In-Office: Emerald Green

        const initial = emp.name.slice(0, 1).toUpperCase();
        const distStr = emp.distanceFromHqMeters != null
          ? emp.distanceFromHqMeters > 1000
            ? `${(emp.distanceFromHqMeters / 1000).toFixed(1)} km`
            : `${emp.distanceFromHqMeters} m`
          : "0 m";

        const topBadgeText = !emp.isCheckedIn
          ? `🔴 ABSENT (Not Checked In)`
          : isBreach
          ? `🚨 Outside Office`
          : emp.wfhMode
          ? `🏠 WFH Approved`
          : `🟢 Inside Office`;

        const topBadgeBg = !emp.isCheckedIn
          ? "rgba(225, 29, 72, 0.95)"
          : isBreach
          ? "rgba(220, 38, 38, 0.95)"
          : emp.wfhMode
          ? "rgba(37, 99, 235, 0.95)"
          : "rgba(5, 150, 105, 0.95)";

        const customHtml = `
          <div style="
            position: relative;
            cursor: pointer;
            transition: transform 0.2s ease;
            transform: translate(-50%, -50%) scale(${isSelected ? "1.3" : isBreach ? "1.2" : "1"});
            z-index: ${isSelected ? "1000" : isBreach ? "600" : "10"};
          ">
            ${isBreach ? `
              <div style="
                position: absolute;
                inset: -8px;
                border-radius: 50%;
                background: rgba(239, 68, 68, 0.45);
                animation: ping 1.2s cubic-bezier(0, 0, 0.2, 1) infinite;
              "></div>
            ` : isInsideOffice ? `
              <div style="
                position: absolute;
                inset: -5px;
                border-radius: 50%;
                background: rgba(16, 185, 129, 0.25);
                box-shadow: 0 0 10px rgba(16, 185, 129, 0.4);
              "></div>
            ` : isMe ? `
              <div style="
                position: absolute;
                inset: -6px;
                border-radius: 50%;
                background: rgba(59, 130, 246, 0.4);
                animation: ping 1.5s cubic-bezier(0, 0, 0.2, 1) infinite;
              "></div>
            ` : ""}

            <div style="
              width: 44px;
              height: 44px;
              border-radius: 50%;
              background-color: ${emp.avatarColor || "#2563eb"};
              color: white;
              display: flex;
              align-items: center;
              justify-content: center;
              font-weight: 800;
              font-size: 14px;
              box-shadow: 0 4px 14px rgba(0,0,0,0.3);
              border: 3.5px solid ${isSelected ? "#2563eb" : ringColor};
              overflow: hidden;
            ">
              ${emp.avatarUrl ? `<img src="${emp.avatarUrl}" alt="${emp.name}" style="width:100%; height:100%; object-fit:cover;" />` : initial}
            </div>

            <div style="
              position: absolute;
              bottom: -2px;
              right: -2px;
              width: 14px;
              height: 14px;
              border-radius: 50%;
              background-color: ${ringColor};
              border: 2px solid white;
            "></div>

            <div style="
              position: absolute;
              top: -24px;
              left: 50%;
              transform: translateX(-50%);
              background: ${topBadgeBg};
              backdrop-filter: blur(4px);
              color: white;
              font-size: 10px;
              font-weight: 800;
              padding: 2.5px 8px;
              border-radius: 9999px;
              white-space: nowrap;
              pointer-events: none;
              box-shadow: 0 2px 8px rgba(0,0,0,0.35);
              border: 1px solid rgba(255,255,255,0.3);
            ">
              ${topBadgeText}
            </div>
          </div>
        `;

        const icon = L.divIcon({
          className: "custom-emp-pin",
          html: customHtml,
          iconSize: [44, 44],
          iconAnchor: [22, 22],
        });

        const popupContent = `
          <div style="font-family: inherit; min-width: 210px; max-width: 290px; padding: 2px; box-sizing: border-box;">
            ${isBreach ? `
              <div style="background: #ef4444; color: white; border-radius: 10px; padding: 6px 10px; margin-bottom: 8px; display: flex; align-items: center; gap: 6px;">
                <span style="font-size: 16px;">🚨</span>
                <div>
                  <strong style="font-size: 12px; font-weight: 800; display: block;">OUTSIDE OFFICE</strong>
                  <span style="font-size: 10px; opacity: 0.9;">Employee is outside company geofence</span>
                </div>
              </div>
            ` : isInsideOffice ? `
              <div style="background: #10b981; color: white; border-radius: 10px; padding: 6px 10px; margin-bottom: 8px; display: flex; align-items: center; gap: 6px;">
                <span style="font-size: 16px;">🟢</span>
                <div>
                  <strong style="font-size: 12px; font-weight: 800; display: block;">INSIDE OFFICE</strong>
                  <span style="font-size: 10px; opacity: 0.9;">Employee is inside company geofence</span>
                </div>
              </div>
            ` : `
              <div style="background: #2563eb; color: white; border-radius: 10px; padding: 6px 10px; margin-bottom: 8px; display: flex; align-items: center; gap: 6px;">
                <span style="font-size: 16px;">🏠</span>
                <div>
                  <strong style="font-size: 12px; font-weight: 800; display: block;">APPROVED REMOTE (WFH)</strong>
                  <span style="font-size: 10px; opacity: 0.9;">Authorized Work From Home</span>
                </div>
              </div>
            `}

            <div style="display: flex; align-items: center; gap: 10px; margin-bottom: 8px;">
              <div style="width: 38px; height: 38px; border-radius: 50%; background-color: ${emp.avatarColor}; color: white; display: flex; align-items: center; justify-content: center; font-weight: 700; font-size: 13px; shrink: 0;">
                ${emp.avatarUrl ? `<img src="${emp.avatarUrl}" style="width:100%; height:100%; border-radius:50%; object-fit:cover;" />` : initial}
              </div>
              <div style="min-width: 0;">
                <h4 style="font-weight: 800; font-size: 14px; margin: 0; color: #0f172a; line-height: 1.2;">
                  ${emp.name} ${isMe ? '<span style="color: #2563eb; font-size: 11px;">(You)</span>' : ''}
                </h4>
                <p style="font-size: 11px; color: #64748b; margin: 2px 0 0;">${emp.title} · ${emp.department}</p>
              </div>
            </div>

            <div style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 12px; padding: 8px 10px; margin-bottom: 8px; font-size: 11px; display: flex; flex-direction: column; gap: 5px;">
              <div style="display: flex; justify-content: space-between; align-items: center;">
                <span style="color: #64748b;">Office Boundary:</span>
                <span style="font-weight: 800; padding: 2px 8px; border-radius: 9999px; color: white; background-color: ${isBreach ? '#ef4444' : '#10b981'}; font-size: 10px;">
                  ${isBreach ? 'Outside Office' : 'Inside Office'}
                </span>
              </div>
              <div style="display: flex; justify-content: space-between; align-items: flex-start; gap: 8px;">
                <span style="color: #64748b; shrink: 0;">Location:</span>
                <strong style="color: #0f172a; text-align: right;">${emp.locationName || emp.workCity || "Worksite Location"}</strong>
              </div>
              <div style="display: flex; justify-content: space-between;">
                <span style="color: #64748b;">Check-In Time:</span>
                <strong style="color: #0f172a;">${emp.checkIn || "N/A"}</strong>
              </div>
              ${emp.wfhTaskNote ? `<div style="margin-top: 4px; padding-top: 4px; border-top: 1px dashed #cbd5e1; color: #334155; font-style: italic;">WFH Note: "${emp.wfhTaskNote}"</div>` : ""}
            </div>

            <a href="https://www.google.com/maps/dir/?api=1&destination=${emp.lat},${emp.lng}" target="_blank" rel="noreferrer" style="display: block; width: 100%; text-align: center; background: linear-gradient(to right, #2563eb, #1d4ed8); color: white; padding: 7px 12px; border-radius: 10px; font-weight: 800; font-size: 11px; text-decoration: none; box-shadow: 0 2px 6px rgba(37,99,235,0.3);">
              🗺️ Track &amp; Get Directions (Google Maps) ↗
            </a>
          </div>
        `;

        const marker = L.marker([emp.lat, emp.lng], { icon }).bindPopup(popupContent);

        marker.on("click", () => {
          if (onSelectEmployee) onSelectEmployee(emp);
        });

        markersLayer.addLayer(marker);
        bounds.extend([emp.lat, emp.lng]);

        if (isSelected) {
          marker.openPopup();
        }
      });

      if (selectedEmployeeId) {
        const sel = locations.find((l) => l.userId === selectedEmployeeId);
        if (sel) {
          mapInstanceRef.current.setView([sel.lat, sel.lng], 16, { animate: true });
        }
      } else if (locations.length > 0) {
        mapInstanceRef.current.fitBounds(bounds, { padding: [60, 60], maxZoom: 15 });
      }
    }

    drawMarkers();
  }, [mapReady, locations, selectedEmployeeId, currentUserId, hq, onSelectEmployee]);

  function handleResetView() {
    if (!mapInstanceRef.current) return;
    mapInstanceRef.current.setView([hq.lat, hq.lng], 15, { animate: true });
  }

  function handleFitAll() {
    if (!mapInstanceRef.current) return;
    import("leaflet").then((L) => {
      const bounds = L.latLngBounds([[hq.lat, hq.lng]]);
      locations.forEach((loc) => bounds.extend([loc.lat, loc.lng]));
      mapInstanceRef.current.fitBounds(bounds, { padding: [60, 60], maxZoom: 16 });
    });
  }

  function handleShareMobileLocation() {
    if (typeof navigator !== "undefined" && navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          const lat = pos.coords.latitude;
          const lng = pos.coords.longitude;
          fetch("/api/attendance/ping-activity", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            credentials: "include",
            body: JSON.stringify({
              lat,
              lng,
              accuracy: pos.coords.accuracy,
              trackingStatus: "active",
            }),
          }).catch(() => {});
          if (mapInstanceRef.current) {
            mapInstanceRef.current.flyTo([lat, lng], 17);
          }
        },
        () => {
          alert("Please enable GPS/Location permissions in your mobile browser settings.");
        },
        { enableHighAccuracy: true }
      );
    }
  }

  return (
    <div className="relative w-full h-full rounded-3xl overflow-hidden shadow-premium border border-slate-200 bg-slate-100 flex flex-col">
      {/* Map Canvas */}
      <div ref={mapContainerRef} className="w-full h-full min-h-[500px] z-0" />

      {/* Floating Map Controls & Quick Legend */}
      <div className="absolute top-4 left-4 z-10 flex flex-col gap-2">
        <div className="bg-white/95 px-3.5 py-2 rounded-2xl shadow-lg border border-slate-200/80 text-xs font-semibold text-slate-800 flex items-center gap-2.5">
          <span className="w-2.5 h-2.5 rounded-full bg-blue-500 animate-pulse" />
          <span>Real-Time GPS &amp; Office Geofence</span>
        </div>

        <div className="bg-white/95 p-2.5 rounded-2xl shadow-lg border border-slate-200/80 text-[11px] space-y-1.5 text-slate-700 hidden sm:block">
          <div className="flex items-center gap-2">
            <span className="w-3 h-3 rounded-full bg-emerald-500 border border-white shrink-0" />
            <span>Inside Office Boundary ({locations.filter((l) => !l.wfhMode && !l.isOutOfOffice).length})</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="w-3 h-3 rounded-full bg-red-500 border border-white shrink-0 animate-pulse" />
            <span className="font-bold text-red-600">Out of Office Breach ({locations.filter((l) => l.isOutOfOffice).length})</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="w-3 h-3 rounded-full bg-blue-500 border border-white shrink-0" />
            <span>Remote / WFH ({locations.filter((l) => l.wfhMode).length})</span>
          </div>
          <div className="flex items-center gap-2 pt-1 border-t border-slate-200">
            <span className="text-xs">🏢</span>
            <span>{hq.name} ({hq.radiusMeters}m radius)</span>
          </div>
        </div>
      </div>

      {/* Map Quick Action Buttons */}
      <div className="absolute bottom-4 right-4 z-10 flex items-center gap-2 flex-wrap justify-end">
        <button
          type="button"
          onClick={handleShareMobileLocation}
          className="btn-press bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold px-3.5 py-2 rounded-xl shadow-md flex items-center gap-1.5 border border-emerald-500"
        >
          <span>📱</span> Share My Mobile GPS
        </button>
        <button
          type="button"
          onClick={handleFitAll}
          className="btn-press bg-white/95 hover:bg-white text-slate-800 text-xs font-bold px-3.5 py-2 rounded-xl shadow-md border border-slate-200/80 flex items-center gap-1.5"
        >
          <span>🎯</span> Fit All Located
        </button>
        <button
          type="button"
          onClick={handleResetView}
          className="btn-press bg-slate-900/90 hover:bg-slate-900 text-white text-xs font-bold px-3.5 py-2 rounded-xl shadow-md flex items-center gap-1.5"
        >
          <span>🏢</span> Focus Office HQ
        </button>
      </div>
    </div>
  );
}
