"use client";

import { useEffect } from "react";
import { Sparkles, Heart } from "lucide-react";
import { getGoodbyeText } from "@/lib/voice-greeting";

interface AnimatedLogoutGoodbyeProps {
  userName: string;
  onComplete: () => void;
}

export default function AnimatedLogoutGoodbye({ userName, onComplete }: AnimatedLogoutGoodbyeProps) {
  const goodbyeMessage = getGoodbyeText(userName);

  useEffect(() => {
    const timer = setTimeout(() => {
      onComplete();
    }, 800);

    return () => {
      clearTimeout(timer);
    };
  }, [userName, goodbyeMessage, onComplete]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 animate-in fade-in duration-300 font-sans">
      <div className="bg-gradient-to-br from-slate-900 via-indigo-950 to-slate-900 border border-slate-700/80 rounded-3xl p-8 max-w-sm w-full text-center space-y-4 shadow-2xl relative overflow-hidden animate-in zoom-in-95 duration-300">
        <div className="absolute -top-16 -right-16 w-36 h-36 bg-cyan-500/10 rounded-full blur-xl pointer-events-none" />
        <div className="absolute -bottom-16 -left-16 w-36 h-36 bg-purple-500/10 rounded-full blur-xl pointer-events-none" />

        {/* Animated Farewell Assistant Avatar */}
        <div className="w-20 h-20 mx-auto rounded-3xl bg-gradient-to-tr from-purple-500 to-indigo-500 p-0.5 shadow-xl animate-bounce">
          <div className="w-full h-full bg-slate-950 rounded-[22px] flex items-center justify-center relative">
            <svg
              className="w-11 h-11 text-cyan-300"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M12 2a5 5 0 0 0-5 5v3a5 5 0 0 0 10 0V7a5 5 0 0 0-5-5z" />
              <path d="M19 10v2a7 7 0 0 1-14 0v-2" />
              <line x1="12" y1="19" x2="12" y2="22" />
              <line x1="8" y1="22" x2="16" y2="22" />
            </svg>
          </div>
        </div>

        <div className="space-y-1">
          <h3 className="text-xl font-bold text-white tracking-tight">
            Goodbye, {userName.split(" ")[0]}! 👋
          </h3>
          <p className="text-xs text-slate-300 font-normal">
            Have a wonderful day! Logging out safely...
          </p>
        </div>

        <div className="pt-2 flex justify-center items-center gap-1.5 text-[11px] font-medium text-cyan-400">
          <Sparkles className="w-3.5 h-3.5 text-amber-300 animate-spin" />
          <span>Securing session logout</span>
        </div>
      </div>
    </div>
  );
}
