"use client";

import { useEffect, useState, useCallback } from "react";
import {
  MapPin, LocateFixed, ShieldCheck, AlertTriangle, CheckCircle2,
  Compass, Loader2, Lock, ArrowRight, RefreshCw, Radio, X
} from "lucide-react";
import { csrfHeaders } from "@/lib/csrf-client";

type GateState = "checking" | "prompt" | "acquiring" | "denied" | "granted";

export default function StrictLocationPermissionGate({
  userId,
  userName,
  onLocationAcquired,
  onClose,
}: {
  userId: string;
  userName?: string;
  onLocationAcquired?: (coords: { lat: number; lng: number; locationName: string }) => void;
  onClose?: () => void;
}) {
  const [state, setState] = useState<GateState>("checking");
  const [errorMsg, setErrorMsg] = useState<string>("");
  const [acquiredInfo, setAcquiredInfo] = useState<{
    lat: number;
    lng: number;
    accuracy: number;
    locationName: string;
  } | null>(null);

  const pingServer = useCallback(
    async (lat: number, lng: number, accuracy: number, locationName: string) => {
      try {
        await fetch("/api/attendance/ping-location", {
          method: "POST",
          headers: csrfHeaders(),
          credentials: "include",
          body: JSON.stringify({
            lat,
            lng,
            accuracy,
            locationName,
          }),
        });

        // Trigger automatic checkout evaluation
        fetch("/api/attendance/auto-checkout", { method: "POST", headers: csrfHeaders() }).catch(() => {});
      } catch (err) {
        console.warn("Could not ping server with location:", err);
      }
    },
    []
  );

  const requestGps = useCallback(async () => {
    setState("acquiring");
    setErrorMsg("");

    if (typeof navigator === "undefined" || !navigator.geolocation) {
      setState("denied");
      setErrorMsg("Geolocation is not supported by your browser device.");
      return;
    }

    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const lat = pos.coords.latitude;
        const lng = pos.coords.longitude;
        const accuracy = Math.round(pos.coords.accuracy || 10);

        let locationName = "Real GPS Location";
        try {
          // Attempt rapid reverse geocoding via OpenStreetMap
          const res = await fetch(
            `https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}&zoom=18&addressdetails=1`,
            { signal: AbortSignal.timeout(3000) }
          );
          if (res.ok) {
            const data = await res.json();
            const addr = data.address || {};
            const city = addr.city || addr.town || addr.suburb || addr.neighbourhood || addr.village || "";
            const road = addr.road || addr.building || "";
            locationName = [road, city].filter(Boolean).join(", ") || data.display_name?.split(",").slice(0, 2).join(",") || locationName;
          }
        } catch {
          // fallback location name
          locationName = `GPS Location (${lat.toFixed(4)}, ${lng.toFixed(4)})`;
        }

        const info = { lat, lng, accuracy, locationName };
        setAcquiredInfo(info);
        setState("granted");

        // Broadcast to backend
        await pingServer(lat, lng, accuracy, locationName);
        if (onLocationAcquired) {
          onLocationAcquired(info);
        }

        // Store session flag
        sessionStorage.setItem("nexahr_gps_allowed", "true");
      },
      (err) => {
        console.warn("GPS Permission error:", err);
        setState("denied");
        if (err.code === 1) {
          setErrorMsg("Location access was denied. Please allow location permissions in your browser address bar.");
        } else if (err.code === 2) {
          setErrorMsg("Position unavailable. Please ensure your device GPS / Location services are turned on.");
        } else if (err.code === 3) {
          setErrorMsg("Location request timed out. Please click retry.");
        } else {
          setErrorMsg(err.message || "Could not acquire device GPS.");
        }
      },
      {
        enableHighAccuracy: true,
        timeout: 12000,
        maximumAge: 0,
      }
    );
  }, [pingServer, onLocationAcquired]);

  // Initial check on mount
  useEffect(() => {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      setState("prompt");
      return;
    }

    if (navigator.permissions && navigator.permissions.query) {
      navigator.permissions
        .query({ name: "geolocation" })
        .then((permissionStatus) => {
          if (permissionStatus.state === "granted") {
            // Already granted: silently refresh GPS without blocking modal
            requestGps();
          } else if (permissionStatus.state === "denied") {
            setState("denied");
            setErrorMsg("Location access is currently blocked in your browser settings.");
          } else {
            setState("prompt");
          }

          permissionStatus.onchange = () => {
            if (permissionStatus.state === "granted") {
              requestGps();
            } else if (permissionStatus.state === "denied") {
              setState("denied");
            }
          };
        })
        .catch(() => {
          setState("prompt");
        });
    } else {
      // Fallback for browsers without permissions API
      setState("prompt");
    }
  }, [requestGps]);

  // If granted or silently checking on already-allowed devices, do not render modal
  if (state === "granted" || (state === "checking" && sessionStorage.getItem("nexahr_gps_allowed") === "true")) {
    return null;
  }

  return (
    <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-slate-950/80 animate-in fade-in duration-200">
      <div className="relative bg-white rounded-3xl w-full max-w-lg shadow-2xl ring-1 ring-slate-200 overflow-hidden text-slate-900 border-t-[4px] border-t-blue-600">
        {/* Glow Header */}
        <div className="p-6 pb-4 bg-gradient-to-b from-blue-50/70 to-transparent">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-4">
              <div className="relative w-14 h-14 rounded-2xl bg-gradient-to-br from-blue-600 to-indigo-700 flex items-center justify-center text-white shadow-lg shadow-blue-500/20 shrink-0">
                <MapPin className="w-7 h-7 animate-bounce" />
                <span className="absolute -top-1 -right-1 flex h-3.5 w-3.5">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                  <span className="relative inline-flex rounded-full h-3.5 w-3.5 bg-emerald-500" />
                </span>
              </div>
              <div>
                <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-blue-100 text-blue-800 text-[11px] font-extrabold uppercase tracking-wide mb-1">
                  <Radio className="w-3 h-3 text-blue-600 animate-pulse" /> Location Access Requested
                </div>
                <h2 className="text-lg font-black text-slate-900 leading-tight">
                  Allow Device Location
                </h2>
              </div>
            </div>
            {onClose && (
              <button
                type="button"
                onClick={onClose}
                className="p-2 rounded-full text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors"
                aria-label="Close"
              >
                <X className="w-5 h-5" />
              </button>
            )}
          </div>
        </div>

        {/* Modal Content */}
        <div className="px-6 py-4 space-y-4 text-xs">
          <p className="text-slate-600 leading-relaxed font-medium">
            Welcome, <strong>{userName || "Team Member"}</strong>! Please allow location access to verify your workplace check-in and attendance features.
          </p>

          <div className="bg-slate-50 p-3.5 rounded-2xl border border-slate-200 space-y-2 text-[11px] text-slate-700">
            <div className="flex items-center gap-2 font-bold text-slate-900">
              <ShieldCheck className="w-4 h-4 text-emerald-600" />
              <span>Location Verification Benefits</span>
            </div>
            <ul className="space-y-1.5 pl-6 list-disc text-slate-600">
              <li>In-office geofencing verification for accurate attendance.</li>
              <li>Out-of-office perimeter verification.</li>
              <li>Real physical GPS coordinate mapping.</li>
            </ul>
          </div>

          {state === "denied" && (
            <div className="bg-rose-50 border border-rose-200 rounded-2xl p-4 space-y-2 text-rose-900">
              <div className="flex items-center gap-2 font-bold text-rose-800 text-xs">
                <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                <span>Location Access Blocked or Disabled</span>
              </div>
              <p className="text-[11px] text-rose-700 leading-relaxed">
                {errorMsg || "Location permission was blocked. Please enable location access in your browser."}
              </p>
              <div className="bg-white/80 p-2.5 rounded-xl border border-rose-200 text-[11px] space-y-1 text-slate-700">
                <p className="font-bold text-slate-900">How to allow in 3 steps:</p>
                <ol className="list-decimal pl-4 space-y-0.5 text-slate-600">
                  <li>Click the <strong>Tune / Lock icon (🔒 / ⚙️)</strong> on the left side of your browser URL address bar.</li>
                  <li>Toggle <strong>Location</strong> to <strong>&quot;Allow&quot;</strong>.</li>
                  <li>Click <strong>&quot;Retry Location Permission&quot;</strong> below.</li>
                </ol>
              </div>
            </div>
          )}

          {state === "acquiring" && (
            <div className="bg-blue-50 border border-blue-200 rounded-2xl p-4 flex items-center gap-3 text-blue-900">
              <Loader2 className="w-5 h-5 animate-spin text-blue-600 shrink-0" />
              <div>
                <p className="font-bold text-xs">Acquiring high-accuracy real GPS...</p>
                <p className="text-[11px] text-blue-700">Connecting to device satellite &amp; network triangulation...</p>
              </div>
            </div>
          )}
        </div>

        {/* Action Bar */}
        <div className="p-4 sm:p-6 bg-slate-50 border-t border-slate-200 flex flex-col sm:flex-row items-center justify-between gap-3">
          <div className="text-[11px] text-slate-400 font-mono flex items-center gap-1">
            <Lock className="w-3 h-3 text-slate-400" /> SSL Encrypted &amp; Secure
          </div>

          <div className="flex items-center gap-2 w-full sm:w-auto">
            {onClose && (
              <button
                type="button"
                onClick={onClose}
                className="btn-press flex-1 sm:flex-initial text-slate-600 hover:text-slate-800 text-xs font-bold px-4 py-3 rounded-2xl border border-slate-200 hover:bg-slate-100 transition-all cursor-pointer"
              >
                Not Now
              </button>
            )}
            {state === "denied" ? (
              <button
                type="button"
                onClick={requestGps}
                className="btn-press flex-1 sm:flex-initial flex items-center justify-center gap-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold px-6 py-3 rounded-2xl shadow-md shadow-blue-500/20 transition-all cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Retry Location Permission</span>
              </button>
            ) : (
              <button
                type="button"
                disabled={state === "acquiring"}
                onClick={requestGps}
                className="btn-press flex-1 sm:flex-initial flex items-center justify-center gap-2 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white text-xs font-black px-6 py-3 rounded-2xl shadow-lg shadow-blue-600/25 transition-all cursor-pointer disabled:opacity-50"
              >
                {state === "acquiring" ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <LocateFixed className="w-4 h-4 text-cyan-200" />
                )}
                <span>{state === "acquiring" ? "Reading GPS..." : "Allow Real Device Location"}</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
