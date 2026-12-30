"use client";

import { useState, useEffect, useMemo } from "react";
import {
  BadgePercent,
  Plus,
  Edit2,
  Trash2,
  Search,
  Filter,
  CheckCircle2,
  AlertTriangle,
  Clock,
  CalendarOff,
  Percent,
  DollarSign,
  TrendingDown,
  Users,
  ShieldCheck,
  RefreshCw,
  X,
  Save,
  Check,
  FileText,
  Sliders,
  Sparkles,
  Info,
  Calendar,
} from "lucide-react";
import AppShell from "@/components/AppShell";
import MetricCard from "@/components/MetricCard";
import { useToast } from "@/components/ui/Toast";
import { useStore } from "@/lib/store";
import clsx from "clsx";

type DeductionSetting = {
  id: string;
  leave_type: string;
  deduction_type: "percentage" | "fixed_amount";
  deduction_value: number;
  description?: string;
  is_active: boolean;
};

type EmployeeSummary = {
  id: string;
  name: string;
  email: string;
  department: string;
  title: string;
  avatar_color?: string;
  baseSalary: number;
  dailyRate: number;
  halfDaysCount: number;
  absentDaysCount: number;
  casualDaysCount: number;
  medicalDaysCount: number;
  longLeaveDaysCount: number;
  unpaidDaysCount: number;
  calculatedDeduction: number;
  customizedDeduction: number | null;
  finalDeduction: number;
  hasCustomOverride: boolean;
  customNotes?: string;
  trackingId?: string | null;
  breakdown: Array<{
    category: string;
    source: string;
    count: number;
    rate: string;
    amount: number;
  }>;
};

const MONTH_NAMES = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];
const CURRENT_YEAR = new Date().getFullYear();
const YEAR_OPTIONS = [CURRENT_YEAR - 1, CURRENT_YEAR, CURRENT_YEAR + 1];

const PRESET_LEAVE_TYPES = [
  "Half Day",
  "Full Day",
  "Casual",
  "Medical",
  "Long Leave",
  "Unpaid Leave",
  "Late Check-in",
  "Unauthorized Absence",
];

