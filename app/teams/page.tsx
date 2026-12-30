"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { UsersRound, Plus, X, Loader2, Pencil, Trash2, Search, Crown, UserMinus } from "lucide-react";
import AppShell from "@/components/AppShell";
import { Skeleton } from "@/components/ui/Skeleton";
import EmptyState from "@/components/ui/EmptyState";
import { useToast } from "@/components/ui/Toast";
import { useStore } from "@/lib/store";
import { csrfHeaders } from "@/lib/csrf-client";
import clsx from "clsx";

type Lead = { id: string; name: string; title: string; avatar_color: string; avatar_url: string | null } | null;

type Team = {
  id: string;
  name: string;
  department: string;
  description: string;
  lead_id: string | null;
  lead: Lead;
  memberCount: number;
};

type Member = {
  added_at: string;
  employee: { id: string; name: string; email: string; title: string; department: string; avatar_color: string; avatar_url: string | null };
};

type EmployeeOption = { id: string; name: string; title: string; department: string };

const CARD_PALETTE = [
  { tint: "from-blue-100 to-blue-50", border: "border-t-blue-500" },
  { tint: "from-emerald-100 to-emerald-50", border: "border-t-emerald-500" },
  { tint: "from-purple-100 to-purple-50", border: "border-t-purple-500" },
  { tint: "from-rose-100 to-rose-50", border: "border-t-rose-500" },
  { tint: "from-amber-100 to-amber-50", border: "border-t-amber-500" },
  { tint: "from-indigo-100 to-indigo-50", border: "border-t-indigo-500" },
];

function Avatar({ name, color, url, size = 9 }: { name: string; color?: string; url?: string | null; size?: number }) {
  const initials = name.split(" ").map((p) => p[0]).slice(0, 2).join("").toUpperCase();
  return (
    <div
      style={{ width: `${size * 4}px`, height: `${size * 4}px`, backgroundColor: url ? undefined : color || "#94a3b8" }}
      className="rounded-full flex items-center justify-center text-white text-xs font-semibold shrink-0 overflow-hidden"
    >
      {url ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={url} alt={name} className="w-full h-full object-cover" />
      ) : (
        initials
      )}
    </div>
  );
}

