"use client";

import React, { createContext, useContext, useEffect, useState, useCallback, useRef } from "react";
import { useRouter, usePathname } from "next/navigation";
import { acquireDeviceLocation } from "@/lib/browserLocation";
import { calculateHoursWorked } from "@/lib/time";
import type { BiometricPunchEvent } from "@/lib/biometric";

// Pages that never require a session. Must mirror proxy.ts's PUBLIC_PATHS
// for the UI routes (the API ones don't matter here). Kept as a separate
// list rather than importing proxy.ts so a middleware-only module never
// ends up in the client bundle.
const PUBLIC_ROUTES = ["/login", "/register", "/forgot-password", "/reset-password", "/verify-email"];

export type LeaveType = "Annual" | "Casual" | "Medical";
export type LeaveStatus = "Pending" | "Pending Director Approval" | "Approved" | "Rejected" | "Cancelled";

export type LeaveRequest = {
  id: string;
  userId: string;
  userName?: string;
  type: LeaveType;
  from: string;
  to: string;
  days: number;
  unpaidDays: number;
  reason: string;
  proofUrl?: string | null;
  proofName?: string | null;
  status: LeaveStatus;
  submittedAt: string;
  hrConfirmationNote: string;
  hrConfirmedAt: string | null;
};

export type Notification = {
  id: string;
  title: string;
  body: string;
  time: string;
  read: boolean;
};

export type Role = "super_admin" | "system_admin" | "hr_director" | "hr_admin" | "employee" | "accountant" | "head_of_sales" | "stock_manager";

export type Profile = {
  id: string;
  name: string;
  role: Role;
  title: string;
  email: string;
  phone: string;
  passportNumber: string | null;
  nicNumber: string | null;
  department: string;
  dateOfBirth: string | null;
  avatarUrl: string | null;
  mfaEnabled: boolean;
  educationQualification: string | null;
  baseSalary: number | null;
  isFirstLogin?: boolean;
  offerLetterAcknowledged?: boolean;
  dateOfJoining?: string | null;
  offerLetterNumber?: string | null;
  probationPeriodMonths?: number;
  company: {
    id?: string;
    name: string;
    logoUrl: string | null;
    brandColor: string;
    activeModules: Record<string, boolean>;
  } | null;
  preferences: {
    emailNotifications: boolean;
    leaveApprovalAlerts: boolean;
    payrollAlerts: boolean;
    weeklyDigest: boolean;
  };
};

export type Payslip = {
  id: string;
  month: string;
  year: number;
  basic: number;
  allowances: number;
  commission?: number;
  bonus: number;
  overtime: number;
  epf: number;
  etf: number;
  apit: number;
  qualificationAllowance: number;
  disciplinaryDeduction: number;
  unpaidDays: number;
  unpaidDeduction: number;
  shortDeduction?: number;
  net: number;
  status: "Paid" | "Processing";
};

export type Goal = {
  id: string;
  title: string;
  progress: number;
  done: boolean;
};

export type AttendanceRecord = {
  id: string;
  date: string;
  checkIn: string | null;
  checkOut: string | null;
  status:
    | "Present"
    | "Late"
    | "Absent"
    | "On Leave"
    | "Half Day"
    | "Emergency Checkout"
    | "Present (WFH)"
    | "Late (WFH)"
    | "Half Day (WFH)";
  hours: number;
  wfh_mode?: boolean;
};

type LeaveBalances = { annual: number; casual: number; medical: number };

type StoreState = {
  authLoading: boolean;
  authenticated: boolean;
  profile: Profile;
  leaveBalances: LeaveBalances;
  leaveBalance: number; // total, kept for simple display
  leaveRequests: LeaveRequest[];
  notifications: Notification[];
  payslips: Payslip[];
  goals: Goal[];
  attendance: AttendanceRecord[];
  latestBiometricPunch: BiometricPunchEvent | null;
  latestEnrollScan: BiometricEnrollScanEvent | null;
};

export type BiometricEnrollScanEvent = {
  id: string;
  employeeCode: string;
  biometricId: string;
  deviceName: string;
  deviceIp?: string;
  time: string;
  timeDisplay: string;
  date: string;
  companyId?: string;
  status: string;
  verified: boolean;
  timestamp: string;
};

type ApplyLeaveInput = {
  type: LeaveType;
  from: string;
  to: string;
  days: number;
  reason: string;
  proofUrl?: string | null;
  proofName?: string | null;
};