export default function SalaryDeductionsPage() {
  const { toast } = useToast();
  const { profile } = useStore();

  const [activeTab, setActiveTab] = useState<"employees" | "rules" | "shortages">("employees");
  const [month, setMonth] = useState(MONTH_NAMES[new Date().getMonth()]);
  const [year, setYear] = useState(CURRENT_YEAR);

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [settings, setSettings] = useState<DeductionSetting[]>([]);
  const [employees, setEmployees] = useState<EmployeeSummary[]>([]);
  const [shortageRecords, setShortageRecords] = useState<Array<{
    id: string;
    user_id: string;
    item_description: string;
    category: string;
    incident_date: string;
    amount: number;
    status: string;
    notes?: string;
    employee?: { name: string; department?: string; title?: string };
  }>>([]);
  const [stats, setStats] = useState({
    totalDeductions: 0,
    totalImpactedEmployees: 0,
    totalHalfDays: 0,
    totalLeaveDays: 0,
  });

  // Filters & Search
  const [searchQuery, setSearchQuery] = useState("");
  const [deptFilter, setDeptFilter] = useState("all");
  const [onlyImpacted, setOnlyImpacted] = useState(false);

  // Modals
  const [ruleModalOpen, setRuleModalOpen] = useState(false);
  const [editingRule, setEditingRule] = useState<DeductionSetting | null>(null);
  const [ruleForm, setRuleForm] = useState<{
    leave_type: string;
    deduction_type: "percentage" | "fixed_amount";
    deduction_value: string;
    description: string;
    is_active: boolean;
  }>({
    leave_type: "Half Day",
    deduction_type: "percentage",
    deduction_value: "50",
    description: "",
    is_active: true,
  });

  const [customizeModalOpen, setCustomizeModalOpen] = useState(false);
  const [selectedEmp, setSelectedEmp] = useState<EmployeeSummary | null>(null);
  const [customAmount, setCustomAmount] = useState("");
  const [customNotes, setCustomNotes] = useState("");
  const [savingCustom, setSavingCustom] = useState(false);

  // Shortage Modal State
  const [shortageModalOpen, setShortageModalOpen] = useState(false);
  const [savingShortage, setSavingShortage] = useState(false);
  const [shortageForm, setShortageForm] = useState({
    user_id: "",
    category: "Equipment Damage",
    item_description: "",
    incident_date: new Date().toISOString().slice(0, 10),
    amount: "",
    notes: "",
  });

  useEffect(() => {
    fetchData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [month, year]);

  async function fetchData() {
    setLoading(true);
    try {
      const [settingsRes, summaryRes, shortageRes] = await Promise.all([
        fetch("/api/payroll/leave-deductions"),
        fetch(`/api/payroll/leave-deductions/summary?month=${encodeURIComponent(month)}&year=${year}`),
        fetch("/api/payroll/shortage-expenses"),
      ]);

      if (settingsRes.ok) {
        const data = await settingsRes.json();
        setSettings(data.settings || []);
      }
      if (summaryRes.ok) {
        const data = await summaryRes.json();
        setEmployees(data.employees || []);
        if (data.stats) setStats(data.stats);
      }
      if (shortageRes.ok) {
        const data = await shortageRes.json();
        setShortageRecords(data.expenses || []);
      }
    } catch (err) {
      console.error(err);
      toast({ variant: "error", title: "Error", description: "Failed to load deduction data" });
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }

  async function handleSaveShortage() {
    if (!shortageForm.user_id || !shortageForm.item_description || !shortageForm.amount) {
      toast({ variant: "error", title: "Missing Fields", description: "Please select an employee and enter description & amount." });
      return;
    }

    setSavingShortage(true);
    try {
      const res = await fetch("/api/payroll/shortage-expenses", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          user_id: shortageForm.user_id,
          category: shortageForm.category,
          item_description: shortageForm.item_description,
          incident_date: shortageForm.incident_date,
          amount: Number(shortageForm.amount),
          notes: shortageForm.notes,
          month,
          year,
        }),
      });

      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || "Failed to record shortage expense");
      }

      toast({
        variant: "success",
        title: "Shortage Record Added",
        description: `Logged shortage deduction of LKR ${Number(shortageForm.amount).toLocaleString()}.`,
      });
      setShortageModalOpen(false);
      setShortageForm({
        user_id: "",
        category: "Equipment Damage",
        item_description: "",
        incident_date: new Date().toISOString().slice(0, 10),
        amount: "",
        notes: "",
      });
      fetchData();
    } catch (err) {
      toast({ variant: "error", title: "Error", description: err instanceof Error ? err.message : "Failed to add record" });
    } finally {
      setSavingShortage(false);
    }
  }

  async function handleUpdateShortageStatus(id: string, status: string) {
    try {
      const res = await fetch("/api/payroll/shortage-expenses", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, status }),
      });
      if (!res.ok) throw new Error("Failed to update status");
      toast({ variant: "success", title: "Status Updated", description: `Record status updated to ${status}.` });
      fetchData();
    } catch (err) {
      toast({ variant: "error", title: "Error", description: "Could not update status" });
    }
  }

  async function handleDeleteShortage(id: string) {
    if (!confirm("Are you sure you want to delete this shortage/damage record?")) return;
    try {
      const res = await fetch(`/api/payroll/shortage-expenses?id=${id}`, { method: "DELETE" });
      if (!res.ok) throw new Error("Failed to delete record");
      toast({ variant: "success", title: "Record Deleted", description: "Shortage expense deleted." });
      fetchData();
    } catch (err) {
      toast({ variant: "error", title: "Error", description: "Could not delete record" });
    }
  }

  const departments = useMemo(() => {
    const set = new Set<string>();
    employees.forEach((e) => {
      if (e.department) set.add(e.department);
    });
    return Array.from(set);
  }, [employees]);

  const filteredEmployees = useMemo(() => {
    return employees.filter((emp) => {
      const matchesSearch =
        emp.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        emp.email.toLowerCase().includes(searchQuery.toLowerCase()) ||
        emp.title.toLowerCase().includes(searchQuery.toLowerCase());
      const matchesDept = deptFilter === "all" || emp.department === deptFilter;
      const matchesImpact = !onlyImpacted || emp.finalDeduction > 0;
      return matchesSearch && matchesDept && matchesImpact;
    });
  }, [employees, searchQuery, deptFilter, onlyImpacted]);

  function handleOpenAddRule() {
    setEditingRule(null);
    setRuleForm({
      leave_type: "Half Day",
      deduction_type: "percentage",
      deduction_value: "50",
      description: "",
      is_active: true,
    });
    setRuleModalOpen(true);
  }

  function handleOpenEditRule(rule: DeductionSetting) {
    setEditingRule(rule);
    setRuleForm({
      leave_type: rule.leave_type,
      deduction_type: rule.deduction_type,
      deduction_value: String(rule.deduction_value),
      description: rule.description || "",
      is_active: rule.is_active,
    });
    setRuleModalOpen(true);
  }

  async function handleSaveRule() {
    if (!ruleForm.leave_type || !ruleForm.deduction_value) {
      toast({ variant: "error", title: "Missing fields", description: "Please provide a leave type and value." });
      return;
    }

    try {
      const res = await fetch("/api/payroll/leave-deductions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          leave_type: ruleForm.leave_type,
          deduction_type: ruleForm.deduction_type,
          deduction_value: Number(ruleForm.deduction_value),
          description: ruleForm.description,
          is_active: ruleForm.is_active,
        }),
      });

      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || "Failed to save rule");
      }

      toast({ variant: "success", title: "Rule Saved", description: `Deduction rule for ${ruleForm.leave_type} updated.` });
      setRuleModalOpen(false);
      fetchData();
    } catch (err) {
      toast({ variant: "error", title: "Save Failed", description: err instanceof Error ? err.message : "Error saving rule" });
    }
  }

  async function handleDeleteRule(id: string) {
    if (!confirm("Are you sure you want to disable/delete this rule?")) return;

    try {
      const res = await fetch("/api/payroll/leave-deductions", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id }),
      });

      if (!res.ok) throw new Error("Failed to delete rule");
      toast({ variant: "success", title: "Rule Deleted", description: "The deduction rule has been deactivated." });
      fetchData();
    } catch (err) {
      toast({ variant: "error", title: "Error", description: err instanceof Error ? err.message : "Could not delete" });
    }
  }

  function handleOpenCustomize(emp: EmployeeSummary) {
    setSelectedEmp(emp);
    setCustomAmount(String(emp.finalDeduction));
    setCustomNotes(emp.customNotes || "");
    setCustomizeModalOpen(true);
  }

  async function handleSaveCustomize() {
    if (!selectedEmp) return;
    setSavingCustom(true);
    try {
      const res = await fetch("/api/payroll/leave-deductions/customize", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          deductionId: selectedEmp.trackingId || undefined,
          userId: selectedEmp.id,
          month,
          year,
          deduction_amount: Number(customAmount) || 0,
          notes: customNotes,
          leave_type: "Custom Adjusted Deduction",
        }),
      });

      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || "Failed to customize deduction");
      }

      toast({
        variant: "success",
        title: "Deduction Adjusted",
        description: `Updated deduction for ${selectedEmp.name} to LKR ${Number(customAmount).toLocaleString()}.`,
      });
      setCustomizeModalOpen(false);
      fetchData();
    } catch (err) {
      toast({ variant: "error", title: "Error", description: err instanceof Error ? err.message : "Could not save custom amount" });
    } finally {
      setSavingCustom(false);
    }
  }

  const compModules = profile.company?.activeModules || (profile.company as any)?.active_modules || {};
  const isEpfEtfEnabled = compModules.epf_etf !== false;

  if (!isEpfEtfEnabled) {
    return (
      <AppShell>
        <div className="min-h-[70vh] flex flex-col items-center justify-center p-6 text-center">
          <div className="w-16 h-16 rounded-3xl bg-amber-50 flex items-center justify-center text-amber-600 mb-4 shadow-sm">
            <BadgePercent className="w-8 h-8" />
          </div>
          <h2 className="text-xl font-bold text-slate-900 mb-2">EPF &amp; ETF Deductions Disabled</h2>
          <p className="text-sm text-slate-500 max-w-md mb-4">
            EPF &amp; ETF statutory deduction calculation is disabled for your company. Your Developer Super Admin can enable this feature in company settings.
          </p>
        </div>
      </AppShell>
    );
  }

  return (
    <AppShell>
      <div className="space-y-6">
        {/* Header with Title and Cycle Selector */}
        <div className="bg-white rounded-xl p-5 border border-slate-200 border-t-4 border-t-slate-800 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="min-w-0 flex-1">
            <h1 className="text-xl font-bold text-slate-900 tracking-tight">Salary Deductions &amp; Cut-Offs</h1>
            <p className="text-xs text-slate-500 mt-0.5">
              Automatic deduction policies for Half Day, Full Day, Casual, Medical, and Long Leave.
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0 flex-nowrap">
            <div className="flex items-center gap-1 bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 shrink-0">
              <Calendar className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              <select
                value={month}
                onChange={(e) => setMonth(e.target.value)}
                className="text-xs font-semibold text-slate-700 bg-transparent outline-none cursor-pointer"
              >
                {MONTH_NAMES.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
              <select
                value={year}
                onChange={(e) => setYear(Number(e.target.value))}
                className="text-xs font-semibold text-slate-700 bg-transparent outline-none cursor-pointer"
              >
                {YEAR_OPTIONS.map((y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
              </select>
            </div>

            <button
              onClick={() => {
                setRefreshing(true);
                fetchData();
              }}
              disabled={refreshing}
              title="Refresh summary"
              className="p-2 bg-white border border-slate-200 hover:bg-slate-50 text-slate-600 rounded-lg transition shrink-0"
            >
              <RefreshCw className={clsx("w-3.5 h-3.5", refreshing && "animate-spin text-blue-600")} />
            </button>

            <button
              onClick={handleOpenAddRule}
              className="flex items-center gap-1.5 px-3.5 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-lg text-xs font-semibold transition-colors shrink-0 whitespace-nowrap cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Policy Rule</span>
            </button>
          </div>
        </div>

        {/* Top KPI Metrics Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <MetricCard
            label={`Total Deductions (${month})`}
            value={`LKR ${stats.totalDeductions.toLocaleString()}`}
            sub="Projected payroll cut"
            delta="Live calculated"
            progress={stats.totalDeductions > 0 ? 80 : 0}
            gradient="bg-rose-600"
            icon={TrendingDown}
            accent="border-t-rose-600"
          />
          <MetricCard
            label="Impacted Employees"
            value={String(stats.totalImpactedEmployees)}
            sub={`Out of ${employees.length} active roster`}
            delta={`${employees.length ? Math.round((stats.totalImpactedEmployees / employees.length) * 100) : 0}% of workforce`}
            progress={employees.length ? (stats.totalImpactedEmployees / employees.length) * 100 : 0}
            gradient="bg-amber-600"
            icon={Users}
            accent="border-t-amber-600"
          />
          <MetricCard
            label="Attendance Half Days"
            value={String(stats.totalHalfDays)}
            sub="Auto-detected this cycle"
            delta="From biometrics & leave"
            progress={stats.totalHalfDays > 0 ? 60 : 0}
            gradient="bg-indigo-600"
            icon={Clock}
            accent="border-t-indigo-600"
          />
          <MetricCard
            label="Active Policy Rules"
            value={String(settings.filter((s) => s.is_active).length)}
            sub="Half day, Casual, Medical, Long"
            delta="Configured & active"
            progress={100}
            gradient="bg-blue-600"
            icon={Sliders}
            accent="border-t-blue-600"
          />
        </div>

        {/* Auto Sync Bar (Compact) */}
        <div className="bg-slate-800 rounded-xl px-4 py-3 text-white border border-slate-700 flex items-center justify-between flex-wrap gap-3">
          <div className="flex items-center gap-2.5 text-xs">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>
              <strong>Leave &amp; Biometric Sync Active:</strong> Half days and approved leave automatically calculate deductions during payroll runs.
            </span>
          </div>
          <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded bg-emerald-600/20 text-emerald-300 border border-emerald-500/30">
            Live Sync
          </span>
        </div>

        {/* Tab Navigation */}
        <div className="flex items-center gap-2 border-b border-slate-200 pb-1 flex-wrap">
          <button
            onClick={() => setActiveTab("employees")}
            className={clsx(
              "px-4 py-2.5 rounded-2xl text-sm font-semibold transition-all duration-150 flex items-center gap-2",
              activeTab === "employees"
                ? "bg-slate-900 text-white shadow-sm"
                : "text-slate-600 hover:text-slate-900 hover:bg-slate-100"
            )}
          >
            <Users className="w-4 h-4" />
            Monthly Employee Deductions
            <span className="ml-1 text-xs px-2 py-0.5 rounded-full bg-white/20 font-bold">
              {employees.length}
            </span>
          </button>
          <button
            onClick={() => setActiveTab("rules")}
            className={clsx(
              "px-4 py-2.5 rounded-2xl text-sm font-semibold transition-all duration-150 flex items-center gap-2",
              activeTab === "rules"
                ? "bg-slate-900 text-white shadow-sm"
                : "text-slate-600 hover:text-slate-900 hover:bg-slate-100"
            )}
          >
            <Sliders className="w-4 h-4" />
            Deduction Policy Rules
            <span className="ml-1 text-xs px-2 py-0.5 rounded-full bg-white/20 font-bold">
              {settings.length}
            </span>
          </button>
          <button
            onClick={() => setActiveTab("shortages")}
            className={clsx(
              "px-4 py-2.5 rounded-2xl text-sm font-semibold transition-all duration-150 flex items-center gap-2",
              activeTab === "shortages"
                ? "bg-slate-900 text-white shadow-sm"
                : "text-slate-600 hover:text-slate-900 hover:bg-slate-100"
            )}
          >
            <AlertTriangle className="w-4 h-4 text-amber-400" />
            Shortages &amp; Damage Expenses
            <span className="ml-1 text-xs px-2 py-0.5 rounded-full bg-white/20 font-bold">
              {shortageRecords.length}
            </span>
          </button>
        </div>

        {/* TAB 1: Monthly Employee Deductions Table */}
        {activeTab === "employees" && (
          <div className="space-y-4">
            {/* Filter Bar */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white p-3.5 rounded-2xl border border-slate-200 shadow-sm">
              <div className="flex items-center gap-2 flex-1 max-w-md bg-slate-50 px-3 py-2 rounded-xl border border-slate-200">
                <Search className="w-4 h-4 text-slate-400 shrink-0" />
                <input
                  type="text"
                  placeholder="Search by name, role, or email..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="bg-transparent text-sm w-full outline-none text-slate-800 placeholder-slate-400"
                />
                {searchQuery && (
                  <button onClick={() => setSearchQuery("")} className="text-slate-400 hover:text-slate-600">
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              <div className="flex items-center gap-2.5 flex-wrap">
                <div className="flex items-center gap-1 text-xs text-slate-600">
                  <Filter className="w-3.5 h-3.5 text-slate-400" />
                  <span>Dept:</span>
                  <select
                    value={deptFilter}
                    onChange={(e) => setDeptFilter(e.target.value)}
                    className="text-xs font-semibold bg-slate-50 border border-slate-200 rounded-lg px-2 py-1.5 outline-none cursor-pointer"
                  >
                    <option value="all">All Departments</option>
                    {departments.map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </select>
                </div>

                <label className="flex items-center gap-1.5 text-xs font-medium text-slate-700 cursor-pointer bg-slate-50 px-3 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 transition">
                  <input
                    type="checkbox"
                    checked={onlyImpacted}
                    onChange={(e) => setOnlyImpacted(e.target.checked)}
                    className="rounded text-blue-600 focus:ring-0 cursor-pointer"
                  />
                  <span>Show only with deductions</span>
                </label>
              </div>
            </div>

            {/* Employee Table */}
            <div className="bg-white rounded-3xl border border-slate-200 shadow-sm overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600 uppercase tracking-wider">
                    <tr>
                      <th className="py-3.5 px-4">Employee</th>
                      <th className="py-3.5 px-4">Base Salary / Daily</th>
                      <th className="py-3.5 px-4 text-center">Half Days</th>
                      <th className="py-3.5 px-4 text-center">Casual</th>
                      <th className="py-3.5 px-4 text-center">Medical</th>
                      <th className="py-3.5 px-4 text-center">Long / Unpaid</th>
                      <th className="py-3.5 px-4 text-right">Calculated Cut</th>
                      <th className="py-3.5 px-4 text-right">Final Deduction</th>
                      <th className="py-3.5 px-4 text-center">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {loading ? (
                      <tr>
                        <td colSpan={9} className="text-center py-12 text-slate-400">
                          Loading employee deduction calculations...
                        </td>
                      </tr>
                    ) : filteredEmployees.length === 0 ? (
                      <tr>
                        <td colSpan={9} className="text-center py-12 text-slate-500">
                          No employees matching your criteria.
                        </td>
                      </tr>
                    ) : (
                      filteredEmployees.map((emp) => {
                        const hasDeductions = emp.finalDeduction > 0;
                        return (
                          <tr
                            key={emp.id}
                            className={clsx(
                              "hover:bg-slate-50/80 transition-colors",
                              hasDeductions ? "bg-rose-50/20" : ""
                            )}
                          >
                            {/* Employee Details */}
                            <td className="py-3 px-4">
                              <div className="flex items-center gap-3">
                                <div
                                  className="w-9 h-9 rounded-xl flex items-center justify-center text-white font-bold text-xs shrink-0 shadow-sm"
                                  style={{ backgroundColor: emp.avatar_color || "#3b82f6" }}
                                >
                                  {emp.name.slice(0, 2).toUpperCase()}
                                </div>
                                <div className="min-w-0">
                                  <p className="font-semibold text-slate-900 truncate leading-tight">{emp.name}</p>
                                  <p className="text-xs text-slate-500 truncate">{emp.title || emp.department}</p>
                                </div>
                              </div>
                            </td>

                            {/* Base Salary & Daily Rate */}
                            <td className="py-3 px-4">
                              <p className="font-medium text-slate-800">
                                {emp.baseSalary ? `LKR ${emp.baseSalary.toLocaleString()}` : "Not set"}
                              </p>
                              <p className="text-xs text-slate-600">
                                Rate: LKR {emp.dailyRate.toLocaleString()} / day
                              </p>
                            </td>

                            {/* Half Days */}
                            <td className="py-3 px-4 text-center">
                              {emp.halfDaysCount > 0 ? (
                                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-purple-100 text-purple-700 text-xs font-bold">
                                  <Clock className="w-3 h-3" />
                                  {emp.halfDaysCount}
                                </span>
                              ) : (
                                <span className="text-slate-600">—</span>
                              )}
                            </td>

                            {/* Casual Leave */}
                            <td className="py-3 px-4 text-center">
                              {emp.casualDaysCount > 0 ? (
                                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-100 text-amber-800 text-xs font-semibold">
                                  {emp.casualDaysCount}d
                                </span>
                              ) : (
                                <span className="text-slate-600">—</span>
                              )}
                            </td>

                            {/* Medical Leave */}
                            <td className="py-3 px-4 text-center">
                              {emp.medicalDaysCount > 0 ? (
                                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-teal-100 text-teal-800 text-xs font-semibold">
                                  {emp.medicalDaysCount}d
                                </span>
                              ) : (
                                <span className="text-slate-600">—</span>
                              )}
                            </td>

                            {/* Long / Unpaid */}
                            <td className="py-3 px-4 text-center">
                              {emp.longLeaveDaysCount > 0 || emp.unpaidDaysCount > 0 ? (
                                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-rose-100 text-rose-800 text-xs font-semibold">
                                  {Math.max(emp.longLeaveDaysCount, emp.unpaidDaysCount)}d
                                </span>
                              ) : (
                                <span className="text-slate-600">—</span>
                              )}
                            </td>

                            {/* Calculated Cut */}
                            <td className="py-3 px-4 text-right">
                              <span className="text-slate-600 font-medium">
                                LKR {emp.calculatedDeduction.toLocaleString()}
                              </span>
                            </td>

                            {/* Final Deduction */}
                            <td className="py-3 px-4 text-right">
                              <div className="flex flex-col items-end">
                                <span
                                  className={clsx(
                                    "font-bold text-sm",
                                    emp.finalDeduction > 0 ? "text-rose-600" : "text-slate-600"
                                  )}
                                >
                                  - LKR {emp.finalDeduction.toLocaleString()}
                                </span>
                                {emp.hasCustomOverride && (
                                  <span className="text-[10px] text-indigo-600 font-bold bg-indigo-50 px-1.5 py-0.5 rounded-md border border-indigo-200">
                                    Manual Override
                                  </span>
                                )}
                              </div>
                            </td>

                            {/* Actions */}
                            <td className="py-3 px-4 text-center">
                              <button
                                onClick={() => handleOpenCustomize(emp)}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-indigo-50 hover:text-indigo-600 text-slate-700 text-xs font-semibold border border-slate-200 hover:border-indigo-200 transition"
                              >
                                <Edit2 className="w-3.5 h-3.5" />
                                Adjust Cut
                              </button>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: Deduction Policy Rules */}
        {activeTab === "rules" && (
          <div className="space-y-4">
            <div className="flex items-center justify-between bg-white p-4 rounded-2xl border border-slate-200 shadow-sm">
              <div>
                <h3 className="font-bold text-slate-900 text-base">Configured Policy Rules</h3>
                <p className="text-xs text-slate-500">
                  These rates define how much salary is deducted per Half Day, Full Day absence, Casual, Medical, or Long Leave incident.
                </p>
              </div>
              <button
                onClick={handleOpenAddRule}
                className="btn-press flex items-center gap-2 px-3.5 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-semibold transition"
              >
                <Plus className="w-4 h-4" />
                Add New Rule
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {settings.map((rule) => {
                const isPercentage = rule.deduction_type === "percentage";
                return (
                  <div
                    key={rule.id}
                    className={clsx(
                      "bg-white rounded-3xl p-5 border transition-all duration-200 shadow-sm hover:shadow-md relative",
                      rule.is_active ? "border-slate-200" : "border-slate-200 bg-slate-50/50 opacity-60"
                    )}
                  >
                    <div className="flex items-start justify-between gap-3 mb-3">
                      <div className="flex items-center gap-3">
                        <div
                          className={clsx(
                            "w-11 h-11 rounded-2xl flex items-center justify-center text-white shadow-sm shrink-0",
                            rule.leave_type.toLowerCase().includes("half")
                              ? "bg-gradient-to-br from-purple-500 to-indigo-600"
                              : rule.leave_type.toLowerCase().includes("medical")
                              ? "bg-gradient-to-br from-teal-500 to-emerald-600"
                              : rule.leave_type.toLowerCase().includes("casual")
                              ? "bg-gradient-to-br from-amber-500 to-orange-600"
                              : "bg-gradient-to-br from-rose-500 to-red-600"
                          )}
                        >
                          {isPercentage ? <Percent className="w-5 h-5" /> : <DollarSign className="w-5 h-5" />}
                        </div>
                        <div>
                          <h4 className="font-bold text-slate-900 text-base">{rule.leave_type}</h4>
                          <span
                            className={clsx(
                              "text-[11px] font-semibold px-2 py-0.5 rounded-full",
                              rule.is_active ? "bg-emerald-100 text-emerald-700" : "bg-slate-200 text-slate-600"
                            )}
                          >
                            {rule.is_active ? "Active Rule" : "Disabled"}
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center gap-1">
                        <button
                          onClick={() => handleOpenEditRule(rule)}
                          className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-500 hover:text-blue-600 transition"
                          title="Edit rule"
                        >
                          <Edit2 className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => handleDeleteRule(rule.id)}
                          className="p-1.5 rounded-lg hover:bg-red-50 text-slate-500 hover:text-red-600 transition"
                          title="Delete / Deactivate rule"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    <div className="bg-slate-50 rounded-2xl p-3 border border-slate-100 mb-3">
                      <div className="flex items-baseline justify-between">
                        <span className="text-xs text-slate-500 font-medium">Deduction Rate</span>
                        <span className="text-lg font-extrabold text-slate-900">
                          {rule.deduction_value}
                          {isPercentage ? "% of daily salary" : " LKR flat cut"}
                        </span>
                      </div>
                    </div>

                    <p className="text-xs text-slate-500 leading-relaxed min-h-[36px]">
                      {rule.description || "No custom policy description provided."}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* TAB 3: Shortages & Damage Expenses */}
        {activeTab === "shortages" && (
          <div className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white p-4 rounded-2xl border border-slate-200 shadow-sm">
              <div>
                <h3 className="font-bold text-slate-900 text-base flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-amber-500" />
                  Shortages, Equipment Damage &amp; Loss Log
                </h3>
                <p className="text-xs text-slate-500">
                  Log broken items, cash register shortages, or inventory damages. Pending items are automatically deducted from the employee&apos;s salary during payroll calculation.
                </p>
              </div>
              <button
                onClick={() => setShortageModalOpen(true)}
                className="btn-press flex items-center gap-2 px-3.5 py-2 bg-gradient-to-r from-amber-600 to-orange-600 hover:from-amber-700 hover:to-orange-700 text-white rounded-xl text-xs font-semibold transition shadow-md shrink-0"
              >
                <Plus className="w-4 h-4" />
                Log Shortage / Damage Record
              </button>
            </div>

            {/* Shortage Records Table */}
            <div className="bg-white rounded-3xl border border-slate-200 shadow-sm overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600 uppercase tracking-wider">
                    <tr>
                      <th className="py-3.5 px-4">Employee</th>
                      <th className="py-3.5 px-4">Category</th>
                      <th className="py-3.5 px-4">Item / Damage Description</th>
                      <th className="py-3.5 px-4">Incident Date</th>
                      <th className="py-3.5 px-4 text-right">Amount (LKR)</th>
                      <th className="py-3.5 px-4 text-center">Status</th>
                      <th className="py-3.5 px-4 text-center">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {shortageRecords.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="text-center py-12 text-slate-400">
                          No shortage or equipment damage records logged yet.
                        </td>
                      </tr>
                    ) : (
                      shortageRecords.map((item) => {
                        const isPending = item.status === "Pending";
                        const isDeducted = item.status === "Deducted in Payroll";
                        const isWaived = item.status === "Waived";

                        return (
                          <tr key={item.id} className="hover:bg-slate-50/80 transition-colors">
                            <td className="py-3 px-4">
                              <p className="font-semibold text-slate-900 leading-tight">
                                {item.employee?.name || "Employee"}
                              </p>
                              <p className="text-xs text-slate-500">
                                {item.employee?.title || item.employee?.department || "Staff"}
                              </p>
                            </td>

                            <td className="py-3 px-4">
                              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-slate-100 text-slate-700 text-xs font-semibold">
                                {item.category}
                              </span>
                            </td>

                            <td className="py-3 px-4">
                              <p className="font-medium text-slate-800 leading-tight">{item.item_description}</p>
                              {item.notes && <p className="text-[11px] text-slate-500 italic mt-0.5">{item.notes}</p>}
                            </td>

                            <td className="py-3 px-4 text-xs font-medium text-slate-600">
                              {item.incident_date}
                            </td>

                            <td className="py-3 px-4 text-right">
                              <span className="font-bold text-rose-600 text-sm">
                                LKR {Number(item.amount).toLocaleString()}
                              </span>
                            </td>

                            <td className="py-3 px-4 text-center">
                              {isPending && (
                                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-100 text-amber-800 text-xs font-bold border border-amber-200">
                                  <Clock className="w-3 h-3" /> Pending Payroll Cut
                                </span>
                              )}
                              {isDeducted && (
                                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800 text-xs font-bold border border-emerald-200">
                                  <CheckCircle2 className="w-3 h-3" /> Deducted in Payroll
                                </span>
                              )}
                              {isWaived && (
                                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-slate-100 text-slate-600 text-xs font-bold">
                                  Waived
                                </span>
                              )}
                            </td>

                            <td className="py-3 px-4 text-center">
                              <div className="flex items-center justify-center gap-1">
                                {isPending && (
                                  <button
                                    onClick={() => handleUpdateShortageStatus(item.id, "Waived")}
                                    className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-emerald-50 text-slate-600 hover:text-emerald-700 text-xs font-semibold transition border border-slate-200"
                                    title="Waive deduction"
                                  >
                                    Waive
                                  </button>
                                )}
                                <button
                                  onClick={() => handleDeleteShortage(item.id)}
                                  className="p-1.5 rounded-lg hover:bg-rose-50 text-slate-400 hover:text-rose-600 transition"
                                  title="Delete record"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* MODAL 1: Add / Edit Policy Rule */}
        {ruleModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <div className="absolute inset-0 bg-slate-900/40" onClick={() => setRuleModalOpen(false)} />
            <div className="relative bg-white rounded-3xl p-6 w-full max-w-md shadow-2xl border border-slate-100 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="font-bold text-lg text-slate-900">
                  {editingRule ? "Edit Deduction Rule" : "Add Deduction Rule"}
                </h3>
                <button
                  onClick={() => setRuleModalOpen(false)}
                  className="w-8 h-8 rounded-full hover:bg-slate-100 flex items-center justify-center text-slate-500"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="space-y-3.5">
                <div>
                  <label className="text-xs font-semibold text-slate-700 mb-1 block">Leave / Absence Type</label>
                  <div className="flex gap-2">
                    <select
                      value={ruleForm.leave_type}
                      onChange={(e) => setRuleForm({ ...ruleForm, leave_type: e.target.value })}
                      className="w-full text-sm border border-slate-200 rounded-xl px-3 py-2 outline-none focus:border-blue-500 bg-white"
                    >
                      {PRESET_LEAVE_TYPES.map((type) => (
                        <option key={type} value={type}>
                          {type}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label className="text-xs font-semibold text-slate-700 mb-1 block">Deduction Method</label>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setRuleForm({ ...ruleForm, deduction_type: "percentage" })}
                      className={clsx(
                        "py-2 px-3 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 transition",
                        ruleForm.deduction_type === "percentage"
                          ? "bg-blue-600 text-white border-blue-600 shadow-sm"
                          : "border-slate-200 text-slate-600 hover:bg-slate-50"
                      )}
                    >
                      <Percent className="w-3.5 h-3.5" />
                      Percentage (%)
                    </button>
                    <button
                      type="button"
                      onClick={() => setRuleForm({ ...ruleForm, deduction_type: "fixed_amount" })}
                      className={clsx(
                        "py-2 px-3 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 transition",
                        ruleForm.deduction_type === "fixed_amount"
                          ? "bg-blue-600 text-white border-blue-600 shadow-sm"
                          : "border-slate-200 text-slate-600 hover:bg-slate-50"
                      )}
                    >
                      <DollarSign className="w-3.5 h-3.5" />
                      Fixed Amount (LKR)
                    </button>
                  </div>
                </div>

                <div>
                  <label className="text-xs font-semibold text-slate-700 mb-1 block">
                    {ruleForm.deduction_type === "percentage" ? "Percentage Cut (%)" : "Fixed Cut Amount (LKR)"}
                  </label>
                  <div className="relative">
                    <input
                      type="number"
                      placeholder={ruleForm.deduction_type === "percentage" ? "e.g. 50" : "e.g. 2500"}
                      value={ruleForm.deduction_value}
                      onChange={(e) => setRuleForm({ ...ruleForm, deduction_value: e.target.value })}
                      className="w-full text-sm border border-slate-200 rounded-xl px-3 py-2 outline-none focus:border-blue-500"
                    />
                    <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400">
                      {ruleForm.deduction_type === "percentage" ? "% of daily salary" : "LKR"}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-600 mt-1">
                    {ruleForm.deduction_type === "percentage"
                      ? "Calculated based on (Base Salary / 26 days) * percentage."
                      : "Deducts this exact flat amount per incident."}
                  </p>
                </div>

                <div>
                  <label className="text-xs font-semibold text-slate-700 mb-1 block">Description / Policy Note</label>
                  <textarea
                    rows={2}
                    placeholder="Explanation for employees..."
                    value={ruleForm.description}
                    onChange={(e) => setRuleForm({ ...ruleForm, description: e.target.value })}
                    className="w-full text-sm border border-slate-200 rounded-xl px-3 py-2 outline-none focus:border-blue-500 resize-none"
                  />
                </div>

                <label className="flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer pt-1">
                  <input
                    type="checkbox"
                    checked={ruleForm.is_active}
                    onChange={(e) => setRuleForm({ ...ruleForm, is_active: e.target.checked })}
                    className="rounded text-blue-600 focus:ring-0 cursor-pointer"
                  />
                  <span>Active Policy (Applied during payroll generation)</span>
                </label>
              </div>

              <div className="flex gap-2 justify-end pt-3">
                <button
                  type="button"
                  onClick={() => setRuleModalOpen(false)}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-xl transition"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleSaveRule}
                  className="btn-press px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-semibold transition shadow-md"
                >
                  Save Policy Rule
                </button>
              </div>
            </div>
          </div>
        )}

        {/* MODAL 2: Customize Employee Salary Cut */}
        {customizeModalOpen && selectedEmp && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <div className="absolute inset-0 bg-slate-900/40" onClick={() => setCustomizeModalOpen(false)} />
            <div className="relative bg-white rounded-3xl p-6 w-full max-w-lg shadow-2xl border border-slate-100 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="font-bold text-lg text-slate-900">Adjust Salary Cut</h3>
                  <p className="text-xs text-slate-500">
                    {selectedEmp.name} • {month} {year} Cycle
                  </p>
                </div>
                <button
                  onClick={() => setCustomizeModalOpen(false)}
                  className="w-8 h-8 rounded-full hover:bg-slate-100 flex items-center justify-center text-slate-500"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Employee Summary Card */}
              <div className="bg-slate-50 rounded-2xl p-3.5 border border-slate-200/80 space-y-2 text-xs">
                <div className="flex justify-between">
                  <span className="text-slate-500">Base Salary:</span>
                  <span className="font-semibold text-slate-800">LKR {selectedEmp.baseSalary.toLocaleString()}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Daily Wage Rate:</span>
                  <span className="font-semibold text-slate-800">LKR {selectedEmp.dailyRate.toLocaleString()} / day</span>
                </div>
                <div className="flex justify-between border-t border-slate-200 pt-1.5">
                  <span className="text-slate-500">Auto-Detected Incidents:</span>
                  <span className="font-semibold text-slate-800">
                    {selectedEmp.halfDaysCount} Half Day(s), {selectedEmp.casualDaysCount} Casual, {selectedEmp.medicalDaysCount} Medical
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">System Calculated Cut:</span>
                  <span className="font-bold text-slate-900">LKR {selectedEmp.calculatedDeduction.toLocaleString()}</span>
                </div>
              </div>

              {/* Quick Presets */}
              <div>
                <label className="text-xs font-semibold text-slate-700 mb-1.5 block">Quick Action Presets</label>
                <div className="grid grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={() => setCustomAmount("0")}
                    className="p-2 text-xs font-semibold rounded-xl border border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 transition text-center"
                  >
                    Waive 100% (LKR 0)
                  </button>
                  <button
                    type="button"
                    onClick={() => setCustomAmount(String(Math.round(selectedEmp.calculatedDeduction * 0.5)))}
                    className="p-2 text-xs font-semibold rounded-xl border border-amber-200 bg-amber-50 text-amber-700 hover:bg-amber-100 transition text-center"
                  >
                    50% Discount
                  </button>
                  <button
                    type="button"
                    onClick={() => setCustomAmount(String(selectedEmp.calculatedDeduction))}
                    className="p-2 text-xs font-semibold rounded-xl border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 transition text-center"
                  >
                    Reset to Calculated
                  </button>
                </div>
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-700 mb-1 block">Final Salary Deduction (LKR)</label>
                <input
                  type="number"
                  value={customAmount}
                  onChange={(e) => setCustomAmount(e.target.value)}
                  className="w-full text-base font-bold text-slate-900 border border-slate-200 rounded-xl px-3.5 py-2.5 outline-none focus:border-blue-500"
                />
                <p className="text-[11px] text-slate-600 mt-1">
                  This exact amount will be deducted from this employee&apos;s payslip for {month} {year}.
                </p>
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-700 mb-1 block">HR Justification / Note</label>
                <textarea
                  rows={2}
                  placeholder="e.g., Approved medical exemption by HR Director; partial waiver granted."
                  value={customNotes}
                  onChange={(e) => setCustomNotes(e.target.value)}
                  className="w-full text-xs border border-slate-200 rounded-xl px-3 py-2 outline-none focus:border-blue-500 resize-none"
                />
              </div>

              <div className="flex gap-2 justify-end pt-2">
                <button
                  type="button"
                  onClick={() => setCustomizeModalOpen(false)}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-xl transition"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={savingCustom}
                  onClick={handleSaveCustomize}
                  className="btn-press px-4 py-2 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white rounded-xl text-xs font-semibold transition shadow-md disabled:opacity-50"
                >
                  {savingCustom ? "Saving..." : "Apply Adjustment"}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* MODAL 3: Log Shortage / Damage Expense Record */}
        {shortageModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <div className="absolute inset-0 bg-slate-900/40" onClick={() => setShortageModalOpen(false)} />
            <div className="relative bg-white rounded-3xl p-6 w-full max-w-md shadow-2xl border border-slate-100 space-y-4">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div className="flex items-center gap-2">
                  <span className="p-2 rounded-xl bg-amber-50 text-amber-600 border border-amber-200">
                    <AlertTriangle className="w-4 h-4" />
                  </span>
                  <h3 className="font-bold text-base text-slate-900">Log Shortage / Damage Expense</h3>
                </div>
                <button
                  onClick={() => setShortageModalOpen(false)}
                  className="w-8 h-8 rounded-full hover:bg-slate-100 flex items-center justify-center text-slate-500"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="space-y-3 text-xs">
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Target Employee *</label>
                  <select
                    value={shortageForm.user_id}
                    onChange={(e) => setShortageForm({ ...shortageForm, user_id: e.target.value })}
                    className="w-full text-xs font-semibold border border-slate-200 rounded-xl px-3 py-2 outline-none focus:border-amber-500 bg-white"
                  >
                    <option value="">-- Select Employee --</option>
                    {employees.map((emp) => (
                      <option key={emp.id} value={emp.id}>
                        {emp.name} ({emp.department || "Staff"})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="font-bold text-slate-700 block mb-1">Category</label>
                    <select
                      value={shortageForm.category}
                      onChange={(e) => setShortageForm({ ...shortageForm, category: e.target.value })}
                      className="w-full text-xs border border-slate-200 rounded-xl px-3 py-2 outline-none focus:border-amber-500 bg-white"
                    >
                      <option value="Equipment Damage">Equipment Damage</option>
                      <option value="Cash Shortage">Cash Shortage</option>
                      <option value="Inventory Loss">Inventory Loss</option>
                      <option value="Vehicle Damage">Vehicle Damage</option>
                      <option value="Other">Other</option>
                    </select>
                  </div>

                  <div>
                    <label className="font-bold text-slate-700 block mb-1">Incident Date</label>
                    <input
                      type="date"
                      value={shortageForm.incident_date}
                      onChange={(e) => setShortageForm({ ...shortageForm, incident_date: e.target.value })}
                      className="w-full text-xs border border-slate-200 rounded-xl px-3 py-2 outline-none focus:border-amber-500"
                    />
                  </div>
                </div>

                <div>
                  <label className="font-bold text-slate-700 block mb-1">Item / Damage Description *</label>
                  <input
                    type="text"
                    placeholder="e.g., Broke laptop screen / Till cash shortage of LKR 2,500"
                    value={shortageForm.item_description}
                    onChange={(e) => setShortageForm({ ...shortageForm, item_description: e.target.value })}
                    className="w-full text-xs border border-slate-200 rounded-xl px-3 py-2 outline-none focus:border-amber-500 font-medium"
                  />
                </div>

                <div>
                  <label className="font-bold text-slate-700 block mb-1">Deduction Amount (LKR) *</label>
                  <input
                    type="number"
                    min="0"
                    placeholder="e.g. 5000"
                    value={shortageForm.amount}
                    onChange={(e) => setShortageForm({ ...shortageForm, amount: e.target.value })}
                    className="w-full text-sm font-bold text-rose-600 border border-slate-200 rounded-xl px-3 py-2 outline-none focus:border-rose-500"
                  />
                  <p className="text-[11px] text-slate-500 mt-1">
                    This amount will be automatically deducted from the employee&apos;s net salary during payroll.
                  </p>
                </div>

                <div>
                  <label className="font-bold text-slate-700 block mb-1">Additional Notes</label>
                  <textarea
                    rows={2}
                    placeholder="Optional details or incident reference number..."
                    value={shortageForm.notes}
                    onChange={(e) => setShortageForm({ ...shortageForm, notes: e.target.value })}
                    className="w-full text-xs border border-slate-200 rounded-xl px-3 py-2 outline-none focus:border-amber-500 resize-none"
                  />
                </div>
              </div>

              <div className="flex gap-2 justify-end pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShortageModalOpen(false)}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-xl transition"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={savingShortage}
                  onClick={handleSaveShortage}
                  className="btn-press px-4 py-2 bg-gradient-to-r from-amber-600 to-orange-600 hover:from-amber-700 hover:to-orange-700 text-white rounded-xl text-xs font-semibold transition shadow-md disabled:opacity-50"
                >
                  {savingShortage ? "Saving..." : "Save Shortage Record"}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </AppShell>
  );
}
