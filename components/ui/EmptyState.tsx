import type { LucideIcon } from "lucide-react";

export default function EmptyState({
  icon: Icon,
  title,
  description,
  action,
  compact = false,
}: {
  icon: LucideIcon;
  title: string;
  description?: string;
  action?: React.ReactNode;
  compact?: boolean;
}) {
  return (
    <div className={compact ? "text-center py-8" : "text-center py-14"}>
      <div className="w-12 h-12 rounded-2xl bg-slate-50 ring-1 ring-slate-100 flex items-center justify-center mx-auto mb-3.5">
        <Icon className="w-5 h-5 text-slate-600" strokeWidth={1.75} />
      </div>
      <p className="text-sm font-medium text-slate-900">{title}</p>
      {description && <p className="text-xs text-slate-500 mt-1 max-w-xs mx-auto leading-relaxed">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}
