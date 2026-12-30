"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Landmark,
  TrendingUp,
  Calculator,
  BadgeCheck,
  Check,
  XCircle,
  Loader2,
  Plus,
  X,
  Trash2,
  GraduationCap,
  AlertTriangle,
  Wallet,
  Users,
  Clock3,
} from "lucide-react";
import AppShell from "@/components/AppShell";
import EmptyState from "@/components/ui/EmptyState";
import { SkeletonRows } from "@/components/ui/Skeleton";
import { useToast } from "@/components/ui/Toast";
import { useStore } from "@/lib/store";
import { csrfHeaders } from "@/lib/csrf-client";
import MetricCard from "@/components/MetricCard";
import MiniBarChart from "@/components/charts/MiniBarChart";
import HeartbeatTrend from "@/components/charts/HeartbeatTrend";

type Employee = { id: string; name: string; department: string; title: string; base_salary: number | null };

type SalaryEntry = {
  id: string;
  user_id: string;
  previous_salary: number | null;
  proposed_salary: number;
  change_type: string;
  reason: string | null;
  effective_date: string;
  status: "pending_director_approval" | "approved" | "rejected";
  requested_by_name: string | null;
  decided_by_name: string | null;
  decision_note: string | null;
  employee: { name: string; department: string; title: string } | null;
};

type License = {
  id: string;
  user_id: string;
  license_type: string;
  license_name: string;
  license_number: string | null;
  issuing_authority: string | null;
  issue_date: string | null;
  expiry_date: string | null;
  status: string;
  employee: { name: string; department: string } | null;
};

const TABS = [
  { key: "progression", label: "Salary Progression", icon: TrendingUp },
  { key: "tax", label: "Tax Calculator", icon: Calculator },
  { key: "education", label: "Education", icon: GraduationCap },
  { key: "disciplinary", label: "Disciplinary", icon: AlertTriangle },
  { key: "licenses", label: "Licenses", icon: BadgeCheck },
] as const;
type TabKey = (typeof TABS)[number]["key"];

function StatusPill({ status }: { status: string }) {
  const styles: Record<string, string> = {
    pending_director_approval: "bg-amber-50 text-amber-700",
    approved: "bg-emerald-50 text-emerald-700",
    rejected: "bg-red-50 text-red-600",
  };
  const text: Record<string, string> = {
    pending_director_approval: "Pending director approval",
    approved: "Approved",
    rejected: "Rejected",
  };
  return <span className={`text-xs font-medium px-2.5 py-1 rounded-full ${styles[status] || "bg-slate-100 text-slate-600"}`}>{text[status] || status}</span>;
}

function ProposeSalaryModal({ employees, onClose, onSaved }: { employees: Employee[]; onClose: () => void; onSaved: () => void }) {
  const { toast } = useToast();
  const [userId, setUserId] = useState("");
  const [proposedSalary, setProposedSalary] = useState("");
  const [changeType, setChangeType] = useState("increment");
  const [reason, setReason] = useState("");
  const [effectiveDate, setEffectiveDate] = useState(new Date().toISOString().slice(0, 10));
  const [saving, setSaving] = useState(false);

  const selected = employees.find((e) => e.id === userId);

  async function submit() {
    if (!userId || !proposedSalary) return;
    setSaving(true);
    const res = await fetch("/api/salary-progression", {
      method: "POST",
      credentials: "include",
      headers: csrfHeaders(),
      body: JSON.stringify({
        userId,
        proposedSalary: Number(proposedSalary),
        changeType,
        reason: reason || undefined,
        effectiveDate,
      }),
    });
    const data = await res.json();
    setSaving(false);
    if (res.ok) {
      toast({ variant: "success", title: "Salary proposal sent", description: "Waiting on HR Director / Super Admin approval." });
      onSaved();
      onClose();
    } else {
      toast({ variant: "error", title: "Could not submit proposal", description: data.error });
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-slate-900/40" onClick={onClose} />
      <div className="relative bg-white rounded-3xl p-6 w-full max-w-md shadow-[0_6px_16px_rgba(15,23,42,0.07),0_1px_4px_rgba(15,23,42,0.05)]">
        <div className="flex items-center justify-between mb-5">
          <h2 className="text-lg font-bold text-slate-900">Propose a salary change</h2>
          <button onClick={onClose} className="w-8 h-8 rounded-full hover:bg-slate-100 flex items-center justify-center">
            <X className="w-4 h-4 text-slate-500" />
          </button>
        </div>
        <div className="space-y-3">
          <div>
            <label className="text-xs font-medium text-slate-500">Employee</label>
            <select
              value={userId}
              onChange={(e) => setUserId(e.target.value)}
              className="w-full mt-1 text-sm border border-slate-200 rounded-xl px-3 py-2.5 outline-none focus:border-blue-400"
            >
              <option value="">Select employee…</option>
              {employees.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.name} — {e.department}
                </option>
              ))}
            </select>
            {selected && (
              <p className="text-xs text-slate-400 mt-1">
                Current base salary: {selected.base_salary != null ? `LKR ${selected.base_salary.toLocaleString()}` : "Not set"}
              </p>
            )}
          </div>
          <div>
            <label className="text-xs font-medium text-slate-500">Proposed new base salary (LKR)</label>
            <input
              type="number"
              min="0"
              value={proposedSalary}
              onChange={(e) => setProposedSalary(e.target.value)}
              className="w-full mt-1 text-sm border border-slate-200 rounded-xl px-3 py-2.5 outline-none focus:border-blue-400"
            />
          </div>
          <div>
            <label className="text-xs font-medium text-slate-500">Type</label>
            <select
              value={changeType}
              onChange={(e) => setChangeType(e.target.value)}
              className="w-full mt-1 text-sm border border-slate-200 rounded-xl px-3 py-2.5 outline-none focus:border-blue-400"
            >
              <option value="increment">Increment</option>
              <option value="promotion">Promotion</option>
              <option value="adjustment">Adjustment</option>
              <option value="correction">Correction</option>
            </select>
          </div>
          <div>
            <label className="text-xs font-medium text-slate-500">Effective date</label>
            <input
              type="date"
              value={effectiveDate}
              onChange={(e) => setEffectiveDate(e.target.value)}
              className="w-full mt-1 text-sm border border-slate-200 rounded-xl px-3 py-2.5 outline-none focus:border-blue-400"
            />
          </div>
          <div>
            <label className="text-xs font-medium text-slate-500">Reason (optional)</label>
            <textarea
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              rows={2}
              className="w-full mt-1 text-sm border border-slate-200 rounded-xl px-3 py-2.5 outline-none focus:border-blue-400 resize-none"
            />
          </div>
          <button
            onClick={submit}
            disabled={saving || !userId || !proposedSalary}
            className="btn-press w-full flex items-center justify-center gap-2 bg-blue-600 text-white text-sm font-semibold py-2.5 rounded-full hover:bg-blue-700 disabled:opacity-50 mt-2"
          >
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : "Send for approval"}
          </button>
        </div>
      </div>
    </div>
  );
}

