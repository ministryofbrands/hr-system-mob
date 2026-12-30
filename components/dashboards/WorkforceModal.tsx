"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Users, X, Download, UserPlus, ArrowRight, Building2, CheckCircle2,
  Home, CalendarOff, UserX, Loader2, Sparkles, ShieldCheck
} from "lucide-react";
import { useToast } from "@/components/ui/Toast";

type DepartmentHeadcount = { department: string; count: number };

type EmployeeRow = {
  id: string;
  name: string;
  email: string;
  department: string;
  title: string;
  role: string;
  account_status: string;
  created_at: string;
};

type Props = {
  open: boolean;
  onClose: () => void;
  headcountByDept: DepartmentHeadcount[];
  totalUsers: number;
  todayOverview?: {
    total_active: number;
    present: number;
    late: number;
    on_leave: number;
    absent: number;
  } | null;
};

export default function WorkforceModal({
  open,
  onClose,
  headcountByDept,
  totalUsers,
  todayOverview,
}: Props) {
  const router = useRouter();
  const { toast } = useToast();
  const [employees, setEmployees] = useState<EmployeeRow[]>([]);
  const [loadingEmployees, setLoadingEmployees] = useState(false);

  useEffect(() => {
    if (!open) return;
    setLoadingEmployees(true);
    fetch("/api/employees", { credentials: "include" })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data && data.employees) {
          setEmployees(data.employees);
        }
      })
      .catch(() => {})
      .finally(() => setLoadingEmployees(false));
  }, [open]);

  if (!open) return null;

  function exportCSV() {
    if (!employees.length) {
      toast({ variant: "info", title: "No employees to export" });
      return;
    }
    const headers = ["Name", "Email", "Department", "Title", "Role", "Status", "Joined"];
    const rows = employees.map((e) => [
      `"${e.name || ""}"`,
      `"${e.email || ""}"`,
      `"${e.department || ""}"`,
      `"${e.title || ""}"`,
      `"${e.role || ""}"`,
      `"${e.account_status || ""}"`,
      `"${e.created_at ? new Date(e.created_at).toLocaleDateString() : ""}"`,
    ]);
    const csvContent = "data:text/csv;charset=utf-8," + [headers.join(","), ...rows.map((r) => r.join(","))].join("\n");
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", `workforce-directory-${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    toast({ variant: "success", title: "Workforce report exported successfully" });
  }

  const presentTotal = (todayOverview?.present ?? 0) + (todayOverview?.late ?? 0);
  const onLeaveTotal = todayOverview?.on_leave ?? 0;
  const absentTotal = todayOverview?.absent ?? 0;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-slate-900/60" onClick={onClose} />
      <div className="relative bg-white rounded-3xl p-6 sm:p-7 w-full max-w-3xl max-h-[90vh] overflow-y-auto shadow-2xl border border-slate-200 ring-1 ring-slate-200/50 space-y-6">
        
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-100 pb-4">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-indigo-500 to-blue-600 flex items-center justify-center text-white shadow-md">
              <Users className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
                Workforce Intelligence &amp; Analytics
                <span className="text-xs bg-indigo-100 text-indigo-700 font-semibold px-2.5 py-0.5 rounded-full">
                  Real DB Data
                </span>
              </h2>
              <p className="text-xs text-slate-500">Live breakdown of active staff, departments, and real-time attendance</p>
            </div>
          </div>
          <button onClick={onClose} aria-label="Close" className="p-2 text-slate-400 hover:text-slate-600 rounded-full hover:bg-slate-100 transition-colors">
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Real-time Status KPI Cards */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="bg-indigo-50/70 border border-indigo-100 p-3.5 rounded-2xl">
            <div className="flex items-center justify-between text-indigo-600 mb-1">
              <span className="text-[11px] font-semibold uppercase tracking-wider">Total Headcount</span>
              <Users className="w-4 h-4" />
            </div>
            <p className="text-xl font-extrabold text-slate-900">{totalUsers}</p>
            <p className="text-[10px] text-slate-500 mt-0.5">Active employees</p>
          </div>

          <div className="bg-emerald-50/70 border border-emerald-100 p-3.5 rounded-2xl">
            <div className="flex items-center justify-between text-emerald-600 mb-1">
              <span className="text-[11px] font-semibold uppercase tracking-wider">Present Today</span>
              <CheckCircle2 className="w-4 h-4" />
            </div>
            <p className="text-xl font-extrabold text-slate-900">{presentTotal}</p>
            <p className="text-[10px] text-slate-500 mt-0.5">
              {totalUsers > 0 ? `${Math.round((presentTotal / totalUsers) * 100)}% attendance` : "0%"}
            </p>
          </div>

          <div className="bg-amber-50/70 border border-amber-100 p-3.5 rounded-2xl">
            <div className="flex items-center justify-between text-amber-600 mb-1">
              <span className="text-[11px] font-semibold uppercase tracking-wider">On Leave</span>
              <CalendarOff className="w-4 h-4" />
            </div>
            <p className="text-xl font-extrabold text-slate-900">{onLeaveTotal}</p>
            <p className="text-[10px] text-slate-500 mt-0.5">Approved leave today</p>
          </div>

          <div className="bg-rose-50/70 border border-rose-100 p-3.5 rounded-2xl">
            <div className="flex items-center justify-between text-rose-600 mb-1">
              <span className="text-[11px] font-semibold uppercase tracking-wider">Absent</span>
              <UserX className="w-4 h-4" />
            </div>
            <p className="text-xl font-extrabold text-slate-900">{absentTotal}</p>
            <p className="text-[10px] text-slate-500 mt-0.5">Unexcused today</p>
          </div>
        </div>

        {/* Action Bar */}
        <div className="flex items-center justify-between gap-3 flex-wrap bg-slate-50 p-3.5 rounded-2xl border border-slate-200">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-indigo-600 shrink-0" />
            <span className="text-xs font-semibold text-slate-700">Quick Workforce Actions</span>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <button
              onClick={exportCSV}
              className="btn-press inline-flex items-center gap-1.5 text-xs font-semibold px-3.5 py-2 rounded-xl bg-white border border-slate-200 text-slate-700 hover:bg-slate-100 shadow-sm"
            >
              <Download className="w-3.5 h-3.5 text-indigo-600" /> Export Directory CSV
            </button>
            <button
              onClick={() => {
                onClose();
                router.push("/employees?onboard=1");
              }}
              className="btn-press inline-flex items-center gap-1.5 text-xs font-semibold px-3.5 py-2 rounded-xl bg-indigo-600 text-white hover:bg-indigo-700 shadow-sm"
            >
              <UserPlus className="w-3.5 h-3.5" /> Add Employee
            </button>
          </div>
        </div>

        {/* Department Breakdown Table */}
        <div className="space-y-2">
          <h3 className="text-xs font-bold text-slate-800 uppercase tracking-wider flex items-center gap-1.5">
            <Building2 className="w-4 h-4 text-indigo-600" /> Department Headcount Distribution
          </h3>
          {headcountByDept.length === 0 ? (
            <div className="text-center py-6 bg-slate-50 rounded-2xl border border-slate-100">
              <p className="text-xs text-slate-500">No department data recorded yet. Add employees with assigned departments to see real distribution.</p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100 border border-slate-200 rounded-2xl overflow-hidden bg-white">
              {headcountByDept.map((dept) => {
                const pct = totalUsers > 0 ? Math.round((dept.count / totalUsers) * 100) : 0;
                return (
                  <div key={dept.department} className="p-3 sm:px-4 flex items-center justify-between gap-4 hover:bg-slate-50/80 transition-colors">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between mb-1">
                        <span className="text-xs font-bold text-slate-900 truncate">{dept.department}</span>
                        <span className="text-xs font-semibold text-indigo-600">{dept.count} employee{dept.count === 1 ? "" : "s"} ({pct}%)</span>
                      </div>
                      <div className="w-full h-2 rounded-full bg-slate-100 overflow-hidden">
                        <div className="h-full bg-gradient-to-r from-indigo-500 to-blue-500 rounded-full transition-all duration-300" style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Employee Roster Snapshot */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-bold text-slate-800 uppercase tracking-wider">Active Employees Directory Snapshot</h3>
            <button
              onClick={() => {
                onClose();
                router.push("/employees");
              }}
              className="text-xs font-semibold text-indigo-600 hover:text-indigo-700 inline-flex items-center gap-1"
            >
              View Full Directory <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {loadingEmployees ? (
            <div className="flex items-center justify-center py-8 text-slate-400">
              <Loader2 className="w-5 h-5 animate-spin mr-2" /> Loading employees...
            </div>
          ) : employees.length === 0 ? (
            <div className="text-center py-6 bg-slate-50 rounded-2xl border border-slate-100">
              <p className="text-xs text-slate-500">No active employees found.</p>
            </div>
          ) : (
            <div className="max-h-48 overflow-y-auto divide-y divide-slate-100 border border-slate-200 rounded-2xl bg-white">
              {employees.slice(0, 8).map((emp) => (
                <div key={emp.id} className="p-2.5 px-4 flex items-center justify-between gap-3 hover:bg-slate-50 text-xs">
                  <div className="min-w-0">
                    <p className="font-bold text-slate-900 truncate">{emp.name}</p>
                    <p className="text-[11px] text-slate-500 truncate">{emp.title || emp.role} · {emp.department}</p>
                  </div>
                  <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700 capitalize shrink-0">
                    {emp.account_status}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="pt-3 border-t border-slate-100 flex items-center justify-end">
          <button
            onClick={onClose}
            className="btn-press text-xs font-semibold px-5 py-2.5 rounded-full bg-slate-900 text-white hover:bg-slate-800"
          >
            Close Breakdown
          </button>
        </div>

      </div>
    </div>
  );
}
