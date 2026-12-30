"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { BarChart3, Users, Search, ArrowRight, UserPlus, Sparkles, Building2, CheckCircle2 } from "lucide-react";
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, Cell } from "recharts";
import ChartTooltip from "@/components/ui/ChartTooltip";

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
  headcountByDept: { department: string; count: number }[];
  totalUsers?: number;
};

const DEPT_COLORS = ["#1e293b", "#334155", "#475569", "#64748b", "#2563eb", "#1d4ed8"];

function getInitials(name: string): string {
  if (!name) return "E";
  const parts = name.trim().split(" ");
  if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
  return name.slice(0, 2).toUpperCase();
}

function getAvatarGradient(name: string): string {
  const gradients = [
    "from-blue-500 to-indigo-600",
    "from-emerald-500 to-teal-600",
    "from-purple-500 to-violet-600",
    "from-amber-500 to-orange-600",
    "from-rose-500 to-pink-600",
    "from-cyan-500 to-blue-600",
  ];
  let hash = 0;
  for (let i = 0; i < name.length; i++) hash = name.charCodeAt(i) + ((hash << 5) - hash);
  return gradients[Math.abs(hash) % gradients.length];
}

export default function DepartmentHeadcountCard({ headcountByDept, totalUsers }: Props) {
  const router = useRouter();
  const [employees, setEmployees] = useState<EmployeeRow[]>([]);
  const [loadingEmployees, setLoadingEmployees] = useState(true);
  const [selectedDept, setSelectedDept] = useState<string>("ALL");
  const [searchQuery, setSearchQuery] = useState<string>("");

  useEffect(() => {
    let cancelled = false;
    setLoadingEmployees(true);
    fetch("/api/employees", { credentials: "include" })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (cancelled) return;
        if (data && Array.isArray(data.employees)) {
          setEmployees(data.employees);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoadingEmployees(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // Compute 100% DB-driven dept data for chart
  const deptChartData = useMemo(() => {
    if (headcountByDept && headcountByDept.length > 0) {
      return headcountByDept.map((d) => ({
        name: d.department?.trim() || "General",
        count: Number(d.count || 0),
      }));
    }
    // Fallback using loaded employees if headcountByDept RPC was empty
    if (employees.length > 0) {
      const counts: Record<string, number> = {};
      for (const emp of employees) {
        const dept = emp.department?.trim() || "General";
        counts[dept] = (counts[dept] || 0) + 1;
      }
      return Object.entries(counts).map(([name, count]) => ({ name, count }));
    }
    if (totalUsers && totalUsers > 0) {
      return [{ name: "General / Staff", count: totalUsers }];
    }
    return [];
  }, [headcountByDept, employees, totalUsers]);

  // Unique department list for tabs
  const deptList = useMemo(() => {
    const set = new Set<string>();
    for (const d of deptChartData) {
      if (d.name) set.add(d.name);
    }
    return Array.from(set);
  }, [deptChartData]);

  // Filtered employees list
  const filteredEmployees = useMemo(() => {
    return employees.filter((emp) => {
      const empDept = emp.department?.trim() || "General";
      const matchesDept = selectedDept === "ALL" || empDept.toLowerCase() === selectedDept.toLowerCase();
      const query = searchQuery.trim().toLowerCase();
      const matchesQuery = !query || emp.name.toLowerCase().includes(query) || (emp.title && emp.title.toLowerCase().includes(query)) || (emp.department && emp.department.toLowerCase().includes(query));
      return matchesDept && matchesQuery;
    });
  }, [employees, selectedDept, searchQuery]);

  return (
    <div className="lg:col-span-2 bg-white rounded-xl p-5 shadow-xs border border-slate-200 space-y-4">
      
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100">
        <div>
          <h3 className="font-semibold text-slate-900 flex items-center gap-2 text-sm">
            <BarChart3 className="w-4 h-4 text-slate-600 shrink-0" />
            Department Headcount
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Department distribution and employee directory
          </p>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-xs font-medium text-slate-600 bg-slate-100 px-2.5 py-1 rounded-lg flex items-center gap-1.5">
            <Building2 className="w-3.5 h-3.5 text-slate-500" />
            {deptChartData.length} Dept{deptChartData.length === 1 ? "" : "s"}
          </span>
          <button
            onClick={() => router.push("/employees")}
            className="text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 px-3 py-1 rounded-lg flex items-center gap-1 cursor-pointer"
          >
            View All ({employees.length}) <ArrowRight className="w-3 h-3 text-slate-400" />
          </button>
        </div>
      </div>

      {/* Bar Chart Section */}
      <div className="h-44">
        {deptChartData.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center p-4 bg-slate-50/60 rounded-2xl border border-slate-100">
            <Users className="w-7 h-7 text-slate-400 mb-2" />
            <p className="text-xs font-semibold text-slate-700">No Department Data Recorded Yet</p>
            <p className="text-[11px] text-slate-500 mt-0.5">Add employees to populate department distribution graphics.</p>
            <button
              onClick={() => router.push("/employees?onboard=1")}
              className="btn-press mt-2.5 text-[11px] font-semibold px-3.5 py-1.5 rounded-full bg-blue-600 text-white shadow-sm flex items-center gap-1"
            >
              <UserPlus className="w-3 h-3" /> Add Employee
            </button>
          </div>
        ) : (
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={deptChartData}
              margin={{ top: 10, right: 10, left: -20, bottom: 0 }}
              onClick={(state) => {
                if (state && state.activeLabel) {
                  setSelectedDept(state.activeLabel);
                }
              }}
            >
              <XAxis dataKey="name" tick={{ fontSize: 11, fill: "#475569" }} axisLine={false} tickLine={false} />
              <YAxis tick={{ fontSize: 10, fill: "#94a3b8" }} axisLine={false} tickLine={false} width={28} allowDecimals={false} />
              <Tooltip content={<ChartTooltip formatter={(v) => `${v} employee(s)`} />} cursor={{ fill: "#f1f5f9" }} />
              <Bar dataKey="count" name="Employees" radius={[8, 8, 0, 0]} barSize={36} className="cursor-pointer">
                {deptChartData.map((entry, i) => (
                  <Cell
                    key={i}
                    fill={selectedDept === entry.name ? "#2563eb" : DEPT_COLORS[i % DEPT_COLORS.length]}
                    opacity={selectedDept === "ALL" || selectedDept === entry.name ? 1 : 0.4}
                  />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        )}
      </div>

      {/* Department Filter Tabs & Search Bar */}
      <div className="space-y-3 pt-2 border-t border-slate-100">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
            <button
              onClick={() => setSelectedDept("ALL")}
              className={`text-[11px] font-semibold px-3 py-1 rounded-full whitespace-nowrap transition-colors ${
                selectedDept === "ALL"
                  ? "bg-blue-600 text-white shadow-sm"
                  : "bg-slate-100 text-slate-600 hover:bg-slate-200"
              }`}
            >
              All Staff ({employees.length})
            </button>
            {deptList.map((dept) => {
              const count = deptChartData.find((d) => d.name === dept)?.count ?? 0;
              const isActive = selectedDept === dept;
              return (
                <button
                  key={dept}
                  onClick={() => setSelectedDept(dept)}
                  className={`text-[11px] font-semibold px-3 py-1 rounded-full whitespace-nowrap transition-colors ${
                    isActive
                      ? "bg-blue-600 text-white shadow-sm"
                      : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                  }`}
                >
                  {dept} ({count})
                </button>
              );
            })}
          </div>

          <div className="relative shrink-0">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Find employee..."
              className="text-xs pl-8 pr-3 py-1 border border-slate-200 rounded-full w-full sm:w-36 focus:w-48 outline-none focus:border-blue-500 transition-all bg-white"
            />
          </div>
        </div>

        {/* Live Employee Profiles Roster Grid */}
        {loadingEmployees ? (
          <div className="py-6 text-center text-xs text-slate-400">Loading workforce profiles...</div>
        ) : filteredEmployees.length === 0 ? (
          <div className="py-6 text-center text-xs text-slate-500 bg-slate-50/50 rounded-2xl border border-slate-100">
            No employees found in {selectedDept === "ALL" ? "workforce roster" : selectedDept}.
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-44 overflow-y-auto pr-1">
            {filteredEmployees.map((emp) => (
              <div
                key={emp.id}
                className="flex items-center gap-3 p-2.5 bg-white border border-slate-200/80 hover:border-blue-300 rounded-2xl shadow-xs transition-all hover:shadow-sm"
              >
                <div
                  className={`w-8 h-8 rounded-full bg-gradient-to-br ${getAvatarGradient(
                    emp.name
                  )} text-white font-bold text-xs flex items-center justify-center shrink-0 shadow-xs`}
                >
                  {getInitials(emp.name)}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-1">
                    <p className="text-xs font-bold text-slate-900 truncate">{emp.name}</p>
                    <span className="text-[9px] font-semibold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700 capitalize shrink-0">
                      {emp.account_status || "Active"}
                    </span>
                  </div>
                  <p className="text-[10px] text-slate-500 truncate mt-0.5">
                    {emp.title || emp.role} <span className="text-slate-300">·</span> <span className="font-semibold text-blue-600">{emp.department || "General"}</span>
                  </p>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

    </div>
  );
}
