"use client";

import { useEffect, useState } from "react";
import { Calendar, Cake, Briefcase, Clock, ShieldCheck, Building2, Target, Fingerprint } from "lucide-react";
import { formatTimeDisplay } from "@/lib/time";

const TODAY_LABEL = new Date().toLocaleDateString("en-GB", {
  day: "2-digit",
  month: "short",
  year: "numeric",
});

function Chip({ icon: Icon, children, className = "" }: { icon?: typeof Cake; children: React.ReactNode; className?: string }) {
  return (
    <span className={`inline-flex items-center gap-1.5 text-xs font-medium bg-slate-100 border border-slate-200/80 rounded-lg px-2.5 py-1 text-slate-700 ${className}`}>
      {Icon && <Icon className="w-3.5 h-3.5 shrink-0 text-slate-500" />}
      {children}
    </span>
  );
}

export function TodayChip() {
  return <span>{TODAY_LABEL}</span>;
}

export function TodayFocusChip({ title, progress }: { title?: string; progress?: number }) {
  if (!title) return null;
  const displayPct = typeof progress === "number" ? `${progress}%` : null;

  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-medium bg-blue-50 border border-blue-200/80 rounded-lg px-2.5 py-1 text-blue-800">
      <Target className="w-3.5 h-3.5 text-blue-600 shrink-0" />
      <span className="font-semibold">Focus:</span>
      <span className="max-w-[200px] truncate">{title}</span>
      {displayPct && (
        <span className="text-[11px] font-semibold font-mono px-1.5 py-0.5 rounded bg-blue-100 text-blue-700">
          {displayPct}
        </span>
      )}
    </span>
  );
}

export function BiometricKioskChip({
  checkedIn = false,
  checkInTime = null,
  onClick,
}: {
  checkedIn?: boolean;
  checkInTime?: string | null;
  onClick?: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      title="Open Attendance Terminal"
      className="inline-flex items-center gap-1.5 text-xs font-medium bg-slate-100 hover:bg-slate-200/80 border border-slate-200/80 rounded-lg px-2.5 py-1 text-slate-700 transition-colors cursor-pointer"
    >
      <Fingerprint className="w-3.5 h-3.5 text-slate-600 shrink-0" />
      <span>{checkedIn ? `Checked in at ${formatTimeDisplay(checkInTime)}` : "Attendance Terminal"}</span>
    </button>
  );
}

export function LiveClockChip() {
  const [time, setTime] = useState<string>("");

  useEffect(() => {
    const update = () => {
      setTime(new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }));
    };
    update();
    const interval = setInterval(update, 15000);
    return () => clearInterval(interval);
  }, []);

  return (
    <Chip icon={Clock} className="font-mono tabular-nums">
      {time || "--:--"}
    </Chip>
  );
}

export function SystemStatusChip() {
  return (
    <Chip icon={ShieldCheck} className="bg-emerald-50 border-emerald-200/80 text-emerald-700">
      System Operational
    </Chip>
  );
}

export function CompanyBadgeChip({ companyName = "Company Portal" }: { companyName?: string }) {
  return (
    <Chip icon={Building2}>
      {companyName}
    </Chip>
  );
}

export function BirthdayChip({ children }: { children: React.ReactNode }) {
  return <Chip icon={Cake}>{children}</Chip>;
}

export function HiringChip({ openPostings, activeCandidates }: { openPostings: number; activeCandidates: number }) {
  const text =
    openPostings === 0
      ? "No open roles"
      : `${openPostings} open role${openPostings === 1 ? "" : "s"} · ${activeCandidates} in pipeline`;
  return <Chip icon={Briefcase}>{text}</Chip>;
}

