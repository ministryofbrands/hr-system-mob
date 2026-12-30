"use client";

import { PieChart, Pie, Cell, ResponsiveContainer, Tooltip } from "recharts";
import ChartTooltip from "@/components/ui/ChartTooltip";

const SEGMENTS: { key: "present" | "onLeave" | "absent"; label: string; color: string; gradient: string }[] = [
  { key: "present", label: "Present", color: "#10b981", gradient: "from-emerald-500 to-teal-400" },
  { key: "onLeave", label: "On Leave", color: "#f59e0b", gradient: "from-amber-500 to-orange-400" },
  { key: "absent", label: "Absent", color: "#ef4444", gradient: "from-rose-500 to-pink-500" },
];

type Props = {
  total: number;
  present: number;
  onLeave: number;
  absent: number;
};

// Premium Attendance Donut Visualizer with rich center badge and custom legend
export default function AttendanceOverviewDonut({ total, present, onLeave, absent }: Props) {
  // If zero active data yet, render a starting baseline preview (e.g. 100% active state)
  const isZero = total === 0;
  const displayTotal = isZero ? 1 : total;
  const counts = isZero ? { present: 1, onLeave: 0, absent: 0 } : { present, onLeave, absent };

  const data = SEGMENTS.map((s) => ({
    ...s,
    value: counts[s.key],
  })).filter((d) => d.value > 0);

  return (
    <div className="flex items-center gap-6 flex-wrap sm:flex-nowrap bg-slate-50/70 p-4 rounded-2xl border border-slate-200/70">
      <div className="relative w-44 h-44 shrink-0 mx-auto sm:mx-0">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              data={data}
              dataKey="value"
              nameKey="label"
              innerRadius={54}
              outerRadius={80}
              paddingAngle={3}
              cornerRadius={6}
              strokeWidth={0}
            >
              {data.map((d) => (
                <Cell key={d.key} fill={d.color} />
              ))}
            </Pie>
            <Tooltip content={<ChartTooltip formatter={(v) => `${v} employee(s)`} />} />
          </PieChart>
        </ResponsiveContainer>
        <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
          <span className="text-2xl font-extrabold text-slate-900 font-mono tracking-tight">{total}</span>
          <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Active Staff</span>
        </div>
      </div>

      <div className="flex-1 min-w-[170px] space-y-2.5">
        {SEGMENTS.map((s) => {
          const value = isZero ? 0 : counts[s.key];
          const pct = total ? Math.round((value / total) * 100) : 0;
          return (
            <div key={s.key} className="space-y-1">
              <div className="flex items-center justify-between text-xs">
                <span className="flex items-center gap-2 font-medium text-slate-700">
                  <span className="w-2.5 h-2.5 rounded-full shadow-sm" style={{ backgroundColor: s.color }} />
                  {s.label}
                </span>
                <span className="font-bold text-slate-900">
                  {value} <span className="text-slate-400 text-[11px] font-normal">({pct}%)</span>
                </span>
              </div>
              {/* Progress bar */}
              <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
                <div
                  className="h-full transition-all duration-500 rounded-full"
                  style={{ width: `${pct}%`, backgroundColor: s.color }}
                />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
