"use client";

import { useCallback, useEffect, useState } from "react";
import { Contact, Check, XCircle, CalendarDays, Clock, Target, UsersRound } from "lucide-react";
import AppShell from "@/components/AppShell";
import { Skeleton, SkeletonRows } from "@/components/ui/Skeleton";
import EmptyState from "@/components/ui/EmptyState";
import { useToast } from "@/components/ui/Toast";
import { csrfHeaders } from "@/lib/csrf-client";
import clsx from "clsx";

type Report = {
  id: string; name: string; email: string; title: string; department: string;
  account_status: string; avatar_color: string; avatar_url: string | null;
  leave_annual: number; leave_casual: number; leave_medical: number;
};

type PendingLeave = { id: string; user_id: string; type: string; from_date: string; to_date: string; days: number; reason: string; status: string; created_at: string };

const ATTENDANCE_BADGE: Record<string, string> = {
  Present: "bg-emerald-50 text-emerald-700",
  Late: "bg-amber-50 text-amber-700",
  Absent: "bg-red-50 text-red-700",
  "On Leave": "bg-slate-100 text-slate-600",
};

// Same tint/border language as the dashboard MetricCards — cycled by
// position so "Your team" reads as one cohesive, colorful set rather than
// a plain white list, per person-specific avatar_color still marking
// identity via the accent bar and initials circle.
const CARD_PALETTE = [
  { tint: "from-blue-100 to-blue-50", border: "border-t-blue-500" },
  { tint: "from-emerald-100 to-emerald-50", border: "border-t-emerald-500" },
  { tint: "from-purple-100 to-purple-50", border: "border-t-purple-500" },
  { tint: "from-rose-100 to-rose-50", border: "border-t-rose-500" },
  { tint: "from-amber-100 to-amber-50", border: "border-t-amber-500" },
  { tint: "from-indigo-100 to-indigo-50", border: "border-t-indigo-500" },
];

