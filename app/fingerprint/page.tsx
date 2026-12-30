"use client";

import { useEffect, useRef, useState, useCallback } from "react";
import {
  Fingerprint,
  CheckCircle,
  AlertCircle,
  Clock,
  Wifi,
  WifiOff,
  RefreshCw,
  User,
  LogIn,
  LogOut,
} from "lucide-react";
import AppShell from "@/components/AppShell";
import { csrfHeaders } from "@/lib/csrf-client";
import { useStore } from "@/lib/store";
import clsx from "clsx";

interface AccessEvent {
  employeeNo: string;
  memberName: string | null;
  memberId: string | null;
  time: string;
  status: "granted" | "denied" | "unknown";
  action?: "check_in" | "check_out" | "already_recorded";
  attendanceStatus?: string;
  eventType?: string | number;
}

interface LogEntry extends AccessEvent {
  id: string;
  displayTime: string;
}

export default function FingerprintKioskPage() {
  const { profile } = useStore();
  const [deviceOnline, setDeviceOnline] = useState<boolean | null>(null);
  const [deviceInfo, setDeviceInfo] = useState("");
  const [deviceIp, setDeviceIp] = useState(
    process.env.NEXT_PUBLIC_HIKVISION_IP || "192.168.1.138"
  );
  const [lastEvent, setLastEvent] = useState<AccessEvent | null>(null);
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [scanStatus, setScanStatus] = useState<"idle" | "granted" | "denied" | "unknown">(
    "idle"
  );
  const [pollingActive, setPollingActive] = useState(true);
  const [lastPoll, setLastPoll] = useState("");
  const sinceRef = useRef(new Date(Date.now() - 10_000).toISOString());
  const pollTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const canAccess =
    !profile?.role ||
    ["super_admin", "system_admin", "hr_director", "hr_admin"].includes(profile.role);

  const testConnection = useCallback(async () => {
    setDeviceOnline(null);

    // If running in Desktop App, query local hardware via Electron IPC
    if (typeof window !== "undefined" && window.electronAPI?.isDesktop) {
      try {
        if (window.electronAPI.testBiometricDevice) {
          const testRes = (await window.electronAPI.testBiometricDevice()) as { ok: boolean; ip?: string; device?: any; error?: string };
          if (testRes?.ok) {
            setDeviceOnline(true);
            if (testRes.ip) setDeviceIp(testRes.ip);
            const d = testRes.device?.DeviceInfo || testRes.device;
            setDeviceInfo(d ? `${d.deviceName || "Hikvision Terminal"} (${testRes.ip})` : `Device online (${testRes.ip})`);
            return;
          }
        }
        if (window.electronAPI.getBiometricStatus) {
          const st = (await window.electronAPI.getBiometricStatus()) as { online: boolean; ip?: string; deviceInfo?: string; lastSync?: string; error?: string };
          setDeviceOnline(st.online);
          if (st.ip) setDeviceIp(st.ip);
          if (st.online) {
            setDeviceInfo(st.deviceInfo ? `${st.deviceInfo} • ${st.ip}` : `Terminal Online (${st.ip})`);
          } else {
            setDeviceInfo(st.error ? `Terminal error: ${st.error}` : `Device offline (${st.ip}) — check network connection`);
          }
          if (st.lastSync) setLastPoll(st.lastSync);
          return;
        }
      } catch (err: any) {
        setDeviceOnline(false);
        setDeviceInfo(`Desktop bridge error: ${err?.message || String(err)}`);
        return;
      }
    }

    try {
      const [testRes, discoverRes] = await Promise.all([
        fetch("/api/fingerprint/test", { credentials: "include" }),
        fetch("/api/fingerprint/discover", { credentials: "include" }).catch(() => null),
      ]);
      const json = await testRes.json();
      if (discoverRes?.ok) {
        const d = await discoverRes.json();
        if (d.ok && d.ip) setDeviceIp(d.ip);
      }
      if (json.ok) {
        setDeviceOnline(true);
        const d = json.device?.DeviceInfo || json.device;
        setDeviceInfo(
          d
            ? `${d.deviceName || ""} • ${d.model || ""} • FW ${d.firmwareVersion || ""}`
            : "Device online"
        );
      } else {
        setDeviceOnline(false);
        setDeviceInfo(json.error || "Cannot reach device");
      }
    } catch {
      setDeviceOnline(false);
      setDeviceInfo("Network error — run this app on the same LAN as the device");
    }
  }, []);

  const pollEvents = useCallback(async () => {
    if (!pollingActive) return;

    // In Desktop App, the native background daemon handles ISAPI device polling
    if (typeof window !== "undefined" && window.electronAPI?.isDesktop) {
      if (window.electronAPI.getBiometricStatus) {
        try {
          const st = (await window.electronAPI.getBiometricStatus()) as { online: boolean; ip?: string; deviceInfo?: string; lastSync?: string; error?: string };
          setDeviceOnline(st.online);
          if (st.ip) setDeviceIp(st.ip);
          if (st.online) {
            setDeviceInfo(st.deviceInfo ? `${st.deviceInfo} • ${st.ip}` : `Terminal Online (${st.ip})`);
          } else if (st.error) {
            setDeviceInfo(`Device offline (${st.ip}) — ${st.error}`);
          }
          if (st.lastSync) setLastPoll(st.lastSync);
        } catch {}
      }
      pollTimerRef.current = setTimeout(pollEvents, 3500);
      return;
    }

    try {
      const res = await fetch("/api/fingerprint/events", {
        method: "POST",
        credentials: "include",
        headers: csrfHeaders(),
        body: JSON.stringify({ since: sinceRef.current }),
      });
      const json = await res.json();
      setLastPoll(new Date().toLocaleTimeString());

      if (!json.ok) {
        setDeviceOnline(false);
        pollTimerRef.current = setTimeout(pollEvents, 4000);
        return;
      }

      setDeviceOnline(true);

      const events: AccessEvent[] = json.events || [];
      if (events.length > 0) {
        sinceRef.current = new Date().toISOString();

        const newest = events[events.length - 1];
        setLastEvent(newest);
        setScanStatus(
          newest.status === "granted"
            ? "granted"
            : newest.status === "denied"
              ? "denied"
              : "unknown"
        );

        const newLogs: LogEntry[] = events.map((ev) => ({
          ...ev,
          id: `${ev.employeeNo || "anon"}-${ev.time}-${String(ev.eventType ?? "evt")}`,
          displayTime: new Date(ev.time).toLocaleTimeString(),
        }));

        setLogs((prev) => {
          const existingIds = new Set(prev.map((e) => e.id));
          const uniqueNew = newLogs.filter((e) => !existingIds.has(e.id));
          return [...uniqueNew, ...prev].slice(0, 20);
        });

        setTimeout(() => {
          setScanStatus("idle");
          setLastEvent(null);
        }, 4000);
      }
    } catch {
      // keep polling
    }

    pollTimerRef.current = setTimeout(pollEvents, 4000);
  }, [pollingActive]);

  useEffect(() => {
    if (!canAccess) return;
    testConnection();
  }, [testConnection, canAccess]);

  useEffect(() => {
    if (!canAccess || !pollingActive) return;
    pollTimerRef.current = setTimeout(pollEvents, 2000);
    return () => {
      if (pollTimerRef.current) clearTimeout(pollTimerRef.current);
    };
  }, [pollingActive, pollEvents, canAccess]);

  // Real-time listener for Desktop App hardware daemon events
  useEffect(() => {
    if (typeof window === "undefined" || !window.electronAPI?.onBiometricScan) return;
    const unsub = window.electronAPI.onBiometricScan((data) => {
      setDeviceOnline(true);
      const ev: AccessEvent = {
        employeeNo: data.employeeNo,
        memberName: data.memberName || null,
        memberId: data.memberId || null,
        time: data.time || new Date().toISOString(),
        status: data.status,
        action: data.action,
        attendanceStatus: data.attendanceStatus,
      };
      setLastEvent(ev);
      setScanStatus(data.status);

      const logEntry: LogEntry = {
        ...ev,
        id: `${ev.employeeNo}-${ev.time}-${Date.now()}`,
        displayTime: new Date(ev.time).toLocaleTimeString(),
      };
      setLogs((prev) => [logEntry, ...prev.filter((p) => p.id !== logEntry.id)].slice(0, 20));

      setTimeout(() => {
        setScanStatus("idle");
        setLastEvent(null);
      }, 4000);
    });

    return () => unsub();
  }, []);

  const ringClass =
    scanStatus === "granted"
      ? "border-emerald-500 text-emerald-500 bg-emerald-500/10 shadow-[0_0_40px_rgba(16,185,129,0.25)]"
      : scanStatus === "denied"
        ? "border-red-500 text-red-500 bg-red-500/10 shadow-[0_0_40px_rgba(239,68,68,0.25)]"
        : scanStatus === "unknown"
          ? "border-amber-500 text-amber-500 bg-amber-500/10"
          : "border-slate-300 text-slate-400";

  if (profile && !canAccess) {
    return (
      <AppShell>
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-slate-600">
          Fingerprint device status is available to HR and Admin roles only.
        </div>
      </AppShell>
    );
  }

  return (
    <AppShell>
      <div className="space-y-6 max-w-5xl">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
            Fingerprint Access Kiosk
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Live Hikvision device status and attendance punches — same flow as the gym systems
          </p>
        </div>

        {/* Device status bar */}
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white px-5 py-3 shadow-sm">
          <div className="flex items-center gap-3">
            {deviceOnline === null ? (
              <RefreshCw size={16} className="text-sky-500 animate-spin" />
            ) : deviceOnline ? (
              <Wifi size={16} className="text-emerald-500" />
            ) : (
              <WifiOff size={16} className="text-red-500" />
            )}
            <span className="text-sm text-slate-800 font-medium">
              {deviceOnline === null
                ? "Connecting to device…"
                : deviceOnline
                  ? `Device online — ${deviceInfo}`
                  : `Device offline — ${deviceInfo}`}
            </span>
          </div>
          <div className="flex items-center gap-3">
            {typeof window !== "undefined" && window.electronAPI?.isDesktop && (
              <span className="hidden sm:inline-flex items-center gap-1.5 text-xs font-semibold px-2.5 py-1 rounded-md bg-sky-50 text-sky-700 border border-sky-200">
                ⚡ Desktop Daemon Active
              </span>
            )}
            {lastPoll && (
              <span className="text-xs text-slate-500">Last poll: {lastPoll}</span>
            )}
            <button
              type="button"
              onClick={() => {
                setPollingActive(false);
                setTimeout(() => setPollingActive(true), 200);
                testConnection();
                if (typeof window !== "undefined" && window.electronAPI?.syncBiometricNow) {
                  window.electronAPI.syncBiometricNow().catch(() => {});
                }
              }}
              className="flex items-center gap-1.5 text-xs font-medium text-sky-700 hover:text-sky-900 border border-sky-200 px-3 py-1.5 rounded-lg transition-colors"
            >
              <RefreshCw size={12} />
              Reconnect
            </button>
            <button
              type="button"
              onClick={() => setPollingActive((p) => !p)}
              className={clsx(
                "text-xs font-medium px-3 py-1.5 border rounded-lg transition-colors",
                pollingActive
                  ? "border-emerald-200 text-emerald-700 hover:bg-emerald-50"
                  : "border-red-200 text-red-600 hover:bg-red-50"
              )}
            >
              {pollingActive ? "● Live" : "○ Paused"}
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Kiosk display */}
          <div className="rounded-2xl border border-slate-200 bg-white p-8 flex flex-col items-center justify-center min-h-[420px] shadow-sm">
            <h3 className="text-xl font-bold text-slate-900 mb-1 tracking-wide">
              ACCESS TERMINAL
            </h3>
            <p className="text-slate-500 text-sm mb-8">
              {deviceIp} — Hikvision Fingerprint
            </p>

            <div
              className={clsx(
                "relative w-48 h-48 border-4 rounded-full flex items-center justify-center transition-all duration-500",
                ringClass
              )}
            >
              {scanStatus === "granted" && <CheckCircle size={80} />}
              {scanStatus === "denied" && <AlertCircle size={80} />}
              {scanStatus === "unknown" && <User size={80} />}
              {scanStatus === "idle" && (
                <Fingerprint
                  size={80}
                  className={clsx(
                    "transition-colors duration-300",
                    pollingActive && deviceOnline
                      ? "text-sky-500 animate-pulse"
                      : "text-slate-300"
                  )}
                />
              )}
              {pollingActive && deviceOnline && scanStatus === "idle" && (
                <span className="absolute inset-0 rounded-full border-2 border-sky-400/30 animate-ping" />
              )}
            </div>

            <div className="mt-8 text-center min-h-[72px]">
              {scanStatus === "idle" && (
                <p className="text-slate-500 text-sm">
                  {pollingActive && deviceOnline
                    ? "Waiting for fingerprint…"
                    : deviceOnline === false
                      ? "Device unreachable. Check LAN connection / Electron desktop app."
                      : "Polling paused."}
                </p>
              )}
              {scanStatus === "granted" && lastEvent && (
                <div>
                  <p className="text-2xl font-bold text-emerald-600">
                    {lastEvent.action === "check_out" ? "CHECK-OUT" : "CHECK-IN"}
                  </p>
                  <p className="text-slate-900 font-semibold mt-1 text-lg">
                    {lastEvent.memberName}
                  </p>
                  <p className="text-slate-500 text-xs mt-1 flex items-center justify-center gap-1">
                    {lastEvent.action === "check_out" ? (
                      <LogOut size={12} />
                    ) : (
                      <LogIn size={12} />
                    )}
                    ID: {lastEvent.employeeNo}
                    {lastEvent.attendanceStatus
                      ? ` · ${lastEvent.attendanceStatus}`
                      : ""}
                  </p>
                </div>
              )}
              {scanStatus === "denied" && lastEvent && (
                <div>
                  <p className="text-2xl font-bold text-red-600">ACCESS DENIED</p>
                  <p className="text-slate-500 text-sm mt-1">
                    Could not record attendance for{" "}
                    <span className="text-slate-800">{lastEvent.memberName}</span>
                  </p>
                </div>
              )}
              {scanStatus === "unknown" && lastEvent && (
                <div>
                  <p className="text-xl font-bold text-amber-600">UNKNOWN FINGERPRINT</p>
                  <p className="text-slate-500 text-sm mt-1">
                    Employee No: {lastEvent.employeeNo}
                  </p>
                  <p className="text-xs text-amber-700/80 mt-1">
                    Not registered — add this enroll ID under Employees
                  </p>
                </div>
              )}
            </div>
          </div>

          {/* Enrollment guide */}
          <div className="rounded-2xl border border-slate-200 bg-white p-6 flex flex-col gap-4 shadow-sm">
            <h3 className="text-lg font-bold text-slate-900 flex items-center gap-2">
              <Fingerprint size={18} className="text-sky-600" />
              Device Enrollment Guide
            </h3>
            <p className="text-slate-500 text-sm leading-relaxed">
              When you <strong className="text-slate-800">onboard a new employee</strong>, sync
              their Enroll ID to the Hikvision device, then capture their fingerprint.
            </p>
            <ol className="space-y-3">
              {[
                "Create the employee in Employees — note the Machine Enroll ID (e.g. 1001)",
                "Click “Push to Device” / auto-sync so the user exists on the terminal",
                "Use “Scan Fingerprint Now” or enroll on the DS-K1T touchscreen",
                "Place the finger 3 times on the scanner until the template is saved",
                "Scans auto-record check-in / check-out in Attendance",
              ].map((step, i) => (
                <li key={i} className="flex items-start gap-3">
                  <span className="flex-shrink-0 w-6 h-6 rounded-md bg-sky-600 text-white text-xs font-bold flex items-center justify-center">
                    {i + 1}
                  </span>
                  <span className="text-sm text-slate-600">{step}</span>
                </li>
              ))}
            </ol>
            <div className="mt-auto pt-4 border-t border-slate-100">
              <p className="text-xs text-slate-500">
                Device IP auto-discover
                &nbsp;|&nbsp; Polls every <span className="text-slate-800">4 seconds</span>
                &nbsp;|&nbsp; Attendance auto-recorded
              </p>
            </div>
          </div>
        </div>

        {/* Live log */}
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <h3 className="text-lg font-bold text-slate-900 mb-4 flex items-center gap-2">
            <Clock size={18} className="text-sky-600" /> Live Access Log
            <span className="ml-auto text-xs font-normal text-slate-500">
              Last {logs.length} events
            </span>
          </h3>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-100">
                  <th className="text-left py-2 text-xs text-slate-500 font-semibold uppercase">
                    Time
                  </th>
                  <th className="text-left py-2 text-xs text-slate-500 font-semibold uppercase">
                    Employee
                  </th>
                  <th className="text-left py-2 text-xs text-slate-500 font-semibold uppercase">
                    Emp No
                  </th>
                  <th className="text-left py-2 text-xs text-slate-500 font-semibold uppercase">
                    Action
                  </th>
                  <th className="text-right py-2 text-xs text-slate-500 font-semibold uppercase">
                    Status
                  </th>
                </tr>
              </thead>
              <tbody>
                {logs.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="text-center py-8 text-sm text-slate-400">
                      No events yet — waiting for fingerprint scans…
                    </td>
                  </tr>
                ) : (
                  logs.map((log) => (
                    <tr
                      key={log.id}
                      className="border-b border-slate-50 hover:bg-slate-50/80 transition-colors"
                    >
                      <td className="py-3 text-slate-800">{log.displayTime}</td>
                      <td className="py-3 text-slate-800">
                        {log.memberName || (
                          <span className="text-slate-400 italic">Unknown</span>
                        )}
                      </td>
                      <td className="py-3 text-xs text-slate-500 font-mono">
                        {log.employeeNo}
                      </td>
                      <td className="py-3 text-xs text-slate-600">
                        {log.action === "check_out"
                          ? "Check-Out"
                          : log.action === "check_in"
                            ? "Check-In"
                            : "—"}
                      </td>
                      <td className="py-3 text-right">
                        <span
                          className={clsx(
                            "inline-block px-2 py-1 text-xs font-medium rounded-md",
                            log.status === "granted"
                              ? "bg-emerald-50 text-emerald-700"
                              : log.status === "denied"
                                ? "bg-red-50 text-red-700"
                                : "bg-amber-50 text-amber-700"
                          )}
                        >
                          {log.status === "granted"
                            ? "✓ Granted"
                            : log.status === "denied"
                              ? "✗ Denied"
                              : "? Unknown"}
                        </span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </AppShell>
  );
}
