"use client";

import { useMemo } from "react";
import { useRouter } from "next/navigation";
import { PieChart as PieIcon, ShieldAlert, ArrowRight, CheckCircle2, Clock, FileText, Sparkles } from "lucide-react";
import { PieChart, Pie, Cell, ResponsiveContainer, Tooltip } from "recharts";
import ChartTooltip from "@/components/ui/ChartTooltip";

type Props = {
  awaitingApprovalOffboardingCount: number;
  escalatedLeaveCount: number;
  pendingLeaveCount?: number;
  approvedCount?: number;
};

export default function ExecutiveApprovalsCard({
  awaitingApprovalOffboardingCount,
  escalatedLeaveCount,
  pendingLeaveCount = 0,
  approvedCount = 0,
}: Props) {
  const router = useRouter();

  const totalPending = awaitingApprovalOffboardingCount + escalatedLeaveCount + pendingLeaveCount;
  const totalItems = totalPending + approvedCount;
  const clearanceRate = totalItems > 0 ? Math.round((approvedCount / totalItems) * 100) : 100;

  const donutData = useMemo(() => {
    if (totalPending === 0) {
      return [
        { name: "All Clear (Approved)", value: Math.max(1, approvedCount), color: "#10b981" }
      ];
    }
    const items = [];
    if (awaitingApprovalOffboardingCount > 0) {
      items.push({ name: "Terminations", value: awaitingApprovalOffboardingCount, color: "#f59e0b", path: "/offboarding" });
    }
    if (escalatedLeaveCount > 0) {
      items.push({ name: "Escalated Leave", value: escalatedLeaveCount, color: "#f43f5e", path: "/leave" });
    }
    if (pendingLeaveCount > 0) {
      items.push({ name: "Regular Leave", value: pendingLeaveCount, color: "#6366f1", path: "/leave" });
    }
    if (approvedCount > 0) {
      items.push({ name: "Cleared / Approved", value: approvedCount, color: "#10b981", path: "/leave" });
    }
    return items;
  }, [awaitingApprovalOffboardingCount, escalatedLeaveCount, pendingLeaveCount, approvedCount, totalPending]);

  return (
    <div className="bg-white rounded-xl p-5 shadow-xs border border-slate-200 space-y-4 flex flex-col justify-between">
      
      {/* Card Header */}
      <div className="flex items-center justify-between">
        <div>
          <h3 className="font-semibold text-slate-900 flex items-center gap-2 text-sm">
            <PieIcon className="w-4 h-4 text-slate-600 shrink-0" />
            Approvals Queue
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">Pending governance decisions</p>
        </div>
        <button
          onClick={() => router.push(awaitingApprovalOffboardingCount > 0 ? "/offboarding" : "/leave")}
          className="text-xs font-medium px-3 py-1 rounded-lg bg-slate-100 text-slate-700 hover:bg-slate-200 transition-colors flex items-center gap-1 shrink-0 cursor-pointer"
        >
          Review ({totalPending}) <ArrowRight className="w-3 h-3" />
        </button>
      </div>

      {/* Donut Chart with Center KPI Badge */}
      <div className="relative h-44 flex items-center justify-center">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              data={donutData}
              dataKey="value"
              nameKey="name"
              innerRadius={48}
              outerRadius={72}
              paddingAngle={4}
              cornerRadius={6}
            >
              {donutData.map((d, i) => (
                <Cell key={i} fill={d.color} />
              ))}
            </Pie>
            <Tooltip content={<ChartTooltip formatter={(v) => `${v} request(s)`} />} />
          </PieChart>
        </ResponsiveContainer>

        {/* Center Label */}
        <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none text-center">
          <span className="text-2xl font-black text-slate-900 leading-none">{totalPending}</span>
          <span className={`text-[10px] font-semibold uppercase tracking-wider mt-1 px-2 py-0.5 rounded-full ${
            totalPending === 0 ? "bg-emerald-100 text-emerald-700" : "bg-amber-100 text-amber-800"
          }`}>
            {totalPending === 0 ? "All Clear" : "Pending"}
          </span>
        </div>
      </div>

      {/* Legend & Category Pills */}
      <div className="grid grid-cols-2 gap-2 text-xs pt-1 border-t border-slate-100">
        <div
          onClick={() => router.push("/offboarding")}
          className="flex items-center justify-between p-2 rounded-xl bg-white/80 border border-slate-200/80 cursor-pointer hover:border-amber-400 transition-colors"
        >
          <div className="flex items-center gap-1.5 min-w-0">
            <span className="w-2.5 h-2.5 rounded-full bg-amber-500 shrink-0" />
            <span className="font-semibold text-slate-700 truncate text-[11px]">Terminations</span>
          </div>
          <span className="font-bold text-slate-900 shrink-0 text-[11px] ml-1">{awaitingApprovalOffboardingCount}</span>
        </div>

        <div
          onClick={() => router.push("/leave")}
          className="flex items-center justify-between p-2 rounded-xl bg-white/80 border border-slate-200/80 cursor-pointer hover:border-rose-400 transition-colors"
        >
          <div className="flex items-center gap-1.5 min-w-0">
            <span className="w-2.5 h-2.5 rounded-full bg-rose-500 shrink-0" />
            <span className="font-semibold text-slate-700 truncate text-[11px]">Escalated Leave</span>
          </div>
          <span className="font-bold text-slate-900 shrink-0 text-[11px] ml-1">{escalatedLeaveCount}</span>
        </div>
      </div>

      {/* Queue Health Progress Bar */}
      <div className="space-y-1.5 pt-1">
        <div className="flex items-center justify-between text-[11px]">
          <span className="text-slate-500 font-medium flex items-center gap-1">
            <CheckCircle2 className="w-3 h-3 text-emerald-600" /> Clearance Efficiency
          </span>
          <span className="font-bold text-slate-800">{clearanceRate}%</span>
        </div>
        <div className="w-full h-1.5 rounded-full bg-slate-200 overflow-hidden">
          <div
            className="h-full bg-gradient-to-r from-emerald-500 to-teal-500 rounded-full transition-all duration-300"
            style={{ width: `${clearanceRate}%` }}
          />
        </div>
      </div>

    </div>
  );
}
