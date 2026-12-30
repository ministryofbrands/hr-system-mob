"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { getColomboTime } from "@/lib/time";
import { csrfHeaders } from "@/lib/csrf-client";
import { MousePointer, CheckCircle2, ShieldCheck } from "lucide-react";

export default function WfhMouseActivityTracker() {
  const pathname = usePathname();
  const [wfhActive, setWfhActive] = useState(false);
  const [shutdownReason, setShutdownReason] = useState<string | null>(null);
  const [activityState, setActivityState] = useState<"Active" | "Idle">("Active");

  // Signal counters
  const mouseMovesRef = useRef(0);
  const mouseClicksRef = useRef(0);
  const keystrokesRef = useRef(0);
  const scrollsRef = useRef(0);
  const lastInteractionRef = useRef(Date.now());

  const isWithinShiftHours = () => {
    const time = getColomboTime();
    return time >= "08:00" && time < "17:15";
  };

  const executeCleanWfhShutdown = (reason: string) => {
    setWfhActive(false);
    setShutdownReason(reason);

    fetch("/api/wfh-monitoring/ping", {
      method: "POST",
      headers: csrfHeaders(),
      credentials: "include",
      body: JSON.stringify({ forceEnd: true }),
    }).catch(() => {});
  };

  useEffect(() => {
    if (!isWithinShiftHours()) {
      executeCleanWfhShutdown("Outside Approved WFH Shift Hours");
      return;
    }

    // Passive interaction listeners
    const handleMove = () => {
      mouseMovesRef.current += 1;
      lastInteractionRef.current = Date.now();
    };

    const handleClick = () => {
      mouseClicksRef.current += 1;
      lastInteractionRef.current = Date.now();
    };

    const handleKey = () => {
      keystrokesRef.current += 1;
      lastInteractionRef.current = Date.now();
    };

    const handleScroll = () => {
      scrollsRef.current += 1;
      lastInteractionRef.current = Date.now();
    };

    window.addEventListener("mousemove", handleMove, { passive: true });
    window.addEventListener("click", handleClick, { passive: true });
    window.addEventListener("keydown", handleKey, { passive: true });
    window.addEventListener("scroll", handleScroll, { passive: true });

    // Periodic ping engine (30s interval)
    const interval = setInterval(async () => {
      if (!isWithinShiftHours()) {
        executeCleanWfhShutdown("Approved WFH Shift Ended");
        clearInterval(interval);
        return;
      }

      // 3-minute (180,000ms) idle threshold
      const idleTime = Date.now() - lastInteractionRef.current;
      const isIdleNow = idleTime >= 180000;
      setActivityState(isIdleNow ? "Idle" : "Active");

      const payload = {
        mouseMoves: mouseMovesRef.current,
        mouseClicks: mouseClicksRef.current,
        keystrokes: keystrokesRef.current,
        scrolls: scrollsRef.current,
        isIdle: isIdleNow,
      };

      // Reset counters for next cycle
      mouseMovesRef.current = 0;
      mouseClicksRef.current = 0;
      keystrokesRef.current = 0;
      scrollsRef.current = 0;

      try {
        const res = await fetch("/api/wfh-monitoring/ping", {
          method: "POST",
          headers: csrfHeaders(),
          credentials: "include",
          body: JSON.stringify(payload),
        });

        if (res.ok) {
          const data = await res.json();
          if (data.isWfhTrackable) {
            setWfhActive(true);
            setShutdownReason(null);
          } else {
            setWfhActive(false);
            if (data.message) setShutdownReason(data.message);
            if (data.isShiftEnded) clearInterval(interval);
          }
        }
      } catch (err) {
        console.error("WFH ping error:", err);
      }
    }, 30000);

    return () => {
      window.removeEventListener("mousemove", handleMove);
      window.removeEventListener("click", handleClick);
      window.removeEventListener("keydown", handleKey);
      window.removeEventListener("scroll", handleScroll);
      clearInterval(interval);
    };
  }, [pathname]);

  if (!wfhActive && !shutdownReason) return null;

  return (
    <div className="fixed bottom-4 left-4 z-40 pointer-events-none">
      {wfhActive ? (
        <div className="pointer-events-auto bg-cyan-950/90 text-cyan-100 px-3.5 py-2 rounded-2xl shadow-xl border border-cyan-700/60 flex items-center gap-2.5 text-xs animate-in fade-in">
          <span className="relative flex h-2.5 w-2.5">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-cyan-400 opacity-75"></span>
            <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-cyan-400"></span>
          </span>
          <div className="flex flex-col text-[11px] leading-tight">
            <span className="font-extrabold flex items-center gap-1 text-cyan-300">
              <MousePointer className="w-3 h-3 text-cyan-300" /> WFH Mouse Activity Active
            </span>
            <span className="text-cyan-200 font-mono">
              Status: {activityState === "Active" ? "🟢 Active WFH" : "🟡 Idle"}
            </span>
          </div>
        </div>
      ) : (
        shutdownReason && shutdownReason.includes("Ended") && (
          <div className="pointer-events-auto bg-slate-800/90 text-slate-200 px-3.5 py-2 rounded-2xl shadow-lg border border-slate-700/50 flex items-center gap-2 text-xs">
            <CheckCircle2 className="w-4 h-4 text-cyan-400 shrink-0" />
            <div className="text-[11px] leading-tight">
              <span className="font-bold text-white block">⏹️ WFH Mouse Monitoring Ended</span>
              <span className="text-slate-400">{shutdownReason}</span>
            </div>
          </div>
        )
      )}
    </div>
  );
}
