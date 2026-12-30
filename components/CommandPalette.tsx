"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Search, CornerDownLeft, ArrowUp, ArrowDown } from "lucide-react";
import { NAV_ITEMS } from "@/lib/nav";
import { useStore } from "@/lib/store";
import clsx from "clsx";

type Result = {
  id: string;
  title: string;
  meta: string;
  href: string;
  group: string;
};

export default function CommandPalette({ open, onClose }: { open: boolean; onClose: () => void }) {
  const router = useRouter();
  const { leaveRequests, payslips, notifications } = useStore();
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (open) {
      setQuery("");
      setActiveIndex(0);
      // focus after the panel finishes mounting
      requestAnimationFrame(() => inputRef.current?.focus());
    }
  }, [open]);

  const results: Result[] = useMemo(() => {
    const q = query.trim().toLowerCase();

    const navMatches: Result[] = NAV_ITEMS.filter((n) => !q || n.label.toLowerCase().includes(q)).map((n) => ({
      id: `nav-${n.href}`,
      title: n.label,
      meta: "Go to page",
      href: n.href,
      group: "Navigate",
    }));

    if (!q) return navMatches.slice(0, 8);

    const leaveMatches: Result[] = leaveRequests
      .filter((r) => `${r.type} leave ${r.reason}`.toLowerCase().includes(q))
      .map((r) => ({
        id: r.id,
        title: `${r.type} leave — ${r.from} to ${r.to}`,
        meta: `${r.status} · leave request`,
        href: "/leave",
        group: "Leave",
      }));

    const payslipMatches: Result[] = payslips
      .filter((p) => `${p.month} ${p.year} payslip`.toLowerCase().includes(q))
      .map((p) => ({
        id: p.id,
        title: `${p.month} ${p.year} payslip`,
        meta: `LKR ${p.net.toLocaleString()} · ${p.status}`,
        href: "/payroll",
        group: "Payroll",
      }));

    const announcementMatches: Result[] = notifications
      .filter((n) => `${n.title} ${n.body}`.toLowerCase().includes(q))
      .map((n) => ({
        id: n.id,
        title: n.title,
        meta: n.body,
        href: "/",
        group: "Announcements",
      }));

    return [...navMatches, ...leaveMatches, ...payslipMatches, ...announcementMatches].slice(0, 8);
  }, [query, leaveRequests, payslips, notifications]);

  function select(r: Result) {
    router.push(r.href);
    onClose();
  }

  function onKeyDown(e: React.KeyboardEvent) {
    if (e.key === "Escape") {
      e.preventDefault();
      onClose();
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      setActiveIndex((i) => Math.min(i + 1, results.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIndex((i) => Math.max(i - 1, 0));
    } else if (e.key === "Enter") {
      e.preventDefault();
      const r = results[activeIndex];
      if (r) select(r);
    }
  }

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  useEffect(() => {
    const el = listRef.current?.querySelector(`[data-index="${activeIndex}"]`);
    el?.scrollIntoView({ block: "nearest" });
  }, [activeIndex]);

  if (!open) return null;

  let lastGroup = "";

  return (
    <div className="fixed inset-0 z-[90] flex items-start justify-center pt-[14vh] px-4">
      <div className="cmdk-overlay-enter absolute inset-0 bg-slate-900/40" onClick={onClose} />
      <div
        className="cmdk-panel-enter relative bg-white w-full max-w-lg rounded-2xl shadow-[0_24px_48px_-12px_rgba(15,23,42,0.35)] ring-1 ring-slate-200 overflow-hidden"
        onKeyDown={onKeyDown}
      >
        <div className="flex items-center gap-2.5 px-4 py-3.5 border-b border-slate-100">
          <Search className="w-4 h-4 text-slate-500 shrink-0" />
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search leaves, payroll, announcements, or jump to a page..."
            className="text-sm text-slate-700 placeholder:text-slate-500 outline-none flex-1 bg-transparent"
          />
          <kbd className="text-[10px] font-medium text-slate-600 bg-slate-100 rounded px-1.5 py-0.5">Esc</kbd>
        </div>

        <div ref={listRef} className="max-h-80 overflow-y-auto py-1.5">
          {results.length === 0 ? (
            <p className="text-sm text-slate-500 px-4 py-6 text-center">No results for &quot;{query}&quot;</p>
          ) : (
            results.map((r, i) => {
              const showGroup = r.group !== lastGroup;
              lastGroup = r.group;
              return (
                <div key={r.id}>
                  {showGroup && (
                    <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-600 px-4 pt-2.5 pb-1">
                      {r.group}
                    </p>
                  )}
                  <button
                    data-index={i}
                    onClick={() => select(r)}
                    onMouseEnter={() => setActiveIndex(i)}
                    className={clsx(
                      "w-full text-left px-4 py-2.5 mx-1.5 rounded-xl transition-colors duration-100 flex items-center justify-between gap-3",
                      i === activeIndex ? "bg-blue-50" : "hover:bg-slate-50"
                    )}
                    style={{ width: "calc(100% - 12px)" }}
                  >
                    <span className="min-w-0">
                      <span className={clsx("block text-sm font-medium truncate", i === activeIndex ? "text-blue-700" : "text-slate-900")}>
                        {r.title}
                      </span>
                      <span className="block text-xs text-slate-500 truncate">{r.meta}</span>
                    </span>
                    {i === activeIndex && <CornerDownLeft className="w-3.5 h-3.5 text-blue-600 shrink-0" />}
                  </button>
                </div>
              );
            })
          )}
        </div>

        <div className="flex items-center gap-4 px-4 py-2.5 border-t border-slate-100 text-[11px] text-slate-600">
          <span className="flex items-center gap-1">
            <ArrowUp className="w-3 h-3" /> <ArrowDown className="w-3 h-3" /> Navigate
          </span>
          <span className="flex items-center gap-1">
            <CornerDownLeft className="w-3 h-3" /> Select
          </span>
        </div>
      </div>
    </div>
  );
}
