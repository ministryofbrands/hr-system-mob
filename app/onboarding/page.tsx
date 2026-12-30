"use client";

import { useEffect, useState } from "react";
import { UserPlus, CheckCircle2, Circle, PartyPopper, Hourglass, ClipboardCheck, Key, Award } from "lucide-react";
import AppShell from "@/components/AppShell";
import { Skeleton } from "@/components/ui/Skeleton";
import EmptyState from "@/components/ui/EmptyState";
import { useToast } from "@/components/ui/Toast";
import { csrfHeaders } from "@/lib/csrf-client";
import clsx from "clsx";
import MetricCard from "@/components/MetricCard";
import MiniBarChart from "@/components/charts/MiniBarChart";
import OfferLetterModal from "@/components/OfferLetterModal";

type ChecklistItem = { item: string; done: boolean };
type OnboardingCase = {
  id: string;
  user_id: string;
  checklist: ChecklistItem[];
  status: "in_progress" | "completed";
  created_at: string;
  employee: { id?: string; name: string; email: string; department: string; title: string } | null;
};

export default function OnboardingPage() {
  const { toast } = useToast();
  const [cases, setCases] = useState<OnboardingCase[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [selectedOfferCase, setSelectedOfferCase] = useState<OnboardingCase | null>(null);

  async function load() {
    setLoading(true);
    try {
      const res = await fetch("/api/onboarding", { credentials: "include" });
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
  }, []);

  async function toggleItem(c: OnboardingCase, index: number) {
    const checklist = c.checklist.map((it, i) => (i === index ? { ...it, done: !it.done } : it));
    setBusyId(c.id);
    await fetch(`/api/onboarding/${c.id}`, {
      method: "PATCH",
      credentials: "include",
      headers: csrfHeaders(),
      body: JSON.stringify({ checklist }),
    });
    setBusyId(null);
    load();
  }

  async function markAllDone(c: OnboardingCase) {
    const checklist = c.checklist.map((it) => ({ ...it, done: true }));
    setBusyId(c.id);
    await fetch(`/api/onboarding/${c.id}`, {
      method: "PATCH",
      credentials: "include",
      headers: csrfHeaders(),
      body: JSON.stringify({ checklist }),
    });
    setBusyId(null);
    load();
  }

  async function complete(c: OnboardingCase) {
    setBusyId(c.id);

    // Automatically mark all remaining checklist items as done
    const checklist = c.checklist.map((it) => ({ ...it, done: true }));

    const res = await fetch(`/api/onboarding/${c.id}`, {
      method: "PATCH",
      credentials: "include",
      headers: csrfHeaders(),
      body: JSON.stringify({ checklist, complete: true }),
    });
    setBusyId(null);
    if (res.ok) {
      toast({ variant: "success", title: "Onboarding completed!", description: `${c.employee?.name || "The new hire"} is all set up — welcome aboard!` });
    } else {
      toast({ variant: "error", title: "Couldn't complete onboarding" });
    }
    load();
  }

  const inProgress = cases.filter((c) => c.status === "in_progress");
  const completed = cases.filter((c) => c.status === "completed");
  const avgChecklist = inProgress.length
    ? Math.round(
        inProgress.reduce((sum, c) => sum + (c.checklist.length ? (c.checklist.filter((i) => i.done).length / c.checklist.length) * 100 : 0), 0) /
          inProgress.length
      )
    : 0;
  const checklistChart = inProgress.map((c) => ({
    label: (c.employee?.name || "Employee").split(" ")[0],
    value: c.checklist.length ? Math.round((c.checklist.filter((i) => i.done).length / c.checklist.length) * 100) : 0,
  }));

  return (
    <AppShell>
      <div className="bg-gradient-to-r from-[#1e3a5f] to-[#274c77] text-white rounded-xl p-5 shadow-xs flex items-center justify-between flex-wrap gap-4">
        <div className="flex items-center gap-3.5">
          <div className="w-10 h-10 rounded-lg bg-white/10 border border-white/15 flex items-center justify-center shrink-0 text-blue-100">
            <UserPlus className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-lg font-bold text-white">Onboarding</h1>
            <p className="text-xs text-blue-100/80">Track new hire setup checklists and offer letters</p>
          </div>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <a
            href="/employees?action=onboard_nofp"
            className="flex items-center gap-1.5 bg-white text-[#1e3a5f] hover:bg-blue-50 text-xs font-semibold px-4 py-2 rounded-lg transition-colors shrink-0"
          >
            <UserPlus className="w-3.5 h-3.5" />
            <span>Onboard Employee</span>
          </a>
          <a
            href="/credentials"
            className="flex items-center gap-1.5 bg-white/15 hover:bg-white/25 border border-white/20 text-white text-xs font-semibold px-4 py-2 rounded-lg transition-colors shrink-0"
          >
            <Key className="w-3.5 h-3.5 text-blue-100" />
            <span>Credentials</span>
          </a>
        </div>
      </div>

      {!loading && cases.length > 0 && (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <MetricCard
              label="In progress"
              value={String(inProgress.length)}
              sub="New hires being set up"
              delta={inProgress.length > 0 ? "Active" : "None active"}
              progress={inProgress.length > 0 ? 100 : 0}
              gradient="bg-slate-700"
              tint="bg-slate-100"
              icon={Hourglass}
            />
            <MetricCard
              label="Completed"
              value={String(completed.length)}
              sub="All time"
              delta="Completed"
              progress={cases.length ? (completed.length / cases.length) * 100 : 0}
              gradient="bg-emerald-600"
              tint="bg-emerald-50"
              icon={CheckCircle2}
            />
            <MetricCard
              label="Avg. checklist progress"
              value={`${avgChecklist}%`}
              sub="Across active cases"
              delta={avgChecklist >= 75 ? "Nearly done" : "In motion"}
              progress={avgChecklist}
              gradient="bg-blue-600"
              tint="bg-blue-50"
              icon={ClipboardCheck}
            />
          </div>

          {checklistChart.length > 0 && (
            <div className="bg-white rounded-xl p-5 shadow-xs border border-slate-200">
              <p className="text-sm font-semibold text-slate-900 mb-0.5 flex items-center gap-2">
                <ClipboardCheck className="w-4 h-4 text-slate-500" /> Checklist Completion by New Hire
              </p>
              <p className="text-xs text-slate-500 mb-3">In-progress onboarding cases, percent complete</p>
              <MiniBarChart data={checklistChart} height={220} valueFormatter={(v) => `${v}%`} />
            </div>
          )}
        </>
      )}

      {loading ? (
        <div className="space-y-4">
          {Array.from({ length: 2 }).map((_, i) => (
            <div key={i} className="bg-white rounded-xl p-5 shadow-xs border border-slate-200 space-y-4">
              <div className="flex items-center justify-between">
                <div className="space-y-2">
                  <Skeleton className="h-3.5 w-40" />
                  <Skeleton className="h-3 w-56" />
                </div>
                <Skeleton className="h-5 w-24 rounded-md" />
              </div>
              <div className="space-y-2">
                <Skeleton className="h-3 w-full" />
                <Skeleton className="h-3 w-5/6" />
                <Skeleton className="h-3 w-2/3" />
              </div>
              <Skeleton className="h-8 w-52 rounded-lg" />
            </div>
          ))}
        </div>
      ) : cases.length === 0 ? (
        <div className="bg-white rounded-xl p-6 shadow-xs border border-slate-200">
          <EmptyState
            icon={PartyPopper}
            title="No onboarding cases"
            description="A checklist is created automatically when a new employee is onboarded."
            action={
              <a
                href="/employees?action=onboard_nofp"
                className="inline-flex items-center gap-1.5 bg-[#1e3a5f] hover:bg-[#274c77] text-white text-xs font-semibold px-4 py-2 rounded-lg transition-colors"
              >
                <UserPlus className="w-3.5 h-3.5" />
                <span>Onboard New Employee</span>
              </a>
            }
          />
        </div>
      ) : (
        <div className="space-y-4">
          {inProgress.map((c) => (
            <div
              key={c.id}
              className="bg-white rounded-xl p-5 shadow-xs border border-slate-200"
            >
              <div className="flex items-center justify-between flex-wrap gap-3 pb-3 mb-3 border-b border-slate-100">
                <div>
                  <p className="text-sm font-semibold text-slate-900">{c.employee?.name}</p>
                  <p className="text-xs text-slate-500">{c.employee?.title} · {c.employee?.department}</p>
                </div>
                <span className="text-[11px] font-medium px-2.5 py-0.5 rounded-md bg-amber-50 text-amber-700 border border-amber-200">
                  In progress
                </span>
              </div>
              <div className="space-y-1.5 mb-4">
                {c.checklist.map((item, idx) => (
                  <button
                    key={idx}
                    onClick={() => toggleItem(c, idx)}
                    disabled={busyId === c.id}
                    className="w-full flex items-center gap-2.5 text-left px-3 py-2 rounded-lg bg-slate-50/70 hover:bg-slate-100 border border-slate-200/80 transition-colors duration-150 disabled:opacity-50 cursor-pointer"
                  >
                    {item.done ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                    ) : (
                      <Circle className="w-4 h-4 text-slate-400 shrink-0" />
                    )}
                    <span className={clsx("text-xs font-medium", item.done ? "text-slate-400 line-through" : "text-slate-700")}>
                      {item.item}
                    </span>
                  </button>
                ))}
              </div>
              <div className="flex items-center gap-2 pt-3 border-t border-slate-100 flex-wrap">
                <button
                  onClick={() => complete(c)}
                  disabled={busyId === c.id}
                  className="text-xs font-semibold bg-[#1e3a5f] hover:bg-[#274c77] text-white px-4 py-2 rounded-lg transition-colors cursor-pointer flex items-center gap-1.5 disabled:opacity-50"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" /> Complete Onboarding
                </button>
                <button
                  onClick={() => setSelectedOfferCase(c)}
                  className="text-xs font-medium bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 px-3.5 py-2 rounded-lg transition-colors cursor-pointer flex items-center gap-1.5"
                >
                  <Award className="w-3.5 h-3.5 text-slate-500" /> View Offer Letter
                </button>
                <button
                  onClick={() => markAllDone(c)}
                  disabled={busyId === c.id}
                  className="text-xs font-medium bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 px-3.5 py-2 rounded-lg transition-colors cursor-pointer flex items-center gap-1.5 disabled:opacity-50"
                >
                  <ClipboardCheck className="w-3.5 h-3.5 text-slate-500" /> Select All
                </button>
              </div>
            </div>
          ))}

          {completed.length > 0 && (
            <div className="bg-white rounded-xl p-5 shadow-xs border border-slate-200">
              <p className="text-sm font-semibold text-slate-900 mb-3">Completed</p>
              <div className="divide-y divide-slate-100">
                {completed.map((c) => (
                  <div key={c.id} className="flex items-center justify-between text-xs py-2.5">
                    <div>
                      <span className="font-medium text-slate-900">{c.employee?.name}</span>
                      <span className="text-slate-500 ml-1.5">· {c.employee?.title}</span>
                    </div>
                    <button
                      onClick={() => setSelectedOfferCase(c)}
                      className="px-3 py-1 rounded-lg bg-slate-50 hover:bg-slate-100 text-slate-700 text-xs font-medium flex items-center gap-1.5 border border-slate-200 cursor-pointer"
                    >
                      <Award className="w-3.5 h-3.5 text-slate-500" /> Offer Letter
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* OFFBOARDING / ONBOARDING OFFER LETTER MODAL */}
      {selectedOfferCase && (
        <OfferLetterModal
          isOpen={!!selectedOfferCase}
          onClose={() => setSelectedOfferCase(null)}
          employeeData={{
            id: selectedOfferCase.user_id,
            name: selectedOfferCase.employee?.name || "Employee Name",
            email: selectedOfferCase.employee?.email || "employee@company.com",
            title: selectedOfferCase.employee?.title || "Software Developer",
            department: selectedOfferCase.employee?.department || "Engineering",
            dateOfJoining: (selectedOfferCase.created_at || "").slice(0, 10),
          }}
        />
      )}
    </AppShell>
  );
}
