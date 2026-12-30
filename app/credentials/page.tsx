"use client";

import { useEffect, useState, useMemo } from "react";
import {
  Key, Users, ShieldCheck, Search, Copy, Check, Eye, EyeOff,
  RefreshCw, Lock, Sparkles, UserCheck, AlertTriangle, Printer,
  Building2, X, Loader2, ArrowUpDown, ChevronLeft, ChevronRight,
  Send, ExternalLink, SlidersHorizontal, CheckCircle2,
} from "lucide-react";
import AppShell from "@/components/AppShell";
import MetricCard from "@/components/MetricCard";
import EmptyState from "@/components/ui/EmptyState";
import { SkeletonTable } from "@/components/ui/Skeleton";
import { useToast } from "@/components/ui/Toast";
import { useStore } from "@/lib/store";
import { csrfHeaders } from "@/lib/csrf-client";
import { checkPasswordStrength, generateStrongPassword } from "@/lib/password-policy";
import clsx from "clsx";

type EmployeeCredential = {
  id: string;
  name: string;
  email: string;
  role: "super_admin" | "hr_director" | "hr_admin" | "employee";
  department: string;
  title: string;
  account_status: "pending" | "active" | "rejected" | "offboarding" | "offboarded";
  failed_login_attempts?: number;
  locked_until?: string | null;
  created_at?: string;
};

const ROLE_BADGES: Record<string, { label: string; style: string }> = {
  super_admin: { label: "Super Admin", style: "bg-purple-50 text-purple-700 border-purple-200" },
  hr_director: { label: "HR Director", style: "bg-indigo-50 text-indigo-700 border-indigo-200" },
  hr_admin: { label: "HR Admin", style: "bg-blue-50 text-blue-700 border-blue-200" },
  employee: { label: "Employee", style: "bg-slate-100 text-slate-700 border-slate-200" },
};

const STATUS_BADGES: Record<string, { label: string; dot: string; style: string }> = {
  active: { label: "Active Access", dot: "bg-emerald-500", style: "bg-emerald-50 text-emerald-700 border-emerald-200" },
  pending: { label: "Pending Approval", dot: "bg-amber-500", style: "bg-amber-50 text-amber-700 border-amber-200" },
  offboarding: { label: "Offboarding", dot: "bg-orange-500", style: "bg-orange-50 text-orange-700 border-orange-200" },
  offboarded: { label: "Deactivated", dot: "bg-slate-400", style: "bg-slate-100 text-slate-500 border-slate-200" },
  rejected: { label: "Rejected", dot: "bg-red-500", style: "bg-red-50 text-red-700 border-red-200" },
};

const PAGE_SIZE = 10;

