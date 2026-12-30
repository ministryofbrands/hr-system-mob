import { type LucideIcon, Sparkles } from "lucide-react";

// Honest placeholder for widgets the spec calls for that don't have a
// backing module yet (recruitment/candidates/job posts). Shown instead of
// a fabricated number.
export default function ComingSoonCard({ label, note, icon: Icon = Sparkles }: { label: string; note: string; icon?: LucideIcon }) {
  return (
    <div className="bg-gradient-to-br from-white to-slate-50 rounded-3xl p-6 border border-dashed border-slate-200 text-slate-400">
      <div className="flex items-center justify-between mb-5">
        <span className="text-sm text-slate-400">{label}</span>
        <div className="w-9 h-9 rounded-2xl flex items-center justify-center bg-slate-100">
          <Icon className="w-4 h-4 text-slate-400" strokeWidth={2.2} />
        </div>
      </div>
      <p className="text-lg font-semibold text-slate-400 mb-1">Not set up yet</p>
      <p className="text-xs text-slate-400">{note}</p>
    </div>
  );
}
