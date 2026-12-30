import { BarChart3, type LucideIcon } from "lucide-react";

type MetricCardProps = {
  label: string;
  value: string;
  sub: string;
  delta: string;
  progress: number;
  gradient: string;
  icon?: LucideIcon;
  accent?: string;
  tint?: string;
};

export default function MetricCard({ label, value, sub, delta, progress, icon: Icon, tint }: MetricCardProps) {
  return (
    <div className="bg-white rounded-xl p-4 border border-slate-200 shadow-xs hover:border-slate-300 transition-colors duration-150">
      <div className="flex items-center justify-between mb-2.5">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">{label}</span>
        <div className={`w-7 h-7 rounded-lg border border-slate-200/80 flex items-center justify-center text-slate-700 ${tint || "bg-slate-100"}`}>
          {Icon ? <Icon className="w-3.5 h-3.5" strokeWidth={2} /> : <BarChart3 className="w-3.5 h-3.5" strokeWidth={2} />}
        </div>
      </div>
      <p className="text-2xl font-bold text-slate-900 tracking-tight tabular-nums mb-0.5">{value}</p>
      <p className="text-xs text-slate-500 mb-3 truncate">{sub}</p>
      <div className="h-1 rounded-full bg-slate-100 overflow-hidden mb-1.5">
        <div className="h-full rounded-full bg-slate-800" style={{ width: `${Math.min(progress, 100)}%` }} />
      </div>
      <p className="text-[11px] font-medium text-slate-500">{delta}</p>
    </div>
  );
}
