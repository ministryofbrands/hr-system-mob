"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { ClipboardList, Plus, X, Loader2, CalendarClock, Send, Megaphone, User } from "lucide-react";
import AppShell from "@/components/AppShell";
import { Skeleton } from "@/components/ui/Skeleton";
import EmptyState from "@/components/ui/EmptyState";
import { useToast } from "@/components/ui/Toast";
import { useStore } from "@/lib/store";
import { csrfHeaders } from "@/lib/csrf-client";
import clsx from "clsx";

type Snapshot = {
  generatedAt: string;
  totalActiveEmployees: number;
  headcountByDepartment: { department: string; count: number }[];
  attendanceToday: { status: string; count: number }[];
  leaveByStatus: { status: string; count: number }[];
  leaveByType: { type: string; count: number }[];
  offboardingOpen: number;
  recruitment: { open_postings: number; active_candidates: number };
  payrollByMonth: { month: string; year: number; total_net: number }[];
};

type Report = {
  id: string;
  title: string;
  note: string;
  target_roles: string[];
  snapshot: Snapshot;
  created_at: string;
  generator: { id: string; name: string } | null;
};

const ROLE_LABEL: Record<string, string> = {
  super_admin: "Super Admin",
  hr_director: "HR Director",
  hr_admin: "HR Admin",
  employee: "Employee",
};

const TARGET_ROLE_OPTIONS = ["super_admin", "hr_director", "hr_admin", "employee"];

type Employee = { id: string; name: string; department: string | null; role: string };

