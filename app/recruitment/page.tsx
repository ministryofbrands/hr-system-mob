"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Briefcase, Plus, X, Loader2, MapPin, Users, Wallet, Clock,
  ChevronDown, ChevronRight, UserPlus, Trash2, XCircle, RotateCcw, TrendingUp,
  Sparkles, CheckCircle2, AlertCircle, FileText, Award, Upload, FileUp, FileCheck,
  Filter, Search, Download
} from "lucide-react";
import AppShell from "@/components/AppShell";
import { Skeleton } from "@/components/ui/Skeleton";
import EmptyState from "@/components/ui/EmptyState";
import { useToast } from "@/components/ui/Toast";
import { useStore } from "@/lib/store";
import { csrfHeaders, csrfHeadersForm } from "@/lib/csrf-client";
import clsx from "clsx";

type Posting = {
  id: string;
  title: string;
  department: string;
  location: string;
  employment_type: string;
  headcount_needed: number;
  description: string;
  status: "open" | "closed";
  salary_min: number | null;
  salary_max: number | null;
  created_at: string;
  stageBreakdown?: Record<string, number>;
  poster?: { name: string } | null;
};

type Candidate = {
  id: string;
  job_posting_id: string;
  name: string;
  email: string;
  phone: string;
  stage: "applied" | "screening" | "interview" | "offer" | "hired" | "rejected";
  notes: string;
  created_at: string;
  ats_match_score?: number;
  parsed_skills?: string[];
  experience_years?: number;
  parsed_summary?: string;
  resume_url?: string;
};

const STAGES: { key: Candidate["stage"]; label: string; color: string }[] = [
  { key: "applied", label: "Applied", color: "bg-slate-100 text-slate-700" },
  { key: "screening", label: "Screening", color: "bg-blue-100 text-blue-700" },
  { key: "interview", label: "Interview", color: "bg-violet-100 text-violet-700" },
  { key: "offer", label: "Offer", color: "bg-amber-100 text-amber-700" },
  { key: "hired", label: "Hired", color: "bg-emerald-100 text-emerald-700" },
  { key: "rejected", label: "Rejected", color: "bg-rose-100 text-rose-700" },
];

const TYPE_LABEL: Record<string, string> = {
  full_time: "Full-time", part_time: "Part-time", contract: "Contract", internship: "Internship",
};

function formatLKR(n: number | null) {
  if (n == null) return null;
  return `LKR ${Math.round(n).toLocaleString()}`;
}

const CARD_THEMES = [
  { grad: "from-cyan-500 to-blue-600", ring: "ring-cyan-200/70", border: "border-t-cyan-500" },
  { grad: "from-fuchsia-500 to-pink-600", ring: "ring-fuchsia-200/70", border: "border-t-fuchsia-500" },
  { grad: "from-amber-500 to-orange-600", ring: "ring-amber-200/70", border: "border-t-amber-500" },
  { grad: "from-emerald-500 to-teal-600", ring: "ring-emerald-200/70", border: "border-t-emerald-500" },
  { grad: "from-indigo-500 to-violet-600", ring: "ring-indigo-200/70", border: "border-t-indigo-500" },
];

export default function RecruitmentPage() {
  const { toast } = useToast();
  const { profile } = useStore();
  const isHR = profile.role === "hr_admin" || profile.role === "hr_director" || profile.role === "super_admin" || profile.role === "system_admin";
  const canManage = profile.role === "hr_admin" || profile.role === "hr_director" || profile.role === "super_admin" || profile.role === "system_admin";

  if (!isHR) return <EmployeeOpenPositions profileRole={profile.role} />;
  return <HRRecruitmentManager canManage={canManage} toast={toast} />;
}

// ─────────────────────────────────────────────────────────────────────────
// Employee-facing internal job board — open positions only, read-only.
// ─────────────────────────────────────────────────────────────────────────
function EmployeeOpenPositions({ profileRole }: { profileRole: string }) {
  const [postings, setPostings] = useState<Posting[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch("/api/recruitment/open-positions", { credentials: "include" })
      .then((r) => (r.ok ? r.json() : { postings: [] }))
      .then((d) => setPostings(d.postings || []))
      .finally(() => setLoading(false));
  }, []);

  return (
    <AppShell>
      <div className="bg-gradient-to-br from-cyan-100 to-blue-50 rounded-3xl p-6 pt-[22px] shadow-premium ring-1 ring-slate-200/70 border-t-[3px] border-t-cyan-500">
        <p className="font-semibold text-slate-900 flex items-center gap-2">
          <Briefcase className="w-4 h-4 text-cyan-600" /> Open Positions
        </p>
        <p className="text-sm text-slate-500 mt-1">
          Internal openings across the company — good to know for referrals or your own next move.
        </p>
      </div>

      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Skeleton className="h-48 rounded-3xl" />
          <Skeleton className="h-48 rounded-3xl" />
        </div>
      ) : postings.length === 0 ? (
        <EmptyState icon={Briefcase} title="No open positions right now" description="Check back later — new roles will show up here as soon as HR posts them." />
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {postings.map((p, i) => {
            const theme = CARD_THEMES[i % CARD_THEMES.length];
            const salary = formatLKR(p.salary_min) && formatLKR(p.salary_max) ? `${formatLKR(p.salary_min)} – ${formatLKR(p.salary_max)}` : null;
            return (
              <div key={p.id} className={clsx("bg-white rounded-3xl p-5 shadow-premium ring-1 border-t-[3px]", theme.ring, theme.border)}>
                <div className="flex items-start justify-between gap-2 mb-3">
                  <div>
                    <p className="font-bold text-slate-900">{p.title}</p>
                    <p className="text-xs text-slate-500">{p.department}</p>
                  </div>
                  <span className={clsx("shrink-0 w-9 h-9 rounded-xl bg-gradient-to-br flex items-center justify-center text-white shadow-sm", theme.grad)}>
                    <Briefcase className="w-4 h-4" />
                  </span>
                </div>
                {p.description && <p className="text-sm text-slate-600 mb-3 line-clamp-3">{p.description}</p>}
                <div className="flex flex-wrap gap-1.5 text-xs">
                  <span className="inline-flex items-center gap-1 bg-slate-50 rounded-full px-2.5 py-1 text-slate-600">
                    <MapPin className="w-3 h-3" /> {p.location || "Not specified"}
                  </span>
                  <span className="inline-flex items-center gap-1 bg-slate-50 rounded-full px-2.5 py-1 text-slate-600">
                    <Clock className="w-3 h-3" /> {TYPE_LABEL[p.employment_type] || p.employment_type}
                  </span>
                  <span className="inline-flex items-center gap-1 bg-slate-50 rounded-full px-2.5 py-1 text-slate-600">
                    <Users className="w-3 h-3" /> {p.headcount_needed} needed
                  </span>
                </div>
                {salary && (
                  <p className="text-sm font-semibold text-slate-900 mt-3 flex items-center gap-1.5">
                    <Wallet className="w-3.5 h-3.5 text-slate-400" /> {salary}
                  </p>
                )}
              </div>
            );
          })}
        </div>
      )}
    </AppShell>
  );
}

