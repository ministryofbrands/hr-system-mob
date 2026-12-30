"use client";

import { AreaChart, Area, XAxis, YAxis, ResponsiveContainer, Tooltip, CartesianGrid } from "recharts";
import ChartTooltip from "@/components/ui/ChartTooltip";
import { CHART_PALETTE } from "@/lib/chartColors";

export type TrendPoint = { label: string; value: number };

// Shared "heartbeat" trend line — a sharp, linear (not smoothed) area chart
// so the line reads like a pulse/EKG trace rather than a soft curve. Used
// wherever a page wants a colorful trend at a glance (salary progression,
// payroll history, attendance rate) without pulling in a new chart library.
export default function HeartbeatTrend({
  data,
  color = CHART_PALETTE[0],
  valueFormatter,
  height = 160,
  gradientId,
}: {
  data: TrendPoint[];
  color?: string;
  valueFormatter?: (value: number | string) => string;
  height?: number;
  gradientId?: string;
}) {
  const id = gradientId || `hb-${color.replace("#", "")}`;

  if (!data || data.length === 0) {
    return <p className="text-sm text-slate-500 py-8 text-center">Not enough data yet to chart a trend.</p>;
  }

  return (
    <div style={{ height }}>
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
          <defs>
            <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={color} stopOpacity={0.45} />
              <stop offset="100%" stopColor={color} stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
          <XAxis dataKey="label" tick={{ fontSize: 10, fill: "#64748b" }} tickLine={false} axisLine={false} />
          <YAxis tick={{ fontSize: 10, fill: "#64748b" }} tickLine={false} axisLine={false} width={32} />
          <Tooltip content={<ChartTooltip formatter={valueFormatter} />} />
          <Area
            type="linear"
            dataKey="value"
            name="Value"
            stroke={color}
            strokeWidth={2.5}
            fill={`url(#${id})`}
            dot={{ r: 3, strokeWidth: 2, fill: "#fff", stroke: color }}
            activeDot={{ r: 5, strokeWidth: 2 }}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