export default function ReportsPage() {
  const { toast } = useToast();
  const { profile } = useStore();
  const canAnnounce = profile.role === "hr_director" || profile.role === "super_admin";

  const [reports, setReports] = useState<Report[]>([]);
  const [loading, setLoading] = useState(true);
  const [expanded, setExpanded] = useState<string | null>(null);

  const [genOpen, setGenOpen] = useState(false);
  const [genForm, setGenForm] = useState({ title: "", note: "", roles: ["hr_director"] as string[], targetEmployeeId: "" });
  const [generating, setGenerating] = useState(false);

  // Employee list for HR Director to target specific employee
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [loadingEmployees, setLoadingEmployees] = useState(false);

  const fetchEmployees = useCallback(async () => {
    if (!canAnnounce) return;
    setLoadingEmployees(true);
    try {
      const res = await fetch("/api/employees", { credentials: "include" });
      if (res.ok) {
        const data = await res.json();
        setEmployees(data.employees || data || []);
      }
    } catch {}
    setLoadingEmployees(false);
  }, [canAnnounce]);

  useEffect(() => { if (genOpen) fetchEmployees(); }, [genOpen, fetchEmployees]);

  const [annOpen, setAnnOpen] = useState(false);
  const [annForm, setAnnForm] = useState({ title: "", body: "", roles: ["super_admin", "hr_director", "hr_admin", "employee"] as string[], expiresAt: "", targetUserId: "" });
  const [posting, setPosting] = useState(false);

  // Fetch employees when announcement modal opens too
  useEffect(() => { if (annOpen) fetchEmployees(); }, [annOpen, fetchEmployees]);

  const load = useCallback(async () => {
    setLoading(true);
    const res = await fetch("/api/reports", { credentials: "include" });
    if (res.ok) setReports((await res.json()).reports);
    setLoading(false);
  }, []);

  useEffect(() => { load(); }, [load]);

  function toggleRole(list: string[], role: string) {
    return list.includes(role) ? list.filter((r) => r !== role) : [...list, role];
  }

  async function generateReport() {
    if (!genForm.title.trim()) return toast({ variant: "error", title: "Give the report a title" });
    if (genForm.roles.length === 0 && !genForm.targetEmployeeId) return toast({ variant: "error", title: "Select who should receive it" });
    setGenerating(true);
    const res = await fetch("/api/reports", {
      method: "POST",
      credentials: "include",
      headers: csrfHeaders(),
      body: JSON.stringify({ title: genForm.title, note: genForm.note, targetRoles: genForm.roles, targetEmployeeId: genForm.targetEmployeeId || null }),
    });
    setGenerating(false);
    if (res.ok) {
      toast({ variant: "success", title: "Report generated and shared" });
      setGenOpen(false);
      setGenForm({ title: "", note: "", roles: ["hr_director"], targetEmployeeId: "" });
      load();
    } else {
      const d = await res.json().catch(() => ({}));
      toast({ variant: "error", title: d.error || "Could not generate report" });
    }
  }

  async function postAnnouncement() {
    if (!annForm.title.trim() || !annForm.body.trim()) return toast({ variant: "error", title: "Title and message are required" });
    setPosting(true);
    const res = await fetch("/api/announcements", {
      method: "POST",
      credentials: "include",
      headers: csrfHeaders(),
      body: JSON.stringify({
        title: annForm.title,
        body: annForm.body,
        roles: annForm.targetUserId ? [] : annForm.roles,
        expiresAt: annForm.expiresAt ? new Date(annForm.expiresAt).toISOString() : null,
        targetUserId: annForm.targetUserId || null,
      }),
    });
    setPosting(false);
    if (res.ok) {
      const targetName = annForm.targetUserId
        ? employees.find((e) => e.id === annForm.targetUserId)?.name || "the employee"
        : null;
      toast({
        variant: "success",
        title: targetName
          ? `Announcement sent to ${targetName}`
          : "Announcement posted to the sidebar",
      });
      setAnnOpen(false);
      setAnnForm({ title: "", body: "", roles: ["super_admin", "hr_director", "hr_admin", "employee"], expiresAt: "", targetUserId: "" });
    } else {
      const d = await res.json().catch(() => ({}));
      toast({ variant: "error", title: d.error || "Could not post announcement" });
    }
  }

  const sorted = useMemo(() => [...reports].sort((a, b) => +new Date(b.created_at) - +new Date(a.created_at)), [reports]);

  return (
    <AppShell>
      <div className="bg-gradient-to-br from-teal-100 to-teal-50 rounded-3xl p-6 pt-[22px] shadow-premium ring-1 ring-slate-200/70 border-t-[3px] border-t-teal-500 flex items-center justify-between gap-4 flex-wrap">
        <div className="flex items-center gap-4">
          <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-teal-400 to-emerald-600 flex items-center justify-center shrink-0 shadow-[0_3px_8px_-2px_rgba(15,23,42,0.12)]">
            <ClipboardList className="w-5 h-5 text-white" />
          </div>
          <div>
            <p className="text-sm text-slate-500">Cross-role reports</p>
            <p className="text-2xl font-bold text-slate-900">{reports.length}</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {canAnnounce && (
            <button
              onClick={() => setAnnOpen(true)}
              className="btn-press flex items-center gap-2 bg-amber-100 text-amber-700 text-sm font-semibold px-4 py-2.5 rounded-full hover:bg-amber-200"
            >
              <Megaphone className="w-4 h-4" /> Post announcement
            </button>
          )}
          <button
            onClick={() => setGenOpen(true)}
            className="btn-press flex items-center gap-2 bg-blue-600 text-white text-sm font-semibold px-5 py-2.5 rounded-full hover:bg-blue-700"
          >
            <Plus className="w-4 h-4" /> Generate report
          </button>
        </div>
      </div>

      {loading ? (
        <div className="bg-white rounded-3xl p-6 shadow-premium ring-1 ring-slate-200 space-y-3">
          {Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-16 w-full rounded-2xl" />)}
        </div>
      ) : sorted.length === 0 ? (
        <div className="bg-white rounded-3xl p-6 shadow-premium ring-1 ring-slate-200">
          <EmptyState icon={ClipboardList} title="No reports yet" description="Generate a snapshot to share operational numbers across roles." />
        </div>
      ) : (
        <div className="space-y-3">
          {sorted.map((r, i) => {
            const isOpen = expanded === r.id;
            const present = r.snapshot.attendanceToday?.find((a) => a.status === "Present")?.count ?? 0;
            const pending = r.snapshot.leaveByStatus?.find((l) => l.status === "Pending")?.count ?? 0;
            const palette = [
              "from-blue-100 to-blue-50 border-t-blue-500",
              "from-emerald-100 to-emerald-50 border-t-emerald-500",
              "from-purple-100 to-purple-50 border-t-purple-500",
              "from-amber-100 to-amber-50 border-t-amber-500",
              "from-rose-100 to-rose-50 border-t-rose-500",
              "from-indigo-100 to-indigo-50 border-t-indigo-500",
            ][i % 6];
            return (
              <div key={r.id} className={clsx("rounded-3xl shadow-premium ring-1 ring-slate-200/70 border-t-[3px] bg-gradient-to-br overflow-hidden", palette)}>
                <button onClick={() => setExpanded(isOpen ? null : r.id)} className="w-full text-left p-5 flex items-center justify-between gap-4 hover:bg-slate-50/60 transition-colors duration-150">
                  <div className="min-w-0">
                    <p className="font-semibold text-slate-900 truncate">{r.title}</p>
                    <p className="text-xs text-slate-500 mt-0.5">
                      By {r.generator?.name || "Someone"} · {new Date(r.created_at).toLocaleString()}
                    </p>
                    {r.note && <p className="text-sm text-slate-600 mt-1.5 line-clamp-2">{r.note}</p>}
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {r.target_roles.map((role) => (
                      <span key={role} className="text-[11px] font-semibold bg-blue-50 text-blue-700 px-2.5 py-1 rounded-full">
                        {ROLE_LABEL[role] || role}
                      </span>
                    ))}
                  </div>
                </button>
                {isOpen && (
                  <div className="px-5 pb-5 pt-1 border-t border-slate-100">
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-4">
                      <StatBlock label="Active employees" value={r.snapshot.totalActiveEmployees} color="indigo" />
                      <StatBlock label="Present today" value={present} color="emerald" />
                      <StatBlock label="Pending leave" value={pending} color="amber" />
                      <StatBlock label="Offboarding open" value={r.snapshot.offboardingOpen} color="rose" />
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <p className="text-xs font-semibold text-slate-500 mb-2">Headcount by department</p>
                        <div className="space-y-1.5">
                          {r.snapshot.headcountByDepartment?.map((d) => (
                            <div key={d.department} className="flex items-center justify-between text-sm">
                              <span className="text-slate-600">{d.department}</span>
                              <span className="font-semibold text-slate-900">{d.count}</span>
                            </div>
                          ))}
                        </div>
                      </div>
                      <div>
                        <p className="text-xs font-semibold text-slate-500 mb-2">Recruitment pipeline</p>
                        <div className="flex items-center justify-between text-sm mb-1">
                          <span className="text-slate-600">Open roles</span>
                          <span className="font-semibold text-slate-900">{r.snapshot.recruitment?.open_postings ?? 0}</span>
                        </div>
                        <div className="flex items-center justify-between text-sm">
                          <span className="text-slate-600">Active candidates</span>
                          <span className="font-semibold text-slate-900">{r.snapshot.recruitment?.active_candidates ?? 0}</span>
                        </div>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {genOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-slate-900/40" onClick={() => setGenOpen(false)} />
          <div className="relative bg-white rounded-3xl p-6 w-full max-w-md shadow-[0_6px_16px_rgba(15,23,42,0.07),0_1px_4px_rgba(15,23,42,0.05)] ring-1 ring-white/[0.08]">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
                <ClipboardList className="w-4 h-4 text-blue-500" /> Generate report
              </h2>
              <button onClick={() => setGenOpen(false)} className="w-8 h-8 rounded-full hover:bg-slate-100 flex items-center justify-center">
                <X className="w-4 h-4 text-slate-500" />
              </button>
            </div>
            <div className="space-y-3">
              <input
                value={genForm.title}
                onChange={(e) => setGenForm((f) => ({ ...f, title: e.target.value }))}
                placeholder="Report title, e.g. Weekly HR snapshot"
                className="w-full text-sm border border-slate-200 rounded-xl px-3 py-2.5 outline-none focus:border-blue-400"
              />
              <textarea
                value={genForm.note}
                onChange={(e) => setGenForm((f) => ({ ...f, note: e.target.value }))}
                placeholder="Add a note (optional)"
                rows={2}
                className="w-full text-sm border border-slate-200 rounded-xl px-3 py-2.5 outline-none focus:border-blue-400 resize-none"
              />
              <div>
                <label className="text-xs font-semibold text-slate-500 mb-1.5 block">Share with roles</label>
                <div className="flex flex-wrap gap-2">
                  {TARGET_ROLE_OPTIONS.map((role) => (
                    <button
                      key={role}
                      type="button"
                      onClick={() => setGenForm((f) => ({ ...f, roles: toggleRole(f.roles, role) }))}
                      className={clsx(
                        "text-xs font-semibold px-3 py-1.5 rounded-full border transition-colors duration-150",
                        genForm.roles.includes(role) ? "bg-blue-600 text-white border-blue-600" : "bg-white text-slate-600 border-slate-200 hover:border-blue-300"
                      )}
                    >
                      {ROLE_LABEL[role] || role}
                    </button>
                  ))}
                </div>
              </div>
              {/* Employee dropdown — HR Director can target a specific employee */}
              {canAnnounce && (
                <div>
                  <label className="text-xs font-semibold text-slate-500 mb-1.5 flex items-center gap-1">
                    <User className="w-3 h-3" /> Send to specific employee (optional)
                  </label>
                  {loadingEmployees ? (
                    <div className="flex items-center gap-2 text-xs text-slate-400 px-3 py-2.5 border border-slate-200 rounded-xl">
                      <Loader2 className="w-3 h-3 animate-spin" /> Loading employees…
                    </div>
                  ) : (
                    <select
                      value={genForm.targetEmployeeId}
                      onChange={(e) => setGenForm((f) => ({ ...f, targetEmployeeId: e.target.value }))}
                      className="w-full text-sm border border-slate-200 rounded-xl px-3 py-2.5 outline-none focus:border-blue-400 bg-white"
                    >
                      <option value="">— None (roles only) —</option>
                      {employees
                        .filter((emp) => emp.id !== profile.id)
                        .map((emp) => (
                          <option key={emp.id} value={emp.id}>
                            {emp.name}{emp.department ? ` · ${emp.department}` : ""}
                          </option>
                        ))}
                    </select>
                  )}
                  {genForm.targetEmployeeId && (
                    <p className="text-[11px] text-blue-600 mt-1 font-medium">
                      ✓ This employee will receive a direct notification with the report.
                    </p>
                  )}
                </div>
              )}
            </div>
            <div className="flex items-center justify-end gap-2 mt-5 pt-4 border-t border-slate-200">
              <button onClick={() => setGenOpen(false)} className="text-sm font-medium text-slate-500 hover:text-slate-700 px-4 py-2">Cancel</button>
              <button
                disabled={generating}
                onClick={generateReport}
                className="btn-press flex items-center gap-2 bg-blue-600 text-white text-sm font-semibold px-5 py-2.5 rounded-full hover:bg-blue-700 disabled:opacity-50"
              >
                {generating ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />} Generate & share
              </button>
            </div>
          </div>
        </div>
      )}

      {annOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-slate-900/40" onClick={() => setAnnOpen(false)} />
          <div className="relative bg-white rounded-3xl p-6 w-full max-w-md shadow-[0_6px_16px_rgba(15,23,42,0.07),0_1px_4px_rgba(15,23,42,0.05)] ring-1 ring-white/[0.08]">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
                <Megaphone className="w-4 h-4 text-amber-500" /> Post announcement
              </h2>
              <button onClick={() => setAnnOpen(false)} className="w-8 h-8 rounded-full hover:bg-slate-100 flex items-center justify-center">
                <X className="w-4 h-4 text-slate-500" />
              </button>
            </div>
            <div className="space-y-3">
              <input
                value={annForm.title}
                onChange={(e) => setAnnForm((f) => ({ ...f, title: e.target.value }))}
                placeholder="Announcement title"
                className="w-full text-sm border border-slate-200 rounded-xl px-3 py-2.5 outline-none focus:border-blue-400"
              />
              <textarea
                value={annForm.body}
                onChange={(e) => setAnnForm((f) => ({ ...f, body: e.target.value }))}
                placeholder="Message shown in the sidebar banner"
                rows={3}
                className="w-full text-sm border border-slate-200 rounded-xl px-3 py-2.5 outline-none focus:border-blue-400 resize-none"
              />
              <div>
                <label className="text-xs font-semibold text-slate-500 mb-1.5 block">Visible to (by role)</label>
                <div className="flex flex-wrap gap-2">
                  {Object.keys(ROLE_LABEL).map((role) => (
                    <button
                      key={role}
                      type="button"
                      disabled={!!annForm.targetUserId}
                      onClick={() => setAnnForm((f) => ({ ...f, roles: toggleRole(f.roles, role) }))}
                      className={clsx(
                        "text-xs font-semibold px-3 py-1.5 rounded-full border transition-colors duration-150",
                        annForm.targetUserId
                          ? "opacity-40 cursor-not-allowed bg-slate-50 text-slate-400 border-slate-200"
                          : annForm.roles.includes(role)
                          ? "bg-amber-500 text-white border-amber-500"
                          : "bg-white text-slate-600 border-slate-200 hover:border-amber-300"
                      )}
                    >
                      {ROLE_LABEL[role]}
                    </button>
                  ))}
                </div>
                {annForm.targetUserId && (
                  <p className="text-[11px] text-amber-600 mt-1">Role chips are disabled when sending to a specific employee.</p>
                )}
              </div>
              {/* Employee-specific target dropdown */}
              {canAnnounce && (
                <div>
                  <label className="text-xs font-semibold text-slate-500 mb-1.5 flex items-center gap-1">
                    <User className="w-3 h-3" /> Send to specific employee (optional)
                  </label>
                  {loadingEmployees ? (
                    <div className="flex items-center gap-2 text-xs text-slate-400 px-3 py-2.5 border border-slate-200 rounded-xl">
                      <Loader2 className="w-3 h-3 animate-spin" /> Loading employees…
                    </div>
                  ) : (
                    <select
                      value={annForm.targetUserId}
                      onChange={(e) => setAnnForm((f) => ({ ...f, targetUserId: e.target.value }))}
                      className="w-full text-sm border border-slate-200 rounded-xl px-3 py-2.5 outline-none focus:border-amber-400 bg-white"
                    >
                      <option value="">— None (send to all selected roles) —</option>
                      {employees
                        .filter((emp) => emp.id !== profile.id)
                        .map((emp) => (
                          <option key={emp.id} value={emp.id}>
                            {emp.name}{emp.department ? ` · ${emp.department}` : ""}
                          </option>
                        ))}
                    </select>
                  )}
                  {annForm.targetUserId && (
                    <p className="text-[11px] text-amber-700 mt-1 font-semibold">
                      ✓ This announcement will be delivered only to {employees.find((e) => e.id === annForm.targetUserId)?.name || "this employee"}.
                    </p>
                  )}
                </div>
              )}
              <div>
                <label className="text-xs font-semibold text-slate-500 mb-1.5 flex items-center gap-1"><CalendarClock className="w-3 h-3" /> Expires (optional)</label>
                <input
                  type="datetime-local"
                  value={annForm.expiresAt}
                  onChange={(e) => setAnnForm((f) => ({ ...f, expiresAt: e.target.value }))}
                  className="w-full text-sm border border-slate-200 rounded-xl px-3 py-2.5 outline-none focus:border-blue-400"
                />
              </div>
            </div>
            <div className="flex items-center justify-end gap-2 mt-5 pt-4 border-t border-slate-200">
              <button onClick={() => setAnnOpen(false)} className="text-sm font-medium text-slate-500 hover:text-slate-700 px-4 py-2">Cancel</button>
              <button
                disabled={posting}
                onClick={postAnnouncement}
                className="btn-press flex items-center gap-2 bg-amber-500 text-white text-sm font-semibold px-5 py-2.5 rounded-full hover:bg-amber-600 disabled:opacity-50"
              >
                {posting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Megaphone className="w-4 h-4" />} Post
              </button>
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}

const STAT_COLORS: Record<string, string> = {
  indigo: "from-indigo-100 to-indigo-50 text-indigo-700",
  emerald: "from-emerald-100 to-emerald-50 text-emerald-700",
  amber: "from-amber-100 to-amber-50 text-amber-700",
  rose: "from-rose-100 to-rose-50 text-rose-700",
  blue: "from-blue-100 to-blue-50 text-blue-700",
  purple: "from-purple-100 to-purple-50 text-purple-700",
};

function StatBlock({ label, value, color = "indigo" }: { label: string; value: number; color?: string }) {
  const styles = STAT_COLORS[color] || STAT_COLORS.indigo;
  return (
    <div className={clsx("rounded-2xl p-3 bg-gradient-to-br", styles)}>
      <p className="text-lg font-bold text-slate-900">{value}</p>
      <p className={clsx("text-[11px] font-medium", styles.split(" ").pop())}>{label}</p>
    </div>
  );
}
