"use client";

import { useState } from "react";
import Link from "next/link";
import { Loader2, MailCheck } from "lucide-react";
import { csrfHeaders } from "@/lib/csrf-client";
import NexaLogo from "@/components/NexaLogo";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);
    const res = await fetch("/api/auth/forgot-password", {
      method: "POST",
      headers: csrfHeaders(),
      credentials: "include",
      body: JSON.stringify({ email }),
    });
    const data = await res.json().catch(() => ({}));
    setLoading(false);
    if (!res.ok) {
      setError(data.error || "Something went wrong");
      return;
    }
    setDone(true);
  }

  return (
    <div className="min-h-screen flex items-center justify-center p-5 bg-[#F8FAFC] relative overflow-hidden">
      {/* Soft daylight ambient background orbs */}
      <div className="absolute inset-0 pointer-events-none overflow-hidden">
        <div className="absolute -top-40 -left-40 w-[600px] h-[600px] rounded-full bg-blue-400/10 blur-[140px]" />
        <div className="absolute -bottom-40 -right-40 w-[600px] h-[600px] rounded-full bg-indigo-400/10 blur-[140px]" />
      </div>

      <div className="w-full max-w-md relative z-10">
        <div className="flex items-center gap-3.5 mb-8 justify-center">
          <NexaLogo size={46} className="shadow-lg" />
          <div>
            <p className="font-extrabold text-slate-900 leading-none text-2xl tracking-tight">NexaHR</p>
            <p className="text-xs text-slate-500 mt-1 font-medium">Enterprise HR Platform</p>
          </div>
        </div>

        {done ? (
          <div className="bg-white rounded-3xl p-7 shadow-[0_6px_16px_rgba(15,23,42,0.07),0_1px_4px_rgba(15,23,42,0.05)] ring-1 ring-slate-200 text-center">
            <MailCheck className="w-10 h-10 text-emerald-500 mx-auto mb-3" />
            <h1 className="text-lg font-bold text-slate-900 mb-1">Check your email</h1>
            <p className="text-sm text-slate-500 mb-6">
              If an account exists for {email}, a password reset link is on its way. It expires in 1 hour.
            </p>
            <Link href="/login" className="text-sm font-semibold text-blue-600 hover:underline">
              Back to sign in
            </Link>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="bg-white rounded-3xl p-7 shadow-[0_6px_16px_rgba(15,23,42,0.07),0_1px_4px_rgba(15,23,42,0.05)] ring-1 ring-slate-200">
            <h1 className="text-lg font-bold text-slate-900 mb-1">Forgot your password?</h1>
            <p className="text-sm text-slate-500 mb-6">Enter your email and we&apos;ll send you a reset link.</p>
            <input
              required
              type="email"
              autoFocus
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@company.lk"
              className="w-full text-sm border border-slate-200 rounded-xl px-3 py-2.5 outline-none focus:border-blue-400 transition-colors duration-150"
            />
            {error && <p className="text-xs text-red-500 mt-3">{error}</p>}
            <button
              type="submit"
              disabled={loading}
              className="w-full mt-5 flex items-center justify-center gap-2 bg-blue-600 text-white text-sm font-semibold py-2.5 rounded-full hover:bg-blue-700 disabled:opacity-60 transition-colors duration-150"
            >
              {loading && <Loader2 className="w-4 h-4 animate-spin" />}
              Send reset link
            </button>
            <p className="text-center text-xs text-slate-500 mt-4">
              <Link href="/login" className="text-blue-600 font-medium hover:underline">
                Back to sign in
              </Link>
            </p>
          </form>
        )}
      </div>
    </div>
  );
}