type StoreContextValue = StoreState & {
  applyForLeave: (req: ApplyLeaveInput) => Promise<{ ok: boolean; error?: string }>;
  cancelLeaveRequest: (id: string) => Promise<{ ok: boolean; error?: string }>;
  actionLeaveRequest: (id: string, action: "confirm" | "approve" | "reject", note?: string) => Promise<{ ok: boolean; error?: string }>;
  markNotificationRead: (id: string) => Promise<void>;
  markAllNotificationsRead: () => Promise<void>;
  updateProfile: (partial: Partial<Pick<Profile, "name" | "phone" | "passportNumber" | "nicNumber" | "department" | "title" | "dateOfBirth" | "baseSalary">>) => Promise<void>;
  updatePreferences: (partial: Partial<Profile["preferences"]>) => Promise<void>;
  uploadAvatar: (file: File) => Promise<{ ok: boolean; error?: string }>;
  toggleGoal: (id: string) => Promise<void>;
  addGoal: (title: string) => Promise<void>;
  checkIn: (customTime?: string) => Promise<{ ok: boolean; error?: string }>;
  checkOut: (customTime?: string) => Promise<{ ok: boolean; error?: string }>;
  refreshAttendance: (range?: "today" | "date" | "week" | "month" | "year" | "all", date?: string) => Promise<void>;
  refreshProfile: () => Promise<void>;
  logout: () => Promise<void>;
  unreadCount: number;
  clearBiometricPunch: () => void;
  clearEnrollScan: () => void;
};

const StoreContext = createContext<StoreContextValue | null>(null);

export function useStore() {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error("useStore must be used within StoreProvider");
  return ctx;
}

function timeAgo(iso: string) {
  const diffMs = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diffMs / 60000);
  if (mins < 1) return "Just now";
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  return `${days}d ago`;
}

const EMPTY_PROFILE: Profile = {
  id: "",
  name: "",
  role: "employee",
  title: "",
  email: "",
  phone: "",
  passportNumber: null,
  nicNumber: null,
  department: "",
  dateOfBirth: null,
  avatarUrl: null,
  mfaEnabled: false,
  educationQualification: null,
  baseSalary: null,
  company: null,
  preferences: { emailNotifications: true, leaveApprovalAlerts: true, payrollAlerts: true, weeklyDigest: false },
};

/** Reads the CSRF double-submit cookie set by proxy.ts so it can be echoed
 *  back in a header — see lib/csrf.ts for why this is safe/necessary. */
function csrfToken(): string | undefined {
  if (typeof document === "undefined") return undefined;
  const match = document.cookie.match(/(?:^|;\s*)nexahr_csrf=([^;]+)/);
  return match ? decodeURIComponent(match[1]) : undefined;
}

async function api<T = any>(url: string, opts: RequestInit = {}): Promise<{ ok: boolean; status: number; data: T }> {
  const isForm = opts.body instanceof FormData;
  const token = csrfToken();
  const headers: HeadersInit = {
    ...(isForm ? {} : { "Content-Type": "application/json" }),
    ...(token ? { "x-csrf-token": token } : {}),
    ...(opts.headers || {}),
  };
  try {
    const res = await fetch(url, {
      credentials: "include",
      ...opts,
      headers,
    });
    const data = await res.json().catch(() => ({}));
    return { ok: res.ok, status: res.status, data };
  } catch (err) {
    // Network failure, CORS issue, etc. — surface it as a normal failed
    // response instead of throwing, so callers don't need to wrap every
    // api() call in try/catch just to avoid an unhandled rejection.
    console.error(`[nexahr] request to ${url} failed:`, err);
    return { ok: false, status: 0, data: { error: "Network error — please check your connection." } as T };
  }
}

