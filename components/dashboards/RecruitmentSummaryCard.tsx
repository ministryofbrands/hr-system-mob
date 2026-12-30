"use client";

import { useRouter } from "next/navigation";
import { Briefcase, Users, ArrowRight } from "lucide-react";

export type RecruitmentSummary = {
  open_postings: number;
  active_candidates: number;
  avg_salary_min: number | null;
  avg_salary_max: number | null;
};

function formatLKR(n: number) {
  return `LKR ${Math.round(n).toLocaleString()}`;
}

// Real recruitment snapshot (open postings, pipeline size, average budgeted
// salary range) — backed by recruitment_summary() in
// supabase/migrations/0011_recruitment.sql + 0013_recruitment_salary.sql.
// Used on both the HR Admin and HR Director dashboards.
export default function RecruitmentSummaryCard({ summary }: { summary: RecruitmentSummary | null }) {
  const router = useRouter();
  const openPostings = summary?.open_postings ?? 0;
  const activeCandidates = summary?.active_candidates ?? 0;
  const hasSalaryData = summary?.avg_salary_min != null && summary?.avg_salary_max != null;

  return (
    <div className="bg-white rounded-xl p-5 shadow-xs border border-slate-200 flex flex-col">
      <div className="flex items-center justify-between mb-3">
        <p className="font-semibold text-sm text-slate-900 flex items-center gap-2">
          <Briefcase className="w-4 h-4 text-slate-600" /> Recruitment
        </p>
        <button
          onClick={() => router.push("/recruitment")}
          className="text-xs font-medium border border-slate-200 bg-white rounded-lg px-3 py-1.5 hover:bg-slate-50 flex items-center gap-1 cursor-pointer"
        >
          Open <ArrowRight className="w-3 h-3" />
        </button>
      </div>

      {openPostings === 0 ? (
        <p className="text-sm text-slate-500 py-4">No open roles right now. Post one to start building a pipeline.</p>
      ) : (
        <div className="space-y-3">
          <div className="flex items-center justify-between text-sm">
            <span className="text-slate-500 flex items-center gap-1.5">
              <Briefcase className="w-3.5 h-3.5" /> Open roles
            </span>
            <span className="font-semibold text-slate-900">{openPostings}</span>
          </div>
          <div className="flex items-center justify-between text-sm">
            <span className="text-slate-500 flex items-center gap-1.5">
              <Users className="w-3.5 h-3.5" /> Candidates in pipeline
            </span>
            <span className="font-semibold text-slate-900">{activeCandidates}</span>
          </div>
          <div className="pt-2 border-t border-slate-200/70">
            <p className="text-xs text-slate-500 mb-0.5">Avg. budgeted salary</p>
            <p className="text-sm font-semibold text-slate-900">
              {hasSalaryData
                ? `${formatLKR(summary!.avg_salary_min!)} – ${formatLKR(summary!.avg_salary_max!)}`
                : "Not set on open postings yet"}
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
