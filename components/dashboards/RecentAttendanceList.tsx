"use client";

import clsx from "clsx";
import { MapPin } from "lucide-react";
import { initialsFor, colorForName } from "@/lib/avatarColor";
import { formatTimeDisplay } from "@/lib/time";

export type RecentAttendanceRow = {
  user_id: string;
  name: string;
  title: string;
  department: string;
  avatar_url: string | null;
  avatar_color: string | null;
  check_in: string | null;
  status: string;
  branch_name?: string;
};

const STATUS_STYLE: Record<string, string> = {
  Present: "bg-emerald-50 text-emerald-700 border border-emerald-200",
  Late: "bg-amber-50 text-amber-700 border border-amber-200",
  Absent: "bg-red-50 text-red-700 border border-red-200",
};

// Today's most recent check-ins, org-wide — HR Admin/Director/Super Admin
// dashboards only with Multi-Branch location badges.
export default function RecentAttendanceList({ rows }: { rows: RecentAttendanceRow[] }) {
  if (rows.length === 0) {
    return <p className="text-sm text-slate-500 py-8 text-center">No check-ins recorded today yet.</p>;
  }

  return (
    <ul className="space-y-1">
      {rows.map((r) => (
        <li key={r.user_id} className="flex items-center gap-3 py-2.5 border-b border-slate-100 last:border-0 hover:bg-slate-50/50 px-2 rounded-xl transition-colors">
          {r.avatar_url ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={r.avatar_url} alt={r.name} className="w-9 h-9 rounded-full object-cover shrink-0" />
          ) : (
            <div
              className="w-9 h-9 rounded-full flex items-center justify-center text-white text-xs font-semibold shrink-0"
              style={{ backgroundColor: r.avatar_color || colorForName(r.name) }}
            >
              {initialsFor(r.name)}
            </div>
          )}
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <p className="text-sm font-semibold text-slate-900 truncate">{r.name}</p>
              {r.branch_name && (
                <span className="inline-flex items-center gap-1 text-[10px] font-bold bg-blue-50 text-blue-700 px-2 py-0.5 rounded-md border border-blue-100 shrink-0">
                  <MapPin className="w-2.5 h-2.5 text-blue-500" />
                  {r.branch_name}
                </span>
              )}
            </div>
            <p className="text-xs text-slate-500 truncate">{r.title} • {r.department || "General"}</p>
          </div>
          <div className="text-right shrink-0">
            <p className="text-xs font-mono font-medium text-slate-700 mb-0.5">{r.check_in ? formatTimeDisplay(r.check_in) : "—:—"}</p>
            <span className={clsx("text-[10px] font-bold px-2 py-0.5 rounded-full", STATUS_STYLE[r.status] || "bg-slate-100 text-slate-600")}>
              {r.status === "Present" ? "In" : r.status}
            </span>
          </div>
        </li>
      ))}
    </ul>
  );
}