// ─────────────────────────────────────────────────────────────────────────
// HR Admin / HR Director / Super Admin — full recruitment funnel manager:
// funnel summary, postings management, per-posting pipeline board.
// ─────────────────────────────────────────────────────────────────────────
function HRRecruitmentManager({ canManage, toast }: { canManage: boolean; toast: ReturnType<typeof useToast>["toast"] }) {
  const [postings, setPostings] = useState<Posting[]>([]);
  const [funnel, setFunnel] = useState<{ stage: string; count: number }[]>([]);
  const [summary, setSummary] = useState<{ open_postings: number; active_candidates: number; avg_salary_min: number | null; avg_salary_max: number | null } | null>(null);
  const [loading, setLoading] = useState(true);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [candidates, setCandidates] = useState<Record<string, Candidate[]>>({});
  const [candidatesLoading, setCandidatesLoading] = useState<string | null>(null);

  const [createOpen, setCreateOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [form, setForm] = useState({
    title: "", department: "", location: "", employmentType: "full_time",
    headcountNeeded: "1", description: "", salaryMin: "", salaryMax: "",
  });

  const [candOpen, setCandOpen] = useState<string | null>(null);
  const [candForm, setCandForm] = useState({ name: "", email: "", phone: "", notes: "" });
  const [addingCandidate, setAddingCandidate] = useState(false);

  // ATS CV Filter state
  const [atsOpen, setAtsOpen] = useState(false);
  const [atsPostingId, setAtsPostingId] = useState<string>("");
  const [atsJobTitle, setAtsJobTitle] = useState("");
  const [atsCandidateName, setAtsCandidateName] = useState("");
  const [atsCandidateEmail, setAtsCandidateEmail] = useState("");
  const [atsCandidatePhone, setAtsCandidatePhone] = useState("");
  const [atsSkills, setAtsSkills] = useState("");
  const [atsResumeText, setAtsResumeText] = useState("");
  const [atsParsing, setAtsParsing] = useState(false);
  const [atsAdding, setAtsAdding] = useState(false);
  const [atsResult, setAtsResult] = useState<{
    candidateName: string;
    jobTitle: string;
    matchScore: number;
    matchingSkills: string[];
    missingSkills: string[];
    aiRecommendation: string;
    executiveSummary: string;
  } | null>(null);
  // Bulk Multi-CV Upload state
  const [bulkOpen, setBulkOpen] = useState(false);
  const [bulkPostingId, setBulkPostingId] = useState("");
  const [bulkFiles, setBulkFiles] = useState<File[]>([]);
  const [bulkUploading, setBulkUploading] = useState(false);

  // Live ATS Filter state
  const [scoreFilter, setScoreFilter] = useState<"all" | "80" | "60" | "below60">("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [sortBy, setSortBy] = useState<"score" | "newest">("score");

  async function handleBulkCvUpload() {
    if (!bulkPostingId) return toast({ variant: "error", title: "Please select a target Job Position" });
    if (bulkFiles.length === 0) return toast({ variant: "error", title: "Please attach at least 1 CV file" });

    setBulkUploading(true);
    try {
      const formData = new FormData();
      formData.append("jobPostingId", bulkPostingId);
      bulkFiles.forEach((file) => formData.append("files", file));

      const res = await fetch("/api/recruitment/candidates/parse-cv", {
        method: "POST",
        credentials: "include",
        headers: csrfHeadersForm(),
        body: formData,
      });

      const d = await res.json();
      if (res.ok && d.success) {
        toast({
          variant: "success",
          title: `ATS Batch Processing Complete! Parsed and ranked ${d.count} candidate CV(s) with AI.`,
        });
        setBulkOpen(false);
        setBulkFiles([]);
        loadCandidates(bulkPostingId);
        load();
      } else {
        toast({ variant: "error", title: d.error || "Could not parse uploaded CV files" });
      }
    } catch {
      toast({ variant: "error", title: "Network error during batch CV processing" });
    } finally {
      setBulkUploading(false);
    }
  }

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [pRes, fRes] = await Promise.all([
        fetch("/api/recruitment/postings", { credentials: "include" }),
        fetch("/api/recruitment/funnel", { credentials: "include" }),
      ]);
      if (pRes.ok) {
        const data = await pRes.json();
        setPostings(data.postings || []);
      } else {
        setPostings([]);
      }
      if (fRes.ok) {
        const fData = await fRes.json();
        setFunnel(fData.funnel || []);
        setSummary(fData.summary || null);
      }
    } catch {
      setPostings([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const loadCandidates = useCallback(async (id: string) => {
    setCandidatesLoading(id);
    const res = await fetch(`/api/recruitment/postings/${id}`, { credentials: "include" });
    if (res.ok) {
      const d = await res.json();
      setCandidates((prev) => ({ ...prev, [id]: d.candidates || [] }));
    }
    setCandidatesLoading(null);
  }, []);

  function toggleExpand(id: string) {
    if (expandedId === id) { setExpandedId(null); return; }
    setExpandedId(id);
    if (!candidates[id]) loadCandidates(id);
  }

  async function createPosting() {
    if (!form.title.trim() || !form.department.trim()) return toast({ variant: "error", title: "Title and department are required" });
    setCreating(true);
    const res = await fetch("/api/recruitment/postings", {
      method: "POST",
      credentials: "include",
      headers: csrfHeaders(),
      body: JSON.stringify({
        title: form.title, department: form.department, location: form.location,
        employmentType: form.employmentType, headcountNeeded: Number(form.headcountNeeded) || 1,
        description: form.description,
        salaryMin: form.salaryMin ? Number(form.salaryMin) : null,
        salaryMax: form.salaryMax ? Number(form.salaryMax) : null,
      }),
    });
    setCreating(false);
    if (res.ok) {
      toast({ variant: "success", title: "Position posted" });
      setCreateOpen(false);
      setForm({ title: "", department: "", location: "", employmentType: "full_time", headcountNeeded: "1", description: "", salaryMin: "", salaryMax: "" });
      load();
    } else {
      const d = await res.json().catch(() => ({}));
      toast({ variant: "error", title: d.error || "Could not post the role" });
    }
  }

  async function togglePostingStatus(p: Posting) {
    const res = await fetch(`/api/recruitment/postings/${p.id}`, {
      method: "PATCH",
      credentials: "include",
      headers: csrfHeaders(),
      body: JSON.stringify({ status: p.status === "open" ? "closed" : "open" }),
    });
    if (res.ok) { toast({ variant: "success", title: p.status === "open" ? "Position closed" : "Position reopened" }); load(); }
    else toast({ variant: "error", title: "Could not update the position" });
  }

  async function deletePosting(id: string) {
    if (!confirm("Delete this posting and every candidate in its pipeline? This can't be undone.")) return;
    const res = await fetch(`/api/recruitment/postings/${id}`, { method: "DELETE", credentials: "include", headers: csrfHeaders() });
    if (res.ok) { toast({ variant: "success", title: "Position deleted" }); load(); }
    else toast({ variant: "error", title: "Could not delete the position" });
  }

  async function addCandidate(jobPostingId: string) {
    if (!candForm.name.trim() || !candForm.email.trim()) return toast({ variant: "error", title: "Name and email are required" });
    setAddingCandidate(true);
    const res = await fetch("/api/recruitment/candidates", {
      method: "POST",
      credentials: "include",
      headers: csrfHeaders(),
      body: JSON.stringify({ jobPostingId, ...candForm }),
    });
    setAddingCandidate(false);
    if (res.ok) {
      toast({ variant: "success", title: "Candidate added to the pipeline" });
      setCandOpen(null);
      setCandForm({ name: "", email: "", phone: "", notes: "" });
      loadCandidates(jobPostingId);
      load();
    } else {
      const d = await res.json().catch(() => ({}));
      toast({ variant: "error", title: d.error || "Could not add candidate" });
    }
  }

  async function moveStage(candidate: Candidate, stage: Candidate["stage"]) {
    const res = await fetch(`/api/recruitment/candidates/${candidate.id}`, {
      method: "PATCH",
      credentials: "include",
      headers: csrfHeaders(),
      body: JSON.stringify({ stage }),
    });
    if (res.ok) { loadCandidates(candidate.job_posting_id); load(); }
    else toast({ variant: "error", title: "Could not move candidate" });
  }

  async function removeCandidate(candidate: Candidate) {
    if (!confirm(`Remove ${candidate.name} from the pipeline?`)) return;
    const res = await fetch(`/api/recruitment/candidates/${candidate.id}`, { method: "DELETE", credentials: "include", headers: csrfHeaders() });
    if (res.ok) { loadCandidates(candidate.job_posting_id); load(); }
    else toast({ variant: "error", title: "Could not remove candidate" });
  }

  async function runAtsFilter() {
    const selectedPosting = postings.find((p) => p.id === atsPostingId);
    const titleToUse = atsJobTitle.trim() || selectedPosting?.title || "";
    if (!titleToUse) return toast({ variant: "error", title: "Select a position or type a target job title" });
    if (!atsResumeText.trim()) return toast({ variant: "error", title: "Candidate resume text is required" });

    setAtsParsing(true);
    setAtsResult(null);
    try {
      const res = await fetch("/api/recruitment/ai-parse", {
        method: "POST",
        credentials: "include",
        headers: csrfHeaders(),
        body: JSON.stringify({
          candidateName: atsCandidateName.trim() || "Applicant",
          jobTitle: titleToUse,
          resumeText: atsResumeText,
          skills: atsSkills ? atsSkills.split(",").map((s) => s.trim()).filter(Boolean) : undefined,
        }),
      });
      const d = await res.json();
      if (res.ok && d.data) {
        setAtsResult(d.data);
        toast({ variant: "success", title: "ATS CV analysis completed!" });
      } else {
        toast({ variant: "error", title: d.error || "Failed to process ATS CV filter" });
      }
    } catch {
      toast({ variant: "error", title: "Network error running ATS filter" });
    } finally {
      setAtsParsing(false);
    }
  }

  async function saveAtsCandidateToPipeline() {
    if (!atsPostingId) return toast({ variant: "error", title: "Select a job posting to save the candidate to" });
    if (!atsCandidateName.trim() || !atsCandidateEmail.trim()) {
      return toast({ variant: "error", title: "Candidate name and email are required to save" });
    }

    setAtsAdding(true);
    const notes = `[ATS Match Score: ${atsResult?.matchScore}% - ${atsResult?.aiRecommendation}]\nSummary: ${atsResult?.executiveSummary || ""}\nMatching Skills: ${atsResult?.matchingSkills?.join(", ") || "N/A"}\nMissing: ${atsResult?.missingSkills?.join(", ") || "N/A"}`;

    const res = await fetch("/api/recruitment/candidates", {
      method: "POST",
      credentials: "include",
      headers: csrfHeaders(),
      body: JSON.stringify({
        jobPostingId: atsPostingId,
        name: atsCandidateName,
        email: atsCandidateEmail,
        phone: atsCandidatePhone,
        notes,
      }),
    });
    setAtsAdding(false);
    if (res.ok) {
      toast({ variant: "success", title: `${atsCandidateName} added to hiring pipeline!` });
      setAtsOpen(false);
      setAtsResult(null);
      setAtsCandidateName("");
      setAtsCandidateEmail("");
      setAtsCandidatePhone("");
      setAtsResumeText("");
      setAtsSkills("");
      loadCandidates(atsPostingId);
      load();
    } else {
      const d = await res.json().catch(() => ({}));
      toast({ variant: "error", title: d.error || "Could not save candidate to pipeline" });
    }
  }

  const funnelMap = useMemo(() => {
    const m: Record<string, number> = {};
    for (const f of funnel) m[f.stage] = Number(f.count);
    return m;
  }, [funnel]);
  const funnelMax = Math.max(1, ...STAGES.map((s) => funnelMap[s.key] || 0));

  return (
    <AppShell>
      {/* Header + summary */}
      <div className="bg-gradient-to-br from-cyan-100 to-blue-50 rounded-3xl p-6 pt-[22px] shadow-premium ring-1 ring-slate-200/70 border-t-[3px] border-t-cyan-500 flex items-center justify-between gap-4 flex-wrap">
        <div>
          <p className="font-semibold text-slate-900 flex items-center gap-2">
            <Briefcase className="w-4 h-4 text-cyan-600" /> Recruitment Funnel & Open Positions
          </p>
          <p className="text-sm text-slate-500 mt-1">
            {summary ? `${summary.open_postings} open role${summary.open_postings === 1 ? "" : "s"} · ${summary.active_candidates} in the pipeline` : "Loading…"}
          </p>
        </div>
        <div className="flex items-center gap-2.5 flex-wrap">
          {canManage && (
            <button
              onClick={() => setBulkOpen(true)}
              className="btn-press inline-flex items-center gap-1.5 bg-gradient-to-r from-emerald-600 to-teal-600 text-white text-sm font-semibold px-4 py-2.5 rounded-full hover:from-emerald-700 hover:to-teal-700 shadow-md transition-all duration-150"
            >
              <Upload className="w-4 h-4 text-emerald-200" /> Bulk Upload CVs (AI ATS)
            </button>
          )}
          <button
            onClick={() => setAtsOpen(true)}
            className="btn-press inline-flex items-center gap-1.5 bg-gradient-to-r from-violet-600 to-indigo-600 text-white text-sm font-semibold px-4 py-2.5 rounded-full hover:from-violet-700 hover:to-indigo-700 shadow-sm transition-all duration-150"
          >
            <Sparkles className="w-4 h-4 text-amber-300 animate-pulse" /> ATS CV Filter
          </button>
          {canManage && (
            <button
              onClick={() => setCreateOpen(true)}
              className="btn-press inline-flex items-center gap-1.5 bg-cyan-600 text-white text-sm font-semibold px-4 py-2.5 rounded-full hover:bg-cyan-700 transition-colors duration-150"
            >
              <Plus className="w-4 h-4" /> Post a position
            </button>
          )}
        </div>
      </div>

      {/* Funnel bars */}
      <div className="bg-white rounded-3xl p-6 shadow-premium ring-1 ring-slate-200">
        <div className="flex items-center gap-2 mb-4">
          <TrendingUp className="w-4 h-4 text-slate-500" />
          <p className="font-semibold text-slate-900">Pipeline funnel</p>
          <span className="text-xs text-slate-400">— candidates per stage, across all open postings</span>
        </div>
        {loading ? (
          <Skeleton className="h-32 rounded-2xl" />
        ) : (
          <div className="space-y-2.5">
            {STAGES.map((s) => {
              const count = funnelMap[s.key] || 0;
              const pct = Math.max(4, Math.round((count / funnelMax) * 100));
              return (
                <div key={s.key} className="flex items-center gap-3">
                  <span className={clsx("text-xs font-medium px-2.5 py-1 rounded-full w-24 text-center shrink-0", s.color)}>{s.label}</span>
                  <div className="flex-1 h-6 bg-slate-50 rounded-full overflow-hidden">
                    <div
                      className={clsx("h-full rounded-full flex items-center justify-end px-2 text-[11px] font-semibold text-white transition-all duration-500",
                        s.key === "hired" ? "bg-emerald-500" : s.key === "rejected" ? "bg-rose-400" : "bg-gradient-to-r from-cyan-500 to-blue-500")}
                      style={{ width: `${pct}%` }}
                    >
                      {count > 0 && count}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Postings list */}
      <div className="bg-white rounded-3xl p-6 shadow-premium ring-1 ring-slate-200">
        <p className="font-semibold text-slate-900 mb-4">Job postings</p>
        {loading ? (
          <div className="space-y-3">
            <Skeleton className="h-16 rounded-2xl" />
            <Skeleton className="h-16 rounded-2xl" />
          </div>
        ) : postings.length === 0 ? (
          <EmptyState icon={Briefcase} title="No postings yet" description="Post a role to start building a candidate pipeline." />
        ) : (
          <div className="space-y-3">
            {postings.map((p) => {
              const isOpen = expandedId === p.id;
              const salary = formatLKR(p.salary_min) && formatLKR(p.salary_max) ? `${formatLKR(p.salary_min)} – ${formatLKR(p.salary_max)}` : null;
              const total = Object.values(p.stageBreakdown || {}).reduce((a, b) => a + b, 0);
              return (
                <div key={p.id} className="rounded-2xl border border-slate-100 overflow-hidden">
                  <button onClick={() => toggleExpand(p.id)} className="w-full flex items-center justify-between gap-3 p-4 hover:bg-slate-50/70 transition-colors duration-150 text-left">
                    <div className="flex items-center gap-3 min-w-0">
                      {isOpen ? <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" /> : <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />}
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-slate-900 truncate">{p.title}</p>
                        <p className="text-xs text-slate-500 truncate">
                          {p.department} · {p.location || "Location not set"} · {TYPE_LABEL[p.employment_type] || p.employment_type}
                          {salary ? ` · ${salary}` : ""}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className={clsx("text-xs font-medium px-2.5 py-1 rounded-full", p.status === "open" ? "bg-emerald-100 text-emerald-700" : "bg-slate-100 text-slate-500")}>
                        {p.status === "open" ? "Open" : "Closed"}
                      </span>
                      <span className="text-xs text-slate-500">{total} candidate{total === 1 ? "" : "s"}</span>
                    </div>
                  </button>

                  {isOpen && (
                    <div className="border-t border-slate-100 p-4 bg-slate-50/40">
                      {p.description && <p className="text-sm text-slate-600 mb-4">{p.description}</p>}

                      {canManage && (
                        <div className="flex items-center gap-2 mb-4 flex-wrap">
                          <button
                            onClick={() => setCandOpen(p.id)}
                            className="btn-press inline-flex items-center gap-1.5 text-xs font-medium bg-cyan-600 text-white rounded-full px-3 py-1.5 hover:bg-cyan-700"
                          >
                            <UserPlus className="w-3.5 h-3.5" /> Add candidate
                          </button>
                          <button
                            onClick={() => togglePostingStatus(p)}
                            className="btn-press inline-flex items-center gap-1.5 text-xs font-medium border border-slate-200 bg-white rounded-full px-3 py-1.5 hover:bg-slate-50"
                          >
                            {p.status === "open" ? <XCircle className="w-3.5 h-3.5" /> : <RotateCcw className="w-3.5 h-3.5" />}
                            {p.status === "open" ? "Close position" : "Reopen position"}
                          </button>
                          <button
                            onClick={() => deletePosting(p.id)}
                            className="btn-press inline-flex items-center gap-1.5 text-xs font-medium border border-rose-200 bg-white text-rose-600 rounded-full px-3 py-1.5 hover:bg-rose-50"
                          >
                            <Trash2 className="w-3.5 h-3.5" /> Delete
                          </button>
                        </div>
                      )}

                      {candOpen === p.id && (
                        <div className="bg-white rounded-2xl ring-1 ring-slate-200 p-4 mb-4 space-y-2.5">
                          <p className="text-xs font-semibold text-slate-700 mb-1">New candidate</p>
                          <div className="grid grid-cols-2 gap-2.5">
                            <input placeholder="Full name" value={candForm.name} onChange={(e) => setCandForm({ ...candForm, name: e.target.value })} className="text-sm border border-slate-200 rounded-xl px-3 py-2 outline-none focus:border-cyan-400" />
                            <input placeholder="Email" type="email" value={candForm.email} onChange={(e) => setCandForm({ ...candForm, email: e.target.value })} className="text-sm border border-slate-200 rounded-xl px-3 py-2 outline-none focus:border-cyan-400" />
                          </div>
                          <input placeholder="Phone (optional)" value={candForm.phone} onChange={(e) => setCandForm({ ...candForm, phone: e.target.value })} className="w-full text-sm border border-slate-200 rounded-xl px-3 py-2 outline-none focus:border-cyan-400" />
                          <textarea placeholder="Notes (optional)" value={candForm.notes} onChange={(e) => setCandForm({ ...candForm, notes: e.target.value })} rows={2} className="w-full text-sm border border-slate-200 rounded-xl px-3 py-2 outline-none focus:border-cyan-400 resize-none" />
                          <div className="flex items-center gap-2">
                            <button onClick={() => addCandidate(p.id)} disabled={addingCandidate} className="btn-press bg-cyan-600 text-white text-xs font-semibold px-4 py-2 rounded-full hover:bg-cyan-700 disabled:opacity-50 flex items-center gap-1.5">
                              {addingCandidate && <Loader2 className="w-3.5 h-3.5 animate-spin" />} Add to pipeline
                            </button>
                            <button onClick={() => { setCandOpen(null); setCandForm({ name: "", email: "", phone: "", notes: "" }); }} className="text-xs text-slate-500 hover:text-slate-700">Cancel</button>
                          </div>
                        </div>
                      )}

                      {/* Live ATS Filter Toolbar */}
                      <div className="flex items-center justify-between gap-3 mb-4 p-3 bg-white rounded-2xl border border-slate-200 shadow-sm flex-wrap text-xs">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-bold text-slate-700 flex items-center gap-1">
                            <Filter className="w-3.5 h-3.5 text-indigo-600" /> ATS Filter:
                          </span>
                          <button
                            onClick={() => setScoreFilter("all")}
                            className={clsx("px-2.5 py-1 rounded-lg font-semibold transition-all", scoreFilter === "all" ? "bg-indigo-600 text-white shadow-xs" : "bg-slate-100 text-slate-600 hover:bg-slate-200")}
                          >
                            All Candidates
                          </button>
                          <button
                            onClick={() => setScoreFilter("80")}
                            className={clsx("px-2.5 py-1 rounded-lg font-semibold transition-all flex items-center gap-1", scoreFilter === "80" ? "bg-emerald-600 text-white shadow-xs" : "bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100")}
                          >
                            🎯 Top Fit (80%+)
                          </button>
                          <button
                            onClick={() => setScoreFilter("60")}
                            className={clsx("px-2.5 py-1 rounded-lg font-semibold transition-all flex items-center gap-1", scoreFilter === "60" ? "bg-indigo-600 text-white shadow-xs" : "bg-indigo-50 text-indigo-700 border border-indigo-200 hover:bg-indigo-100")}
                          >
                            ⚡ Strong Match (60–79%)
                          </button>
                          <button
                            onClick={() => setScoreFilter("below60")}
                            className={clsx("px-2.5 py-1 rounded-lg font-semibold transition-all flex items-center gap-1", scoreFilter === "below60" ? "bg-slate-700 text-white shadow-xs" : "bg-slate-100 text-slate-600 hover:bg-slate-200")}
                          >
                            &lt; 60% Match
                          </button>
                        </div>

                        <div className="flex items-center gap-2">
                          <div className="relative">
                            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2" />
                            <input
                              placeholder="Search candidate / skills..."
                              value={searchQuery}
                              onChange={(e) => setSearchQuery(e.target.value)}
                              className="pl-8 pr-3 py-1 text-xs border border-slate-200 rounded-xl outline-none focus:border-indigo-500 w-44"
                            />
                          </div>
                          <select
                            value={sortBy}
                            onChange={(e) => setSortBy(e.target.value as "score" | "newest")}
                            className="py-1 px-2 text-xs border border-slate-200 rounded-xl outline-none focus:border-indigo-500 bg-white font-semibold text-slate-700"
                          >
                            <option value="score">Sort by ATS Match Score</option>
                            <option value="newest">Sort by Date Applied</option>
                          </select>
                        </div>
                      </div>

                      {candidatesLoading === p.id ? (
                        <Skeleton className="h-24 rounded-2xl" />
                      ) : (
                        <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-6 gap-3">
                          {STAGES.map((s) => {
                            let inStage = (candidates[p.id] || []).filter((c) => c.stage === s.key);

                            // Apply Score Filter
                            if (scoreFilter === "80") inStage = inStage.filter((c) => (c.ats_match_score || 0) >= 80);
                            else if (scoreFilter === "60") inStage = inStage.filter((c) => (c.ats_match_score || 0) >= 60 && (c.ats_match_score || 0) < 80);
                            else if (scoreFilter === "below60") inStage = inStage.filter((c) => (c.ats_match_score || 0) < 60);

                            // Apply Search Query
                            if (searchQuery.trim()) {
                              const q = searchQuery.toLowerCase();
                              inStage = inStage.filter(
                                (c) =>
                                  c.name.toLowerCase().includes(q) ||
                                  c.email.toLowerCase().includes(q) ||
                                  c.parsed_skills?.some((sk) => sk.toLowerCase().includes(q)) ||
                                  c.notes.toLowerCase().includes(q)
                              );
                            }

                            // Sort Candidates
                            inStage.sort((a, b) => {
                              if (sortBy === "score") return (b.ats_match_score || 0) - (a.ats_match_score || 0);
                              return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
                            });

                            return (
                              <div key={s.key} className="bg-white rounded-2xl ring-1 ring-slate-200 p-2.5 min-h-[100px]">
                                <p className={clsx("text-[11px] font-semibold px-2 py-0.5 rounded-full inline-block mb-2", s.color)}>
                                  {s.label} ({inStage.length})
                                </p>
                                <div className="space-y-2">
                                  {inStage.map((c) => {
                                    const score = c.ats_match_score ?? 60;
                                    const scoreColor =
                                      score >= 80
                                        ? "bg-emerald-500 text-white shadow-xs"
                                        : score >= 60
                                        ? "bg-indigo-600 text-white"
                                        : "bg-slate-200 text-slate-700";

                                    return (
                                      <div key={c.id} className="bg-slate-50/90 hover:bg-slate-100/90 transition-colors rounded-xl p-2.5 border border-slate-200/60 space-y-1.5">
                                        <div className="flex items-start justify-between gap-1">
                                          <p className="text-xs font-bold text-slate-900 truncate leading-snug">{c.name}</p>
                                          <span className={clsx("text-[10px] font-black px-1.5 py-0.5 rounded-full shrink-0", scoreColor)}>
                                            🎯 {score}%
                                          </span>
                                        </div>
                                        <p className="text-[10px] text-slate-500 truncate">{c.email}</p>

                                        {/* Skill Tags */}
                                        {c.parsed_skills && c.parsed_skills.length > 0 && (
                                          <div className="flex flex-wrap gap-1 pt-0.5">
                                            {c.parsed_skills.slice(0, 3).map((sk) => (
                                              <span key={sk} className="text-[9px] font-semibold bg-white border border-slate-200 text-slate-700 px-1.5 py-0.5 rounded-md">
                                                {sk}
                                              </span>
                                            ))}
                                            {c.parsed_skills.length > 3 && (
                                              <span className="text-[9px] text-slate-400 font-bold">+{c.parsed_skills.length - 3}</span>
                                            )}
                                          </div>
                                        )}

                                        {/* Resume attachment link */}
                                        {c.resume_url && (
                                          <a
                                            href={c.resume_url}
                                            target="_blank"
                                            rel="noreferrer"
                                            className="text-[10px] font-bold text-indigo-600 hover:text-indigo-800 flex items-center gap-1 pt-0.5"
                                          >
                                            <FileText className="w-3 h-3" /> View Resume
                                          </a>
                                        )}

                                        {canManage && (
                                          <div className="flex items-center gap-1 pt-1 border-t border-slate-200/60">
                                            <select
                                              value={c.stage}
                                              onChange={(e) => moveStage(c, e.target.value as Candidate["stage"])}
                                              className="flex-1 text-[10px] border border-slate-200 rounded-lg px-1.5 py-0.5 outline-none focus:border-cyan-400 bg-white"
                                            >
                                              {STAGES.map((st) => (
                                                <option key={st.key} value={st.key}>{st.label}</option>
                                              ))}
                                            </select>
                                            <button onClick={() => removeCandidate(c)} className="text-slate-400 hover:text-rose-500 shrink-0 p-1">
                                              <X className="w-3 h-3" />
                                            </button>
                                          </div>
                                        )}
                                      </div>
                                    );
                                  })}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Create posting modal */}
      {createOpen && (
        <div className="fixed inset-0 bg-slate-900/40 flex items-center justify-center p-4 z-50" onClick={() => setCreateOpen(false)}>
          <div onClick={(e) => e.stopPropagation()} className="bg-white rounded-3xl p-6 shadow-premium max-w-md w-full max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-5">
              <p className="font-semibold text-slate-900">Post a new position</p>
              <button onClick={() => setCreateOpen(false)} className="text-slate-400 hover:text-slate-600"><X className="w-4 h-4" /></button>
            </div>
            <div className="space-y-3">
              <input placeholder="Job title" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} className="w-full text-sm border border-slate-200 rounded-xl px-3 py-2.5 outline-none focus:border-cyan-400" />
              <div className="grid grid-cols-2 gap-3">
                <input placeholder="Department" value={form.department} onChange={(e) => setForm({ ...form, department: e.target.value })} className="w-full text-sm border border-slate-200 rounded-xl px-3 py-2.5 outline-none focus:border-cyan-400" />
                <input placeholder="Location" value={form.location} onChange={(e) => setForm({ ...form, location: e.target.value })} className="w-full text-sm border border-slate-200 rounded-xl px-3 py-2.5 outline-none focus:border-cyan-400" />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <select value={form.employmentType} onChange={(e) => setForm({ ...form, employmentType: e.target.value })} className="w-full text-sm border border-slate-200 rounded-xl px-3 py-2.5 outline-none focus:border-cyan-400">
                  {Object.entries(TYPE_LABEL).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                </select>
                <input type="number" min={1} placeholder="Headcount needed" value={form.headcountNeeded} onChange={(e) => setForm({ ...form, headcountNeeded: e.target.value })} className="w-full text-sm border border-slate-200 rounded-xl px-3 py-2.5 outline-none focus:border-cyan-400" />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <input type="number" min={0} placeholder="Salary min (LKR)" value={form.salaryMin} onChange={(e) => setForm({ ...form, salaryMin: e.target.value })} className="w-full text-sm border border-slate-200 rounded-xl px-3 py-2.5 outline-none focus:border-cyan-400" />
                <input type="number" min={0} placeholder="Salary max (LKR)" value={form.salaryMax} onChange={(e) => setForm({ ...form, salaryMax: e.target.value })} className="w-full text-sm border border-slate-200 rounded-xl px-3 py-2.5 outline-none focus:border-cyan-400" />
              </div>
              <textarea placeholder="Description (optional)" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} rows={3} className="w-full text-sm border border-slate-200 rounded-xl px-3 py-2.5 outline-none focus:border-cyan-400 resize-none" />
            </div>
            <div className="flex items-center gap-3 mt-5">
              <button onClick={createPosting} disabled={creating} className="btn-press bg-cyan-600 text-white text-sm font-semibold px-5 py-2.5 rounded-full hover:bg-cyan-700 disabled:opacity-50 flex items-center gap-1.5">
                {creating && <Loader2 className="w-4 h-4 animate-spin" />} Post position
              </button>
              <button onClick={() => setCreateOpen(false)} className="text-sm text-slate-500 hover:text-slate-700">Cancel</button>
            </div>
          </div>
        </div>
      )}

      {/* ATS CV Filter Modal */}
      {atsOpen && (
        <div className="fixed inset-0 bg-slate-900/50 flex items-center justify-center p-4 z-50" onClick={() => setAtsOpen(false)}>
          <div onClick={(e) => e.stopPropagation()} className="bg-white rounded-3xl p-6 shadow-premium max-w-2xl w-full max-h-[90vh] overflow-y-auto ring-1 ring-slate-200">
            <div className="flex items-center justify-between mb-5 border-b border-slate-100 pb-4">
              <div className="flex items-center gap-2.5">
                <span className="w-10 h-10 rounded-2xl bg-gradient-to-br from-violet-500 to-indigo-600 flex items-center justify-center text-white shadow-sm">
                  <Sparkles className="w-5 h-5 text-amber-300" />
                </span>
                <div>
                  <h3 className="font-bold text-slate-900 text-lg">ATS CV Filter & AI Matcher</h3>
                  <p className="text-xs text-slate-500">Analyze candidate CV compatibility against job requirements</p>
                </div>
              </div>
              <button onClick={() => setAtsOpen(false)} className="text-slate-400 hover:text-slate-600 p-1.5 rounded-full hover:bg-slate-100"><X className="w-5 h-5" /></button>
            </div>

            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Target Job Position</label>
                  <select
                    value={atsPostingId}
                    onChange={(e) => {
                      setAtsPostingId(e.target.value);
                      const found = postings.find((p) => p.id === e.target.value);
                      if (found) setAtsJobTitle(found.title);
                    }}
                    className="w-full text-sm border border-slate-200 rounded-xl px-3 py-2.5 outline-none focus:border-indigo-400 bg-white"
                  >
                    <option value="">-- Select Open Position (Optional) --</option>
                    {postings.map((p) => (
                      <option key={p.id} value={p.id}>{p.title} ({p.department})</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Custom Job Title (or override)</label>
                  <input
                    placeholder="e.g. Senior Software Engineer"
                    value={atsJobTitle}
                    onChange={(e) => setAtsJobTitle(e.target.value)}
                    className="w-full text-sm border border-slate-200 rounded-xl px-3 py-2.5 outline-none focus:border-indigo-400"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <input
                  placeholder="Candidate Name"
                  value={atsCandidateName}
                  onChange={(e) => setAtsCandidateName(e.target.value)}
                  className="text-sm border border-slate-200 rounded-xl px-3 py-2.5 outline-none focus:border-indigo-400"
                />
                <input
                  placeholder="Candidate Email"
                  type="email"
                  value={atsCandidateEmail}
                  onChange={(e) => setAtsCandidateEmail(e.target.value)}
                  className="text-sm border border-slate-200 rounded-xl px-3 py-2.5 outline-none focus:border-indigo-400"
                />
                <input
                  placeholder="Phone Number (optional)"
                  value={atsCandidatePhone}
                  onChange={(e) => setAtsCandidatePhone(e.target.value)}
                  className="text-sm border border-slate-200 rounded-xl px-3 py-2.5 outline-none focus:border-indigo-400"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Candidate CV / Resume Content</label>
                <textarea
                  placeholder="Paste candidate resume text, work history, or summary here..."
                  value={atsResumeText}
                  onChange={(e) => setAtsResumeText(e.target.value)}
                  rows={4}
                  className="w-full text-sm border border-slate-200 rounded-xl px-3 py-2.5 outline-none focus:border-indigo-400 resize-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Target Skills (comma-separated, optional)</label>
                <input
                  placeholder="e.g. React, TypeScript, Node.js, SQL, Agile"
                  value={atsSkills}
                  onChange={(e) => setAtsSkills(e.target.value)}
                  className="w-full text-sm border border-slate-200 rounded-xl px-3 py-2.5 outline-none focus:border-indigo-400"
                />
              </div>

              <div className="flex items-center justify-between gap-3 pt-2">
                <button
                  onClick={runAtsFilter}
                  disabled={atsParsing}
                  className="btn-press bg-gradient-to-r from-violet-600 to-indigo-600 text-white text-sm font-semibold px-6 py-2.5 rounded-full hover:from-violet-700 hover:to-indigo-700 disabled:opacity-50 flex items-center gap-2 shadow-sm"
                >
                  {atsParsing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4 text-amber-300" />}
                  {atsParsing ? "Analyzing CV with ATS Engine..." : "Analyze CV Compatibility"}
                </button>
                {atsResult && (
                  <button
                    onClick={() => setAtsResult(null)}
                    className="text-xs text-slate-500 hover:text-slate-700 underline"
                  >
                    Clear Results
                  </button>
                )}
              </div>

              {/* ATS Parse Results */}
              {atsResult && (
                <div className="mt-5 border-t border-slate-100 pt-5 space-y-4 animate-fadeIn">
                  <div className="bg-slate-900 text-white rounded-2xl p-5 shadow-md flex items-center justify-between gap-4 flex-wrap">
                    <div>
                      <span className="text-xs text-indigo-300 uppercase tracking-wider font-semibold">ATS Compatibility Score</span>
                      <div className="flex items-baseline gap-2 mt-1">
                        <span className="text-3xl font-extrabold text-amber-400">{atsResult.matchScore}%</span>
                        <span className="text-xs text-slate-300 font-medium">Match Level</span>
                      </div>
                    </div>
                    <div className="bg-white/10 rounded-xl px-4 py-2 text-right border border-white/10">
                      <p className="text-xs text-slate-300">AI Hiring Recommendation</p>
                      <p className="text-sm font-bold text-emerald-300 flex items-center justify-end gap-1 mt-0.5">
                        <Award className="w-4 h-4" /> {atsResult.aiRecommendation}
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="bg-emerald-50/70 border border-emerald-200/80 rounded-2xl p-4">
                      <p className="text-xs font-bold text-emerald-800 flex items-center gap-1.5 mb-2">
                        <CheckCircle2 className="w-4 h-4 text-emerald-600" /> Matched Key Skills
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {atsResult.matchingSkills?.length ? (
                          atsResult.matchingSkills.map((sk) => (
                            <span key={sk} className="text-xs bg-emerald-100 text-emerald-800 font-medium px-2.5 py-1 rounded-full">
                              {sk}
                            </span>
                          ))
                        ) : (
                          <span className="text-xs text-emerald-600">None detected</span>
                        )}
                      </div>
                    </div>

                    <div className="bg-rose-50/70 border border-rose-200/80 rounded-2xl p-4">
                      <p className="text-xs font-bold text-rose-800 flex items-center gap-1.5 mb-2">
                        <AlertCircle className="w-4 h-4 text-rose-600" /> Skill Gaps / Missing
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {atsResult.missingSkills?.length ? (
                          atsResult.missingSkills.map((sk) => (
                            <span key={sk} className="text-xs bg-rose-100 text-rose-800 font-medium px-2.5 py-1 rounded-full">
                              {sk}
                            </span>
                          ))
                        ) : (
                          <span className="text-xs text-rose-600">No skill gaps identified</span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="bg-slate-50 border border-slate-200/80 rounded-2xl p-4">
                    <p className="text-xs font-bold text-slate-800 flex items-center gap-1.5 mb-1.5">
                      <FileText className="w-4 h-4 text-slate-500" /> Executive AI Summary
                    </p>
                    <p className="text-xs text-slate-600 leading-relaxed">{atsResult.executiveSummary}</p>
                  </div>

                  <div className="bg-gradient-to-r from-indigo-50 to-blue-50 border border-indigo-100 rounded-2xl p-4 flex items-center justify-between gap-3 flex-wrap">
                    <div>
                      <p className="text-xs font-bold text-indigo-950">Add candidate to hiring pipeline?</p>
                      <p className="text-[11px] text-indigo-600">Saves this applicant into the selected job posting pipeline with ATS scores attached.</p>
                    </div>
                    <button
                      onClick={saveAtsCandidateToPipeline}
                      disabled={atsAdding || !atsPostingId}
                      className="btn-press bg-indigo-600 text-white text-xs font-semibold px-4 py-2.5 rounded-full hover:bg-indigo-700 disabled:opacity-50 flex items-center gap-1.5 shadow-sm"
                    >
                      {atsAdding ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <UserPlus className="w-3.5 h-3.5" />}
                      Add to Job Pipeline
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
      {/* Bulk Multi-CV Upload & AI ATS Parser Modal */}
      {bulkOpen && (
        <div className="fixed inset-0 bg-slate-900/60 flex items-center justify-center p-4 z-50 animate-in fade-in duration-200" onClick={() => setBulkOpen(false)}>
          <div onClick={(e) => e.stopPropagation()} className="bg-white rounded-3xl p-6 shadow-2xl max-w-xl w-full max-h-[90vh] overflow-y-auto ring-1 ring-slate-200 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2.5">
                <span className="w-10 h-10 rounded-2xl bg-gradient-to-br from-emerald-500 to-teal-600 flex items-center justify-center text-white shadow-md">
                  <Upload className="w-5 h-5 text-emerald-100" />
                </span>
                <div>
                  <h3 className="font-bold text-slate-900 text-lg">Batch CV Upload & AI ATS Parser</h3>
                  <p className="text-xs text-slate-500">Upload single or bulk candidate resumes to rank job fit automatically</p>
                </div>
              </div>
              <button onClick={() => setBulkOpen(false)} className="text-slate-400 hover:text-slate-600 p-1.5 rounded-full hover:bg-slate-100"><X className="w-5 h-5" /></button>
            </div>

            <div className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-800 mb-1">Target Job Position <span className="text-rose-500">*</span></label>
                <select
                  value={bulkPostingId}
                  onChange={(e) => setBulkPostingId(e.target.value)}
                  className="w-full text-sm border border-slate-200 rounded-2xl px-3.5 py-2.5 outline-none focus:border-emerald-500 font-semibold bg-slate-50"
                >
                  <option value="">-- Select Target Open Position --</option>
                  {postings.map((p) => (
                    <option key={p.id} value={p.id}>{p.title} ({p.department}) - {p.headcount_needed} needed</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-800 mb-1">Attach Candidate Resume Files (PDF / DOCX / TXT) <span className="text-rose-500">*</span></label>
                <div className="border-2 border-dashed border-emerald-300 hover:border-emerald-500 bg-emerald-50/40 hover:bg-emerald-50 transition-all rounded-2xl p-6 text-center cursor-pointer relative">
                  <input
                    type="file"
                    multiple
                    accept=".pdf,.docx,.txt,.png,.jpg"
                    onChange={(e) => {
                      if (e.target.files) {
                        setBulkFiles(Array.from(e.target.files));
                      }
                    }}
                    className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                  />
                  <FileUp className="w-8 h-8 text-emerald-600 mx-auto mb-2" />
                  <p className="text-xs font-bold text-slate-800">Drag & drop candidate CVs here, or <span className="text-emerald-700 underline">browse files</span></p>
                  <p className="text-[11px] text-slate-400 mt-1">Select multiple resumes at once for batch AI ATS screening</p>
                </div>
              </div>

              {/* Selected files list */}
              {bulkFiles.length > 0 && (
                <div className="bg-slate-50 rounded-2xl p-3.5 border border-slate-200 space-y-2">
                  <div className="flex items-center justify-between text-xs font-bold text-slate-700 border-b border-slate-200 pb-1.5">
                    <span className="flex items-center gap-1.5"><FileCheck className="w-4 h-4 text-emerald-600" /> Attached Files ({bulkFiles.length}):</span>
                    <button onClick={() => setBulkFiles([])} className="text-rose-600 hover:underline font-normal text-[11px]">Clear all</button>
                  </div>
                  <div className="max-h-32 overflow-y-auto space-y-1">
                    {bulkFiles.map((f, idx) => (
                      <div key={idx} className="flex items-center justify-between text-xs bg-white p-2 rounded-xl border border-slate-100">
                        <span className="font-semibold text-slate-800 truncate max-w-[280px]">{f.name}</span>
                        <span className="text-[10px] text-slate-400 font-mono">{(f.size / 1024).toFixed(1)} KB</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* AI Processing info banner */}
              <div className="p-3 bg-gradient-to-r from-slate-900 to-indigo-950 text-white rounded-2xl flex items-center gap-3 text-xs">
                <Sparkles className="w-5 h-5 text-amber-300 shrink-0" />
                <p className="text-[11px] leading-relaxed text-slate-200">
                  <strong className="text-amber-300">Google Gemini AI ATS</strong> parses each CV, extracts skills and experience, computes a 0-100% Match Score, and adds applicants directly to the hiring pipeline.
                </p>
              </div>

              <div className="flex items-center justify-end gap-3 pt-2">
                <button onClick={() => setBulkOpen(false)} className="text-xs text-slate-500 font-bold hover:text-slate-700">Cancel</button>
                <button
                  onClick={handleBulkCvUpload}
                  disabled={bulkUploading || !bulkPostingId || bulkFiles.length === 0}
                  className="btn-press bg-gradient-to-r from-emerald-600 to-teal-600 text-white text-xs font-bold px-6 py-2.5 rounded-2xl shadow-lg hover:from-emerald-700 hover:to-teal-700 disabled:opacity-50 flex items-center gap-2"
                >
                  {bulkUploading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
                  {bulkUploading ? `Parsing & Ranking ${bulkFiles.length} CV(s)...` : `Parse & Rank ${bulkFiles.length} Resume(s)`}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}