export default function TeamPage() {
  const { toast } = useToast();
  const [reports, setReports] = useState<Report[]>([]);
  const [pendingLeave, setPendingLeave] = useState<PendingLeave[]>([]);
  const [attendance, setAttendance] = useState<Record<string, { status: string; check_in: string | null; check_out: string | null }>>({});
  const [goals, setGoals] = useState<Record<string, { total: number; done: number; avgProgress: number }>>({});
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    const res = await fetch("/api/team", { credentials: "include" });
    if (res.ok) {
      const data = await res.json();
      setReports(data.reports);
      setPendingLeave(data.pendingLeave);
      setAttendance(data.todayAttendance);
      setGoals(data.goalsSummary);
    }
    setLoading(false);
  }, []);

  useEffect(() => { load(); }, [load]);

  async function review(id: string, status: "Approved" | "Rejected") {
    setBusyId(id);
    const res = await fetch(`/api/leave/${id}`, {
      method: "PATCH",
      credentials: "include",
      headers: csrfHeaders(),
      body: JSON.stringify({ status }),
    });
    setBusyId(null);
    if (res.ok) {
      toast({
        variant: status === "Approved" ? "success" : "info",
        title: status === "Approved" ? "Leave request approved" : "Leave request rejected",
      });
    } else {
      toast({ variant: "error", title: "Couldn't update this request" });
    }
    load();
  }

  const nameFor = (userId: string) => reports.find((r) => r.id === userId)?.name || "Someone";
  const colorFor = (userId: string) => reports.find((r) => r.id === userId)?.avatar_color || "#94a3b8";

  return (
    <AppShell>
      <div className="bg-white rounded-3xl p-6 shadow-premium ring-1 ring-slate-200 flex items-center gap-4">
        <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-teal-400 to-cyan-600 flex items-center justify-center shrink-0 shadow-[0_3px_8px_-2px_rgba(15,23,42,0.12)]">
          <Contact className="w-5 h-5 text-white" />
        </div>
        <div>
          <p className="text-sm text-slate-500">Direct reports</p>
          <p className="text-2xl font-bold text-slate-900">{reports.length}</p>
        </div>
      </div>

      {loading ? (
        <div className="bg-white rounded-3xl p-6 shadow-premium ring-1 ring-slate-200">
          <Skeleton className="h-3.5 w-28 mb-4" />
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 3 }).map((_, i) => (
              <div key={i} className="rounded-2xl border border-slate-100 p-4 space-y-3">
                <div className="flex items-center gap-3">
                  <Skeleton className="w-9 h-9 rounded-full shrink-0" />
                  <div className="flex-1 space-y-2">
                    <Skeleton className="h-3 w-3/4" />
                    <Skeleton className="h-2.5 w-1/2" />
                  </div>
                </div>
                <Skeleton className="h-2.5 w-2/3" />
                <Skeleton className="h-2.5 w-1/2" />
              </div>
            ))}
          </div>
        </div>
      ) : reports.length === 0 ? (
        <div className="bg-white rounded-3xl p-6 shadow-premium ring-1 ring-slate-200">
          <EmptyState
            icon={UsersRound}
            title="No direct reports yet"
            description="Ask HR to set you as someone's manager on the Employees page, and they'll show up here."
          />
        </div>
      ) : (
        <>
          {pendingLeave.length > 0 && (
            <div className="bg-white rounded-3xl p-6 shadow-premium ring-1 ring-slate-200 border-2 border-amber-500/25">
              <p className="font-semibold text-slate-900 mb-1 flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-amber-500" />
                Pending leave approvals ({pendingLeave.length})
              </p>
              <p className="text-xs text-slate-500 mb-4">Leave requests from your team awaiting your decision</p>
              <div className="space-y-2">
                {pendingLeave.map((r) => (
                  <div key={r.id} className="relative flex items-center justify-between gap-4 p-4 pl-5 rounded-2xl border border-slate-200 flex-wrap overflow-hidden">
                    <span className="absolute left-0 top-0 bottom-0 w-[3px]" style={{ backgroundColor: colorFor(r.user_id) }} />
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900">{nameFor(r.user_id)} · {r.type} leave</p>
                      <p className="text-xs text-slate-500">{r.from_date} → {r.to_date} · {r.days} day{r.days > 1 ? "s" : ""} · {r.reason}</p>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        disabled={busyId === r.id}
                        onClick={() => review(r.id, "Approved")}
                        aria-label="Approve"
                        className="btn-press w-8 h-8 rounded-full hover:bg-emerald-50 flex items-center justify-center transition-colors duration-150 group disabled:opacity-50"
                      >
                        <Check className="w-4 h-4 text-slate-500 group-hover:text-emerald-600" />
                      </button>
                      <button
                        disabled={busyId === r.id}
                        onClick={() => review(r.id, "Rejected")}
                        aria-label="Reject"
                        className="btn-press w-8 h-8 rounded-full hover:bg-red-50 flex items-center justify-center transition-colors duration-150 group disabled:opacity-50"
                      >
                        <XCircle className="w-4 h-4 text-slate-500 group-hover:text-red-500" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="bg-white rounded-3xl p-6 shadow-premium ring-1 ring-slate-200">
            <p className="font-semibold text-slate-900 mb-4">Your team</p>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {reports.map((r, i) => {
                const att = attendance[r.id];
                const g = goals[r.id] || { total: 0, done: 0, avgProgress: 0 };
                const palette = CARD_PALETTE[i % CARD_PALETTE.length];
                return (
                  <div
                    key={r.id}
                    className={clsx(
                      "relative rounded-2xl p-4 pt-[18px] shadow-[0_3px_10px_-4px_rgba(15,23,42,0.12)] ring-1 ring-slate-200/70 border-t-[3px] bg-gradient-to-br",
                      palette.tint,
                      palette.border
                    )}
                  >
                    <div className="flex items-center gap-3 mb-3">
                      <div
                        className="w-9 h-9 rounded-full flex items-center justify-center text-white text-xs font-bold shrink-0 shadow-[0_3px_8px_-2px_rgba(15,23,42,0.12)]"
                        style={{ backgroundColor: r.avatar_color }}
                      >
                        {r.name.split(" ").map((p) => p[0]).slice(0, 2).join("")}
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-slate-900 truncate">{r.name}</p>
                        <p className="text-xs text-slate-700 truncate">{r.title} · {r.department}</p>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 text-xs mb-2">
                      <Clock className="w-3.5 h-3.5 text-slate-600" />
                      <span className={clsx("font-medium px-2 py-0.5 rounded-full", ATTENDANCE_BADGE[att?.status || ""] || "bg-slate-100 text-slate-600")}>
                        {att?.status || "No record today"}
                      </span>
                    </div>

                    <div className="flex items-center gap-1.5 text-xs mb-2 text-slate-700">
                      <CalendarDays className="w-3.5 h-3.5 text-slate-600" />
                      {r.leave_annual + r.leave_casual + r.leave_medical} leave days left
                    </div>

                    <div className="flex items-center gap-1.5 text-xs text-slate-700">
                      <Target className="w-3.5 h-3.5 text-slate-600" />
                      {g.total === 0 ? "No goals set" : `${g.done}/${g.total} goals done · ${g.avgProgress}% avg progress`}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </>
      )}
    </AppShell>
  );
}
