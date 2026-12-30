"use client";

import { useEffect, useState } from "react";
import { GraduationCap, Award, PlayCircle, BookOpen, CheckCircle2, ShieldCheck, Clock, FileText } from "lucide-react";
import AppShell from "@/components/AppShell";
import clsx from "clsx";

type Course = {
  id: string;
  title: string;
  category: string;
  duration_mins: number;
  pass_score: number;
  is_mandatory: boolean;
};

type Cert = {
  id: string;
  title: string;
  issuing_body: string;
  status: string;
  user?: { name: string; email: string } | null;
};

export default function LearningPage() {
  const [courses, setCourses] = useState<Course[]>([
    { id: "1", title: "Information Security & ISO 27001 Compliance", category: "Security", duration_mins: 45, pass_score: 85, is_mandatory: true },
    { id: "2", title: "Corporate Expense Policy & Fraud Prevention", category: "Finance", duration_mins: 30, pass_score: 80, is_mandatory: true },
    { id: "3", title: "Effective Sri Lankan Employment Law & EPF Guidelines", category: "Legal", duration_mins: 60, pass_score: 80, is_mandatory: false },
  ]);
  const [certs, setCerts] = useState<Cert[]>([
    { id: "1", title: "Certified HR Professional (CIPM)", issuing_body: "Chartered Institute of Personnel Management", status: "Active", user: { name: "Nimali Perera", email: "nimali@mobsolutions.lk" } },
    { id: "2", title: "AWS Certified Solutions Architect", issuing_body: "Amazon Web Services", status: "Active", user: { name: "Sunil De Silva", email: "sunil@mobsolutions.lk" } },
  ]);

  useEffect(() => {
    fetch("/api/learning", { credentials: "include" })
      .then((r) => r.json())
      .then((d) => {
        if (d.courses?.length) setCourses(d.courses);
        if (d.certifications?.length) setCerts(d.certifications);
      })
      .catch(() => {});
  }, []);

  return (
    <AppShell>
      <div className="space-y-6">
        <div className="bg-gradient-to-r from-emerald-950 via-teal-900 to-slate-900 text-white rounded-3xl p-6 sm:p-8 shadow-2xl border border-teal-800/40">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-teal-500/20 text-teal-300 text-[10px] font-black uppercase tracking-widest border border-teal-400/30 mb-2">
            <GraduationCap className="w-3.5 h-3.5 text-teal-300" /> Enterprise LMS & Certification Matrix
          </div>
          <h1 className="text-2xl sm:text-3xl font-black text-white tracking-tight">Learning & Skill Development</h1>
          <p className="text-xs text-teal-200 mt-1">Track employee training tracks, compliance courses, and skill certification matrices</p>
        </div>

        {/* Courses Section */}
        <div className="bg-white rounded-3xl p-6 shadow-xl border border-slate-200 space-y-4">
          <h2 className="text-lg font-black text-slate-900 flex items-center gap-2 border-b border-slate-100 pb-3">
            <BookOpen className="w-5 h-5 text-teal-600" /> Onboarding & Mandatory Training Courses
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {courses.map((c) => (
              <div key={c.id} className="p-5 bg-slate-50 rounded-2xl border border-slate-200 flex flex-col justify-between space-y-3">
                <div>
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-teal-100 text-teal-800 uppercase">
                      {c.category}
                    </span>
                    {c.is_mandatory && <span className="text-[10px] font-bold text-rose-600 bg-rose-50 px-2 py-0.5 rounded-full border border-rose-200">Mandatory</span>}
                  </div>
                  <h3 className="text-sm font-bold text-slate-900 leading-snug">{c.title}</h3>
                  <p className="text-xs text-slate-500 mt-2 flex items-center gap-2">
                    <Clock className="w-3.5 h-3.5 text-slate-400" /> {c.duration_mins} Mins · Pass Score: {c.pass_score}%
                  </p>
                </div>
                <button className="btn-press w-full bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold py-2 rounded-xl flex items-center justify-center gap-1.5 shadow-sm">
                  <PlayCircle className="w-4 h-4" /> Start Training Track
                </button>
              </div>
            ))}
          </div>
        </div>

        {/* Certifications Matrix */}
        <div className="bg-white rounded-3xl p-6 shadow-xl border border-slate-200 space-y-4">
          <h2 className="text-lg font-black text-slate-900 flex items-center gap-2 border-b border-slate-100 pb-3">
            <Award className="w-5 h-5 text-amber-500" /> Employee Skill Certification Matrix
          </h2>
          <div className="space-y-2">
            {certs.map((cert) => (
              <div key={cert.id} className="p-4 bg-slate-50 rounded-2xl border border-slate-200 flex items-center justify-between gap-4 flex-wrap">
                <div>
                  <p className="text-sm font-bold text-slate-900">{cert.title}</p>
                  <p className="text-xs text-slate-500">{cert.issuing_body} · Assigned: {cert.user?.name || "Employee"}</p>
                </div>
                <span className="text-xs font-bold text-emerald-700 bg-emerald-50 px-3 py-1 rounded-full border border-emerald-200 flex items-center gap-1">
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" /> {cert.status} Verified
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </AppShell>
  );
}
