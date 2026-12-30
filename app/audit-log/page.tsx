"use client";

import { useCallback, useEffect, useState } from "react";
import { ScrollText, Download, ChevronDown, ChevronLeft, ChevronRight, SearchX } from "lucide-react";
import AppShell from "@/components/AppShell";
import { SkeletonRows } from "@/components/ui/Skeleton";
import EmptyState from "@/components/ui/EmptyState";
import { colorForName } from "@/lib/avatarColor";
import clsx from "clsx";

type Log = {
  id: string;
  actor_name: string;
  action: string;
  target: string;
  meta: Record<string, unknown> | null;
  diff: { before?: Record<string, unknown>; after?: Record<string, unknown> } | null;
  created_at: string;
};

const ACTION_COLOR: Record<string, string> = {
  login: "bg-slate-100 text-slate-600",
  "leave.approved": "bg-emerald-50 text-emerald-700",
  "leave.rejected": "bg-red-50 text-red-700",
  "employee.create": "bg-blue-50 text-blue-700",
  "employee.approve": "bg-emerald-50 text-emerald-700",
  "employee.reject": "bg-red-50 text-red-700",
  "employee.update": "bg-blue-50 text-blue-700",
  "employee.archive": "bg-slate-800 text-white",
  "employee.restore": "bg-emerald-50 text-emerald-700",
  "employee.bulk_import": "bg-indigo-50 text-indigo-700",
  "employee.offboard.start": "bg-amber-50 text-amber-700",
  "employee.offboard.complete": "bg-slate-800 text-white",
  "payroll.auto_sync": "bg-purple-50 text-purple-700",
  "payroll.bulk_sync": "bg-purple-50 text-purple-700",
  "permissions.role_update": "bg-fuchsia-50 text-fuchsia-700",
  "permissions.user_override": "bg-fuchsia-50 text-fuchsia-700",
  "audit.export": "bg-slate-100 text-slate-600",
};

const PAGE_SIZE = 50;

function DiffRow({ label, before, after }: { label: string; before: unknown; after: unknown }) {
  const changed = JSON.stringify(before) !== JSON.stringify(after);
  return (
    <div className="flex items-start justify-between gap-4 py-1.5 text-xs">
      <span className="text-slate-500 w-28 shrink-0">{label}</span>
      <div className="flex-1 flex items-center gap-2 min-w-0">
        <span className={clsx("truncate", changed ? "text-red-500 line-through" : "text-slate-500")}>{String(before ?? "—")}</span>
        {changed && (
          <>
            <span className="text-slate-600">→</span>
            <span className="text-emerald-600 font-medium truncate">{String(after ?? "—")}</span>
          </>
        )}
      </div>
    </div>
  );
}

function DiffView({ log }: { log: Log }) {
  const before = log.diff?.before || (log.meta?.before as Record<string, unknown>) || null;
  const after = log.diff?.after || (log.meta?.after as Record<string, unknown>) || null;

  if (!before && !after) {
    return (
      <pre className="text-xs text-slate-500 bg-slate-50 rounded-xl p-3 overflow-x-auto whitespace-pre-wrap">
        {JSON.stringify(log.meta || {}, null, 2)}
      </pre>
    );
  }
  const keys = Array.from(new Set([...Object.keys(before || {}), ...Object.keys(after || {})]));
  return (
    <div className="bg-slate-50 rounded-xl p-3">
      {keys.map((k) => (
        <DiffRow key={k} label={k} before={before?.[k]} after={after?.[k]} />
      ))}
    </div>
  );
}

