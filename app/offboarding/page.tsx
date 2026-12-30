"use client";

import { useEffect, useState } from "react";
import {
  LogOut, CheckCircle2, Circle, PartyPopper, UserMinus, Hourglass, ClipboardCheck,
  ShieldAlert, Clock, Zap, FileText, Lock, AlertTriangle, RefreshCw, X, Plus
} from "lucide-react";
import AppShell from "@/components/AppShell";
import { Skeleton } from "@/components/ui/Skeleton";
import EmptyState from "@/components/ui/EmptyState";
import { useToast } from "@/components/ui/Toast";
import { csrfHeaders } from "@/lib/csrf-client";
import clsx from "clsx";
import MetricCard from "@/components/MetricCard";
import MiniBarChart from "@/components/charts/MiniBarChart";
import RelievingLetterModal from "@/components/RelievingLetterModal";

type ChecklistItem = { item: string; done: boolean };

type OffboardingCase = {
  id: string;
  user_id: string;
  reason: string;
  last_working_day: string | null;
  checklist: ChecklistItem[];
  status: "in_progress" | "completed";
  exit_completed_at?: string | null;
  revocation_deadline?: string | null;
  actual_revocation_at?: string | null;
  account_revocation_status?: "PENDING_REVOCATION" | "REVOKED" | "DISABLED" | "FAILED";
  revocation_method?: "AUTOMATIC" | "MANUAL_IMMEDIATE" | null;
  revocation_error?: string | null;
  relieving_letter_number?: string | null;
  created_at: string;
  employee: {
    id: string;
    name: string;
    email: string;
    department: string;
    title: string;
    login_enabled?: boolean;
    account_status?: string;
    employment_status?: string;
  } | null;
};

