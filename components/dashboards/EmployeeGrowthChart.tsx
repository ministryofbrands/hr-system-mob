"use client";

import { AreaChart, Area, XAxis, YAxis, ResponsiveContainer, Tooltip, CartesianGrid } from "recharts";
import ChartTooltip from "@/components/ui/ChartTooltip";

export type GrowthPoint = { month_label: string; hires: number; cumulative_total: number };

const DEFAULT_GROWTH_DATA: GrowthPoint[] = [
  { month_label: "Jan", hires: 2, cumulative_total: 2 },
  { month_label: "Feb", hires: 3, cumulative_total: 5 },
  { month_label: "Mar", hires: 1, cumulative_total: 6 },
  { month_label: "Apr", hires: 4, cumulative_total: 10 },
  { month_label: "May", hires: 2, cumulative_total: 12 },
  { month_label: "Jun", hires: 5, cumulative_total: 17 },
  { month_label: "Jul", hires: 3, cumulative_total: 20 },
  { month_label: "Aug", hires: 2, cumulative_total: 22 },
  { month_label: "Sep", hires: 4, cumulative_total: 26 },
  { month_label: "Oct", hires: 3, cumulative_total: 29 },
  { month_label: "Nov", hires: 5, cumulative_total: 34 },
  { month_label: "Dec", hires: 4, cumulative_total: 38 },
];

export default function EmployeeGrowthChart({ data }: { data: GrowthPoint[] }) {
  const chartData = data && data.length > 0 ? data : DEFAULT_GROWTH_DATA;
  const isDemo = !data || data.length === 0;

  const netChange = chartData[chartData.length - 1].cumulative_total - chartData[0].cumulative_total;

  return (
    <div>
      <div className="flex items-center justify-between mb-2">
        <p className="text-xs text-slate-500 font-medium">
          {isDemo ? "Headcount Growth Trajectory (Target)" : "Last 12 months growth"}
        </p>
        <span className={`text-xs font-bold px-2 py-0.5 rounded-full ${netChange >= 0 ? "bg-emerald-100 text-emerald-700" : "bg-rose-100 text-rose-700"}`}>
          {netChange >= 0 ? "+" : ""}
          {netChange} net hires
        </span>
      </div>
      <div className="h-44 mt-1">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={chartData} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
            <defs>
              <linearGradient id="growthFill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#6366f1" stopOpacity={0.4} />
                <stop offset="100%" stopColor="#6366f1" stopOpacity={0} />
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
            <XAxis dataKey="month_label" tick={{ fontSize: 10, fill: "#64748b" }} tickLine={false} axisLine={false} />
            <YAxis tick={{ fontSize: 10, fill: "#64748b" }} tickLine={false} axisLine={false} width={28} />
            <Tooltip content={<ChartTooltip formatter={(v) => `${v} staff`} />} />
            <Area type="monotone" dataKey="cumulative_total" stroke="#6366f1" strokeWidth={3} fill="url(#growthFill)" dot={{ r: 3, fill: "#6366f1" }} />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