function SalaryProgressionTab({ profile }: { profile: { role: string } }) {
  const { toast } = useToast();
  const [entries, setEntries] = useState<SalaryEntry[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const canPropose = ["hr_admin", "hr_director", "super_admin"].includes(profile.role);
  const canDecide = profile.role === "hr_director" || profile.role === "super_admin";

  const load = useCallback(async () => {
    setLoading(true);
    const [e, empRes] = await Promise.all([
      fetch("/api/salary-progression", { credentials: "include" }).then((r) => (r.ok ? r.json() : null)),
      canPropose ? fetch("/api/employees", { credentials: "include" }).then((r) => (r.ok ? r.json() : null)) : Promise.resolve(null),
    ]);
    setEntries(e?.entries || []);
    setEmployees(empRes?.employees || []);
    setLoading(false);
  }, [canPropose]);

  useEffect(() => {
    load();
  }, [load]);

  async function decide(id: string, decision: "approved" | "rejected") {
    setBusyId(id);
    const res = await fetch(`/api/salary-progression/${id}`, {
      method: "PATCH",
      credentials: "include",
      headers: csrfHeaders(),
      body: JSON.stringify({ decision }),
    });
    const data = await res.json();
    setBusyId(null);
    if (res.ok) {
      toast({ variant: "success", title: decision === "approved" ? "Salary approved" : "Salary rejected" });
      load();
    } else {
      toast({ variant: "error", title: "Could not record decision", description: data.error });
    }
  }

  const pending = entries.filter((e) => e.status === "pending_director_approval");
  const decided = entries.filter((e) => e.status !== "pending_director_approval");
  const approved = entries.filter((e) => e.status === "approved");
  const rejected = entries.filter((e) => e.status === "rejected");
  const avgIncrease = approved.length
    ? Math.round(
        approved.reduce((sum, e) => sum + (e.previous_salary ? e.proposed_salary - e.previous_salary : 0), 0) / approved.length
      )
    : 0;

  const changeTypeCounts = entries.reduce<Record<string, number>>((acc, e) => {
    acc[e.change_type] = (acc[e.change_type] || 0) + 1;
    return acc;
  }, {});
  const changeTypeChart = Object.entries(changeTypeCounts).map(([label, value]) => ({ label, value }));

  const trendChart = [...approved]
    .sort((a, b) => +new Date(a.effective_date) - +new Date(b.effective_date))
    .slice(-8)
    .map((e) => ({
      label: new Date(e.effective_date).toLocaleDateString("en-US", { month: "short", day: "numeric" }),
      value: e.proposed_salary,
    }));

  return (
    <>
      {canPropose && (
        <div className="flex justify-end">
          <button
            onClick={() => setShowModal(true)}
            className="btn-press flex items-center gap-2 bg-blue-600 text-white text-sm font-semibold px-5 py-2.5 rounded-full hover:bg-blue-700"
          >
            <Plus className="w-4 h-4" />
            Propose salary change
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <MetricCard
          label="Pending review"
          value={loading ? "…" : String(pending.length)}
          sub="Awaiting director sign-off"
          delta={pending.length > 0 ? "Needs attention" : "All caught up"}
          progress={pending.length > 0 ? 100 : 0}
          gradient="bg-amber-600"
          accent="border-t-amber-600"
          icon={Clock3}
        />
        <MetricCard
          label="Approved changes"
          value={loading ? "…" : String(approved.length)}
          sub="All time"
          delta="Applied to base salary"
          progress={entries.length ? (approved.length / entries.length) * 100 : 0}
          gradient="bg-emerald-600"
          accent="border-t-emerald-600"
          icon={Check}
        />
        <MetricCard
          label="Avg. increase"
          value={loading ? "…" : `LKR ${avgIncrease.toLocaleString()}`}
          sub="Per approved raise"
          delta="Across approved changes"
          progress={approved.length ? 100 : 0}
          gradient="bg-blue-600"
          accent="border-t-blue-600"
          icon={TrendingUp}
        />
        <MetricCard
          label="Rejected"
          value={loading ? "…" : String(rejected.length)}
          sub="All time"
          delta={rejected.length > 0 ? "Review reasons" : "None rejected"}
          progress={entries.length ? (rejected.length / entries.length) * 100 : 0}
          gradient="bg-rose-600"
          accent="border-t-rose-600"
          icon={XCircle}
        />
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
        <div className="bg-white rounded-xl p-5 shadow-sm border border-slate-200 border-t-4 border-t-indigo-600">
          <p className="font-semibold text-slate-900 mb-1">Proposals by change type</p>
          <p className="text-xs text-slate-500 mb-3">Increment, promotion, correction, etc.</p>
          <MiniBarChart data={changeTypeChart} height={220} />
        </div>
        <div className="bg-white rounded-xl p-5 shadow-sm border border-slate-200 border-t-4 border-t-blue-600">
          <p className="font-semibold text-slate-900 mb-1">Salary progression trend</p>
          <p className="text-xs text-slate-500 mb-3">Last {trendChart.length || 0} approved changes, by effective date</p>
          <HeartbeatTrend data={trendChart} color="#2563eb" valueFormatter={(v) => `LKR ${Number(v).toLocaleString()}`} height={190} gradientId="salaryTrend" />
        </div>
      </div>

      <div className="bg-white rounded-xl p-5 shadow-sm border border-slate-200 border-t-4 border-t-amber-500">
        <p className="font-semibold text-slate-900 mb-1">Pending decisions</p>
        <p className="text-xs text-slate-500 mb-4">
          {canDecide ? "Approve or reject — approving updates the employee's base salary immediately." : "Awaiting HR Director / Super Admin sign-off."}
        </p>
        {loading ? (
          <SkeletonRows count={2} />
        ) : pending.length === 0 ? (
          <EmptyState icon={TrendingUp} title="Nothing pending" description="No salary proposals are waiting on a decision." />
        ) : (
          <div className="space-y-2">
            {pending.map((entry) => (
              <div key={entry.id} className="flex items-center justify-between gap-3 p-4 rounded-xl border border-slate-200 flex-wrap">
                <div>
                  <p className="text-sm font-semibold text-slate-900">{entry.employee?.name ?? "Employee"}</p>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {entry.previous_salary != null ? `LKR ${Number(entry.previous_salary).toLocaleString()} → ` : ""}
                    <span className="font-medium text-slate-700">LKR {Number(entry.proposed_salary).toLocaleString()}</span>
                    {" · "}
                    {entry.change_type} · effective {entry.effective_date}
                  </p>
                  {entry.reason && <p className="text-xs text-slate-400 mt-1">{entry.reason}</p>}
                  <p className="text-xs text-slate-400 mt-1">Proposed by {entry.requested_by_name}</p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {canDecide ? (
                    <>
                      <button
                        onClick={() => decide(entry.id, "approved")}
                        disabled={busyId === entry.id}
                        className="flex items-center gap-1.5 bg-emerald-600 text-white text-xs font-semibold px-3.5 py-2 rounded-lg hover:bg-emerald-700 disabled:opacity-50"
                      >
                        {busyId === entry.id ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
                        Approve
                      </button>
                      <button
                        onClick={() => decide(entry.id, "rejected")}
                        disabled={busyId === entry.id}
                        className="flex items-center gap-1.5 bg-red-50 text-red-600 text-xs font-semibold px-3.5 py-2 rounded-lg hover:bg-red-100 disabled:opacity-50"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        Reject
                      </button>
                    </>
                  ) : (
                    <StatusPill status={entry.status} />
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="bg-white rounded-xl p-5 shadow-sm border border-slate-200 border-t-4 border-t-emerald-600">
        <p className="font-semibold text-slate-900 mb-4">History</p>
        {loading ? (
          <SkeletonRows count={3} />
        ) : decided.length === 0 ? (
          <EmptyState icon={TrendingUp} title="No decisions yet" description="Approved or rejected salary changes will show up here." />
        ) : (
          <div className="space-y-2">
            {decided.map((entry) => (
              <div key={entry.id} className="flex items-center justify-between gap-3 p-4 rounded-2xl border border-slate-100 flex-wrap">
                <div>
                  <p className="text-sm font-medium text-slate-900">{entry.employee?.name ?? "Employee"}</p>
                  <p className="text-xs text-slate-500 mt-0.5">
                    LKR {Number(entry.proposed_salary).toLocaleString()} · {entry.change_type} · decided by {entry.decided_by_name}
                  </p>
                  {entry.decision_note && <p className="text-xs text-slate-400 mt-1">{entry.decision_note}</p>}
                </div>
                <StatusPill status={entry.status} />
              </div>
            ))}
          </div>
        )}
      </div>

      {showModal && <ProposeSalaryModal employees={employees} onClose={() => setShowModal(false)} onSaved={load} />}
    </>
  );
}

function TaxCalculatorTab() {
  const { profile } = useStore();
  const [gross, setGross] = useState("250000");
  const [result, setResult] = useState<{ apit: number; epf: number; etf: number; net: number } | null>(null);

  useEffect(() => {
    const g = Number(gross) || 0;
    // Mirrors lib/payroll-tax.ts computeAPIT — kept in sync manually since
    // this is a client component and that module is server-only import-safe
    // but duplicating the pure math here avoids a round trip per keystroke.
    const relief = 150_000;
    const brackets = [
      { upTo: 1_000_000 / 12, rate: 0.06 },
      { upTo: 500_000 / 12, rate: 0.18 },
      { upTo: 500_000 / 12, rate: 0.24 },
      { upTo: 500_000 / 12, rate: 0.3 },
      { upTo: Infinity, rate: 0.36 },
    ];
    let remaining = Math.max(0, g - relief);
    let apit = 0;
    for (const b of brackets) {
      if (remaining <= 0) break;
      const slice = Math.min(remaining, b.upTo);
      apit += slice * b.rate;
      remaining -= slice;
    }
    const compModules = profile.company?.activeModules || (profile.company as any)?.active_modules || {};
    const isEpfEtfEnabled = compModules.epf_etf !== false;
    const isApitEnabled = compModules.apit !== false;

    if (!isApitEnabled) apit = 0;
    apit = Math.round(apit * 100) / 100;

    const epf = isEpfEtfEnabled ? Math.round(g * 0.08 * 100) / 100 : 0;
    const etf = isEpfEtfEnabled ? Math.round(g * 0.03 * 100) / 100 : 0;
    const net = Math.round((g - epf - apit) * 100) / 100;
    setResult({ apit, epf, etf, net });
  }, [gross, profile]);

  const compModules = profile.company?.activeModules || (profile.company as any)?.active_modules || {};
  const isEpfEtfEnabled = compModules.epf_etf !== false;
  const isApitEnabled = compModules.apit !== false;

  return (
    <div className="bg-white rounded-3xl p-6 shadow-premium ring-1 ring-slate-200">
      <div className="flex items-center gap-3 mb-1">
        <div className="w-10 h-10 rounded-2xl bg-blue-50 flex items-center justify-center shrink-0">
          <Calculator className="w-5 h-5 text-blue-600" />
        </div>
        <div>
          <p className="font-semibold text-slate-900">Salary &amp; Net Income Calculator</p>
          <p className="text-xs text-slate-500">Estimates monthly net payout based on active company tax policies</p>
        </div>
      </div>
      <div className="mt-5 max-w-xs">
        <label className="text-xs font-medium text-slate-500">Gross monthly income (LKR)</label>
        <input
          type="number"
          min="0"
          value={gross}
          onChange={(e) => setGross(e.target.value)}
          className="w-full mt-1 text-sm border border-slate-200 rounded-xl px-3 py-2.5 outline-none focus:border-blue-400"
        />
      </div>
      {result && (
        <div className="mt-5 grid grid-cols-2 sm:grid-cols-4 gap-3">
          {isApitEnabled && (
            <div className="p-4 rounded-2xl bg-blue-50">
              <p className="text-xs text-blue-700 font-medium">APIT (tax)</p>
              <p className="text-lg font-bold text-blue-900 mt-1">LKR {result.apit.toLocaleString()}</p>
            </div>
          )}
          {isEpfEtfEnabled && (
            <>
              <div className="p-4 rounded-2xl bg-slate-50">
                <p className="text-xs text-slate-500 font-medium">EPF (employee 8%)</p>
                <p className="text-lg font-bold text-slate-900 mt-1">LKR {result.epf.toLocaleString()}</p>
              </div>
              <div className="p-4 rounded-2xl bg-slate-50">
                <p className="text-xs text-slate-500 font-medium">ETF (employer 3%)</p>
                <p className="text-lg font-bold text-slate-900 mt-1">LKR {result.etf.toLocaleString()}</p>
              </div>
            </>
          )}
          <div className="p-4 rounded-2xl bg-emerald-50">
            <p className="text-xs text-emerald-700 font-medium">Est. net pay</p>
            <p className="text-lg font-bold text-emerald-900 mt-1">LKR {result.net.toLocaleString()}</p>
          </div>
        </div>
      )}
      <p className="text-xs text-slate-400 mt-4">
        For estimation only — always reconcile against the IRD&apos;s published APIT Table 01 before remitting.
      </p>
    </div>
  );
}

function AddLicenseModal({ employees, onClose, onSaved }: { employees: Employee[]; onClose: () => void; onSaved: () => void }) {
  const { toast } = useToast();
  const [userId, setUserId] = useState("");
  const [licenseType, setLicenseType] = useState("Professional License");
  const [licenseName, setLicenseName] = useState("");
  const [licenseNumber, setLicenseNumber] = useState("");
  const [issuingAuthority, setIssuingAuthority] = useState("");
  const [issueDate, setIssueDate] = useState("");
  const [expiryDate, setExpiryDate] = useState("");
  const [saving, setSaving] = useState(false);

  async function submit() {
    if (!userId || !licenseName) return;
    setSaving(true);
    const res = await fetch("/api/licenses", {
      method: "POST",
      credentials: "include",
      headers: csrfHeaders(),
      body: JSON.stringify({
        userId,
        licenseType,
        licenseName,
        licenseNumber: licenseNumber || undefined,
        issuingAuthority: issuingAuthority || undefined,
        issueDate: issueDate || undefined,
        expiryDate: expiryDate || undefined,
      }),
    });
    const data = await res.json();
    setSaving(false);
    if (res.ok) {
      toast({ variant: "success", title: "License saved" });
      onSaved();
      onClose();
    } else {
      toast({ variant: "error", title: "Could not save license", description: data.error });
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-slate-900/40" onClick={onClose} />
      <div className="relative bg-white rounded-3xl p-6 w-full max-w-md shadow-[0_6px_16px_rgba(15,23,42,0.07),0_1px_4px_rgba(15,23,42,0.05)]">
        <div className="flex items-center justify-between mb-5">
          <h2 className="text-lg font-bold text-slate-900">Add a license</h2>
          <button onClick={onClose} className="w-8 h-8 rounded-full hover:bg-slate-100 flex items-center justify-center">
            <X className="w-4 h-4 text-slate-500" />
          </button>
        </div>
        <div className="space-y-3">
          <div>
            <label className="text-xs font-medium text-slate-500">Employee</label>
            <select value={userId} onChange={(e) => setUserId(e.target.value)} className="w-full mt-1 text-sm border border-slate-200 rounded-xl px-3 py-2.5 outline-none focus:border-blue-400">
              <option value="">Select employee…</option>
              {employees.map((e) => (
                <option key={e.id} value={e.id}>{e.name} — {e.department}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="text-xs font-medium text-slate-500">Type</label>
            <select value={licenseType} onChange={(e) => setLicenseType(e.target.value)} className="w-full mt-1 text-sm border border-slate-200 rounded-xl px-3 py-2.5 outline-none focus:border-blue-400">
              <option>Professional License</option>
              <option>Driving License</option>
              <option>Certification</option>
              <option>Other</option>
            </select>
          </div>
          <div>
            <label className="text-xs font-medium text-slate-500">Name</label>
            <input value={licenseName} onChange={(e) => setLicenseName(e.target.value)} className="w-full mt-1 text-sm border border-slate-200 rounded-xl px-3 py-2.5 outline-none focus:border-blue-400" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-medium text-slate-500">License number</label>
              <input value={licenseNumber} onChange={(e) => setLicenseNumber(e.target.value)} className="w-full mt-1 text-sm border border-slate-200 rounded-xl px-3 py-2.5 outline-none focus:border-blue-400" />
            </div>
            <div>
              <label className="text-xs font-medium text-slate-500">Issuing authority</label>
              <input value={issuingAuthority} onChange={(e) => setIssuingAuthority(e.target.value)} className="w-full mt-1 text-sm border border-slate-200 rounded-xl px-3 py-2.5 outline-none focus:border-blue-400" />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-medium text-slate-500">Issue date</label>
              <input type="date" value={issueDate} onChange={(e) => setIssueDate(e.target.value)} className="w-full mt-1 text-sm border border-slate-200 rounded-xl px-3 py-2.5 outline-none focus:border-blue-400" />
            </div>
            <div>
              <label className="text-xs font-medium text-slate-500">Expiry date</label>
              <input type="date" value={expiryDate} onChange={(e) => setExpiryDate(e.target.value)} className="w-full mt-1 text-sm border border-slate-200 rounded-xl px-3 py-2.5 outline-none focus:border-blue-400" />
            </div>
          </div>
          <button
            onClick={submit}
            disabled={saving || !userId || !licenseName}
            className="btn-press w-full flex items-center justify-center gap-2 bg-blue-600 text-white text-sm font-semibold py-2.5 rounded-full hover:bg-blue-700 disabled:opacity-50 mt-2"
          >
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : "Save license"}
          </button>
        </div>
      </div>
    </div>
  );
}

function LicensesTab({ profile }: { profile: { role: string } }) {
  const { toast } = useToast();
  const [licenses, setLicenses] = useState<License[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const isHr = ["hr_admin", "hr_director", "super_admin"].includes(profile.role);

  const load = useCallback(async () => {
    setLoading(true);
    const [l, empRes] = await Promise.all([
      fetch("/api/licenses", { credentials: "include" }).then((r) => (r.ok ? r.json() : null)),
      isHr ? fetch("/api/employees", { credentials: "include" }).then((r) => (r.ok ? r.json() : null)) : Promise.resolve(null),
    ]);
    setLicenses(l?.licenses || []);
    setEmployees(empRes?.employees || []);
    setLoading(false);
  }, [isHr]);

  useEffect(() => {
    load();
  }, [load]);

  async function remove(id: string) {
    const res = await fetch(`/api/licenses/${id}`, { method: "DELETE", credentials: "include", headers: csrfHeaders() });
    if (res.ok) {
      toast({ variant: "success", title: "License removed" });
      load();
    }
  }

  const today = new Date().toISOString().slice(0, 10);

  return (
    <>
      {isHr && (
        <div className="flex justify-end">
          <button
            onClick={() => setShowModal(true)}
            className="btn-press flex items-center gap-2 bg-blue-600 text-white text-sm font-semibold px-5 py-2.5 rounded-full hover:bg-blue-700"
          >
            <Plus className="w-4 h-4" />
            Add license
          </button>
        </div>
      )}
      <div className="bg-white rounded-3xl p-6 shadow-premium ring-1 ring-slate-200">
        <p className="font-semibold text-slate-900 mb-4">{isHr ? "All license records" : "My licenses"}</p>
        {loading ? (
          <SkeletonRows count={3} />
        ) : licenses.length === 0 ? (
          <EmptyState icon={BadgeCheck} title="No licenses on file" description="Professional licenses and certifications will show up here." />
        ) : (
          <div className="space-y-2">
            {licenses.map((lic) => {
              const expired = lic.expiry_date && lic.expiry_date < today;
              return (
                <div key={lic.id} className="flex items-center justify-between gap-3 p-4 rounded-2xl border border-slate-200 flex-wrap">
                  <div>
                    <p className="text-sm font-semibold text-slate-900">
                      {lic.license_name} {isHr && lic.employee ? <span className="text-slate-400 font-normal">· {lic.employee.name}</span> : null}
                    </p>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {lic.license_type}
                      {lic.license_number ? ` · #${lic.license_number}` : ""}
                      {lic.issuing_authority ? ` · ${lic.issuing_authority}` : ""}
                    </p>
                    {lic.expiry_date && (
                      <p className={`text-xs mt-1 ${expired ? "text-red-600 font-medium" : "text-slate-400"}`}>
                        {expired ? "Expired" : "Expires"} {lic.expiry_date}
                      </p>
                    )}
                  </div>
                  {isHr && (
                    <button onClick={() => remove(lic.id)} className="w-8 h-8 rounded-full hover:bg-red-50 flex items-center justify-center shrink-0">
                      <Trash2 className="w-4 h-4 text-red-500" />
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
      {showModal && <AddLicenseModal employees={employees} onClose={() => setShowModal(false)} onSaved={load} />}
    </>
  );
}

const QUALIFICATIONS = ["PhD", "Master's Degree", "Bachelor's Degree", "Diploma", "Certificate", "No Formal Qualification"];

type EducationAdjustment = { id: string; qualification: string; adjustment_percentage: number; description: string | null };

function EducationTab({ profile }: { profile: { role: string } }) {
  const { toast } = useToast();
  const [adjustments, setAdjustments] = useState<EducationAdjustment[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [loading, setLoading] = useState(true);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [savingKey, setSavingKey] = useState<string | null>(null);
  const [assignUserId, setAssignUserId] = useState("");
  const [assignQualification, setAssignQualification] = useState("");
  const isHr = ["hr_admin", "hr_director", "super_admin"].includes(profile.role);
  const canConfigure = profile.role === "hr_director" || profile.role === "super_admin";

  const load = useCallback(async () => {
    setLoading(true);
    const [a, empRes] = await Promise.all([
      fetch("/api/education-adjustments", { credentials: "include" }).then((r) => (r.ok ? r.json() : null)),
      isHr ? fetch("/api/employees", { credentials: "include" }).then((r) => (r.ok ? r.json() : null)) : Promise.resolve(null),
    ]);
    const list: EducationAdjustment[] = a?.adjustments || [];
    setAdjustments(list);
    setDrafts(Object.fromEntries(list.map((x) => [x.qualification, String(x.adjustment_percentage)])));
    setEmployees(empRes?.employees || []);
    setLoading(false);
  }, [isHr]);

  useEffect(() => {
    load();
  }, [load]);

  async function savePercentage(qualification: string) {
    setSavingKey(qualification);
    const res = await fetch("/api/education-adjustments", {
      method: "PATCH",
      credentials: "include",
      headers: csrfHeaders(),
      body: JSON.stringify({ qualification, adjustmentPercentage: Number(drafts[qualification]) || 0 }),
    });
    setSavingKey(null);
    if (res.ok) {
      toast({ variant: "success", title: "Updated" });
      load();
    } else {
      const data = await res.json().catch(() => ({}));
      toast({ variant: "error", title: "Could not save", description: data.error });
    }
  }

  async function assignQualificationToEmployee() {
    if (!assignUserId || !assignQualification) return;
    setSavingKey("assign");
    const res = await fetch(`/api/employees/${assignUserId}`, {
      method: "PUT",
      credentials: "include",
      headers: csrfHeaders(),
      body: JSON.stringify({ educationQualification: assignQualification }),
    });
    setSavingKey(null);
    if (res.ok) {
      toast({ variant: "success", title: "Qualification set", description: "Next payroll sync will apply the allowance." });
      setAssignUserId("");
      setAssignQualification("");
    } else {
      const data = await res.json().catch(() => ({}));
      toast({ variant: "error", title: "Could not set qualification", description: data.error });
    }
  }

  return (
    <>
      <div className="bg-white rounded-3xl p-6 shadow-premium ring-1 ring-slate-200">
        <p className="font-semibold text-slate-900 mb-1">Qualification pay bands</p>
        <p className="text-xs text-slate-500 mb-4">
          A percentage bump on basic salary, applied automatically based on each employee&apos;s qualification.
          {!canConfigure && " Only an HR Director or Super Admin can change these."}
        </p>
        {loading ? (
          <SkeletonRows count={3} />
        ) : (
          <div className="space-y-2">
            {adjustments.map((a) => (
              <div key={a.id} className="flex items-center justify-between gap-3 p-3 rounded-2xl border border-slate-200 flex-wrap">
                <div>
                  <p className="text-sm font-medium text-slate-900">{a.qualification}</p>
                  {a.description && <p className="text-xs text-slate-400">{a.description}</p>}
                </div>
                {canConfigure ? (
                  <div className="flex items-center gap-2">
                    <input
                      type="number"
                      value={drafts[a.qualification] ?? ""}
                      onChange={(e) => setDrafts({ ...drafts, [a.qualification]: e.target.value })}
                      className="w-20 text-sm border border-slate-200 rounded-xl px-2.5 py-1.5 outline-none focus:border-blue-400"
                    />
                    <span className="text-xs text-slate-400">%</span>
                    <button
                      onClick={() => savePercentage(a.qualification)}
                      disabled={savingKey === a.qualification}
                      className="btn-press text-xs font-semibold px-4 py-2 rounded-full bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-50"
                    >
                      {savingKey === a.qualification ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : "Save"}
                    </button>
                  </div>
                ) : (
                  <span className="text-sm font-semibold text-blue-600">+{a.adjustment_percentage}%</span>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {isHr && (
        <div className="bg-white rounded-3xl p-6 shadow-premium ring-1 ring-slate-200">
          <p className="font-semibold text-slate-900 mb-1">Set an employee&apos;s qualification</p>
          <p className="text-xs text-slate-500 mb-4">Applies the matching allowance from the next payroll sync.</p>
          <div className="flex items-center gap-2 flex-wrap">
            <select
              value={assignUserId}
              onChange={(e) => setAssignUserId(e.target.value)}
              className="text-sm border border-slate-200 rounded-xl px-3 py-2.5 outline-none focus:border-blue-400 min-w-[200px]"
            >
              <option value="">Select employee…</option>
              {employees.map((e) => (
                <option key={e.id} value={e.id}>{e.name} — {e.department}</option>
              ))}
            </select>
            <select
              value={assignQualification}
              onChange={(e) => setAssignQualification(e.target.value)}
              className="text-sm border border-slate-200 rounded-xl px-3 py-2.5 outline-none focus:border-blue-400"
            >
              <option value="">Select qualification…</option>
              {QUALIFICATIONS.map((q) => (
                <option key={q} value={q}>{q}</option>
              ))}
            </select>
            <button
              onClick={assignQualificationToEmployee}
              disabled={savingKey === "assign" || !assignUserId || !assignQualification}
              className="btn-press text-xs font-semibold px-4 py-2.5 rounded-full bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-50"
            >
              {savingKey === "assign" ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : "Set"}
            </button>
          </div>
        </div>
      )}
    </>
  );
}

type DisciplinaryRecord = {
  id: string;
  user_id: string;
  issue_type: string;
  severity: string;
  description: string | null;
  salary_impact_percentage: number;
  status: string;
  effective_from: string;
  effective_until: string | null;
  issued_by_name: string | null;
  employee: { name: string; department: string } | null;
};

function AddDisciplinaryModal({ employees, onClose, onSaved }: { employees: Employee[]; onClose: () => void; onSaved: () => void }) {
  const { toast } = useToast();
  const [userId, setUserId] = useState("");
  const [issueType, setIssueType] = useState("Conduct");
  const [severity, setSeverity] = useState("Minor");
  const [description, setDescription] = useState("");
  const [salaryImpactPercentage, setSalaryImpactPercentage] = useState("0");
  const [effectiveUntil, setEffectiveUntil] = useState("");
  const [saving, setSaving] = useState(false);

  async function submit() {
    if (!userId) return;
    setSaving(true);
    const res = await fetch("/api/disciplinary", {
      method: "POST",
      credentials: "include",
      headers: csrfHeaders(),
      body: JSON.stringify({
        userId,
        issueType,
        severity,
        description: description || undefined,
        salaryImpactPercentage: Number(salaryImpactPercentage) || 0,
        effectiveUntil: effectiveUntil || undefined,
      }),
    });
    const data = await res.json();
    setSaving(false);
    if (res.ok) {
      toast({ variant: "success", title: "Record added" });
      onSaved();
      onClose();
    } else {
      toast({ variant: "error", title: "Could not add record", description: data.error });
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-slate-900/40" onClick={onClose} />
      <div className="relative bg-white rounded-3xl p-6 w-full max-w-md shadow-[0_6px_16px_rgba(15,23,42,0.07),0_1px_4px_rgba(15,23,42,0.05)]">
        <div className="flex items-center justify-between mb-5">
          <h2 className="text-lg font-bold text-slate-900">Add a disciplinary record</h2>
          <button onClick={onClose} className="w-8 h-8 rounded-full hover:bg-slate-100 flex items-center justify-center">
            <X className="w-4 h-4 text-slate-500" />
          </button>
        </div>
        <div className="space-y-3">
          <div>
            <label className="text-xs font-medium text-slate-500">Employee</label>
            <select value={userId} onChange={(e) => setUserId(e.target.value)} className="w-full mt-1 text-sm border border-slate-200 rounded-xl px-3 py-2.5 outline-none focus:border-blue-400">
              <option value="">Select employee…</option>
              {employees.map((e) => (
                <option key={e.id} value={e.id}>{e.name} — {e.department}</option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-medium text-slate-500">Issue type</label>
              <select value={issueType} onChange={(e) => setIssueType(e.target.value)} className="w-full mt-1 text-sm border border-slate-200 rounded-xl px-3 py-2.5 outline-none focus:border-blue-400">
                <option>Attendance</option>
                <option>Conduct</option>
                <option>Performance</option>
                <option>Policy Violation</option>
                <option>Other</option>
              </select>
            </div>
            <div>
              <label className="text-xs font-medium text-slate-500">Severity</label>
              <select value={severity} onChange={(e) => setSeverity(e.target.value)} className="w-full mt-1 text-sm border border-slate-200 rounded-xl px-3 py-2.5 outline-none focus:border-blue-400">
                <option>Minor</option>
                <option>Moderate</option>
                <option>Severe</option>
              </select>
            </div>
          </div>
          <div>
            <label className="text-xs font-medium text-slate-500">Description</label>
            <textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={2} className="w-full mt-1 text-sm border border-slate-200 rounded-xl px-3 py-2.5 outline-none focus:border-blue-400 resize-none" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-medium text-slate-500">Salary impact (%)</label>
              <input type="number" min="0" max="50" value={salaryImpactPercentage} onChange={(e) => setSalaryImpactPercentage(e.target.value)} className="w-full mt-1 text-sm border border-slate-200 rounded-xl px-3 py-2.5 outline-none focus:border-blue-400" />
            </div>
            <div>
              <label className="text-xs font-medium text-slate-500">Effective until (optional)</label>
              <input type="date" value={effectiveUntil} onChange={(e) => setEffectiveUntil(e.target.value)} className="w-full mt-1 text-sm border border-slate-200 rounded-xl px-3 py-2.5 outline-none focus:border-blue-400" />
            </div>
          </div>
          <button
            onClick={submit}
            disabled={saving || !userId}
            className="btn-press w-full flex items-center justify-center gap-2 bg-blue-600 text-white text-sm font-semibold py-2.5 rounded-full hover:bg-blue-700 disabled:opacity-50 mt-2"
          >
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : "Add record"}
          </button>
        </div>
      </div>
    </div>
  );
}

function DisciplinaryTab({ profile }: { profile: { role: string } }) {
  const { toast } = useToast();
  const [records, setRecords] = useState<DisciplinaryRecord[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const isHr = ["hr_admin", "hr_director", "super_admin"].includes(profile.role);

  const load = useCallback(async () => {
    setLoading(true);
    const [r, empRes] = await Promise.all([
      fetch("/api/disciplinary", { credentials: "include" }).then((res) => (res.ok ? res.json() : null)),
      isHr ? fetch("/api/employees", { credentials: "include" }).then((res) => (res.ok ? res.json() : null)) : Promise.resolve(null),
    ]);
    setRecords(r?.records || []);
    setEmployees(empRes?.employees || []);
    setLoading(false);
  }, [isHr]);

  useEffect(() => {
    load();
  }, [load]);

  async function resolve(id: string) {
    setBusyId(id);
    const res = await fetch(`/api/disciplinary/${id}`, {
      method: "PATCH",
      credentials: "include",
      headers: csrfHeaders(),
      body: JSON.stringify({ action: "resolve" }),
    });
    setBusyId(null);
    if (res.ok) {
      toast({ variant: "success", title: "Marked as resolved" });
      load();
    }
  }

  const severityStyle: Record<string, string> = {
    Minor: "bg-amber-50 text-amber-700",
    Moderate: "bg-orange-50 text-orange-700",
    Severe: "bg-red-50 text-red-600",
  };

  return (
    <>
      {isHr && (
        <div className="flex justify-end">
          <button
            onClick={() => setShowModal(true)}
            className="btn-press flex items-center gap-2 bg-blue-600 text-white text-sm font-semibold px-5 py-2.5 rounded-full hover:bg-blue-700"
          >
            <Plus className="w-4 h-4" />
            Add record
          </button>
        </div>
      )}
      <div className="bg-white rounded-3xl p-6 shadow-premium ring-1 ring-slate-200">
        <p className="font-semibold text-slate-900 mb-4">{isHr ? "All disciplinary records" : "My disciplinary records"}</p>
        {loading ? (
          <SkeletonRows count={3} />
        ) : records.length === 0 ? (
          <EmptyState icon={AlertTriangle} title="No records" description="Disciplinary issues will show up here." />
        ) : (
          <div className="space-y-2">
            {records.map((r) => (
              <div key={r.id} className="flex items-center justify-between gap-3 p-4 rounded-2xl border border-slate-200 flex-wrap">
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <p className="text-sm font-semibold text-slate-900">
                      {r.issue_type} {isHr && r.employee ? <span className="text-slate-400 font-normal">· {r.employee.name}</span> : null}
                    </p>
                    <span className={`text-xs font-medium px-2 py-0.5 rounded-full ${severityStyle[r.severity] || "bg-slate-100 text-slate-600"}`}>{r.severity}</span>
                    {r.status === "resolved" && <span className="text-xs font-medium px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700">Resolved</span>}
                  </div>
                  {r.description && <p className="text-xs text-slate-500 mt-1">{r.description}</p>}
                  <p className="text-xs text-slate-400 mt-1">
                    {r.salary_impact_percentage > 0 && `−${r.salary_impact_percentage}% salary impact · `}
                    Raised by {r.issued_by_name} · {r.effective_from}
                    {r.effective_until ? ` – ${r.effective_until}` : ""}
                  </p>
                </div>
                {isHr && r.status === "active" && (
                  <button
                    onClick={() => resolve(r.id)}
                    disabled={busyId === r.id}
                    className="btn-press text-xs font-semibold px-4 py-2 rounded-full bg-slate-900 text-white hover:bg-slate-800 disabled:opacity-50 shrink-0"
                  >
                    {busyId === r.id ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : "Resolve"}
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
      {showModal && <AddDisciplinaryModal employees={employees} onClose={() => setShowModal(false)} onSaved={load} />}
    </>
  );
}

export default function SalaryManagementPage() {
  const { profile } = useStore();
  const [tab, setTab] = useState<TabKey>("progression");

  return (
    <AppShell>
      <div className="bg-white rounded-3xl p-6 shadow-premium ring-1 ring-slate-200 flex items-center gap-4">
        <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-blue-400 to-blue-600 flex items-center justify-center shrink-0 shadow-[0_3px_8px_-2px_rgba(15,23,42,0.12)]">
          <Landmark className="w-5 h-5 text-white" />
        </div>
        <div>
          <p className="text-sm text-slate-500">Salary & Tax</p>
          <p className="text-lg font-bold text-slate-900">Salary progression, tax withholding, and license tracking</p>
        </div>
      </div>

      <div className="bg-white rounded-3xl p-2 shadow-premium ring-1 ring-slate-200 flex gap-1 flex-wrap">
        {TABS.map(({ key, label, icon: Icon }) => (
          <button
            key={key}
            onClick={() => setTab(key)}
            className={`btn-press flex items-center gap-2 text-sm font-medium px-4 py-2.5 rounded-2xl transition-colors duration-150 ${
              tab === key ? "bg-blue-50 text-blue-600" : "text-slate-600 hover:bg-slate-50"
            }`}
          >
            <Icon className="w-4 h-4" />
            {label}
          </button>
        ))}
      </div>

      {tab === "progression" && <SalaryProgressionTab profile={profile} />}
      {tab === "tax" && <TaxCalculatorTab />}
      {tab === "education" && <EducationTab profile={profile} />}
      {tab === "disciplinary" && <DisciplinaryTab profile={profile} />}
      {tab === "licenses" && <LicensesTab profile={profile} />}
    </AppShell>
  );
}
