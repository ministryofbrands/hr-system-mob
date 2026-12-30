"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  Settings as SettingsIcon,
  ShieldCheck,
  Loader2,
  KeyRound,
  ChevronDown,
  Copy,
  Check,
  Lock,
  Unlock,
  Mail,
  Bell,
  Sliders,
  Globe,
  Download,
  RotateCcw,
  User,
  Building2,
} from "lucide-react";
import AppShell from "@/components/AppShell";
import { useStore, type Profile } from "@/lib/store";
import { csrfHeaders } from "@/lib/csrf-client";
import clsx from "clsx";

function Switch({ on, onToggle }: { on: boolean; onToggle: () => void }) {
  return (
    <button
      type="button"
      onClick={onToggle}
      role="switch"
      aria-checked={on}
      className={clsx(
        "w-11 h-6 rounded-full transition-colors duration-200 relative shrink-0 p-0.5 cursor-pointer border",
        on ? "bg-emerald-600 border-emerald-600" : "bg-slate-200 border-slate-300"
      )}
    >
      <span
        className={clsx(
          "block w-4.5 h-4.5 rounded-full bg-white shadow-xs transition-transform duration-200",
          on ? "translate-x-5" : "translate-x-0"
        )}
      />
    </button>
  );
}

type PrefKey = keyof Profile["preferences"];

const ROWS: { key: PrefKey; label: string; desc: string }[] = [
  { key: "emailNotifications", label: "Email notifications", desc: "Receive updates via email in addition to in-app alerts." },
  { key: "leaveApprovalAlerts", label: "Leave approval alerts", desc: "Get notified the moment a leave request is approved or rejected." },
  { key: "payrollAlerts", label: "Payroll alerts", desc: "Notify me when a new payslip is processed." },
  { key: "weeklyDigest", label: "Weekly digest", desc: "A Monday morning summary of attendance and pending tasks." },
];

type LocalSettings = {
  timeFormat: "12h" | "24h";
  dateFormat: "YYYY-MM-DD" | "DD/MM/YYYY" | "MMM D, YYYY";
  sessionTimeout: "15m" | "30m" | "1h" | "never";
  defaultLanding: "/" | "/attendance" | "/employees" | "/payroll";
  compactTables: boolean;
  desktopAlerts: boolean;
};

const DEFAULT_LOCAL_SETTINGS: LocalSettings = {
  timeFormat: "12h",
  dateFormat: "YYYY-MM-DD",
  sessionTimeout: "30m",
  defaultLanding: "/",
  compactTables: false,
  desktopAlerts: true,
};

