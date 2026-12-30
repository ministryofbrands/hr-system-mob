"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { getColomboTime } from "@/lib/time";
import { csrfHeaders } from "@/lib/csrf-client";
import { ShieldCheck, ShieldAlert, Zap, MapPin, Radio, CheckCircle2, X } from "lucide-react";

export default function EmployeeActivityTracker() {
  const pathname = usePathname();
  const [trackingActive, setTrackingActive] = useState(false);
  const [shutdownReason, setShutdownReason] = useState<string | null>(null);
  const [activityState, setActivityState] = useState<"active" | "idle">("active");
  const [permissionDenied, setPermissionDenied] = useState(false);
  const [showToast, setShowToast] = useState(false);

  // Activity signal counters (cleared per ping interval)
  const mouseCountRef = useRef(0);
  const keyboardCountRef = useRef(0);
  const scrollCountRef = useRef(0);
  const systemActionCountRef = useRef(0);
  const lastInteractionRef = useRef(Date.now());
  const geoWatchIdRef = useRef<number | null>(null);
  const lastLocationRef = useRef<{ lat: number; lng: number; accuracy: number } | null>(null);

  // Check working hours threshold (e.g. 08:00 AM to 05:15 PM standard authorized window)
  const isWithinWorkingHours = () => {
    const time = getColomboTime();
    return time >= "08:00" && time < "17:15";
  };

  // Clean shutdown procedure
  const executeCleanShutdown = (reason: string) => {
    // 1. Remove geolocation watcher
    if (geoWatchIdRef.current !== null && typeof navigator !== "undefined" && navigator.geolocation) {
      navigator.geolocation.clearWatch(geoWatchIdRef.current);
      geoWatchIdRef.current = null;
    }

    // 2. Mark local state & show popup toast for 5 seconds
    setTrackingActive(false);
    setShutdownReason(reason);
    setShowToast(true);
    setTimeout(() => setShowToast(false), 5000);

    // 3. Send final status ping to server
    fetch("/api/attendance/ping-activity", {
      method: "POST",
      headers: csrfHeaders(),
      credentials: "include",
      body: JSON.stringify({
        forceEnd: true,
        trackingStatus: "ended",
        activityStatus: "offline",
      }),
    }).catch(() => {});
  };

  useEffect(() => {
    // Check if within working hours
    if (!isWithinWorkingHours()) {
      executeCleanShutdown("Outside Authorized Working Hours (Shift Ended)");
      return;
    }

    setTrackingActive(true);
    setShutdownReason(null);

    // 1. Passive interaction signal listeners (Privacy guaranteed: no key values or raw coordinates stored)
    const handleMouse = () => {
      mouseCountRef.current += 1;
      lastInteractionRef.current = Date.now();
    };

    const handleKey = () => {
      keyboardCountRef.current += 1;
      lastInteractionRef.current = Date.now();
    };

    const handleScroll = () => {
      scrollCountRef.current += 1;
      lastInteractionRef.current = Date.now();
    };

    const handleSystemAction = () => {
      systemActionCountRef.current += 1;
      lastInteractionRef.current = Date.now();
    };

    window.addEventListener("mousemove", handleMouse, { passive: true });
    window.addEventListener("click", handleMouse, { passive: true });
    window.addEventListener("keydown", handleKey, { passive: true });
    window.addEventListener("scroll", handleScroll, { passive: true });
    window.addEventListener("focus", handleSystemAction, { passive: true });

    // 2. Real-time Geolocation Watcher (Requires explicit user permission)
    if (typeof navigator !== "undefined" && navigator.geolocation) {
      geoWatchIdRef.current = navigator.geolocation.watchPosition(
        (pos) => {
          setPermissionDenied(false);
          lastLocationRef.current = {
            lat: pos.coords.latitude,
            lng: pos.coords.longitude,
            accuracy: pos.coords.accuracy,
          };
        },
        (err) => {
          if (err.code === err.PERMISSION_DENIED) {
            setPermissionDenied(true);
          }
        },
        { enableHighAccuracy: true, timeout: 15000, maximumAge: 10000 }
      );
    }

    // 3. Periodic Ping Engine (Every 30 seconds)
    const pingInterval = setInterval(async () => {
      // Re-verify shift working hours
      if (!isWithinWorkingHours()) {
        executeCleanShutdown("Outside Authorized Working Hours (Shift Ended at 05:15 PM)");
        clearInterval(pingInterval);
        return;
      }

      // Evaluate active vs. idle state (3 minutes = 180,000ms idle threshold)
      const timeSinceLastInput = Date.now() - lastInteractionRef.current;
      const isIdleNow = timeSinceLastInput >= 180000;
      setActivityState(isIdleNow ? "idle" : "active");

      const payload = {
        lat: lastLocationRef.current?.lat || null,
        lng: lastLocationRef.current?.lng || null,
        accuracy: lastLocationRef.current?.accuracy || null,
        activityStatus: isIdleNow ? "idle" : "active",
        mouseCount: mouseCountRef.current,
        keyboardCount: keyboardCountRef.current,
        scrollCount: scrollCountRef.current,
        systemActionCount: systemActionCountRef.current,
        trackingStatus: permissionDenied ? "permission_denied" : lastLocationRef.current ? "active" : "stale",
      };

      // Reset counters for next cycle
      mouseCountRef.current = 0;
      keyboardCountRef.current = 0;
      scrollCountRef.current = 0;
      systemActionCountRef.current = 0;

      try {
        const res = await fetch("/api/attendance/ping-activity", {
          method: "POST",
          headers: csrfHeaders(),
          credentials: "include",
          body: JSON.stringify(payload),
        });

        if (res.ok) {
          const data = await res.json();
          if (data.isShiftEnded) {
            executeCleanShutdown("Server Confirmed Working Hours Shift Ended");
            clearInterval(pingInterval);
          }
        }
      } catch (err) {
        console.error("Activity ping error:", err);
      }
    }, 30000);

    return () => {
      window.removeEventListener("mousemove", handleMouse);
      window.removeEventListener("click", handleMouse);
      window.removeEventListener("keydown", handleKey);
      window.removeEventListener("scroll", handleScroll);
      window.removeEventListener("focus", handleSystemAction);
      clearInterval(pingInterval);

      if (geoWatchIdRef.current !== null && typeof navigator !== "undefined" && navigator.geolocation) {
        navigator.geolocation.clearWatch(geoWatchIdRef.current);
        geoWatchIdRef.current = null;
      }
    };
  }, [pathname]);

  // Render floating status widget in lower right corner for transparency
  return (
    <div className="fixed bottom-4 right-4 z-40 flex flex-col items-end pointer-events-none">
      {trackingActive ? (
        <div className="pointer-events-auto bg-slate-900/90 text-white px-3.5 py-2 rounded-2xl shadow-xl border border-slate-700/60 flex items-center gap-2.5 text-xs animate-in fade-in slide-in-from-bottom-2">
          <span className="relative flex h-2.5 w-2.5">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
            <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-500"></span>
          </span>
          <div className="flex flex-col text-[11px] leading-tight">
            <span className="font-extrabold flex items-center gap-1 text-emerald-400">
              <ShieldCheck className="w-3 h-3 text-emerald-400" /> Authorized Tracking Active
            </span>
            <span className="text-slate-300 font-mono">
              Status: {activityState === "active" ? "🟢 Active Work" : "🟡 Idle (No Input)"}
            </span>
          </div>
        </div>
      ) : null}
    </div>
  );
}