export default function TeamsPage() {
  const { toast } = useToast();
  const { profile } = useStore();
  const isHR = profile.role === "hr_admin" || profile.role === "hr_director" || profile.role === "super_admin";

  const [teams, setTeams] = useState<Team[]>([]);
  const [loading, setLoading] = useState(true);

  const [createOpen, setCreateOpen] = useState(false);
  const [createForm, setCreateForm] = useState({ name: "", department: "", description: "", leadId: "" });
  const [saving, setSaving] = useState(false);

  const [manageId, setManageId] = useState<string | null>(null);
  const [manageTeam, setManageTeam] = useState<Team | null>(null);
  const [members, setMembers] = useState<Member[]>([]);
  const [manageLoading, setManageLoading] = useState(false);
  const [memberQuery, setMemberQuery] = useState("");
  const [busy, setBusy] = useState(false);

  const [employees, setEmployees] = useState<EmployeeOption[]>([]);
  const [deleteTarget, setDeleteTarget] = useState<Team | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/teams", { credentials: "include" });
      if (res.ok) {
        const data = await res.json();
        setTeams(data.teams || []);
      } else {
        setTeams([]);
      }
    } catch {
      setTeams([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    if (!isHR) return;
    fetch("/api/employees?pageSize=500", { credentials: "include" })
      .then((r) => (r.ok ? r.json() : { employees: [] }))
      .then((d) => setEmployees((d.employees || []).map((e: any) => ({ id: e.id, name: e.name, title: e.title, department: e.department }))))
      .catch(() => {});
  }, [isHR]);

  async function createTeam() {
    if (!createForm.name.trim()) return toast({ variant: "error", title: "Team name is required" });
    setSaving(true);
    const res = await fetch("/api/teams", {
      method: "POST",
      credentials: "include",
      headers: csrfHeaders(),
      body: JSON.stringify(createForm),
    });
    setSaving(false);
    if (res.ok) {
      toast({ variant: "success", title: "Team created" });
      setCreateOpen(false);
      setCreateForm({ name: "", department: "", description: "", leadId: "" });
      load();
    } else {
      const d = await res.json().catch(() => ({}));
      toast({ variant: "error", title: d.error || "Could not create team" });
    }
  }

  const openManage = useCallback(async (team: Team) => {
    setManageId(team.id);
    setManageTeam(team);
    setManageLoading(true);
    const res = await fetch(`/api/teams/${team.id}`, { credentials: "include" });
    if (res.ok) {
      const d = await res.json();
      setManageTeam(d.team);
      setMembers(d.members || []);
    }
    setManageLoading(false);
  }, []);

  async function addMember(userId: string) {
    if (!manageId) return;
    setBusy(true);
    const res = await fetch(`/api/teams/${manageId}/members`, {
      method: "POST",
      credentials: "include",
      headers: csrfHeaders(),
      body: JSON.stringify({ userId }),
    });
    setBusy(false);
    if (res.ok) {
      toast({ variant: "success", title: "Added to team" });
      openManage(manageTeam!);
      load();
    } else {
      toast({ variant: "error", title: "Could not add employee" });
    }
  }

  async function removeMember(userId: string) {
    if (!manageId) return;
    setBusy(true);
    const res = await fetch(`/api/teams/${manageId}/members?userId=${userId}`, {
      method: "DELETE",
      credentials: "include",
      headers: csrfHeaders(),
    });
    setBusy(false);
    if (res.ok) {
      openManage(manageTeam!);
      load();
    } else {
      toast({ variant: "error", title: "Could not remove employee" });
    }
  }

  async function setLead(userId: string) {
    if (!manageId) return;
    setBusy(true);
    const res = await fetch(`/api/teams/${manageId}`, {
      method: "PATCH",
      credentials: "include",
      headers: csrfHeaders(),
      body: JSON.stringify({ leadId: userId || null }),
    });
    setBusy(false);
    if (res.ok) {
      toast({ variant: "success", title: "Team lead updated" });
      openManage(manageTeam!);
      load();
    }
  }

  async function deleteTeam() {
    if (!deleteTarget) return;
    setBusy(true);
    const res = await fetch(`/api/teams/${deleteTarget.id}`, { method: "DELETE", credentials: "include", headers: csrfHeaders() });
    setBusy(false);
    if (res.ok) {
      toast({ variant: "success", title: "Team disbanded" });
      setDeleteTarget(null);
      if (manageId === deleteTarget.id) { setManageId(null); setManageTeam(null); }
      load();
    } else {
      toast({ variant: "error", title: "Could not disband team" });
    }
  }

  const memberIds = useMemo(() => new Set(members.map((m) => m.employee.id)), [members]);
  const addableEmployees = useMemo(
    () =>
      employees
        .filter((e) => !memberIds.has(e.id))
        .filter((e) => !memberQuery.trim() || e.name.toLowerCase().includes(memberQuery.toLowerCase()) || e.department.toLowerCase().includes(memberQuery.toLowerCase())),
    [employees, memberIds, memberQuery]
  );

  return (
    <AppShell>
      <div className="bg-white rounded-3xl p-6 shadow-premium ring-1 ring-slate-200 flex items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-purple-400 to-indigo-600 flex items-center justify-center shrink-0 shadow-[0_3px_8px_-2px_rgba(15,23,42,0.12)]">
            <UsersRound className="w-5 h-5 text-white" />
          </div>
          <div>
            <p className="text-sm text-slate-500">Teams</p>
            <p className="text-2xl font-bold text-slate-900">{teams.length}</p>
          </div>
        </div>
        {isHR && (
          <button
            onClick={() => setCreateOpen(true)}
            className="btn-press flex items-center gap-2 bg-blue-600 text-white text-sm font-semibold px-5 py-2.5 rounded-full hover:bg-blue-700"
          >
            <Plus className="w-4 h-4" /> New team
          </button>
        )}
      </div>

      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="bg-white rounded-3xl p-5 shadow-premium ring-1 ring-slate-200 space-y-3">
              <Skeleton className="h-4 w-2/3" />
              <Skeleton className="h-3 w-full" />
              <Skeleton className="h-3 w-1/2" />
            </div>
          ))}
        </div>
      ) : teams.length === 0 ? (
        <div className="bg-white rounded-3xl p-6 shadow-premium ring-1 ring-slate-200">
          <EmptyState
            icon={UsersRound}
            title="No teams yet"
            description={isHR ? "Create a team and start allocating employees into it." : "No teams have been set up yet."}
          />
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {teams.map((t, i) => {
            const palette = CARD_PALETTE[i % CARD_PALETTE.length];
            return (
              <div
                key={t.id}
                className={clsx(
                  "bg-gradient-to-br rounded-3xl p-5 shadow-premium ring-1 ring-slate-200/70 border-t-[3px] cursor-pointer hover:shadow-lg transition-shadow duration-150",
                  palette.tint,
                  palette.border
                )}
                onClick={() => openManage(t)}
              >
                <div className="flex items-start justify-between mb-3">
                  <div>
                    <p className="font-bold text-slate-900">{t.name}</p>
                    <p className="text-xs text-slate-500 mt-0.5">{t.department}</p>
                  </div>
                  <span className="text-xs font-semibold bg-white/70 text-slate-700 px-2.5 py-1 rounded-full shrink-0">
                    {t.memberCount} member{t.memberCount === 1 ? "" : "s"}
                  </span>
                </div>
                {t.description && <p className="text-xs text-slate-600 mb-3 line-clamp-2">{t.description}</p>}
                <div className="flex items-center gap-2 pt-2 border-t border-white/50">
                  {t.lead ? (
                    <>
                      <Avatar name={t.lead.name} color={t.lead.avatar_color} url={t.lead.avatar_url} size={6} />
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-slate-900 flex items-center gap-1 truncate">
                          <Crown className="w-3 h-3 text-amber-500 shrink-0" /> {t.lead.name}
                        </p>
                        <p className="text-[11px] text-slate-500 truncate">{t.lead.title}</p>
                      </div>
                    </>
                  ) : (
                    <p className="text-xs text-slate-500 italic">No lead assigned</p>
                  )}
                </div>
                {isHR && (
                  <div className="flex items-center justify-end gap-2 mt-3 pt-3 border-t border-white/50">
                    <button
                      onClick={(e) => { e.stopPropagation(); openManage(t); }}
                      className="text-xs font-medium text-slate-700 hover:text-blue-600 flex items-center gap-1"
                    >
                      <Pencil className="w-3 h-3" /> Manage
                    </button>
                    <button
                      onClick={(e) => { e.stopPropagation(); setDeleteTarget(t); }}
                      className="text-xs font-medium text-red-500 hover:text-red-600 flex items-center gap-1"
                    >
                      <Trash2 className="w-3 h-3" /> Disband
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {createOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-slate-900/40" onClick={() => setCreateOpen(false)} />
          <div className="relative bg-white rounded-3xl p-6 w-full max-w-md shadow-[0_6px_16px_rgba(15,23,42,0.07),0_1px_4px_rgba(15,23,42,0.05)] ring-1 ring-white/[0.08]">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
                <UsersRound className="w-4 h-4 text-blue-500" /> New team
              </h2>
              <button onClick={() => setCreateOpen(false)} className="w-8 h-8 rounded-full hover:bg-slate-100 flex items-center justify-center">
                <X className="w-4 h-4 text-slate-500" />
              </button>
            </div>
            <div className="space-y-3">
              <input
                value={createForm.name}
                onChange={(e) => setCreateForm((f) => ({ ...f, name: e.target.value }))}
                placeholder="Team name"
                className="w-full text-sm border border-slate-200 rounded-xl px-3 py-2.5 outline-none focus:border-blue-400"
              />
              <input
                value={createForm.department}
                onChange={(e) => setCreateForm((f) => ({ ...f, department: e.target.value }))}
                placeholder="Department (optional)"
                className="w-full text-sm border border-slate-200 rounded-xl px-3 py-2.5 outline-none focus:border-blue-400"
              />
              <textarea
                value={createForm.description}
                onChange={(e) => setCreateForm((f) => ({ ...f, description: e.target.value }))}
                placeholder="What does this team work on? (optional)"
                rows={2}
                className="w-full text-sm border border-slate-200 rounded-xl px-3 py-2.5 outline-none focus:border-blue-400 resize-none"
              />
              <select
                value={createForm.leadId}
                onChange={(e) => setCreateForm((f) => ({ ...f, leadId: e.target.value }))}
                className="w-full text-sm border border-slate-200 rounded-xl px-3 py-2.5 outline-none focus:border-blue-400 bg-white"
              >
                <option value="">No team lead yet</option>
                {employees.map((e) => (
                  <option key={e.id} value={e.id}>{e.name} — {e.title}</option>
                ))}
              </select>
            </div>
            <div className="flex items-center justify-end gap-2 mt-5 pt-4 border-t border-slate-200">
              <button onClick={() => setCreateOpen(false)} className="text-sm font-medium text-slate-500 hover:text-slate-700 px-4 py-2">Cancel</button>
              <button
                disabled={saving}
                onClick={createTeam}
                className="btn-press flex items-center gap-2 bg-blue-600 text-white text-sm font-semibold px-5 py-2.5 rounded-full hover:bg-blue-700 disabled:opacity-50"
              >
                {saving && <Loader2 className="w-4 h-4 animate-spin" />} Create team
              </button>
            </div>
          </div>
        </div>
      )}

      {manageId && manageTeam && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-slate-900/40" onClick={() => { setManageId(null); setManageTeam(null); }} />
          <div className="relative bg-white rounded-3xl p-6 w-full max-w-2xl shadow-[0_6px_16px_rgba(15,23,42,0.07),0_1px_4px_rgba(15,23,42,0.05)] ring-1 ring-white/[0.08] max-h-[85vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-1">
              <h2 className="text-lg font-bold text-slate-900">{manageTeam.name}</h2>
              <button onClick={() => { setManageId(null); setManageTeam(null); }} className="w-8 h-8 rounded-full hover:bg-slate-100 flex items-center justify-center">
                <X className="w-4 h-4 text-slate-500" />
              </button>
            </div>
            <p className="text-xs text-slate-500 mb-4">{manageTeam.department}{manageTeam.description ? ` · ${manageTeam.description}` : ""}</p>

            {isHR && (
              <div className="mb-4">
                <label className="text-xs font-semibold text-slate-500 mb-1.5 block">Team lead</label>
                <select
                  disabled={busy}
                  value={manageTeam.lead_id || ""}
                  onChange={(e) => setLead(e.target.value)}
                  className="w-full text-sm border border-slate-200 rounded-xl px-3 py-2.5 outline-none focus:border-blue-400 bg-white"
                >
                  <option value="">No team lead</option>
                  {employees.map((e) => (
                    <option key={e.id} value={e.id}>{e.name} — {e.title}</option>
                  ))}
                </select>
              </div>
            )}

            <p className="text-xs font-semibold text-slate-500 mb-2">Members ({members.length})</p>
            {manageLoading ? (
              <div className="space-y-2">
                {Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-10 w-full rounded-xl" />)}
              </div>
            ) : members.length === 0 ? (
              <p className="text-xs text-slate-500 italic mb-3">No employees assigned yet.</p>
            ) : (
              <div className="space-y-1.5 mb-4">
                {members.map((m) => (
                  <div key={m.employee.id} className="flex items-center justify-between gap-3 p-2.5 rounded-xl border border-slate-100">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <Avatar name={m.employee.name} color={m.employee.avatar_color} url={m.employee.avatar_url} size={7} />
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-slate-900 truncate">{m.employee.name}</p>
                        <p className="text-xs text-slate-500 truncate">{m.employee.title} · {m.employee.department}</p>
                      </div>
                    </div>
                    {isHR && (
                      <button
                        disabled={busy}
                        onClick={() => removeMember(m.employee.id)}
                        className="text-xs font-medium text-red-500 hover:text-red-600 flex items-center gap-1 shrink-0 disabled:opacity-50"
                      >
                        <UserMinus className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}

            {isHR && (
              <>
                <div className="flex items-center gap-2.5 rounded-full border border-slate-200 px-4 py-2 mb-2">
                  <Search className="w-4 h-4 text-slate-400 shrink-0" />
                  <input
                    value={memberQuery}
                    onChange={(e) => setMemberQuery(e.target.value)}
                    placeholder="Search employees to add..."
                    className="text-sm text-slate-700 outline-none flex-1"
                  />
                </div>
                <div className="max-h-40 overflow-y-auto space-y-1">
                  {addableEmployees.slice(0, 30).map((e) => (
                    <button
                      key={e.id}
                      disabled={busy}
                      onClick={() => addMember(e.id)}
                      className="w-full flex items-center justify-between gap-2 text-left px-3 py-2 rounded-xl hover:bg-blue-50 text-sm disabled:opacity-50"
                    >
                      <span className="text-slate-700">{e.name} <span className="text-slate-400">· {e.title}</span></span>
                      <Plus className="w-3.5 h-3.5 text-blue-500 shrink-0" />
                    </button>
                  ))}
                  {addableEmployees.length === 0 && <p className="text-xs text-slate-400 italic px-3 py-2">No matching employees.</p>}
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-slate-900/40" onClick={() => setDeleteTarget(null)} />
          <div className="relative bg-white rounded-3xl p-6 w-full max-w-sm shadow-[0_6px_16px_rgba(15,23,42,0.07),0_1px_4px_rgba(15,23,42,0.05)] ring-1 ring-white/[0.08]">
            <h2 className="text-lg font-bold text-slate-900 mb-2">Disband {deleteTarget.name}?</h2>
            <p className="text-xs text-slate-500 mb-4">This removes the team and all its member assignments. Employees themselves aren&apos;t affected.</p>
            <div className="flex items-center justify-end gap-2">
              <button onClick={() => setDeleteTarget(null)} className="text-sm font-medium text-slate-500 hover:text-slate-700 px-4 py-2">Cancel</button>
              <button
                disabled={busy}
                onClick={deleteTeam}
                className="btn-press flex items-center gap-2 bg-red-600 text-white text-sm font-semibold px-5 py-2.5 rounded-full hover:bg-red-700 disabled:opacity-50"
              >
                {busy && <Loader2 className="w-4 h-4 animate-spin" />} Disband
              </button>
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}