export default function EmployeeCredentialsPage() {
  const { profile } = useStore();
  const { toast } = useToast();

  const [employees, setEmployees] = useState<EmployeeCredential[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState("");
  const [departmentFilter, setDepartmentFilter] = useState("");
  const [roleFilter, setRoleFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [page, setPage] = useState(1);

  // Password reset modal state
  const [resetTarget, setResetTarget] = useState<EmployeeCredential | null>(null);
  const [newPassword, setNewPassword] = useState("");
  const [showPassword, setShowPassword] = useState(true);
  const [resetLoading, setResetLoading] = useState(false);
  const [resetSuccessData, setResetSuccessData] = useState<{
    employee: EmployeeCredential;
    password: string;
  } | null>(null);

  // Persistent real password registry
  const [tempPasswords, setTempPasswords] = useState<Record<string, string>>({});

  // Handover card modal state
  const [handoverTarget, setHandoverTarget] = useState<EmployeeCredential | null>(null);
  const [handoverPassword, setHandoverPassword] = useState("");
  const [showHandoverPassword, setShowHandoverPassword] = useState(true);
  const [handoverUpdating, setHandoverUpdating] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [copiedAll, setCopiedAll] = useState(false);

  const companyName = profile?.company?.name || "Company";

  // Load saved real passwords on mount
  useEffect(() => {
    try {
      const stored = localStorage.getItem("nexahr_employee_passwords");
      if (stored) {
        setTempPasswords(JSON.parse(stored));
      }
    } catch {}
  }, []);

  function saveRealPassword(userId: string, pass: string) {
    setTempPasswords((prev) => {
      const updated = { ...prev, [userId]: pass };
      try {
        localStorage.setItem("nexahr_employee_passwords", JSON.stringify(updated));
      } catch {}
      return updated;
    });
  }

  async function loadEmployees() {
    setLoading(true);
    try {
      const res = await fetch("/api/employees?pageSize=200&sort=name&dir=asc", { credentials: "include" });
      if (res.ok) {
        const data = await res.json();
        setEmployees(data.employees || []);
      }
    } catch {
      toast({ variant: "error", title: "Could not load employee accounts" });
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadEmployees();
  }, []);

  function openHandoverSlip(emp: EmployeeCredential) {
    setHandoverTarget(emp);
    const existingPass = tempPasswords[emp.id] || "";
    setHandoverPassword(existingPass);
    setShowHandoverPassword(true);
  }

  async function generateAndApplyHandoverPassword(emp: EmployeeCredential) {
    const generated = generateStrongPassword();
    setHandoverUpdating(true);
    try {
      const res = await fetch(`/api/employees/${emp.id}/reset-password`, {
        method: "POST",
        credentials: "include",
        headers: csrfHeaders(),
        body: JSON.stringify({ password: generated }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast({ variant: "error", title: "Could not set new password", description: data.error });
        return;
      }
      setHandoverPassword(generated);
      saveRealPassword(emp.id, generated);
      toast({ variant: "success", title: "New real password saved!", description: `Updated and active for ${emp.name}.` });
    } catch {
      toast({ variant: "error", title: "Network error setting password" });
    } finally {
      setHandoverUpdating(false);
    }
  }

  async function saveCustomHandoverPassword(emp: EmployeeCredential, customPass: string) {
    if (!customPass) return;
    const strength = checkPasswordStrength(customPass);
    if (!strength.ok) {
      toast({ variant: "error", title: "Weak password", description: strength.message });
      return;
    }
    setHandoverUpdating(true);
    try {
      const res = await fetch(`/api/employees/${emp.id}/reset-password`, {
        method: "POST",
        credentials: "include",
        headers: csrfHeaders(),
        body: JSON.stringify({ password: customPass }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast({ variant: "error", title: "Could not save password", description: data.error });
        return;
      }
      setHandoverPassword(customPass);
      saveRealPassword(emp.id, customPass);
      toast({ variant: "success", title: "Real password saved!", description: `Updated and active for ${emp.name}.` });
    } catch {
      toast({ variant: "error", title: "Network error setting password" });
    } finally {
      setHandoverUpdating(false);
    }
  }

  const departments = useMemo(() => {
    return Array.from(new Set(employees.map((e) => e.department).filter(Boolean))).sort();
  }, [employees]);

  const filteredEmployees = useMemo(() => {
    return employees.filter((e) => {
      const matchQuery =
        !query ||
        e.name.toLowerCase().includes(query.toLowerCase()) ||
        e.email.toLowerCase().includes(query.toLowerCase()) ||
        (e.department && e.department.toLowerCase().includes(query.toLowerCase())) ||
        (e.title && e.title.toLowerCase().includes(query.toLowerCase()));
      const matchDept = !departmentFilter || e.department === departmentFilter;
      const matchRole = !roleFilter || e.role === roleFilter;
      const matchStatus = !statusFilter || e.account_status === statusFilter;
      return matchQuery && matchDept && matchRole && matchStatus;
    });
  }, [employees, query, departmentFilter, roleFilter, statusFilter]);

  const totalPages = Math.max(1, Math.ceil(filteredEmployees.length / PAGE_SIZE));
  const paginatedEmployees = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE;
    return filteredEmployees.slice(start, start + PAGE_SIZE);
  }, [filteredEmployees, page]);

  useEffect(() => {
    setPage(1);
  }, [query, departmentFilter, roleFilter, statusFilter]);

  const activeCount = employees.filter((e) => e.account_status === "active").length;
  const pendingCount = employees.filter((e) => e.account_status === "pending").length;

  function handleOpenReset(emp: EmployeeCredential) {
    setResetTarget(emp);
    const suggested = tempPasswords[emp.id] || "";
    setNewPassword(suggested);
    setShowPassword(true);
    setResetSuccessData(null);
  }

  async function handleConfirmReset(e: React.FormEvent) {
    e.preventDefault();
    if (!resetTarget) return;

    const strength = checkPasswordStrength(newPassword);
    if (!strength.ok) {
      toast({ variant: "error", title: "Weak password", description: strength.message });
      return;
    }

    setResetLoading(true);
    try {
      const res = await fetch(`/api/employees/${resetTarget.id}/reset-password`, {
        method: "POST",
        credentials: "include",
        headers: csrfHeaders(),
        body: JSON.stringify({ password: newPassword }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast({ variant: "error", title: "Password update failed", description: data.error || "Please try again." });
        return;
      }

      setResetSuccessData({
        employee: resetTarget,
        password: newPassword,
      });
      saveRealPassword(resetTarget.id, newPassword);
      toast({
        variant: "success",
        title: "Real password set successfully!",
        description: `Active login password saved for ${resetTarget.name}.`,
      });
      loadEmployees();
    } catch {
      toast({ variant: "error", title: "Network error updating password" });
    } finally {
      setResetLoading(false);
    }
  }

  function copyText(text: string, id: string) {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
    toast({ variant: "success", title: "Copied to clipboard!" });
  }

  const loginUrl = typeof window !== "undefined" ? `${window.location.origin}/login` : "/login";

  return (
    <AppShell>
      <div className="space-y-6">
        {/* Calm Solid Header */}
        <div className="bg-slate-800 rounded-xl p-5 text-white border border-slate-700 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="w-10 h-10 rounded-lg bg-slate-700 border border-slate-600 flex items-center justify-center text-slate-200 shrink-0">
              <Key className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-slate-300">
                <span>Access &amp; Security</span>
                <span>·</span>
                <span>{companyName}</span>
              </div>
              <h1 className="text-xl sm:text-2xl font-bold text-white tracking-tight mt-0.5">
                Employee Credentials
              </h1>
              <p className="text-xs text-slate-300 mt-0.5">
                Manage login emails, temporary passwords, and account security
              </p>
            </div>
          </div>
        </div>

        {/* Top KPI Metrics */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <MetricCard
            label="Total Accounts"
            value={String(employees.length)}
            sub="Registered workforce profiles"
            delta="In directory"
            progress={100}
            gradient="bg-gradient-to-br from-indigo-500 to-blue-600"
            icon={Users}
            accent="border-t-indigo-500"
          />
          <MetricCard
            label="Active Login Access"
            value={String(activeCount)}
            sub="Can sign into employee portal"
            delta={`${employees.length ? Math.round((activeCount / employees.length) * 100) : 0}% of roster`}
            progress={employees.length ? (activeCount / employees.length) * 100 : 0}
            gradient="bg-gradient-to-br from-emerald-500 to-teal-600"
            icon={UserCheck}
            accent="border-t-emerald-500"
          />
          <MetricCard
            label="Credential Security"
            value={`${employees.length}`}
            sub="Customizable passwords & 2FA"
            delta="Protected"
            progress={100}
            gradient="bg-gradient-to-br from-indigo-500 to-blue-600"
            icon={Key}
            accent="border-t-indigo-500"
          />
          <MetricCard
            label="Security Standard"
            value="Bcrypt + 2FA"
            sub="Enterprise password hashing"
            delta="Encrypted database"
            progress={100}
            gradient="bg-gradient-to-br from-purple-500 to-pink-600"
            icon={ShieldCheck}
            accent="border-t-purple-500"
          />
        </div>

        {/* Filter and Search Bar */}
        <div className="bg-white rounded-3xl p-5 shadow-premium ring-1 ring-slate-200 space-y-4">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            {/* Search Input */}
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Search employee by name, email, department or title..."
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                className="w-full pl-10 pr-4 py-2.5 text-sm bg-slate-50 border border-slate-200 rounded-2xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all"
              />
              {query && (
                <button
                  onClick={() => setQuery("")}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {/* Filters */}
            <div className="flex items-center gap-2 flex-wrap">
              {/* Department Filter */}
              <select
                value={departmentFilter}
                onChange={(e) => setDepartmentFilter(e.target.value)}
                className="text-xs font-semibold bg-slate-50 border border-slate-200 rounded-2xl px-3 py-2.5 outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
              >
                <option value="">All Departments</option>
                {departments.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>

              {/* Role Filter */}
              <select
                value={roleFilter}
                onChange={(e) => setRoleFilter(e.target.value)}
                className="text-xs font-semibold bg-slate-50 border border-slate-200 rounded-2xl px-3 py-2.5 outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
              >
                <option value="">All Roles</option>
                <option value="employee">Employee</option>
                <option value="hr_admin">HR Admin</option>
                <option value="hr_director">HR Director</option>
                <option value="super_admin">Super Admin</option>
              </select>

              {/* Status Filter */}
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="text-xs font-semibold bg-slate-50 border border-slate-200 rounded-2xl px-3 py-2.5 outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
              >
                <option value="">All Statuses</option>
                <option value="active">Active</option>
                <option value="pending">Pending</option>
                <option value="offboarded">Deactivated</option>
              </select>

              {(query || departmentFilter || roleFilter || statusFilter) && (
                <button
                  onClick={() => {
                    setQuery("");
                    setDepartmentFilter("");
                    setRoleFilter("");
                    setStatusFilter("");
                  }}
                  className="text-xs font-bold text-rose-600 hover:text-rose-700 px-2 py-1"
                >
                  Reset
                </button>
              )}
            </div>
          </div>

          {/* Credentials Roster Table */}
          {loading ? (
            <SkeletonTable rows={6} />
          ) : filteredEmployees.length === 0 ? (
            <EmptyState
              icon={Key}
              title="No employee accounts found"
              description="Try adjusting your search query or role/department filters."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm border-collapse">
                <thead>
                  <tr className="border-b border-slate-100 text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                    <th className="py-3 px-3">Employee &amp; Role</th>
                    <th className="py-3 px-3">Department &amp; Title</th>
                    <th className="py-3 px-3">Work Email (Login ID)</th>
                    <th className="py-3 px-3">Access Status</th>
                    <th className="py-3 px-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {paginatedEmployees.map((emp) => {
                    const role = ROLE_BADGES[emp.role] || { label: emp.role, style: "bg-slate-100 text-slate-700" };
                    const status = STATUS_BADGES[emp.account_status] || {
                      label: emp.account_status,
                      dot: "bg-slate-400",
                      style: "bg-slate-100 text-slate-600",
                    };

                    return (
                      <tr key={emp.id} className="hover:bg-slate-50/80 transition-colors group">
                        {/* Employee Name & Role */}
                        <td className="py-3 px-3">
                          <div className="flex items-center gap-3">
                            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-indigo-500 to-purple-600 flex items-center justify-center font-bold text-white text-xs shadow-xs shrink-0">
                              {emp.name.slice(0, 2).toUpperCase()}
                            </div>
                            <div>
                              <p className="font-extrabold text-slate-900 leading-tight">{emp.name}</p>
                              <span className={`inline-block text-[10px] font-bold px-2 py-0.2 rounded-md border mt-0.5 ${role.style}`}>
                                {role.label}
                              </span>
                            </div>
                          </div>
                        </td>

                        {/* Department & Title */}
                        <td className="py-3 px-3">
                          <p className="font-semibold text-slate-800 text-xs">{emp.department || "General"}</p>
                          <p className="text-[11px] text-slate-500">{emp.title || "Staff Member"}</p>
                        </td>

                        {/* Work Email & Password */}
                        <td className="py-3 px-3">
                          <div className="flex items-center gap-1.5 font-mono text-xs font-semibold text-slate-800">
                            <span>{emp.email}</span>
                            <button
                              onClick={() => copyText(emp.email, `email-${emp.id}`)}
                              className="p-1 text-slate-400 hover:text-slate-700 rounded-md transition-colors"
                              title="Copy email"
                            >
                              {copiedId === `email-${emp.id}` ? (
                                <Check className="w-3.5 h-3.5 text-emerald-600" />
                              ) : (
                                <Copy className="w-3.5 h-3.5" />
                              )}
                            </button>
                          </div>
                          <div className="flex items-center gap-1.5 mt-1 font-mono text-[11px]">
                            <span className="text-slate-400 font-sans text-[10px] font-bold">PASS:</span>
                            {tempPasswords[emp.id] ? (
                              <>
                                <span className="font-bold text-indigo-950 bg-amber-50 px-1.5 py-0.5 rounded border border-amber-200/80 shadow-2xs">
                                  {tempPasswords[emp.id]}
                                </span>
                                <button
                                  onClick={() => copyText(tempPasswords[emp.id], `pass-${emp.id}`)}
                                  className="p-0.5 text-slate-400 hover:text-slate-700 rounded"
                                  title="Copy real password"
                                >
                                  {copiedId === `pass-${emp.id}` ? (
                                    <Check className="w-3 h-3 text-emerald-600" />
                                  ) : (
                                    <Copy className="w-3 h-3" />
                                  )}
                                </button>
                              </>
                            ) : (
                              <button
                                onClick={() => handleOpenReset(emp)}
                                className="text-[10px] font-bold text-indigo-700 hover:text-indigo-900 bg-indigo-50 hover:bg-indigo-100 px-2 py-0.5 rounded border border-indigo-200 transition-colors flex items-center gap-1"
                                title="Click to set the real password for this employee"
                              >
                                <Lock className="w-2.5 h-2.5" /> Set Real Password
                              </button>
                            )}
                          </div>
                        </td>

                        {/* Status */}
                        <td className="py-3 px-3">
                          <span className={`inline-flex items-center gap-1.5 text-[11px] font-bold px-2.5 py-1 rounded-full border ${status.style}`}>
                            <span className={`w-1.5 h-1.5 rounded-full ${status.dot}`} />
                            {status.label}
                          </span>
                        </td>

                        {/* Actions */}
                        <td className="py-3 px-3 text-right">
                          <div className="flex items-center justify-end gap-2">
                            {/* Handover Slip Button */}
                            <button
                              onClick={() => openHandoverSlip(emp)}
                              className="btn-press text-xs font-bold text-slate-700 bg-slate-100 hover:bg-slate-200 px-3 py-1.5 rounded-xl transition-colors flex items-center gap-1.5"
                              title="View and print login credentials slip"
                            >
                              <Key className="w-3.5 h-3.5 text-indigo-600" />
                              <span className="hidden sm:inline">Handover Slip</span>
                            </button>

                            {/* Reset Password Button */}
                            <button
                              onClick={() => handleOpenReset(emp)}
                              className="btn-press text-xs font-bold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 px-3 py-1.5 rounded-xl transition-colors flex items-center gap-1.5"
                              title="Set or generate new password"
                            >
                              <RefreshCw className="w-3.5 h-3.5" />
                              <span>Set Password</span>
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {/* Pagination */}
          {totalPages > 1 && (
            <div className="flex items-center justify-between pt-4 border-t border-slate-100">
              <p className="text-xs text-slate-500">
                Showing {(page - 1) * PAGE_SIZE + 1}–{Math.min(page * PAGE_SIZE, filteredEmployees.length)} of {filteredEmployees.length} accounts
              </p>
              <div className="flex items-center gap-2">
                <button
                  disabled={page <= 1}
                  onClick={() => setPage((p) => p - 1)}
                  className="w-8 h-8 rounded-full border border-slate-200 flex items-center justify-center disabled:opacity-30 hover:bg-slate-50 transition-colors"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <span className="text-xs font-bold text-slate-700">
                  Page {page} of {totalPages}
                </span>
                <button
                  disabled={page >= totalPages}
                  onClick={() => setPage((p) => p + 1)}
                  className="w-8 h-8 rounded-full border border-slate-200 flex items-center justify-center disabled:opacity-30 hover:bg-slate-50 transition-colors"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Modal: Set / Generate Password */}
        {resetTarget && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <div className="absolute inset-0 bg-slate-900/60" onClick={() => setResetTarget(null)} />
            <div className="relative bg-white rounded-3xl p-6 sm:p-7 w-full max-w-md shadow-2xl ring-1 ring-slate-200 overflow-hidden animate-in fade-in zoom-in-95 duration-200">
              <div className="flex items-start justify-between pb-4 border-b border-slate-100">
                <div className="flex items-center gap-3">
                  <div className="w-11 h-11 rounded-2xl bg-indigo-50 flex items-center justify-center text-indigo-600 ring-2 ring-indigo-100 shrink-0">
                    <Key className="w-5 h-5" />
                  </div>
                  <div>
                    <h2 className="text-lg font-extrabold text-slate-900">Set Employee Password</h2>
                    <p className="text-xs text-slate-500">For {resetTarget.name}</p>
                  </div>
                </div>
                <button
                  onClick={() => setResetTarget(null)}
                  className="w-8 h-8 rounded-full hover:bg-slate-100 flex items-center justify-center text-slate-500 transition-colors"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {!resetSuccessData ? (
                <form onSubmit={handleConfirmReset} className="py-4 space-y-4">
                  <div className="bg-slate-50 p-3.5 rounded-2xl border border-slate-200/80 text-xs space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="text-slate-500">Target Employee:</span>
                      <span className="font-bold text-slate-900">{resetTarget.name}</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-slate-500">Login Email:</span>
                      <span className="font-mono font-bold text-indigo-700">{resetTarget.email}</span>
                    </div>
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="text-xs font-bold text-slate-700">New Password</label>
                      <button
                        type="button"
                        onClick={() => setNewPassword(generateStrongPassword())}
                        className="text-[11px] font-bold text-indigo-600 hover:text-indigo-800 flex items-center gap-1"
                      >
                        <Sparkles className="w-3 h-3" />
                        Generate Strong
                      </button>
                    </div>

                    <div className="relative">
                      <input
                        required
                        type={showPassword ? "text" : "password"}
                        value={newPassword}
                        onChange={(e) => setNewPassword(e.target.value)}
                        className="w-full text-sm font-mono border border-slate-200 rounded-xl pl-3 pr-10 py-2.5 outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                        placeholder="Enter or generate password"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword(!showPassword)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                      >
                        {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                    <p className="text-[10px] text-slate-500 mt-1">
                      Must be at least 8 characters with upper, lower, numbers, and symbols.
                    </p>
                  </div>

                  <div className="pt-2 border-t border-slate-100 flex items-center gap-2">
                    <button
                      type="submit"
                      disabled={resetLoading || !newPassword}
                      className="btn-press flex-1 flex items-center justify-center gap-2 bg-gradient-to-r from-indigo-600 to-blue-600 text-white text-xs font-bold py-3 rounded-2xl hover:opacity-90 disabled:opacity-60 transition-all shadow-md"
                    >
                      {resetLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
                      Save &amp; Update Password
                    </button>
                    <button
                      type="button"
                      onClick={() => setResetTarget(null)}
                      className="px-4 py-3 rounded-2xl border border-slate-200 text-xs font-bold text-slate-700 hover:bg-slate-50 transition-colors"
                    >
                      Cancel
                    </button>
                  </div>
                </form>
              ) : (
                /* Success Handover Card */
                <div className="py-4 space-y-4">
                  <div className="p-3.5 bg-emerald-50 border border-emerald-200 rounded-2xl text-xs text-emerald-900 flex items-start gap-2.5">
                    <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                    <div>
                      <p className="font-extrabold text-emerald-900">Password Updated Successfully!</p>
                      <p className="text-emerald-700 mt-0.5">
                        The new password is now active. Share this login card with {resetSuccessData.employee.name}.
                      </p>
                    </div>
                  </div>

                  {/* Credentials Box */}
                  <div className="bg-slate-50 p-4 rounded-2xl border border-slate-200 space-y-3">
                    <div>
                      <span className="text-[10px] uppercase font-bold text-slate-400 block">Work Email (Username)</span>
                      <div className="flex items-center justify-between font-mono font-bold text-slate-900 text-xs mt-0.5">
                        <span>{resetSuccessData.employee.email}</span>
                        <button
                          onClick={() => copyText(resetSuccessData.employee.email, "succ-email")}
                          className="p-1 hover:bg-slate-200 rounded text-slate-500"
                          title="Copy email"
                        >
                          <Copy className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    <div>
                      <span className="text-[10px] uppercase font-bold text-slate-400 block">New Password</span>
                      <div className="flex items-center justify-between font-mono font-extrabold text-indigo-950 text-sm bg-amber-50 p-2 rounded-xl border border-amber-200 mt-0.5">
                        <span>{resetSuccessData.password}</span>
                        <button
                          onClick={() => copyText(resetSuccessData.password, "succ-pass")}
                          className="p-1 hover:bg-amber-100 rounded text-amber-800"
                          title="Copy password"
                        >
                          <Copy className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    <div>
                      <span className="text-[10px] uppercase font-bold text-slate-400 block">Login Portal URL</span>
                      <span className="font-mono text-xs text-slate-600 block mt-0.5 truncate">{loginUrl}</span>
                    </div>
                  </div>

                  <div className="pt-2 border-t border-slate-100 flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        const note = `Account Login Credentials:\n• Employee: ${resetSuccessData.employee.name}\n• Work Email: ${resetSuccessData.employee.email}\n• Password: ${resetSuccessData.password}\n• Login URL: ${loginUrl}`;
                        navigator.clipboard.writeText(note);
                        toast({ variant: "success", title: "Full login note copied to clipboard!" });
                      }}
                      className="btn-press flex-1 flex items-center justify-center gap-2 bg-indigo-600 text-white text-xs font-bold py-3 rounded-2xl hover:bg-indigo-700 transition-colors shadow-md"
                    >
                      <Copy className="w-4 h-4" />
                      Copy Complete Note
                    </button>
                    <button
                      type="button"
                      onClick={() => setResetTarget(null)}
                      className="px-5 py-3 rounded-2xl border border-slate-200 text-xs font-bold text-slate-700 hover:bg-slate-50 transition-colors"
                    >
                      Done
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Modal: Employee Handover Credential Slip */}
        {handoverTarget && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <div className="absolute inset-0 bg-slate-900/60" onClick={() => setHandoverTarget(null)} />
            <div className="relative bg-white rounded-3xl p-6 sm:p-7 w-full max-w-lg shadow-2xl ring-1 ring-slate-200 overflow-hidden animate-in fade-in zoom-in-95 duration-200">
              {/* Slip Header */}
              <div className="flex items-start justify-between pb-4 border-b border-slate-100">
                <div className="flex items-center gap-3">
                  <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-indigo-900 via-slate-900 to-indigo-950 flex items-center justify-center text-indigo-300 ring-2 ring-indigo-200 shadow-md shrink-0">
                    <Building2 className="w-6 h-6" />
                  </div>
                  <div>
                    <span className="text-[10px] font-extrabold uppercase tracking-wider text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded-md">
                      {companyName}
                    </span>
                    <h2 className="text-lg font-extrabold text-slate-900 mt-0.5">Account Handover Slip</h2>
                  </div>
                </div>
                <button
                  onClick={() => setHandoverTarget(null)}
                  className="w-8 h-8 rounded-full hover:bg-slate-100 flex items-center justify-center text-slate-500 transition-colors"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Handover Body */}
              <div className="py-5 space-y-4">
                <div className="bg-slate-50 p-4 rounded-2xl border border-slate-200 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs text-slate-500 font-semibold">Employee Name:</span>
                    <span className="text-sm font-extrabold text-slate-900">{handoverTarget.name}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-xs text-slate-500 font-semibold">Role &amp; Department:</span>
                    <span className="text-xs font-bold text-slate-700">
                      {[handoverTarget.title, handoverTarget.department].filter(Boolean).join(" · ") || "Staff"}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-xs text-slate-500 font-semibold">Access Level:</span>
                    <span className="text-xs font-bold text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded-md capitalize">
                      {handoverTarget.role.replace("_", " ")}
                    </span>
                  </div>
                </div>

                <div className="space-y-3 bg-white p-4 rounded-2xl border border-slate-200 shadow-xs">
                  {/* Work Email */}
                  <div>
                    <label className="text-[11px] font-bold text-slate-500 uppercase block mb-1">Work Email (Login ID)</label>
                    <div className="flex items-center justify-between font-mono font-bold text-slate-900 text-sm bg-slate-50 px-3 py-2 rounded-xl border border-slate-200">
                      <span>{handoverTarget.email}</span>
                      <button
                        onClick={() => copyText(handoverTarget.email, "handover-email")}
                        className="p-1 hover:bg-slate-200 rounded text-slate-500"
                        title="Copy email"
                      >
                        <Copy className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Password in Notice */}
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="text-[11px] font-bold text-slate-500 uppercase block">Login Password</label>
                      <button
                        type="button"
                        disabled={handoverUpdating}
                        onClick={() => generateAndApplyHandoverPassword(handoverTarget)}
                        className="text-[11px] font-bold text-indigo-600 hover:text-indigo-800 flex items-center gap-1 disabled:opacity-50"
                      >
                        {handoverUpdating ? <Loader2 className="w-3 h-3 animate-spin" /> : <Sparkles className="w-3 h-3" />}
                        Generate Secure
                      </button>
                    </div>
                    {!handoverPassword && (
                      <div className="mb-2 p-2.5 bg-amber-50 border border-amber-200/80 rounded-xl flex items-center gap-2 text-xs text-amber-900">
                        <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                        <p className="text-[11px]">
                          No real password set yet. Type your desired password below and click <strong>Save &amp; Apply</strong>.
                        </p>
                      </div>
                    )}
                    <div className="flex items-center gap-2">
                      <div className="flex-1 flex items-center justify-between font-mono font-extrabold text-indigo-950 text-sm bg-amber-50/80 px-3 py-2 rounded-xl border border-amber-200 shadow-xs">
                        <input
                          type={showHandoverPassword ? "text" : "password"}
                          value={handoverPassword}
                          onChange={(e) => setHandoverPassword(e.target.value)}
                          className="w-full bg-transparent outline-none font-mono font-bold text-amber-950 tracking-wide placeholder:font-sans placeholder:text-xs placeholder:text-slate-400 placeholder:font-normal"
                          placeholder="Type real password (e.g. Metaa@2026)"
                        />
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => setShowHandoverPassword(!showHandoverPassword)}
                            className="p-1 text-slate-400 hover:text-slate-600"
                            title={showHandoverPassword ? "Hide password" : "Show password"}
                          >
                            {showHandoverPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                          </button>
                          {handoverPassword && (
                            <button
                              type="button"
                              onClick={() => copyText(handoverPassword, "handover-pass")}
                              className="p-1 hover:bg-amber-100 rounded text-amber-800"
                              title="Copy password"
                            >
                              {copiedId === "handover-pass" ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                            </button>
                          )}
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={handoverUpdating || !handoverPassword}
                        onClick={() => saveCustomHandoverPassword(handoverTarget, handoverPassword)}
                        className="btn-press text-xs font-bold bg-indigo-600 text-white px-3.5 py-2.5 rounded-xl hover:bg-indigo-700 disabled:opacity-50 shrink-0 shadow-xs"
                      >
                        {handoverUpdating ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : "Save & Apply"}
                      </button>
                    </div>
                  </div>

                  {/* Login Portal Address */}
                  <div>
                    <label className="text-[11px] font-bold text-slate-500 uppercase block mb-1">Login Portal Address</label>
                    <div className="flex items-center justify-between font-mono text-xs text-slate-700 bg-slate-50 px-3 py-2 rounded-xl border border-slate-200">
                      <span className="truncate">{loginUrl}</span>
                      <button
                        onClick={() => copyText(loginUrl, "handover-url")}
                        className="p-1 hover:bg-slate-200 rounded text-slate-500"
                        title="Copy URL"
                      >
                        <Copy className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>

                <div className="p-3 bg-indigo-50 border border-indigo-200/70 rounded-2xl flex items-start gap-2.5 text-xs text-indigo-900">
                  <ShieldCheck className="w-4 h-4 text-indigo-600 shrink-0 mt-0.5" />
                  <p>
                    Please share this credential notice securely with <strong>{handoverTarget.name}</strong>. Employees can update their password anytime after their initial login.
                  </p>
                </div>
              </div>

              {/* Slip Actions */}
              <div className="pt-3 border-t border-slate-100 flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    if (!handoverPassword) {
                      toast({ variant: "error", title: "Please enter and save a real password first before copying the slip" });
                      return;
                    }
                    const text = `========================================\nEMPLOYEE LOGIN CREDENTIALS HANDOVER SLIP\nCompany: ${companyName}\n========================================\n\n• Employee Name: ${handoverTarget.name}\n• Access Role: ${handoverTarget.role}\n• Department: ${handoverTarget.department || "General"}\n• Work Email: ${handoverTarget.email}\n• Login Password: ${handoverPassword}\n• Portal URL: ${loginUrl}\n\nNotice: Please keep your credentials confidential. You can update your password anytime after logging in.`;
                    navigator.clipboard.writeText(text);
                    setCopiedAll(true);
                    setTimeout(() => setCopiedAll(false), 2500);
                    toast({ variant: "success", title: "Handover details with password copied to clipboard!" });
                  }}
                  className="btn-press flex-1 flex items-center justify-center gap-2 bg-gradient-to-r from-indigo-600 to-blue-600 text-white text-xs font-bold py-3 rounded-2xl hover:opacity-90 transition-all shadow-md"
                >
                  {copiedAll ? <Check className="w-4 h-4 text-emerald-200" /> : <Copy className="w-4 h-4" />}
                  {copiedAll ? "Copied with Password!" : "Copy Handover Slip"}
                </button>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="btn-press w-11 h-11 flex items-center justify-center rounded-2xl border border-slate-200 hover:bg-slate-50 transition-colors shrink-0"
                  title="Print slip"
                >
                  <Printer className="w-4 h-4 text-slate-600" />
                </button>
                <button
                  type="button"
                  onClick={() => setHandoverTarget(null)}
                  className="btn-press px-4 py-3 rounded-2xl border border-slate-200 text-xs font-bold text-slate-700 hover:bg-slate-50 transition-colors"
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
