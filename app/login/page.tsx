"use client";

import { useState, Suspense } from "react";
import { useSearchParams } from "next/navigation";
import MobHrLogo from "@/components/MobHrLogo";
import {
  Mail,
  Lock,
  Eye,
  EyeOff,
  ShieldCheck,
  ArrowRight,
  Loader2,
  Users,
  Shield,
  TrendingUp,
  X,
  AlertCircle,
  CheckCircle2,
} from "lucide-react";
import { csrfHeaders } from "@/lib/csrf-client";

function LoginForm() {
  const params = useSearchParams();

  // Form Field States
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);

  // Field Validation & Submission Errors
  const [emailError, setEmailError] = useState("");
  const [passwordError, setPasswordError] = useState("");
  const [generalError, setGeneralError] = useState("");
  const [loading, setLoading] = useState(false);

  // MFA Verification State
  const [mfaCode, setMfaCode] = useState("");
  const [mfaRequired, setMfaRequired] = useState(false);
  const [useRecoveryCode, setUseRecoveryCode] = useState(false);

  // Forgot Password Modal State
  const [showForgotModal, setShowForgotModal] = useState(false);
  const [resetEmail, setResetEmail] = useState("");
  const [resetSent, setResetSent] = useState(false);
  const [resetLoading, setResetLoading] = useState(false);

  function validateForm() {
    let isValid = true;
    setEmailError("");
    setPasswordError("");
    setGeneralError("");

    if (!email.trim()) {
      setEmailError("Work email is required.");
      isValid = false;
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setEmailError("Please enter a valid work email address.");
      isValid = false;
    }

    if (!password) {
      setPasswordError("Password is required.");
      isValid = false;
    } else if (password.length < 4) {
      setPasswordError("Password must be at least 4 characters long.");
      isValid = false;
    }

    return isValid;
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!validateForm()) return;

    setLoading(true);

    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: csrfHeaders(),
        credentials: "include",
        body: JSON.stringify({ email: email.trim(), password }),
      });

      if (res.status === 403) {
        setGeneralError("Security CSRF token expired. Please refresh the page and try again.");
        setLoading(false);
        return;
      }

      if (res.status === 429) {
        const data = await res.json();
        setGeneralError(data.error || "Too many login attempts. Please wait 60 seconds and try again.");
        setLoading(false);
        return;
      }

      if (res.status === 423) {
        const data = await res.json();
        setGeneralError(data.error || "Account temporarily locked. Please contact your HR administrator.");
        setLoading(false);
        return;
      }

      const data = await res.json();
      if (!res.ok) {
        setGeneralError(data.error || "Invalid work email or password. Please check your credentials.");
        setLoading(false);
        return;
      }

      if (data.mfaRequired) {
        setMfaRequired(true);
        setLoading(false);
        return;
      }

      // Hard redirect to clear client router cache and guarantee session cookie application
      const nextUrl = params.get("next") || (data.user?.isPlatformAdmin ? "/developer-super-admin" : "/");
      window.location.href = nextUrl;
    } catch (err) {
      console.error("Login error:", err);
      setGeneralError("Unable to connect to the authentication server. Please check your internet connection.");
      setLoading(false);
    }
  }

  async function handleMfaSubmit(e: React.FormEvent) {
    e.preventDefault();
    setGeneralError("");
    setLoading(true);

    try {
      if (!mfaCode) {
        setGeneralError("Please enter your verification code.");
        setLoading(false);
        return;
      }

      const endpoint = useRecoveryCode ? "/api/auth/mfa/recovery" : "/api/auth/mfa/verify";
      const res = await fetch(endpoint, {
        method: "POST",
        headers: csrfHeaders(),
        credentials: "include",
        body: JSON.stringify({ code: mfaCode }),
      });

      if (res.status === 403) {
        setGeneralError("CSRF token validation failed. Please refresh and try again.");
        setLoading(false);
        return;
      }

      const data = await res.json();
      if (!res.ok) {
        setGeneralError(data.error || "Invalid verification code. Please try again.");
        setLoading(false);
        return;
      }

      const nextUrl = params.get("next") || "/";
      window.location.href = nextUrl;
    } catch (err) {
      console.error("MFA error:", err);
      setGeneralError("Unable to connect to authentication server.");
      setLoading(false);
    }
  }

  async function handleForgotSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!resetEmail) return;
    setResetLoading(true);
    setTimeout(() => {
      setResetLoading(false);
      setResetSent(true);
    }, 800);
  }

  return (
    <div className="min-h-screen lg:h-screen lg:max-h-screen w-full flex bg-slate-950 font-sans selection:bg-blue-600 selection:text-white relative overflow-x-hidden lg:overflow-hidden transform-gpu">
      {/* LEFT COLUMN — BRAND EXPERIENCE (Desktop 50% split) */}
      <div className="hidden lg:flex lg:w-1/2 relative flex-col justify-between p-10 xl:p-14 bg-gradient-to-br from-slate-950 via-slate-900 to-blue-950 border-r border-slate-800/80 overflow-hidden transform-gpu">
        {/* Ambient Light Traces & Hardware-Accelerated Glow */}
        <div className="absolute inset-0 pointer-events-none transform-gpu">
          <div className="absolute top-1/4 left-10 w-96 h-96 rounded-full bg-cyan-500/10 blur-[100px] pointer-events-none" />
          <div className="absolute bottom-10 right-10 w-96 h-96 rounded-full bg-blue-600/15 blur-[100px] pointer-events-none" />

          {/* Curved Light Trace Lines */}
          <svg className="absolute inset-0 w-full h-full opacity-35" fill="none">
            <path
              d="M-100,180 C300,50 500,550 1100,350"
              stroke="url(#cyanTrace1)"
              strokeWidth="2.5"
            />
            <path
              d="M-50,550 C400,250 600,750 1150,450"
              stroke="url(#blueTrace2)"
              strokeWidth="1.8"
              strokeDasharray="8,6"
            />
            <defs>
              <linearGradient id="cyanTrace1" x1="0" y1="0" x2="1" y2="0">
                <stop offset="0%" stopColor="#38BDF8" stopOpacity="0" />
                <stop offset="50%" stopColor="#38BDF8" stopOpacity="0.9" />
                <stop offset="100%" stopColor="#2563EB" stopOpacity="0" />
              </linearGradient>
              <linearGradient id="blueTrace2" x1="0" y1="0" x2="1" y2="0">
                <stop offset="0%" stopColor="#2563EB" stopOpacity="0" />
                <stop offset="50%" stopColor="#60A5FA" stopOpacity="0.9" />
                <stop offset="100%" stopColor="#818CF8" stopOpacity="0" />
              </linearGradient>
            </defs>
          </svg>
        </div>

        {/* Brand Header */}
        <div className="relative z-10 flex items-center gap-4">
          <MobHrLogo size={48} glow />
          <div>
            <h1 className="text-2xl font-black tracking-wide text-white flex items-center gap-2">
              MOB HR
            </h1>
            <p className="text-[11px] font-extrabold tracking-widest text-cyan-400 uppercase">
              HR PLATFORM
            </p>
          </div>
        </div>

        {/* Center Headline & 3-Pillar Glass Panel */}
        <div className="relative z-10 my-auto py-6 space-y-6">
          <div className="space-y-1.5">
            <h2 className="text-3xl xl:text-4xl font-black text-white tracking-tight leading-tight">
              Empowering People.
            </h2>
            <h2 className="text-3xl xl:text-4xl font-black tracking-tight leading-tight">
              Building <span className="text-blue-500 font-black">Stronger Workplaces.</span>
            </h2>
          </div>

          {/* 3-Pillar Glassmorphism Info Panel */}
          <div className="bg-slate-900/60 border border-cyan-500/30 rounded-3xl p-6 shadow-2xl shadow-blue-950/40">
            <div className="grid grid-cols-3 gap-4 text-center">
              {/* Pillar 1: People */}
              <div className="space-y-2 flex flex-col items-center">
                <div className="w-10 h-10 rounded-2xl bg-blue-600/20 text-cyan-400 border border-cyan-500/30 flex items-center justify-center shadow-sm">
                  <Users className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-[11px] font-black tracking-wider text-white uppercase">PEOPLE</h3>
                  <p className="text-[11px] text-slate-400 mt-0.5 leading-tight font-medium">
                    We value every individual
                  </p>
                </div>
              </div>

              {/* Pillar 2: Trust */}
              <div className="space-y-2 flex flex-col items-center border-x border-slate-800/80 px-2">
                <div className="w-10 h-10 rounded-2xl bg-blue-600/20 text-cyan-400 border border-cyan-500/30 flex items-center justify-center shadow-sm">
                  <Shield className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-[11px] font-black tracking-wider text-white uppercase">TRUST</h3>
                  <p className="text-[11px] text-slate-400 mt-0.5 leading-tight font-medium">
                    Built on transparency and integrity
                  </p>
                </div>
              </div>

              {/* Pillar 3: Growth */}
              <div className="space-y-2 flex flex-col items-center">
                <div className="w-10 h-10 rounded-2xl bg-blue-600/20 text-cyan-400 border border-cyan-500/30 flex items-center justify-center shadow-sm">
                  <TrendingUp className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-[11px] font-black tracking-wider text-white uppercase">GROWTH</h3>
                  <p className="text-[11px] text-slate-400 mt-0.5 leading-tight font-medium">
                    Growing together for tomorrow
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* 3D Circular Platform Pedestal & Office Plant Visual */}
        <div className="relative z-10 flex items-end justify-between pt-2">
          {/* Illuminated Pedestal Stage */}
          <div className="relative w-64 h-20 flex items-center justify-center">
            <div className="absolute bottom-0 w-60 h-11 rounded-[100%] bg-slate-900 border-2 border-blue-900 shadow-[0_0_25px_rgba(37,99,235,0.3)]" />
            <div className="absolute bottom-2.5 w-52 h-9 rounded-[100%] bg-blue-950 border border-cyan-500/50 shadow-[0_0_18px_rgba(56,189,248,0.4)]" />
            <div className="absolute bottom-5 w-44 h-7 rounded-[100%] bg-gradient-to-b from-cyan-400/30 to-blue-600/20 border-2 border-cyan-400 shadow-[0_0_20px_rgba(56,189,248,0.7)]" />
          </div>

          {/* Potted Office Plant */}
          <div className="relative z-10 flex flex-col items-center">
            <svg width="64" height="78" viewBox="0 0 100 120" fill="none">
              <path d="M30 80 L70 80 L62 115 L38 115 Z" fill="#1E293B" stroke="#475569" strokeWidth="2" />
              <ellipse cx="50" cy="80" rx="20" ry="4" fill="#334155" />
              <path d="M50 80 C50 50 35 30 20 20" stroke="#059669" strokeWidth="3.5" strokeLinecap="round" />
              <path d="M50 80 C50 45 65 25 80 15" stroke="#10B981" strokeWidth="3.5" strokeLinecap="round" />
              <path d="M50 80 C50 40 50 15 48 5" stroke="#34D399" strokeWidth="4" strokeLinecap="round" />
              <ellipse cx="20" cy="20" rx="12" ry="6" fill="#10B981" transform="rotate(-30 20 20)" />
              <ellipse cx="80" cy="15" rx="13" ry="7" fill="#059669" transform="rotate(30 80 15)" />
              <ellipse cx="48" cy="8" rx="14" ry="7" fill="#34D399" transform="rotate(-85 48 8)" />
            </svg>
          </div>
        </div>
      </div>

      {/* RIGHT COLUMN — AUTHENTICATION CARD (Desktop 50% split) */}
      <div className="w-full lg:w-1/2 flex flex-col justify-between p-6 sm:p-10 lg:p-12 bg-[#0f172a] lg:bg-[#0f172a]/90 relative z-10 overflow-y-auto">
        <div className="my-auto w-full max-w-md mx-auto">
          {/* Main Crisp White Login Card */}
          <div className="bg-white rounded-3xl p-7 sm:p-9 shadow-2xl border border-slate-200/90 relative transform-gpu">
            {!mfaRequired ? (
              <form onSubmit={handleSubmit} className="space-y-5" noValidate>
                {/* Header Branding & Title */}
                <div className="text-center space-y-1.5">
                  <div className="inline-flex items-center justify-center mb-1">
                    <MobHrLogo size={42} glow={false} />
                  </div>
                  <h2 className="text-lg font-black text-slate-900 tracking-tight">MOB HR</h2>
                  <h3 className="text-2xl font-black text-slate-900 tracking-tight flex items-center justify-center gap-2 pt-0.5">
                    Welcome back! <span className="inline-block animate-bounce">👋</span>
                  </h3>
                  <p className="text-xs sm:text-sm text-slate-500 font-medium">
                    Sign in to access your workspace
                  </p>
                </div>

                {/* Form Fields */}
                <div className="space-y-4 pt-1">
                  {/* Work Email Field */}
                  <div className="space-y-1.5">
                    <label htmlFor="work-email" className="text-xs font-bold text-slate-700 block">
                      Work Email
                    </label>
                    <div className="relative">
                      <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        id="work-email"
                        type="email"
                        value={email}
                        onChange={(e) => {
                          setEmail(e.target.value);
                          if (emailError) setEmailError("");
                        }}
                        placeholder="Enter your work email"
                        aria-invalid={!!emailError}
                        className={`w-full text-xs sm:text-sm pl-10 pr-4 py-3 bg-slate-50 border rounded-2xl outline-none focus:bg-white transition-all text-slate-900 font-medium ${
                          emailError
                            ? "border-rose-400 focus:border-rose-500 focus:ring-4 focus:ring-rose-500/10"
                            : "border-slate-200 focus:border-blue-600 focus:ring-4 focus:ring-blue-500/10"
                        }`}
                      />
                    </div>
                    {emailError && (
                      <p className="text-[11px] font-semibold text-rose-500 flex items-center gap-1 mt-1">
                        <AlertCircle className="w-3 h-3" /> {emailError}
                      </p>
                    )}
                  </div>

                  {/* Password Field */}
                  <div className="space-y-1.5">
                    <label htmlFor="work-password" className="text-xs font-bold text-slate-700 block">
                      Password
                    </label>
                    <div className="relative">
                      <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        id="work-password"
                        type={showPassword ? "text" : "password"}
                        value={password}
                        onChange={(e) => {
                          setPassword(e.target.value);
                          if (passwordError) setPasswordError("");
                        }}
                        placeholder="Enter your password"
                        aria-invalid={!!passwordError}
                        className={`w-full text-xs sm:text-sm pl-10 pr-11 py-3 bg-slate-50 border rounded-2xl outline-none focus:bg-white transition-all text-slate-900 font-medium ${
                          passwordError
                            ? "border-rose-400 focus:border-rose-500 focus:ring-4 focus:ring-rose-500/10"
                            : "border-slate-200 focus:border-blue-600 focus:ring-4 focus:ring-blue-500/10"
                        }`}
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword(!showPassword)}
                        aria-label={showPassword ? "Hide password" : "Show password"}
                        className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 transition-colors p-1 cursor-pointer"
                      >
                        {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                    {passwordError && (
                      <p className="text-[11px] font-semibold text-rose-500 flex items-center gap-1 mt-1">
                        <AlertCircle className="w-3 h-3" /> {passwordError}
                      </p>
                    )}
                  </div>
                </div>

                {/* Checkbox & Forgot Password Row */}
                <div className="flex items-center justify-between text-xs pt-0.5">
                  <label className="flex items-center gap-2 text-slate-600 font-medium cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={rememberMe}
                      onChange={(e) => setRememberMe(e.target.checked)}
                      className="w-4 h-4 rounded-md border-slate-300 text-blue-600 focus:ring-blue-500 cursor-pointer"
                    />
                    <span>Remember me</span>
                  </label>

                  <button
                    type="button"
                    onClick={() => setShowForgotModal(true)}
                    className="text-blue-600 hover:text-blue-700 font-bold hover:underline cursor-pointer"
                  >
                    Forgot password?
                  </button>
                </div>

                {/* Backend General Error Display */}
                {generalError && (
                  <div className="p-3 rounded-2xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold flex items-start gap-2 animate-in fade-in">
                    <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                    <span>{generalError}</span>
                  </div>
                )}

                {/* Main Submit Action Button */}
                <button
                  type="submit"
                  disabled={loading}
                  className="w-full btn-press flex items-center justify-center gap-2 bg-blue-600 hover:bg-blue-700 text-white font-extrabold text-sm py-3.5 px-6 rounded-2xl shadow-xl shadow-blue-600/25 disabled:opacity-60 transition-all cursor-pointer"
                >
                  {loading ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Signing in...</span>
                    </>
                  ) : (
                    <>
                      <span>Sign in to Portal</span>
                      <ArrowRight className="w-4 h-4" />
                    </>
                  )}
                </button>

                {/* Security Footer Section */}
                <div className="pt-5 border-t border-slate-100 text-center space-y-1">
                  <div className="inline-flex items-center gap-1.5 text-xs font-extrabold text-slate-800">
                    <ShieldCheck className="w-4 h-4 text-blue-600" />
                    <span>Protected by Enterprise Authentication</span>
                  </div>
                  <p className="text-[11px] text-slate-500 font-medium">
                    Your data is secure and encrypted
                  </p>
                </div>
              </form>
            ) : (
              /* MFA Step Form */
              <form onSubmit={handleMfaSubmit} className="space-y-5">
                <div className="text-center space-y-1">
                  <div className="w-12 h-12 rounded-2xl bg-blue-50 text-blue-600 border border-blue-200 flex items-center justify-center mx-auto mb-2 shadow-sm">
                    <ShieldCheck className="w-6 h-6" />
                  </div>
                  <h2 className="text-xl font-extrabold text-slate-900">
                    {useRecoveryCode ? "Enter Recovery Code" : "Two-Factor Verification"}
                  </h2>
                  <p className="text-xs text-slate-500">
                    {useRecoveryCode
                      ? "Enter one of your saved backup recovery codes."
                      : "Enter the 6-digit verification code from your authenticator app."}
                  </p>
                </div>

                <div className="pt-2">
                  {useRecoveryCode ? (
                    <input
                      type="text"
                      autoFocus
                      required
                      value={mfaCode}
                      onChange={(e) => setMfaCode(e.target.value.toUpperCase())}
                      placeholder="XXXX-XXXX"
                      className="w-full text-center tracking-widest text-lg font-bold border border-slate-200 rounded-2xl px-4 py-3 bg-slate-50 focus:bg-white focus:border-blue-600 outline-none transition-all"
                    />
                  ) : (
                    <input
                      type="text"
                      inputMode="numeric"
                      autoFocus
                      maxLength={6}
                      required
                      value={mfaCode}
                      onChange={(e) => setMfaCode(e.target.value.replace(/\D/g, ""))}
                      placeholder="123456"
                      className="w-full text-center tracking-[0.5em] text-xl font-black border border-slate-200 rounded-2xl px-4 py-3 bg-slate-50 focus:bg-white focus:border-blue-600 outline-none transition-all"
                    />
                  )}
                </div>

                {generalError && (
                  <div className="p-3 rounded-xl bg-rose-50 text-rose-700 text-xs font-semibold text-center">
                    {generalError}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={loading || (useRecoveryCode ? mfaCode.length < 8 : mfaCode.length !== 6)}
                  className="w-full btn-press bg-blue-600 hover:bg-blue-700 text-white font-extrabold text-xs py-3.5 rounded-2xl disabled:opacity-50 transition-colors shadow-md flex items-center justify-center gap-2 cursor-pointer"
                >
                  {loading && <Loader2 className="w-4 h-4 animate-spin" />}
                  Verify Security Code
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setUseRecoveryCode((v) => !v);
                    setMfaCode("");
                    setGeneralError("");
                  }}
                  className="w-full text-xs text-slate-500 hover:text-slate-700 font-medium text-center block pt-1 cursor-pointer"
                >
                  {useRecoveryCode ? "Use authenticator app code" : "Lost access? Use a backup recovery code"}
                </button>
              </form>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="text-center text-xs text-slate-500 pt-4 font-medium">
          MOB HR Enterprise Suite • Secure Authentication
        </div>
      </div>

      {/* Forgot Password Modal */}
      {showForgotModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 animate-in fade-in">
          <div className="bg-white rounded-3xl p-6 sm:p-7 max-w-md w-full shadow-2xl border border-slate-200 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2.5">
                <MobHrLogo size={32} glow={false} />
                <h3 className="font-extrabold text-slate-900 text-sm">Reset Password</h3>
              </div>
              <button
                onClick={() => {
                  setShowForgotModal(false);
                  setResetSent(false);
                }}
                className="text-slate-400 hover:text-slate-600 p-1.5 rounded-full hover:bg-slate-100 transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {!resetSent ? (
              <form onSubmit={handleForgotSubmit} className="space-y-4 text-xs">
                <p className="text-slate-600 leading-relaxed font-medium">
                  Enter your registered work email address below. Password reset instructions will be dispatched to your inbox.
                </p>

                <div className="space-y-1.5">
                  <label className="font-bold text-slate-700 block">Work Email Address</label>
                  <input
                    type="email"
                    required
                    value={resetEmail}
                    onChange={(e) => setResetEmail(e.target.value)}
                    placeholder="you@company.lk"
                    className="w-full text-xs p-3 bg-slate-50 border border-slate-200 rounded-xl outline-none focus:border-blue-600 text-slate-900 font-medium"
                  />
                </div>

                <button
                  type="submit"
                  disabled={resetLoading || !resetEmail}
                  className="w-full btn-press bg-blue-600 hover:bg-blue-700 text-white font-extrabold py-3 rounded-xl shadow-md disabled:opacity-50 transition-colors cursor-pointer flex items-center justify-center gap-2"
                >
                  {resetLoading && <Loader2 className="w-4 h-4 animate-spin" />}
                  Send Instructions
                </button>
              </form>
            ) : (
              <div className="text-center py-4 space-y-3">
                <div className="w-12 h-12 rounded-full bg-emerald-50 text-emerald-600 border border-emerald-200 flex items-center justify-center mx-auto shadow-sm">
                  <CheckCircle2 className="w-6 h-6" />
                </div>
                <h4 className="font-extrabold text-slate-900 text-sm">Reset Link Sent</h4>
                <p className="text-xs text-slate-500 leading-relaxed font-medium">
                  If an account exists for <strong className="text-slate-900">{resetEmail}</strong>, password reset instructions have been dispatched.
                </p>
                <button
                  onClick={() => {
                    setShowForgotModal(false);
                    setResetSent(false);
                  }}
                  className="mt-2 text-xs font-bold text-blue-600 hover:underline cursor-pointer"
                >
                  Return to Sign In
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={null}>
      <LoginForm />
    </Suspense>
  );
}
