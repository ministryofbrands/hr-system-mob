"use client";

import { useState, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { Loader2, CheckCircle2 } from "lucide-react";
import { csrfHeaders } from "@/lib/csrf-client";
import { PASSWORD_RULES_TEXT } from "@/lib/password-policy";
import NexaLogo from "@/components/NexaLogo";

function ResetPasswordForm() {
  const router = useRouter();
  const params = useSearchParams();
  const token = params.get("token") || "";
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    if (password !== confirm) {
      setError("Passwords don't match");
      return;
    }
    if (!token) {
      setError("Missing or invalid reset link");
      return;
    }
    setLoading(true);
    const res = await fetch("/api/auth/reset-password", {
      method: "POST",
      headers: csrfHeaders(),
      credentials: "include",
      body: JSON.stringify({ token, password }),
    });
    const data = await res.json().catch(() => ({}));
    setLoading(false);
    if (!res.ok) {
      setError(data.error || "Could not reset password");
      return;
    }
    setDone(true);
    setTimeout(() => router.push("/login"), 2000);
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
            <p className="font-extrabold text-slate-900 leading-none text-2xl tracking-tight">MOB HR</p>
            <p className="text-xs text-slate-500 mt-1 font-medium">MOB HR Platform</p>
          </div>
        </div>

        {done ? (
          <div className="bg-white rounded-3xl p-7 shadow-[0_6px_16px_rgba(15,23,42,0.07),0_1px_4px_rgba(15,23,42,0.05)] ring-1 ring-slate-200 text-center">
            <CheckCircle2 className="w-10 h-10 text-emerald-500 mx-auto mb-3" />
            <h1 className="text-lg font-bold text-slate-900 mb-1">Password updated</h1>
            <p className="text-sm text-slate-500">Redirecting you to sign in…</p>
          </div>
        ) : !token ? (
          <div className="bg-white rounded-3xl p-7 shadow-[0_6px_16px_rgba(15,23,42,0.07),0_1px_4px_rgba(15,23,42,0.05)] ring-1 ring-slate-200 text-center">
            <h1 className="text-lg font-bold text-slate-900 mb-1">Invalid link</h1>
            <p className="text-sm text-slate-500 mb-6">This password reset link is missing a token.</p>
            <Link href="/forgot-password" className="text-sm font-semibold text-blue-600 hover:underline">
              Request a new link
            </Link>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="bg-white rounded-3xl p-7 shadow-[0_6px_16px_rgba(15,23,42,0.07),0_1px_4px_rgba(15,23,42,0.05)] ring-1 ring-slate-200">
            <h1 className="text-lg font-bold text-slate-900 mb-1">Set a new password</h1>
            <p className="text-sm text-slate-500 mb-6">{PASSWORD_RULES_TEXT}</p>
            <div className="space-y-3">
              <input
                required
                type="password"
                autoFocus
                minLength={10}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="New password"
                className="w-full text-sm border border-slate-200 rounded-xl px-3 py-2.5 outline-none focus:border-blue-400 transition-colors duration-150"
              />
              <input
                required
                type="password"
                minLength={10}
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
                placeholder="Confirm new password"
                className="w-full text-sm border border-slate-200 rounded-xl px-3 py-2.5 outline-none focus:border-blue-400 transition-colors duration-150"
              />
            </div>
            {error && <p className="text-xs text-red-500 mt-3">{error}</p>}
            <button
              type="submit"
              disabled={loading}
              className="w-full mt-5 flex items-center justify-center gap-2 bg-blue-600 text-white text-sm font-semibold py-2.5 rounded-full hover:bg-blue-700 disabled:opacity-60 transition-colors duration-150"
            >
              {loading && <Loader2 className="w-4 h-4 animate-spin" />}
              Update password
            </button>
          </form>
        )}
      </div>
    </div>
  );
}

export default function ResetPasswordPage() {
  return (
    <Suspense fallback={null}>
      <ResetPasswordForm />
    </Suspense>
  );
}
