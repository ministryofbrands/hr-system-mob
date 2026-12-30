"use client";

import { useEffect, useState, Suspense } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { CheckCircle2, XCircle, Loader2 } from "lucide-react";
import { csrfHeaders } from "@/lib/csrf-client";

function VerifyEmailContent() {
  const params = useSearchParams();
  const token = params.get("token") || "";
  const [status, setStatus] = useState<"loading" | "ok" | "error">("loading");
  const [message, setMessage] = useState("");

  useEffect(() => {
    if (!token) {
      setStatus("error");
      setMessage("This verification link is missing a token.");
      return;
    }
    fetch("/api/auth/verify-email", {
      method: "POST",
      headers: csrfHeaders(),
      credentials: "include",
      body: JSON.stringify({ token }),
    })
      .then((res) => res.json().then((data) => ({ ok: res.ok, data })))
      .then(({ ok, data }) => {
        setStatus(ok ? "ok" : "error");
        setMessage(data.message || data.error || "");
      })
      .catch(() => {
        setStatus("error");
        setMessage("Could not reach the server.");
      });
  }, [token]);

  return (
    <div className="min-h-screen flex items-center justify-center p-5 bg-gradient-to-br from-slate-900 via-indigo-950 to-purple-950">
      <div className="w-full max-w-md">
        <div className="flex items-center gap-3 mb-8 justify-center">
          <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-blue-500 to-indigo-600 flex items-center justify-center shrink-0 shadow-[0_3px_8px_-2px_rgba(15,23,42,0.12)]">
            <span className="text-white font-bold">N</span>
          </div>
          <div>
            <p className="font-bold text-white leading-none text-lg">NexaHR</p>
            <p className="text-xs text-slate-400 mt-1">Enterprise HR platform</p>
          </div>
        </div>

        <div className="bg-white rounded-3xl p-7 shadow-[0_6px_16px_rgba(15,23,42,0.07),0_1px_4px_rgba(15,23,42,0.05)] ring-1 ring-slate-200 text-center">
          {status === "loading" && <Loader2 className="w-10 h-10 text-blue-500 mx-auto mb-3 animate-spin" />}
          {status === "ok" && <CheckCircle2 className="w-10 h-10 text-emerald-500 mx-auto mb-3" />}
          {status === "error" && <XCircle className="w-10 h-10 text-red-500 mx-auto mb-3" />}

          <h1 className="text-lg font-bold text-slate-900 mb-1">
            {status === "loading" ? "Verifying…" : status === "ok" ? "Email verified" : "Verification failed"}
          </h1>
          <p className="text-sm text-slate-500 mb-6">{message}</p>

          {status !== "loading" && (
            <Link href="/login" className="text-sm font-semibold text-blue-600 hover:underline">
              Back to sign in
            </Link>
          )}
        </div>
      </div>
    </div>
  );
}

export default function VerifyEmailPage() {
  return (
    <Suspense fallback={null}>
      <VerifyEmailContent />
    </Suspense>
  );
}