export default function OffboardingPage() {
  const { toast } = useToast();
  const [cases, setCases] = useState<OffboardingCase[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [now, setNow] = useState(new Date());

  // Relieving Letter Modal state
  const [letterCase, setLetterCase] = useState<OffboardingCase | null>(null);

  // Direct Initiate Offboarding Modal state
  const [initiateOpen, setInitiateOpen] = useState(false);
  const [activeEmployees, setActiveEmployees] = useState<Array<{ id: string; name: string; title?: string; department?: string; email: string }>>([]);
  const [loadingEmployees, setLoadingEmployees] = useState(false);
  const [targetUserId, setTargetUserId] = useState("");
  const [lastDay, setLastDay] = useState("");
  const [initiateReason, setInitiateReason] = useState("");
  const [submittingInitiate, setSubmittingInitiate] = useState(false);

  async function openInitiateModal() {
    setInitiateOpen(true);
    setLoadingEmployees(true);
    try {
      const res = await fetch("/api/employees?status=active&pageSize=200", { credentials: "include" });
      if (res.ok) {
        const data = await res.json();
        setActiveEmployees(data.employees || []);
      }
    } catch {
      setActiveEmployees([]);
    } finally {
      setLoadingEmployees(false);
    }
  }

  async function handleInitiateSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!targetUserId) {
      toast({ variant: "error", title: "Please select an employee" });
      return;
    }
    setSubmittingInitiate(true);
    try {
      const res = await fetch("/api/offboarding", {
        method: "POST",
        credentials: "include",
        headers: csrfHeaders(),
        body: JSON.stringify({
          userId: targetUserId,
          reason: initiateReason,
          lastWorkingDay: lastDay || null,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        toast({
          variant: "success",
          title: "Offboarding Initiated",
          description: "Clearance checklist created. Employee access status updated.",
        });
        setInitiateOpen(false);
        setTargetUserId("");
        setLastDay("");
        setInitiateReason("");
        load();
      } else {
        toast({ variant: "error", title: data.error || "Could not initiate offboarding" });
      }
    } catch {
      toast({ variant: "error", title: "Network error initiating offboarding" });
    } finally {
      setSubmittingInitiate(false);
    }
  }

  async function load() {
    setLoading(true);
    try {
      const res = await fetch("/api/offboarding", { credentials: "include" });
      if (res.ok) {
        const data = await res.json();
        setCases(data.cases || []);
      } else {
        setCases([]);
      }
    } catch {
      setCases([]);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
    const interval = setInterval(() => setNow(new Date()), 10000);
    return () => clearInterval(interval);
  }, []);

  async function toggleItem(c: OffboardingCase, index: number) {
    const checklist = c.checklist.map((it, i) => (i === index ? { ...it, done: !it.done } : it));
    setBusyId(c.id);
    await fetch(`/api/offboarding/${c.id}`, {
      method: "PATCH",
      credentials: "include",
      headers: csrfHeaders(),
      body: JSON.stringify({ checklist }),
    });
    setBusyId(null);
    load();
  }

  async function complete(c: OffboardingCase) {
    setBusyId(c.id);
    const res = await fetch(`/api/offboarding/${c.id}`, {
      method: "PATCH",
      credentials: "include",
      headers: csrfHeaders(),
      body: JSON.stringify({ complete: true }),
    });
    setBusyId(null);
    if (res.ok) {
      toast({
        variant: "success",
        title: "Employee Terminated Successfully!",
        description: `Exit process completed & relieving letter generated for ${c.employee?.name || "Employee"}. 24-Hour Access Revocation active.`,
      });
    } else {
      toast({ variant: "error", title: "Couldn't complete exit process" });
    }
    load();
  }

  // 1-Click Immediate Manual Revocation Override
  async function handleRevokeNow(c: OffboardingCase) {
    if (!confirm(`Are you sure you want to IMMEDIATELY revoke system access for ${c.employee?.name || "this employee"}? All active sessions will be terminated.`)) {
      return;
    }

    setBusyId(c.id);
    try {
      const res = await fetch("/api/offboarding/revoke-now", {
        method: "POST",
        credentials: "include",
        headers: csrfHeaders(),
        body: JSON.stringify({ offboardingId: c.id, userId: c.user_id }),
      });
      const data = await res.json();
      if (res.ok) {
        toast({
          variant: "success",
          title: "Employee Terminated Successfully!",
          description: `${c.employee?.name || "Employee"}'s account and active sessions have been terminated.`,
        });
        load();
      } else {
        toast({ variant: "error", title: data.error || "Failed to execute immediate revocation" });
      }
    } catch {
      toast({ variant: "error", title: "Network error executing immediate revocation" });
    } finally {
      setBusyId(null);
    }
  }

  // Calculate live countdown timer
  function getTimeRemainingString(deadlineStr?: string | null) {
    if (!deadlineStr) return "24h 00m";
    const deadline = new Date(deadlineStr).getTime();
    const diff = deadline - now.getTime();
    if (diff <= 0) return "Expired (Revocation Pending)";

    const hours = Math.floor(diff / (1000 * 60 * 60));
    const minutes = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
    return `${hours}h ${minutes}m`;
  }

  const inProgress = cases.filter((c) => c.status === "in_progress");
  const completed = cases.filter((c) => c.status === "completed");
  const pendingRevocations = completed.filter(
    (c) => c.account_revocation_status === "PENDING_REVOCATION" || (!c.actual_revocation_at && c.employee?.login_enabled !== false)
  );
  const revokedCases = completed.filter(
    (c) => c.account_revocation_status === "REVOKED" || !!c.actual_revocation_at || c.employee?.login_enabled === false
  );

  const avgChecklist = inProgress.length
    ? Math.round(
        inProgress.reduce((sum, c) => sum + (c.checklist.length ? (c.checklist.filter((i) => i.done).length / c.checklist.length) * 100 : 0), 0) /
          inProgress.length
      )
    : 0;

  return (
    <AppShell>
      <div className="space-y-5 pb-10 font-sans">
        
        {/* Clean Executive Header */}
        <div className="bg-gradient-to-r from-[#1e3a5f] to-[#274c77] rounded-xl p-5 text-white shadow-xs flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="w-10 h-10 rounded-lg bg-white/10 border border-white/15 flex items-center justify-center shrink-0 text-blue-100">
              <LogOut className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-lg font-bold text-white">Offboarding</h1>
              <p className="text-xs text-blue-100/80 mt-0.5">
                Manage employee exit checklists, access revocation, and relieving letters
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={openInitiateModal}
              className="px-4 py-2 bg-white hover:bg-blue-50 text-[#1e3a5f] font-semibold text-xs rounded-lg flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <UserMinus className="w-3.5 h-3.5" /> Initiate Offboarding
            </button>
            <button
              onClick={load}
              className="p-2 bg-white/10 hover:bg-white/20 rounded-lg border border-white/20 text-white transition-colors cursor-pointer"
              title="Refresh"
            >
              <RefreshCw className={clsx("w-4 h-4", loading && "animate-spin")} />
            </button>
          </div>
        </div>

        {!loading && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <MetricCard
              label="Active Offboarding"
              value={String(inProgress.length)}
              sub="Checklist in motion"
              delta="Pending exit"
              progress={100}
              gradient="bg-slate-700"
              tint="bg-slate-100"
              icon={Hourglass}
            />
            <MetricCard
              label="Pending 24h Revocation"
              value={String(pendingRevocations.length)}
              sub="Timer active"
              delta="Auto-cutoff queued"
              progress={pendingRevocations.length > 0 ? 100 : 0}
              gradient="bg-blue-600"
              tint="bg-blue-50"
              icon={Clock}
            />
            <MetricCard
              label="Access Revoked"
              value={String(revokedCases.length)}
              sub="Accounts disabled"
              delta="Sessions terminated"
              progress={completed.length ? (revokedCases.length / completed.length) * 100 : 0}
              gradient="bg-rose-600"
              tint="bg-rose-50"
              icon={Lock}
            />
            <MetricCard
              label="Exit Completion Rate"
              value={`${completed.length}/${cases.length}`}
              sub="Total process ratio"
              delta="Relieving letters sent"
              progress={cases.length ? (completed.length / cases.length) * 100 : 0}
              gradient="bg-emerald-600"
              tint="bg-emerald-50"
              icon={CheckCircle2}
            />
          </div>
        )}

        {/* 24-HOUR AUTOMATIC ACCESS REVOCATION MONITORING */}
        {pendingRevocations.length > 0 && (
          <div className="bg-white rounded-xl p-5 shadow-xs border border-slate-200 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-lg bg-amber-50 text-amber-700 border border-amber-200 flex items-center justify-center">
                  <Clock className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-semibold text-slate-900 text-sm">
                    24-Hour Access Revocation Queue
                  </h3>
                  <p className="text-xs text-slate-500">
                    Exit completed. Accounts will be disabled automatically at the deadline.
                  </p>
                </div>
              </div>
              <span className="px-2.5 py-1 rounded-md bg-amber-50 border border-amber-200 text-amber-700 text-xs font-medium">
                {pendingRevocations.length} Pending
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {pendingRevocations.map((c) => {
                const timeStr = getTimeRemainingString(c.revocation_deadline);
                return (
                  <div key={c.id} className="bg-slate-50/70 border border-slate-200 rounded-xl p-4 space-y-3">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <h4 className="font-semibold text-slate-900 text-sm">{c.employee?.name}</h4>
                        <p className="text-xs text-slate-500">{c.employee?.title} · {c.employee?.department}</p>
                        <p className="text-[11px] text-slate-500 mt-0.5">Reason: {c.reason || "Resignation"}</p>
                      </div>
                      <span className="px-2 py-0.5 rounded-md bg-blue-50 border border-blue-200 text-blue-700 text-[10px] font-semibold uppercase">
                        Scheduled
                      </span>
                    </div>

                    <div className="p-3 rounded-lg bg-white border border-slate-200 space-y-1 font-mono text-xs">
                      <div className="flex justify-between"><span className="text-slate-500 font-sans">Exit Completed:</span> <span className="font-medium text-slate-800">{c.exit_completed_at ? new Date(c.exit_completed_at).toLocaleString() : "Recently"}</span></div>
                      <div className="flex justify-between"><span className="text-slate-500 font-sans">Deadline:</span> <span className="font-medium text-amber-700">{c.revocation_deadline ? new Date(c.revocation_deadline).toLocaleString() : "Within 24 hours"}</span></div>
                      <div className="flex justify-between pt-1 border-t border-slate-100 text-xs font-semibold">
                        <span className="text-slate-600 font-sans">Remaining:</span>
                        <span className="text-slate-900 flex items-center gap-1">
                          <Clock className="w-3.5 h-3.5 text-slate-500" /> {timeStr}
                        </span>
                      </div>
                    </div>

                    <div className="pt-1 flex items-center justify-between gap-2">
                      <button
                        onClick={() => setLetterCase(c)}
                        className="px-3 py-1.5 rounded-lg bg-white hover:bg-slate-100 text-slate-700 font-medium text-xs flex items-center gap-1.5 border border-slate-200 cursor-pointer"
                      >
                        <FileText className="w-3.5 h-3.5 text-slate-500" /> Relieving Letter
                      </button>
                      <button
                        onClick={() => handleRevokeNow(c)}
                        disabled={busyId === c.id}
                        className="px-3.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-semibold text-xs flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                      >
                        <Zap className="w-3.5 h-3.5" /> Revoke Access Now
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* OFFBOARDING CASES WORKFLOW */}
        <div className="space-y-4">
          <h2 className="font-semibold text-slate-900 text-sm tracking-tight">Exit Processes</h2>

          {loading ? (
            <div className="space-y-4">
              <Skeleton className="h-24 w-full rounded-xl" />
              <Skeleton className="h-24 w-full rounded-xl" />
            </div>
          ) : cases.length === 0 ? (
            <div className="bg-white rounded-xl p-8 shadow-xs border border-slate-200 text-center space-y-4">
              <EmptyState
                icon={PartyPopper}
                title="No active offboarding cases"
                description="Initiate offboarding when an employee resigns or is relieved."
              />
              <button
                onClick={openInitiateModal}
                className="px-4 py-2 bg-[#1e3a5f] hover:bg-[#274c77] text-white font-semibold text-xs rounded-lg inline-flex items-center gap-2 cursor-pointer"
              >
                <UserMinus className="w-3.5 h-3.5" /> Initiate Offboarding
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              {/* In Progress Exit Cases */}
              {inProgress.map((c) => (
                <div
                  key={c.id}
                  className="rounded-xl p-5 bg-white border border-slate-200 shadow-xs space-y-4"
                >
                  <div className="flex items-center justify-between flex-wrap gap-3 border-b border-slate-100 pb-3">
                    <div>
                      <p className="font-semibold text-slate-900 text-sm">{c.employee?.name}</p>
                      <p className="text-xs text-slate-500">{c.employee?.title} · {c.employee?.department}</p>
                      {c.reason && <p className="text-xs text-slate-600 mt-0.5">Reason: {c.reason}</p>}
                    </div>
                    <span className="text-[11px] font-medium px-2.5 py-0.5 rounded-md bg-amber-50 text-amber-700 border border-amber-200">
                      In Progress
                    </span>
                  </div>

                  <div className="space-y-1.5">
                    <p className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-2">Clearance Checklist</p>
                    {c.checklist.map((item, idx) => (
                      <button
                        key={idx}
                        onClick={() => toggleItem(c, idx)}
                        disabled={busyId === c.id}
                        className="w-full flex items-center gap-2.5 text-left px-3 py-2 rounded-lg bg-slate-50/70 hover:bg-slate-100 border border-slate-200/80 transition-colors cursor-pointer disabled:opacity-50"
                      >
                        {item.done ? (
                          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                        ) : (
                          <Circle className="w-4 h-4 text-slate-400 shrink-0" />
                        )}
                        <span className={clsx("text-xs font-medium", item.done ? "text-slate-400 line-through" : "text-slate-800")}>
                          {item.item}
                        </span>
                      </button>
                    ))}
                  </div>

                  <div className="pt-2 flex items-center justify-end">
                    <button
                      onClick={() => complete(c)}
                      disabled={busyId === c.id || !c.checklist.every((i) => i.done)}
                      className="text-xs font-semibold bg-[#1e3a5f] hover:bg-[#274c77] text-white px-4 py-2 rounded-lg disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer flex items-center gap-1.5"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" /> Complete Exit &amp; Start 24h Revocation
                    </button>
                  </div>
                </div>
              ))}

              {/* Completed & Revoked Cases Roster */}
              {completed.length > 0 && (
                <div className="bg-white rounded-xl p-5 shadow-xs border border-slate-200 space-y-4">
                  <h3 className="font-semibold text-slate-900 text-sm flex items-center gap-2 border-b border-slate-100 pb-3">
                    <Lock className="w-4 h-4 text-slate-500" /> Completed Exit Records
                  </h3>

                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs border-collapse font-sans">
                      <thead>
                        <tr className="border-b border-slate-200 text-slate-600 font-semibold uppercase text-[10px] tracking-wider bg-slate-100">
                          <th className="py-3 px-4">Employee</th>
                          <th className="py-3 px-4">Exit Completed</th>
                          <th className="py-3 px-4">24h Deadline</th>
                          <th className="py-3 px-4">Access Status</th>
                          <th className="py-3 px-4 text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {completed.map((c) => {
                          const isRevoked = c.account_revocation_status === "REVOKED" || !!c.actual_revocation_at || c.employee?.login_enabled === false;
                          return (
                            <tr key={c.id} className="hover:bg-slate-50">
                              <td className="py-3 px-4">
                                <div className="font-semibold text-slate-900">{c.employee?.name}</div>
                                <div className="text-[11px] text-slate-500">{c.employee?.title} · {c.employee?.department}</div>
                              </td>
                              <td className="py-3 px-4 font-mono text-[11px] text-slate-700">
                                {c.exit_completed_at ? new Date(c.exit_completed_at).toLocaleString() : new Date(c.created_at).toLocaleDateString()}
                              </td>
                              <td className="py-3 px-4 font-mono text-[11px] text-slate-600">
                                {c.revocation_deadline ? new Date(c.revocation_deadline).toLocaleString() : "24 hours after completion"}
                              </td>
                              <td className="py-3 px-4">
                                {isRevoked ? (
                                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md text-[11px] font-medium bg-rose-50 text-rose-700 border border-rose-200">
                                    <Lock className="w-3 h-3" /> Revoked
                                  </span>
                                ) : (
                                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md text-[11px] font-medium bg-amber-50 text-amber-700 border border-amber-200">
                                    <Clock className="w-3 h-3" /> Pending Revocation
                                  </span>
                                )}
                              </td>
                              <td className="py-3 px-4 text-right">
                                <div className="flex items-center justify-end gap-2">
                                  <button
                                    onClick={() => setLetterCase(c)}
                                    className="px-3 py-1 rounded-lg bg-white hover:bg-slate-100 text-slate-700 font-medium text-xs inline-flex items-center gap-1 border border-slate-200 cursor-pointer"
                                  >
                                    <FileText className="w-3.5 h-3.5 text-slate-500" /> Relieving Letter
                                  </button>
                                  {!isRevoked && (
                                    <button
                                      onClick={() => handleRevokeNow(c)}
                                      className="px-3 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-medium text-xs inline-flex items-center gap-1 cursor-pointer"
                                    >
                                      <Zap className="w-3.5 h-3.5" /> Revoke Now
                                    </button>
                                  )}
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* OFFICIAL RELIEVING / TERMINATION LETTER MODAL */}
        {letterCase && (
          <RelievingLetterModal
            isOpen={!!letterCase}
            onClose={() => setLetterCase(null)}
            caseData={{
              id: letterCase.id,
              employeeName: letterCase.employee?.name || "Employee Name",
              designation: letterCase.employee?.title || "Software Developer",
              department: letterCase.employee?.department || "IT Department",
              reason: letterCase.reason || "Resignation / Company Policy",
              lastWorkingDay: letterCase.last_working_day || (letterCase.exit_completed_at ? new Date(letterCase.exit_completed_at).toLocaleDateString("en-GB") : undefined),
              exitCompletedAt: letterCase.exit_completed_at || letterCase.created_at,
              relievingLetterNumber: letterCase.relieving_letter_number || "HR/LET/2026/081",
            }}
          />
        )}

        {/* INITIATE OFFBOARDING MODAL */}
        {initiateOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <div className="absolute inset-0 bg-slate-900/50" onClick={() => setInitiateOpen(false)} />
            <form
              onSubmit={handleInitiateSubmit}
              className="relative bg-white rounded-3xl p-6 w-full max-w-md shadow-2xl ring-1 ring-slate-200 space-y-4"
            >
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-xl bg-rose-100 text-rose-600 flex items-center justify-center font-bold">
                    <UserMinus className="w-4 h-4" />
                  </div>
                  <h2 className="text-base font-black text-slate-900">Initiate Employee Offboarding</h2>
                </div>
                <button type="button" onClick={() => setInitiateOpen(false)} className="w-8 h-8 rounded-full hover:bg-slate-100 flex items-center justify-center text-slate-400 hover:text-slate-600">
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="space-y-3 text-xs">
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Select Active Employee *</label>
                  {loadingEmployees ? (
                    <div className="p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-slate-400">Loading active employees...</div>
                  ) : (
                    <select
                      value={targetUserId}
                      onChange={(e) => setTargetUserId(e.target.value)}
                      required
                      className="w-full text-xs border border-slate-200 rounded-xl px-3 py-2.5 outline-none focus:border-rose-400 bg-white"
                    >
                      <option value="">-- Choose Employee --</option>
                      {activeEmployees.map((emp) => (
                        <option key={emp.id} value={emp.id}>
                          {emp.name} ({emp.title || "Employee"} · {emp.department || "General"})
                        </option>
                      ))}
                    </select>
                  )}
                </div>

                <div>
                  <label className="font-bold text-slate-700 block mb-1">Last Working Day</label>
                  <input
                    type="date"
                    value={lastDay}
                    onChange={(e) => setLastDay(e.target.value)}
                    className="w-full text-xs border border-slate-200 rounded-xl px-3 py-2 outline-none focus:border-rose-400"
                  />
                </div>

                <div>
                  <label className="font-bold text-slate-700 block mb-1">Reason for Exit</label>
                  <textarea
                    placeholder="e.g., Resigned for career transition, Contract ended, Relocation..."
                    value={initiateReason}
                    onChange={(e) => setInitiateReason(e.target.value)}
                    className="w-full text-xs border border-slate-200 rounded-xl px-3 py-2 outline-none focus:border-rose-400 h-20"
                  />
                </div>

                <div className="p-3 bg-amber-50 border border-amber-200 rounded-2xl text-[11px] text-amber-800 space-y-1">
                  <div className="font-bold flex items-center gap-1.5 text-amber-900">
                    <AlertTriangle className="w-3.5 h-3.5 text-amber-600" /> Offboarding Process Overview:
                  </div>
                  <p>1. Initiates the clearance checklist (equipment, settlement, interview).</p>
                  <p>2. Employee status moves to offboarding.</p>
                  <p>3. Once clearance is completed, an official Relieving Letter is generated and the 24-hour access revocation timer activates.</p>
                </div>
              </div>

              <div className="pt-2 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setInitiateOpen(false)}
                  className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submittingInitiate || !targetUserId}
                  className="btn-press px-5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-black flex items-center gap-1.5 shadow-md disabled:opacity-50 cursor-pointer"
                >
                  {submittingInitiate ? "Starting..." : "Start Offboarding"}
                </button>
              </div>
            </form>
          </div>
        )}

      </div>
    </AppShell>
  );
}