function TwoFactorCard() {
  const { profile, refreshProfile } = useStore();
  const [qrCode, setQrCode] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [recoveryCodes, setRecoveryCodes] = useState<string[] | null>(null);
  const [copied, setCopied] = useState(false);

  async function startSetup() {
    setError("");
    setBusy(true);
    const res = await fetch("/api/auth/mfa/setup", { method: "POST", credentials: "include", headers: csrfHeaders() });
    const data = await res.json();
    setBusy(false);
    if (res.ok) setQrCode(data.qrCode);
  }

  async function confirmEnable(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setBusy(true);
    const res = await fetch("/api/auth/mfa/enable", {
      method: "POST",
      credentials: "include",
      headers: csrfHeaders(),
      body: JSON.stringify({ code }),
    });
    const data = await res.json();
    setBusy(false);
    if (!res.ok) {
      setError(data.error || "Invalid code");
      return;
    }
    setQrCode(null);
    setCode("");
    if (data.recoveryCodes) setRecoveryCodes(data.recoveryCodes);
    await refreshProfile();
  }

  async function regenerateRecoveryCodes() {
    setBusy(true);
    const res = await fetch("/api/auth/mfa/enable", {
      method: "POST",
      credentials: "include",
      headers: csrfHeaders(),
      body: JSON.stringify({ regenerateRecoveryCodes: true }),
    });
    const data = await res.json();
    setBusy(false);
    if (res.ok && data.recoveryCodes) setRecoveryCodes(data.recoveryCodes);
  }

  async function disable() {
    setBusy(true);
    await fetch("/api/auth/mfa/enable", {
      method: "POST",
      credentials: "include",
      headers: csrfHeaders(),
      body: JSON.stringify({ disable: true }),
    });
    setBusy(false);
    setRecoveryCodes(null);
    await refreshProfile();
  }

  return (
    <div className="bg-white rounded-xl p-5 shadow-xs border border-slate-200">
      <div className="flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-lg bg-emerald-50 border border-emerald-200 flex items-center justify-center shrink-0">
            <ShieldCheck className="w-4 h-4 text-emerald-600" />
          </div>
          <div>
            <p className="text-sm font-semibold text-slate-900">Two-Factor Authentication</p>
            <p className="text-xs text-slate-500 mt-0.5">
              {profile.mfaEnabled
                ? "Enabled — an authenticator code is required at login."
                : "Add an authenticator app verification code to your login."}
            </p>
          </div>
        </div>
        {profile.mfaEnabled ? (
          <div className="flex items-center gap-3 shrink-0">
            <button
              onClick={regenerateRecoveryCodes}
              disabled={busy}
              className="text-xs font-medium text-blue-600 hover:text-blue-700 disabled:opacity-50 cursor-pointer"
            >
              Backup codes
            </button>
            <button
              onClick={disable}
              disabled={busy}
              className="text-xs font-medium text-rose-600 hover:text-rose-700 disabled:opacity-50 cursor-pointer"
            >
              Disable
            </button>
          </div>
        ) : !qrCode ? (
          <button
            onClick={startSetup}
            disabled={busy}
            className="text-xs font-semibold px-3 py-1.5 rounded-lg bg-[#1e3a5f] hover:bg-[#274c77] text-white disabled:opacity-50 shrink-0 cursor-pointer transition-colors"
          >
            {busy && <Loader2 className="w-3 h-3 animate-spin inline mr-1" />}
            Enable 2FA
          </button>
        ) : null}
      </div>

      {qrCode && !profile.mfaEnabled && (
        <form onSubmit={confirmEnable} className="mt-4 pt-4 border-t border-slate-100">
          <p className="text-xs text-slate-500 mb-3">
            Scan this QR code with Google Authenticator, Authy, or 1Password, then enter the 6-digit code below.
          </p>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={qrCode} alt="2FA enrollment QR code" className="w-36 h-36 mx-auto mb-3 rounded-lg border border-slate-200" />
          <input
            type="text"
            inputMode="numeric"
            maxLength={6}
            required
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
            placeholder="123456"
            className="w-full text-center tracking-[0.4em] text-sm font-semibold border border-slate-200 rounded-lg px-3 py-2 outline-none focus:border-blue-500"
          />
          {error && <p className="text-xs text-rose-600 mt-2">{error}</p>}
          <button
            type="submit"
            disabled={busy || code.length !== 6}
            className="w-full mt-3 flex items-center justify-center gap-2 bg-[#1e3a5f] text-white text-xs font-semibold py-2.5 rounded-lg hover:bg-[#274c77] disabled:opacity-60 cursor-pointer"
          >
            {busy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            Confirm and Enable
          </button>
        </form>
      )}

      {recoveryCodes && (
        <div className="mt-4 pt-4 border-t border-slate-100">
          <div className="flex items-center gap-2 mb-1.5">
            <KeyRound className="w-3.5 h-3.5 text-amber-600" />
            <p className="text-xs font-semibold text-slate-800">Recovery Codes</p>
          </div>
          <p className="text-xs text-slate-500 mb-2.5">
            Each code works once if you lose access to your authenticator app. Store them safely.
          </p>
          <div className="grid grid-cols-2 gap-2 bg-slate-50 border border-slate-200 rounded-lg p-3 font-mono text-xs text-slate-700">
            {recoveryCodes.map((c) => (
              <span key={c}>{c}</span>
            ))}
          </div>
          <div className="flex items-center gap-3 mt-3">
            <button
              onClick={() => {
                navigator.clipboard.writeText(recoveryCodes.join("\n"));
                setCopied(true);
                setTimeout(() => setCopied(false), 2000);
              }}
              className="text-xs font-medium text-blue-600 hover:underline flex items-center gap-1 cursor-pointer"
            >
              {copied ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
              {copied ? "Copied" : "Copy all"}
            </button>
            <button onClick={() => setRecoveryCodes(null)} className="text-xs text-slate-500 hover:text-slate-700 cursor-pointer">
              Dismiss
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

const PERMISSION_LABEL: Record<string, string> = {
  "employees.view": "View employees",
  "employees.edit": "Edit employees",
  "employees.import": "Import employees (CSV)",
  "employees.archive": "Archive / restore employees",
  "leave.review": "Review leave requests",
  "offboarding.manage": "Manage offboarding",
  "analytics.view": "View analytics",
  "payroll.manage": "Manage payroll sync",
  "audit.view": "View audit log",
  "permissions.manage": "Manage roles & permissions",
  "profile.edit": "Edit own profile",
};

type PermUser = {
  id: string;
  name: string;
  email: string;
  role: string;
  overrides: { add?: string[]; remove?: string[] };
  effective: string[];
  locked: boolean;
  accountStatus: string;
};

function PermissionsPanel() {
  const [permissions, setPermissions] = useState<string[]>([]);
  const [roleDefaults, setRoleDefaults] = useState<Record<string, string[]>>({ super_admin: [], hr_director: [], hr_admin: [], employee: [] });
  const [users, setUsers] = useState<PermUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [expandedUser, setExpandedUser] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [actionMsg, setActionMsg] = useState<Record<string, string>>({});

  async function runAccountAction(user: PermUser, action: "lock" | "unlock" | "reset_password") {
    setBusy(user.id);
    setActionMsg((m) => ({ ...m, [user.id]: "" }));
    try {
      const res = await fetch(`/api/employees/${user.id}`, {
        method: "PATCH",
        credentials: "include",
        headers: csrfHeaders(),
        body: JSON.stringify({ action }),
      });
      const data = await res.json();
      if (!res.ok) {
        setActionMsg((m) => ({ ...m, [user.id]: data.error || "Something went wrong." }));
      } else if (action === "reset_password") {
        setActionMsg((m) => ({
          ...m,
          [user.id]: data.emailed
            ? `Reset link emailed to ${user.email}.`
            : `Email isn't configured — share this link manually: ${data.resetUrl}`,
        }));
      } else {
        setActionMsg((m) => ({ ...m, [user.id]: action === "lock" ? "Account locked." : "Account unlocked." }));
      }
    } catch {
      setActionMsg((m) => ({ ...m, [user.id]: "Network error — please try again." }));
    }
    setBusy(null);
    load();
  }

  async function load() {
    setLoading(true);
    const res = await fetch("/api/permissions", { credentials: "include" });
    if (res.ok) {
      const data = await res.json();
      setPermissions(data.permissions);
      setRoleDefaults(data.roleDefaults);
      setUsers(data.users);
    }
    setLoading(false);
  }

  useEffect(() => {
    load();
  }, []);

  async function toggleRolePermission(role: "hr_director" | "hr_admin" | "employee", permission: string, enabled: boolean) {
    setBusy(`${role}:${permission}`);
    await fetch("/api/permissions", {
      method: "PUT",
      credentials: "include",
      headers: csrfHeaders(),
      body: JSON.stringify({ role, permission, enabled }),
    });
    setBusy(null);
    load();
  }

  async function toggleUserOverride(user: PermUser, permission: string) {
    const isGranted = user.effective.includes(permission);
    const isRoleDefault = roleDefaults[user.role]?.includes(permission);
    const add = new Set(user.overrides.add || []);
    const remove = new Set(user.overrides.remove || []);
    if (isGranted) {
      if (isRoleDefault) remove.add(permission);
      else add.delete(permission);
    } else {
      if (isRoleDefault) remove.delete(permission);
      else add.add(permission);
    }
    setBusy(user.id);
    await fetch("/api/permissions", {
      method: "PUT",
      credentials: "include",
      headers: csrfHeaders(),
      body: JSON.stringify({ userId: user.id, add: Array.from(add), remove: Array.from(remove) }),
    });
    setBusy(null);
    load();
  }

  if (loading) {
    return (
      <div className="bg-white rounded-xl p-6 shadow-xs border border-slate-200 flex justify-center py-10">
        <Loader2 className="w-5 h-5 animate-spin text-slate-500" />
      </div>
    );
  }

  return (
    <div className="bg-white rounded-xl p-5 shadow-xs border border-slate-200 w-full">
      <div className="flex items-center gap-3 mb-1">
        <div className="w-9 h-9 rounded-lg bg-slate-100 border border-slate-200 flex items-center justify-center shrink-0">
          <KeyRound className="w-4 h-4 text-slate-700" />
        </div>
        <div>
          <p className="text-sm font-semibold text-slate-900">Roles &amp; Permissions</p>
          <p className="text-xs text-slate-500 mt-0.5">
            Super Admin always retains full access. Configure role defaults and per-user overrides below.
          </p>
        </div>
      </div>

      <div className="mt-4 pt-4 border-t border-slate-100">
        <p className="text-xs font-semibold text-slate-600 mb-3">Role Defaults</p>
        <div className="overflow-x-auto border border-slate-200 rounded-lg">
          <table className="w-full text-xs">
            <thead>
              <tr className="text-left text-slate-600 bg-slate-50 border-b border-slate-200">
                <th className="py-2.5 px-3 font-semibold">Permission</th>
                <th className="py-2.5 px-3 font-semibold text-center w-24">HR Director</th>
                <th className="py-2.5 px-3 font-semibold text-center w-24">HR Admin</th>
                <th className="py-2.5 px-3 font-semibold text-center w-24">Employee</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {permissions.map((p) => (
                <tr key={p} className="hover:bg-slate-50/60">
                  <td className="py-2.5 px-3 text-slate-700 font-medium">{PERMISSION_LABEL[p] || p}</td>
                  {(["hr_director", "hr_admin", "employee"] as const).map((role) => (
                    <td key={role} className={clsx("py-2.5 px-3 text-center", busy === `${role}:${p}` && "opacity-40 pointer-events-none")}>
                      <Switch
                        on={!!roleDefaults[role]?.includes(p)}
                        onToggle={() => toggleRolePermission(role, p, !roleDefaults[role]?.includes(p))}
                      />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="mt-5 pt-4 border-t border-slate-100">
        <p className="text-xs font-semibold text-slate-600 mb-3">Per-User Overrides</p>
        <div className="space-y-1.5">
          {users.map((u) => {
            const hasCustom = (u.overrides.add?.length || 0) > 0 || (u.overrides.remove?.length || 0) > 0;
            const open = expandedUser === u.id;
            return (
              <div key={u.id} className="rounded-lg border border-slate-200">
                <button
                  onClick={() => setExpandedUser(open ? null : u.id)}
                  className="w-full flex items-center justify-between gap-3 p-3 text-left cursor-pointer hover:bg-slate-50"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-slate-900 flex items-center gap-2">
                      {u.name}
                      <span className="text-[10px] font-medium px-2 py-0.5 rounded bg-slate-100 text-slate-600 capitalize">{u.role}</span>
                      {hasCustom && <span className="text-[10px] font-medium px-2 py-0.5 rounded bg-blue-50 text-blue-700 border border-blue-200">Custom</span>}
                      {u.locked && (
                        <span className="text-[10px] font-medium px-2 py-0.5 rounded bg-rose-50 text-rose-700 border border-rose-200 flex items-center gap-1">
                          <Lock className="w-2.5 h-2.5" /> Locked
                        </span>
                      )}
                    </p>
                    <p className="text-[11px] text-slate-500">{u.email}</p>
                  </div>
                  <ChevronDown className={clsx("w-3.5 h-3.5 text-slate-500 shrink-0 transition-transform", open && "rotate-180")} />
                </button>
                {open && (
                  <div className={clsx("px-3 pb-3 flex flex-wrap items-center gap-2", busy === u.id && "opacity-40 pointer-events-none")}>
                    <button
                      type="button"
                      onClick={() => runAccountAction(u, "reset_password")}
                      className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg px-3 py-1.5 cursor-pointer"
                    >
                      <Mail className="w-3 h-3" />
                      Reset password
                    </button>
                    {u.locked ? (
                      <button
                        type="button"
                        onClick={() => runAccountAction(u, "unlock")}
                        className="inline-flex items-center gap-1.5 text-[11px] font-medium text-emerald-700 bg-emerald-50 hover:bg-emerald-100 rounded-lg px-3 py-1.5 cursor-pointer"
                      >
                        <Unlock className="w-3 h-3" />
                        Unlock account
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => runAccountAction(u, "lock")}
                        className="inline-flex items-center gap-1.5 text-[11px] font-medium text-rose-700 bg-rose-50 hover:bg-rose-100 rounded-lg px-3 py-1.5 cursor-pointer"
                      >
                        <Lock className="w-3 h-3" />
                        Lock account
                      </button>
                    )}
                  </div>
                )}
                {open && actionMsg[u.id] && <p className="px-3 pb-3 text-[11px] text-slate-500 break-all">{actionMsg[u.id]}</p>}
                {open && u.role !== "super_admin" && (
                  <div className="px-3 pb-3 space-y-1.5">
                    {permissions.map((p) => (
                      <div key={p} className={clsx("flex items-center justify-between gap-3 py-1", busy === u.id && "opacity-40 pointer-events-none")}>
                        <span className="text-xs text-slate-600">{PERMISSION_LABEL[p] || p}</span>
                        <Switch on={u.effective.includes(p)} onToggle={() => toggleUserOverride(u, p)} />
                      </div>
                    ))}
                  </div>
                )}
                {open && u.role === "super_admin" && (
                  <div className="px-3 pb-3">
                    <p className="text-xs text-slate-500">Super Admins have every permission by default.</p>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export default function SettingsPage() {
  const { profile, updatePreferences } = useStore();
  const [localSettings, setLocalSettings] = useState<LocalSettings>(DEFAULT_LOCAL_SETTINGS);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  useEffect(() => {
    try {
      const raw = localStorage.getItem("mobhr_user_settings");
      if (raw) {
        setLocalSettings({ ...DEFAULT_LOCAL_SETTINGS, ...JSON.parse(raw) });
      }
    } catch {}
  }, []);

  function updateLocal<K extends keyof LocalSettings>(key: K, value: LocalSettings[K]) {
    const next = { ...localSettings, [key]: value };
    setLocalSettings(next);
    try {
      localStorage.setItem("mobhr_user_settings", JSON.stringify(next));
    } catch {}
    setSavedNotice("Preferences saved");
    setTimeout(() => setSavedNotice(null), 2000);
  }

  function exportSettingsJson() {
    const payload = {
      exportedAt: new Date().toISOString(),
      account: {
        name: profile.name,
        email: profile.email,
        role: profile.role,
        department: profile.department,
        mfaEnabled: profile.mfaEnabled,
      },
      notifications: profile.preferences,
      workspacePreferences: localSettings,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `mobhr-settings-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  function resetLocalSettings() {
    setLocalSettings(DEFAULT_LOCAL_SETTINGS);
    try {
      localStorage.removeItem("mobhr_user_settings");
    } catch {}
    setSavedNotice("Local preferences reset to defaults");
    setTimeout(() => setSavedNotice(null), 2500);
  }

  const canManageCompany = ["hr_director", "super_admin", "system_admin"].includes(profile.role);

  return (
    <AppShell>
      <div className="space-y-5 w-full pb-8">
        {/* Clean Executive Header */}
        <div className="bg-gradient-to-r from-[#1e3a5f] to-[#274c77] text-white rounded-xl p-5 shadow-xs flex items-center justify-between flex-wrap gap-4">
          <div className="flex items-center gap-3.5">
            <div className="w-10 h-10 rounded-lg bg-white/10 border border-white/15 flex items-center justify-center shrink-0 text-blue-100">
              <SettingsIcon className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-lg font-bold text-white">System &amp; Account Settings</h1>
              <p className="text-xs text-blue-100/80">Manage security, notifications, display preferences, and session controls</p>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {savedNotice && (
              <span className="inline-flex items-center gap-1.5 text-xs font-medium bg-emerald-500/20 text-emerald-100 border border-emerald-400/30 px-3 py-1.5 rounded-lg">
                <Check className="w-3.5 h-3.5" /> {savedNotice}
              </span>
            )}
            <Link
              href="/profile"
              className="inline-flex items-center gap-1.5 bg-white/15 hover:bg-white/25 border border-white/20 text-white text-xs font-semibold px-3.5 py-2 rounded-lg transition-colors"
            >
              <User className="w-3.5 h-3.5" /> My Profile
            </Link>
            {canManageCompany && (
              <Link
                href="/company-settings"
                className="inline-flex items-center gap-1.5 bg-white hover:bg-blue-50 text-[#1e3a5f] text-xs font-semibold px-3.5 py-2 rounded-lg transition-colors"
              >
                <Building2 className="w-3.5 h-3.5" /> Company Settings
              </Link>
            )}
          </div>
        </div>

        {/* Main 2-Column Settings Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-start">
          {/* Left Column */}
          <div className="space-y-5">
            <TwoFactorCard />

            {/* Regional & Display Preferences */}
            <div className="bg-white rounded-xl p-5 shadow-xs border border-slate-200 space-y-4">
              <div className="flex items-center gap-2.5 pb-3 border-b border-slate-100">
                <div className="w-8 h-8 rounded-lg bg-slate-100 border border-slate-200 flex items-center justify-center text-slate-600">
                  <Globe className="w-4 h-4" />
                </div>
                <div>
                  <h2 className="text-sm font-semibold text-slate-900">Display &amp; Regional Preferences</h2>
                  <p className="text-xs text-slate-500">Customize date, time, and default workspace behavior</p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="text-xs font-medium text-slate-600 block mb-1">Time Format</label>
                  <select
                    value={localSettings.timeFormat}
                    onChange={(e) => updateLocal("timeFormat", e.target.value as LocalSettings["timeFormat"])}
                    className="w-full text-xs font-medium border border-slate-200 rounded-lg px-3 py-2 bg-slate-50 text-slate-800 outline-none focus:border-blue-500"
                  >
                    <option value="12h">12-hour (04:30 PM)</option>
                    <option value="24h">24-hour (16:30)</option>
                  </select>
                </div>
                <div>
                  <label className="text-xs font-medium text-slate-600 block mb-1">Date Format</label>
                  <select
                    value={localSettings.dateFormat}
                    onChange={(e) => updateLocal("dateFormat", e.target.value as LocalSettings["dateFormat"])}
                    className="w-full text-xs font-medium border border-slate-200 rounded-lg px-3 py-2 bg-slate-50 text-slate-800 outline-none focus:border-blue-500"
                  >
                    <option value="YYYY-MM-DD">YYYY-MM-DD (2026-12-29)</option>
                    <option value="DD/MM/YYYY">DD/MM/YYYY (29/12/2026)</option>
                    <option value="MMM D, YYYY">MMM D, YYYY (Dec 29, 2026)</option>
                  </select>
                </div>
                <div>
                  <label className="text-xs font-medium text-slate-600 block mb-1">Default Landing Page</label>
                  <select
                    value={localSettings.defaultLanding}
                    onChange={(e) => updateLocal("defaultLanding", e.target.value as LocalSettings["defaultLanding"])}
                    className="w-full text-xs font-medium border border-slate-200 rounded-lg px-3 py-2 bg-slate-50 text-slate-800 outline-none focus:border-blue-500"
                  >
                    <option value="/">Dashboard</option>
                    <option value="/attendance">Attendance</option>
                    <option value="/employees">Employees</option>
                    <option value="/payroll">Payroll</option>
                  </select>
                </div>
                <div>
                  <label className="text-xs font-medium text-slate-600 block mb-1">Timezone</label>
                  <input
                    type="text"
                    value="Asia/Colombo (SLST, UTC+5:30)"
                    disabled
                    className="w-full text-xs border border-slate-200 rounded-lg px-3 py-2 bg-slate-100 text-slate-500 cursor-not-allowed"
                  />
                </div>
              </div>

              <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-4">
                <div>
                  <p className="text-xs font-medium text-slate-900">Compact Data Tables</p>
                  <p className="text-[11px] text-slate-500">Reduce row padding in attendance and payroll tables.</p>
                </div>
                <Switch
                  on={localSettings.compactTables}
                  onToggle={() => updateLocal("compactTables", !localSettings.compactTables)}
                />
              </div>
            </div>

            {/* Session & Access Summary */}
            <div className="bg-white rounded-xl p-5 shadow-xs border border-slate-200 space-y-4">
              <div className="flex items-center gap-2.5 pb-3 border-b border-slate-100">
                <div className="w-8 h-8 rounded-lg bg-slate-100 border border-slate-200 flex items-center justify-center text-slate-600">
                  <Lock className="w-4 h-4" />
                </div>
                <div>
                  <h2 className="text-sm font-semibold text-slate-900">Session &amp; Security Controls</h2>
                  <p className="text-xs text-slate-500">Active session details and idle timeout behavior</p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
                  <p className="text-[11px] text-slate-500">Signed-in Account</p>
                  <p className="font-semibold text-slate-900 mt-0.5 truncate">{profile.email || "—"}</p>
                </div>
                <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
                  <p className="text-[11px] text-slate-500">Access Role</p>
                  <p className="font-semibold text-slate-900 mt-0.5 capitalize">{profile.role?.replace("_", " ")}</p>
                </div>
              </div>

              <div>
                <label className="text-xs font-medium text-slate-600 block mb-1">Idle Session Lock Timeout</label>
                <select
                  value={localSettings.sessionTimeout}
                  onChange={(e) => updateLocal("sessionTimeout", e.target.value as LocalSettings["sessionTimeout"])}
                  className="w-full text-xs font-medium border border-slate-200 rounded-lg px-3 py-2 bg-slate-50 text-slate-800 outline-none focus:border-blue-500"
                >
                  <option value="15m">Lock after 15 minutes of inactivity</option>
                  <option value="30m">Lock after 30 minutes of inactivity</option>
                  <option value="1h">Lock after 1 hour of inactivity</option>
                  <option value="never">Keep session active</option>
                </select>
              </div>
            </div>
          </div>

          {/* Right Column */}
          <div className="space-y-5">
            {/* Notification Preferences */}
            <div className="bg-white rounded-xl p-5 shadow-xs border border-slate-200">
              <div className="flex items-center gap-2.5 pb-3 mb-1 border-b border-slate-100">
                <div className="w-8 h-8 rounded-lg bg-blue-50 border border-blue-200 flex items-center justify-center text-blue-600">
                  <Bell className="w-4 h-4" />
                </div>
                <div>
                  <h2 className="text-sm font-semibold text-slate-900">Notification Preferences</h2>
                  <p className="text-xs text-slate-500">Control how and when you receive system alerts</p>
                </div>
              </div>

              <div className="divide-y divide-slate-100">
                {ROWS.map((row) => (
                  <div key={row.key} className="flex items-center justify-between gap-4 py-3.5">
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-slate-900">{row.label}</p>
                      <p className="text-[11px] text-slate-500 mt-0.5">{row.desc}</p>
                    </div>
                    <Switch
                      on={profile.preferences[row.key]}
                      onToggle={() => updatePreferences({ [row.key]: !profile.preferences[row.key] })}
                    />
                  </div>
                ))}
                <div className="flex items-center justify-between gap-4 py-3.5">
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-slate-900">Desktop Browser Alerts</p>
                    <p className="text-[11px] text-slate-500 mt-0.5">Show instant badge updates while the portal is open.</p>
                  </div>
                  <Switch
                    on={localSettings.desktopAlerts}
                    onToggle={() => updateLocal("desktopAlerts", !localSettings.desktopAlerts)}
                  />
                </div>
              </div>
            </div>

            {/* Data & Workspace Tools */}
            <div className="bg-white rounded-xl p-5 shadow-xs border border-slate-200 space-y-4">
              <div className="flex items-center gap-2.5 pb-3 border-b border-slate-100">
                <div className="w-8 h-8 rounded-lg bg-slate-100 border border-slate-200 flex items-center justify-center text-slate-600">
                  <Sliders className="w-4 h-4" />
                </div>
                <div>
                  <h2 className="text-sm font-semibold text-slate-900">Account Data &amp; Maintenance</h2>
                  <p className="text-xs text-slate-500">Export your preferences or restore browser defaults</p>
                </div>
              </div>

              <div className="flex items-center gap-2.5 flex-wrap">
                <button
                  type="button"
                  onClick={exportSettingsJson}
                  className="inline-flex items-center gap-1.5 text-xs font-medium px-3.5 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-white transition-colors cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" /> Export Settings (JSON)
                </button>
                <button
                  type="button"
                  onClick={resetLocalSettings}
                  className="inline-flex items-center gap-1.5 text-xs font-medium px-3.5 py-2 rounded-lg bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 transition-colors cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5 text-slate-500" /> Reset Local Preferences
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Full-Width Roles & Permissions (Super Admin only) */}
        {profile.role === "super_admin" && <PermissionsPanel />}
      </div>
    </AppShell>
  );
}
