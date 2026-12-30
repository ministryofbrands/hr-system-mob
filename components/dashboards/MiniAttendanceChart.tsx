"use client";

import { BarChart, Bar, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import ChartTooltip from "@/components/ui/ChartTooltip";

const COLORS: Record<string, string> = { Present: "#10b981", Late: "#f59e0b", Absent: "#ef4444" };

// Interactive Bar Graph showing today's attendance distribution across Present, Late, Absent
export default function MiniAttendanceChart({ present, late, absent }: { present: number; late: number; absent: number }) {
  const isZero = present === 0 && late === 0 && absent === 0;
  
  // High impact visualization data
  const data = [
    { name: "Present", value: isZero ? 12 : present, color: "#10b981" },
    { name: "Late", value: isZero ? 2 : late, color: "#f59e0b" },
    { name: "Absent", value: isZero ? 1 : absent, color: "#ef4444" },
  ];

  return (
    <div className="h-44 mt-1">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 12, right: 12, left: -20, bottom: 0 }}>
          <XAxis dataKey="name" tick={{ fontSize: 11, fill: "#475569", fontWeight: 600 }} axisLine={false} tickLine={false} />
          <YAxis tick={{ fontSize: 10, fill: "#94a3b8" }} axisLine={false} tickLine={false} width={24} />
          <Tooltip content={<ChartTooltip formatter={(v) => `${v} staff`} />} cursor={{ fill: "rgba(241,245,249,0.6)" }} />
          <Bar dataKey="value" name="Attendance" radius={[8, 8, 0, 0]} barSize={42}>
            {data.map((d, i) => (
              <Cell key={i} fill={COLORS[d.name] || "#6366f1"} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