export default function AuditLogPage() {
  const [logs, setLogs] = useState<Log[]>([]);
  const [actions, setActions] = useState<string[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [expanded, setExpanded] = useState<string | null>(null);

  const [actionFilter, setActionFilter] = useState("");
  const [actorFilter, setActorFilter] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [page, setPage] = useState(1);

  const buildParams = useCallback(() => {
    const p = new URLSearchParams();
    if (actionFilter) p.set("action", actionFilter);
    if (actorFilter) p.set("actor", actorFilter);
    if (from) p.set("from", from);
    if (to) p.set("to", to);
    p.set("page", String(page));
    p.set("pageSize", String(PAGE_SIZE));
    return p;
  }, [actionFilter, actorFilter, from, to, page]);

  const load = useCallback(async () => {
    setLoading(true);
    const res = await fetch(`/api/audit?${buildParams()}`, { credentials: "include" });
    if (res.ok) {
      const data = await res.json();
      setLogs(data.logs || []);
      setTotal(data.total || 0);
      setActions(data.actions || []);
    }
    setLoading(false);
  }, [buildParams]);

  useEffect(() => { load(); }, [load]);
  useEffect(() => { setPage(1); }, [actionFilter, actorFilter, from, to]);

  async function exportCSV() {
    const p = buildParams();
    p.set("format", "csv");
    p.delete("page");
    p.delete("pageSize");
    const res = await fetch(`/api/audit?${p}`, { credentials: "include" });
    if (!res.ok) return;
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `audit-log-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return (
    <AppShell>
      <div className="bg-white rounded-3xl p-6 shadow-premium ring-1 ring-slate-200 flex items-center justify-between flex-wrap gap-4">
        <div className="flex items-center gap-4">
          <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-slate-700 to-slate-900 flex items-center justify-center shrink-0 shadow-[0_3px_8px_-2px_rgba(15,23,42,0.12)]">
            <ScrollText className="w-5 h-5 text-white" />
          </div>
          <div>
            <p className="text-lg font-bold text-slate-900">Audit log</p>
            <p className="text-sm text-slate-500">Every sensitive action, recorded automatically</p>
          </div>
        </div>
        <button onClick={exportCSV} className="btn-press flex items-center gap-1.5 text-xs font-semibold px-3 py-2 rounded-full border border-slate-200 text-slate-600 hover:bg-slate-50">
          <Download className="w-3.5 h-3.5" /> Export CSV
        </button>
      </div>

      <div className="bg-white rounded-3xl p-6 shadow-premium ring-1 ring-slate-200">
        <div className="flex items-center gap-2 flex-wrap mb-4">
          <select value={actionFilter} onChange={(e) => setActionFilter(e.target.value)} className="text-xs border border-slate-200 rounded-full px-3 py-2 outline-none focus:border-blue-400">
            <option value="">All actions</option>
            {actions.map((a) => <option key={a} value={a}>{a}</option>)}
          </select>
          <input
            value={actorFilter}
            onChange={(e) => setActorFilter(e.target.value)}
            placeholder="Filter by actor name…"
            className="text-xs border border-slate-200 rounded-full px-3 py-2 outline-none focus:border-blue-400 w-48"
          />
          <div className="flex items-center gap-1.5">
            <label className="text-[11px] text-slate-500">From</label>
            <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className="text-xs border border-slate-200 rounded-full px-3 py-1.5 outline-none focus:border-blue-400" />
          </div>
          <div className="flex items-center gap-1.5">
            <label className="text-[11px] text-slate-500">To</label>
            <input type="date" value={to} onChange={(e) => setTo(e.target.value)} className="text-xs border border-slate-200 rounded-full px-3 py-1.5 outline-none focus:border-blue-400" />
          </div>
          {(actionFilter || actorFilter || from || to) && (
            <button
              onClick={() => { setActionFilter(""); setActorFilter(""); setFrom(""); setTo(""); }}
              className="text-xs font-medium text-slate-500 hover:text-slate-600"
            >
              Clear filters
            </button>
          )}
        </div>

        {loading ? (
          <SkeletonRows count={6} />
        ) : logs.length === 0 ? (
          <EmptyState
            icon={SearchX}
            title="No activity matches these filters"
            description="Try widening the date range or clearing filters to see more history."
          />
        ) : (
          <div className="space-y-2">
            {logs.map((l) => {
              const open = expanded === l.id;
              const hasDetail = l.meta && Object.keys(l.meta).length > 0;
              return (
                <div key={l.id} className="relative rounded-2xl border border-slate-200 overflow-hidden">
                  <span
                    className="absolute left-0 top-0 bottom-0 w-[3px]"
                    style={{ backgroundColor: colorForName(l.actor_name) }}
                  />
                  <button
                    onClick={() => hasDetail && setExpanded(open ? null : l.id)}
                    className={clsx("w-full flex items-center justify-between gap-4 p-4 pl-5 text-left", hasDetail && "cursor-pointer")}
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-slate-900">
                        {l.actor_name} <span className="text-slate-500 font-normal">— {l.target}</span>
                      </p>
                      <p className="text-xs text-slate-500 mt-0.5">{new Date(l.created_at).toLocaleString()}</p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className={`text-xs font-medium px-2.5 py-1 rounded-full ${ACTION_COLOR[l.action] || "bg-slate-100 text-slate-600"}`}>
                        {l.action}
                      </span>
                      {hasDetail && <ChevronDown className={clsx("w-3.5 h-3.5 text-slate-500 transition-transform", open && "rotate-180")} />}
                    </div>
                  </button>
                  {open && hasDetail && (
                    <div className="px-4 pb-4">
                      <DiffView log={l} />
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {total > PAGE_SIZE && (
          <div className="flex items-center justify-between mt-4 pt-4 border-t border-slate-100">
            <p className="text-xs text-slate-500">Showing {(page - 1) * PAGE_SIZE + 1}–{Math.min(page * PAGE_SIZE, total)} of {total}</p>
            <div className="flex items-center gap-2">
              <button disabled={page <= 1} onClick={() => setPage((p) => p - 1)} className="btn-press w-8 h-8 rounded-full border border-slate-200 flex items-center justify-center disabled:opacity-30 hover:bg-slate-50">
                <ChevronLeft className="w-4 h-4" />
              </button>
              <span className="text-xs text-slate-500">Page {page} of {totalPages}</span>
              <button disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)} className="btn-press w-8 h-8 rounded-full border border-slate-200 flex items-center justify-center disabled:opacity-30 hover:bg-slate-50">
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}
      </div>
    </AppShell>
  );
}
