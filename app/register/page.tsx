"use client";

import Link from "next/link";
import { ShieldAlert, ArrowLeft } from "lucide-react";

export default function RegisterPage() {
  return (
    <div className="min-h-screen flex items-center justify-center p-5 bg-gradient-to-br from-indigo-950 via-purple-900 to-pink-900">
      <div className="w-full max-w-md">
        <div className="flex items-center gap-3 mb-8 justify-center">
          <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-pink-500 via-purple-500 to-indigo-600 flex items-center justify-center shrink-0 shadow-[0_3px_8px_-2px_rgba(236,72,153,0.3)]">
            <span className="text-white font-bold">N</span>
          </div>
          <div>
            <p className="font-bold text-white leading-none text-lg">NexaHR</p>
            <p className="text-xs text-purple-300 mt-1">Enterprise HR platform</p>
          </div>
        </div>

        <div className="bg-white/95 rounded-3xl p-8 shadow-[0_6px_16px_rgba(79,70,229,0.15)] ring-1 ring-purple-200 text-center space-y-4">
          <div className="w-12 h-12 rounded-2xl bg-amber-100 flex items-center justify-center mx-auto text-amber-600">
            <ShieldAlert className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-slate-900 mb-2">Self-Registration Disabled</h1>
            <p className="text-sm text-slate-600 leading-relaxed">
              Public self-registration is turned off to ensure organizational security. All employee accounts are created directly by your HR Administrator or Super Admin.
            </p>
          </div>

          <div className="pt-4 border-t border-slate-100">
            <Link
              href="/login"
              className="inline-flex items-center justify-center gap-2 w-full bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold py-3 rounded-full transition-colors duration-150"
            >
              <ArrowLeft className="w-4 h-4" />
              Back to Sign In
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