export default function StoreProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const isPublicRoute = PUBLIC_ROUTES.some((p) => pathname === p || pathname?.startsWith(p + "/"));
  const [authLoading, setAuthLoading] = useState(!isPublicRoute);
  const [authenticated, setAuthenticated] = useState(false);
  const [profile, setProfile] = useState<Profile>(EMPTY_PROFILE);
  const [leaveBalances, setLeaveBalances] = useState<LeaveBalances>({ annual: 0, casual: 0, medical: 0 });
  const [leaveRequests, setLeaveRequests] = useState<LeaveRequest[]>([]);
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [payslips, setPayslips] = useState<Payslip[]>([]);
  const [goals, setGoals] = useState<Goal[]>([]);
  const [attendance, setAttendance] = useState<AttendanceRecord[]>([]);
  const [latestBiometricPunch, setLatestBiometricPunch] = useState<BiometricPunchEvent | null>(null);
  const [latestEnrollScan, setLatestEnrollScan] = useState<BiometricEnrollScanEvent | null>(null);
  const eventSourceRef = useRef<EventSource | null>(null);

  const clearBiometricPunch = useCallback(() => {
    setLatestBiometricPunch(null);
  }, []);

  const clearEnrollScan = useCallback(() => {
    setLatestEnrollScan(null);
  }, []);

  const mapLeave = (r: any): LeaveRequest => ({
    id: r.id,
    userId: r.user_id,
    userName: r.applicant?.name,
    type: r.type,
    from: r.from_date,
    to: r.to_date,
    days: Number(r.days),
    unpaidDays: Number(r.unpaid_days || 0),
    reason: r.reason,
    proofUrl: r.proof_url || null,
    proofName: r.proof_name || null,
    status: r.status,
    submittedAt: (r.created_at || "").slice(0, 10),
    hrConfirmationNote: r.hr_confirmation_note || "",
    hrConfirmedAt: r.hr_confirmed_at || null,
  });

  const mapNotification = (n: any): Notification => ({
    id: n.id,
    title: n.title,
    body: n.body,
    read: n.read,
    time: timeAgo(n.created_at),
  });

  const mapAttendanceRecord = (r: any): AttendanceRecord => {
    let h = Number(r.hours) || 0;
    if (h === 0 && r.check_in && r.check_out) {
      h = calculateHoursWorked(r.check_in, r.check_out);
    }
    return {
      id: r.id,
      date: r.date,
      checkIn: r.check_in,
      checkOut: r.check_out,
      status: r.status,
      hours: h,
      wfh_mode: !!r.wfh_mode,
    };
  };

  const applyProfile = (u: any) =>
    setProfile({
      id: u.id,
      name: u.name,
      role: u.role,
      title: u.title,
      email: u.email,
      phone: u.phone || "",
      passportNumber: u.passportNumber || u.passport_number || null,
      nicNumber: u.nicNumber || u.nic_number || null,
      department: u.department,
      dateOfBirth: u.dateOfBirth || null,
      avatarUrl: u.avatarUrl || null,
      mfaEnabled: !!u.mfaEnabled,
      educationQualification: u.educationQualification || null,
      baseSalary: u.baseSalary != null ? Number(u.baseSalary) : null,
      isFirstLogin: !!u.isFirstLogin,
      offerLetterAcknowledged: !!u.offerLetterAcknowledged,
      dateOfJoining: u.dateOfJoining || null,
      offerLetterNumber: u.offerLetterNumber || null,
      probationPeriodMonths: u.probationPeriodMonths || 6,
      company: u.company || null,
      preferences: u.preferences || EMPTY_PROFILE.preferences,
    });

  const loadAll = useCallback(async () => {
    // 1. Verify session authentication first to avoid 401 unauthenticated request floods
    const meRes = await api("/api/auth/me");

    if (!meRes.ok) {
      setAuthenticated(false);
      setAuthLoading(false);
      return;
    }

    const u = (meRes.data as any).user;
    applyProfile(u);
    setLeaveBalances(u.leaveBalance || { annual: 0, casual: 0, medical: 0 });

    // 2. Only fetch protected user data after session authentication is confirmed OK
    const [leaveRes, notifRes, payRes, goalRes, attRes] = await Promise.all([
      api("/api/leave"),
      api("/api/notifications"),
      api("/api/payroll"),
      api("/api/goals"),
      api("/api/attendance?range=month"),
    ]);

    if (leaveRes.ok) setLeaveRequests((leaveRes.data as any).requests.map(mapLeave));
    if (notifRes.ok) setNotifications((notifRes.data as any).notifications.map(mapNotification));
    if (payRes.ok)
      setPayslips(
        (payRes.data as any).payslips.map((p: any) => ({
          id: p.id,
          month: p.month,
          year: p.year,
          basic: Number(p.basic),
          allowances: Number(p.allowances),
          commission: Number(p.commission || 0),
          bonus: Number(p.bonus || 0),
          overtime: Number(p.overtime || 0),
          epf: Number(p.epf),
          etf: Number(p.etf),
          apit: Number(p.apit),
          qualificationAllowance: Number(p.qualification_allowance || 0),
          disciplinaryDeduction: Number(p.disciplinary_deduction || 0),
          unpaidDays: Number(p.unpaid_days || 0),
          unpaidDeduction: Number(p.unpaid_deduction || 0),
          shortDeduction: Number(p.short_deduction || 0),
          net: Number(p.net),
          status: p.status,
        }))
      );
    if (goalRes.ok)
      setGoals((goalRes.data as any).goals.map((g: any) => ({ id: g.id, title: g.title, progress: g.progress, done: g.done })));
    if (attRes.ok)
      setAttendance((attRes.data as any).records.map(mapAttendanceRecord));

    setAuthenticated(true);
    setAuthLoading(false);
  }, []);

  useEffect(() => {
    // Public/auth pages have no session yet, so every one of these calls
    // would just be a guaranteed 401 — skip the round trip entirely instead
    // of flooding the console and network tab on the login screen.
    if (isPublicRoute) return;
    loadAll();
  }, [loadAll, isPublicRoute]);

  // Real-time notifications over Server-Sent Events.
  useEffect(() => {
    if (!authenticated) return;
    let cancelled = false;
    let consecutiveErrors = 0;
    const es = new EventSource("/api/notifications/stream");
    eventSourceRef.current = es;
    es.onopen = () => {
      consecutiveErrors = 0;
    };
    es.onmessage = (evt) => {
      try {
        const payload = JSON.parse(evt.data);
        if (payload.type === "notification") {
          setNotifications((prev) => [mapNotification(payload.data), ...prev]);
        } else if (payload.type === "biometric_punch") {
          setLatestBiometricPunch(payload.data);
          refreshAttendance("week");
        } else if (payload.type === "biometric_enroll_scan") {
          setLatestEnrollScan(payload.data);
        }
      } catch {
        // ignore keep-alive/comment frames
      }
    };
    es.onerror = async () => {
      // The browser auto-reconnects EventSource on its own, and that's
      // the right behavior for a transient blip. But if the session cookie
      // has actually expired, /api/notifications/stream will keep 401'ing
      // forever and the browser will retry forever with no way for us to
      // read the status code off the error event. After a few misses in a
      // row, check whether the session is still valid and bail out to
      // /login instead of retrying indefinitely against a dead session.
      consecutiveErrors += 1;
      if (consecutiveErrors < 3) return;
      consecutiveErrors = 0;
      const res = await api("/api/auth/me");
      if (cancelled) return;
      if (!res.ok) {
        es.close();
        setAuthenticated(false);
        setProfile(EMPTY_PROFILE);
        router.push("/login");
      }
    };
    return () => {
      cancelled = true;
      es.close();
      eventSourceRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authenticated]);

  const refreshProfile = useCallback(async () => {
    const res = await api("/api/auth/me");
    if (res.ok) {
      const u = (res.data as any).user;
      applyProfile(u);
      setLeaveBalances(u.leaveBalance || { annual: 0, casual: 0, medical: 0 });
    }
  }, []);

  const applyForLeave = useCallback(
    async (req: ApplyLeaveInput) => {
      const res = await api("/api/leave", { method: "POST", body: JSON.stringify(req) });
      if (!res.ok) return { ok: false, error: (res.data as any).error || "Could not submit request" };
      setLeaveRequests((prev) => [mapLeave((res.data as any).request), ...prev]);
      await refreshProfile();
      return { ok: true };
    },
    [refreshProfile]
  );

  const cancelLeaveRequest = useCallback(
    async (id: string) => {
      const res = await api(`/api/leave/${id}`, { method: "DELETE" });
      if (res.ok) {
        setLeaveRequests((prev) => prev.filter((r) => r.id !== id));
        await refreshProfile();
        return { ok: true as const };
      }
      return { ok: false as const, error: (res.data as any)?.error || "Could not cancel request" };
    },
    [refreshProfile]
  );

  const actionLeaveRequest = useCallback(
    async (id: string, action: "confirm" | "approve" | "reject", note?: string) => {
      const res = await api(`/api/leave/${id}`, { method: "PATCH", body: JSON.stringify({ action, reviewNote: note }) });
      if (res.ok) {
        setLeaveRequests((prev) => prev.map((r) => (r.id === id ? mapLeave((res.data as any).request) : r)));
        await refreshProfile();
        return { ok: true as const };
      }
      return { ok: false as const, error: (res.data as any)?.error || "Could not update this request" };
    },
    [refreshProfile]
  );

  const markNotificationRead = useCallback(async (id: string) => {
    setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, read: true } : n)));
    await api(`/api/notifications/${id}`, { method: "PATCH" });
  }, []);

  const markAllNotificationsRead = useCallback(async () => {
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
    await api("/api/notifications", { method: "PATCH" });
  }, []);

  const updateProfile = useCallback(async (partial: Partial<Pick<Profile, "name" | "phone" | "passportNumber" | "nicNumber" | "department" | "title" | "dateOfBirth" | "baseSalary">>) => {
    const res = await api("/api/profile", { method: "PATCH", body: JSON.stringify(partial) });
    if (res.ok) setProfile((p) => ({ ...p, ...partial }));
  }, []);

  const updatePreferences = useCallback(async (partial: Partial<Profile["preferences"]>) => {
    setProfile((p) => ({ ...p, preferences: { ...p.preferences, ...partial } }));
    await api("/api/profile", { method: "PATCH", body: JSON.stringify({ preferences: partial }) });
  }, []);

  const uploadAvatar = useCallback(async (file: File) => {
    const form = new FormData();
    form.append("file", file);
    const res = await api("/api/upload/avatar", { method: "POST", body: form });
    if (!res.ok) return { ok: false, error: (res.data as any).error || "Could not upload photo" };
    setProfile((p) => ({ ...p, avatarUrl: (res.data as any).avatarUrl }));
    return { ok: true };
  }, []);

  const toggleGoal = useCallback(
    async (id: string) => {
      const current = goals.find((g) => g.id === id);
      if (!current) return;
      const done = !current.done;
      setGoals((prev) => prev.map((g) => (g.id === id ? { ...g, done, progress: done ? 100 : g.progress } : g)));
      await api(`/api/goals/${id}`, { method: "PATCH", body: JSON.stringify({ done }) });
    },
    [goals]
  );

  const addGoal = useCallback(async (title: string) => {
    const res = await api("/api/goals", { method: "POST", body: JSON.stringify({ title }) });
    if (res.ok) setGoals((prev) => [{ id: (res.data as any).goal.id, title, progress: 0, done: false }, ...prev]);
  }, []);

  const refreshAttendance = useCallback(async (range: "today" | "date" | "week" | "month" | "year" | "all" = "month", date?: string) => {
    const url = date ? `/api/attendance?date=${encodeURIComponent(date)}` : `/api/attendance?range=${range}`;
    const res = await api(url);
    if (res.ok) setAttendance((res.data as any).records.map(mapAttendanceRecord));
  }, []);

  const checkIn = useCallback(
    async (customTime?: string) => {
      let geo: { lat?: number; lng?: number } = {};
      try {
        const loc = await acquireDeviceLocation();
        if (loc.lat && loc.lng) {
          geo = { lat: loc.lat, lng: loc.lng };
        }
      } catch (err) {
        console.warn("Location error during check-in:", err);
      }
      const now = new Date();
      const localTime = customTime || `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
      const res = await api("/api/attendance/checkin", { method: "POST", body: JSON.stringify({ ...geo, customTime: localTime }) });
      if (res.ok) await refreshAttendance("month");
      return res.ok
        ? { ok: true, geofenceAlert: (res.data as any)?.geofenceAlert }
        : { ok: false, error: (res.data as any).error };
    },
    [refreshAttendance]
  );

  const checkOut = useCallback(
    async (customTime?: string) => {
      const now = new Date();
      const localTime = customTime || `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
      const res = await api("/api/attendance/checkout", { method: "POST", body: JSON.stringify({ customTime: localTime }) });
      if (res.ok) await refreshAttendance("month");
      return res.ok ? { ok: true } : { ok: false, error: (res.data as any).error };
    },
    [refreshAttendance]
  );

  const logout = useCallback(async () => {
    try {
      await api("/api/auth/logout", { method: "POST" });
    } finally {
      setAuthenticated(false);
      setProfile(EMPTY_PROFILE);
      window.location.href = "/login";
    }
  }, []);

  const unreadCount = notifications.filter((n) => !n.read).length;
  const leaveBalance = leaveBalances.annual + leaveBalances.casual + leaveBalances.medical;

  return (
    <StoreContext.Provider
      value={{
        authLoading,
        authenticated,
        profile,
        leaveBalances,
        leaveBalance,
        leaveRequests,
        notifications,
        payslips,
        goals,
        attendance,
        applyForLeave,
        cancelLeaveRequest,
        actionLeaveRequest,
        markNotificationRead,
        markAllNotificationsRead,
        updateProfile,
        updatePreferences,
        uploadAvatar,
        toggleGoal,
        addGoal,
        checkIn,
        checkOut,
        refreshAttendance,
        refreshProfile,
        logout,
        unreadCount,
        latestBiometricPunch,
        clearBiometricPunch,
        latestEnrollScan,
        clearEnrollScan,
      }}
    >
      {children}
    </StoreContext.Provider>
  );
}
