"use client";

import { useEffect, useMemo, useState, useCallback, useRef } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  Building2, Plus, Loader2, Copy, Check, X, Users, ChevronDown, ChevronUp,
  Search, Sparkles, TrendingUp, PauseCircle, PlayCircle, MoreVertical,
  LayoutGrid, List as ListIcon, ArrowUpDown, Ban, Clock, LogOut, ScrollText,
  Trash2, LogIn, CheckSquare, Square, Mail, Tag, BarChart2, Terminal, Palette,
  Eye, EyeOff, Upload, Image as ImageIcon, CheckCircle2, ShieldCheck, KeyRound,
  ExternalLink, UserCheck, Shield, SlidersHorizontal, MapPin, Phone, Globe,
} from "lucide-react";
import { csrfHeaders, csrfHeadersForm } from "@/lib/csrf-client";
import { generateStrongPassword } from "@/lib/password-policy";
import BrandColorPicker, { ThemeBuilder, type BrandPalette, DEFAULT_PALETTE } from "@/components/ui/BrandColorPicker";
import { acquireDeviceLocation } from "@/lib/browserLocation";
import AppShell from "@/components/AppShell";
import clsx from "clsx";

type Company = {
  id: string;
  name: string;
  plan: string;
  industry: string;
  logo_url: string;
  brand_color?: string;
  active_modules?: Record<string, boolean>;
  created_at: string;
  employee_count: number;
  admin: { name: string; email: string } | null;
};

type CreatedResult = {
  company: { id: string; name: string };
  admin: { name: string; email: string };
  temporaryPassword: string;
};

const PLAN_OPTIONS = ["trial", "active", "suspended", "cancelled"] as const;

const PLAN_BADGE: Record<string, string> = {
  trial: "bg-amber-100 text-amber-700 border-amber-200",
  active: "bg-emerald-100 text-emerald-700 border-emerald-200",
  suspended: "bg-orange-100 text-orange-700 border-orange-200",
  cancelled: "bg-red-100 text-red-700 border-red-200",
};

const PLAN_DOT: Record<string, string> = {
  trial: "bg-amber-500",
  active: "bg-emerald-500",
  suspended: "bg-orange-500",
  cancelled: "bg-red-500",
};

const SORT_OPTIONS = [
  { key: "newest", label: "Newest first" },
  { key: "oldest", label: "Oldest first" },
  { key: "name", label: "Name (A–Z)" },
  { key: "employees", label: "Most employees" },
] as const;
type SortKey = (typeof SORT_OPTIONS)[number]["key"];

const emptyDetails = {
  legalName: "",
  registrationNumber: "",
  industry: "",
  website: "",
  supportEmail: "",
  phone: "",
  address: "",
  logoUrl: "",
  officeName: "Headquarters Office",
  officeLat: 6.9034,
  officeLng: 79.8542,
  geofenceRadiusMeters: 500,
};

export default function CompaniesPage() {
  const router = useRouter();
  const [companies, setCompanies] = useState<Company[] | null>(null);
  const [error, setError] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [creating, setCreating] = useState(false);
  const [result, setResult] = useState<CreatedResult | null>(null);
  const [copied, setCopied] = useState(false);
  const [showResultPassword, setShowResultPassword] = useState(true);

  const [companyName, setCompanyName] = useState("");
  const [adminName, setAdminName] = useState("");
  const [adminEmail, setAdminEmail] = useState("");
  const [adminPassword, setAdminPassword] = useState("");
  const [showAdminPassword, setShowAdminPassword] = useState(true);
  const [plan, setPlan] = useState<(typeof PLAN_OPTIONS)[number]>("trial");
  const [details, setDetails] = useState(emptyDetails);
  const [logoFile, setLogoFile] = useState<File | null>(null);
  const [logoPreview, setLogoPreview] = useState<string | null>(null);
  const [logoInputMode, setLogoInputMode] = useState<"file" | "url">("file");
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [quickUploadCompany, setQuickUploadCompany] = useState<Company | null>(null);
  const [quickUploading, setQuickUploading] = useState(false);
  const quickFileInputRef = useRef<HTMLInputElement | null>(null);

  const [newPalette, setNewPalette] = useState<BrandPalette>(DEFAULT_PALETTE);
  const [activeModules, setActiveModules] = useState<Record<string, boolean>>({
    attendance: true,
    leave: true,
    payroll: true,
    performance: true,
    recruitment: true,
    onboarding: true,
    offboarding: true,
    reports: true,
    accountant: true,
    stock_manager: true,
  });

  const [query, setQuery] = useState("");
  const [planFilter, setPlanFilter] = useState<"all" | (typeof PLAN_OPTIONS)[number]>("all");
  const [sortKey, setSortKey] = useState<SortKey>("newest");
  const [view, setView] = useState<"table" | "grid">("table");
  const [openMenu, setOpenMenu] = useState<string | null>(null);
  const [rowBusy, setRowBusy] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [signingOut, setSigningOut] = useState(false);

  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [bulkBusy, setBulkBusy] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<Company | null>(null);
  const [deleteConfirm, setDeleteConfirm] = useState("");
  const [deleteError, setDeleteError] = useState("");
  const [deleteBusy, setDeleteBusy] = useState(false);

  const [impersonateBusy, setImpersonateBusy] = useState<string | null>(null);
  const [showAnalytics, setShowAnalytics] = useState(false);

  const signOut = useCallback(async () => {
    setSigningOut(true);
    try {
      await fetch("/api/auth/logout", { method: "POST", credentials: "include" });
    } finally {
      router.push("/login");
    }
  }, [router]);

  const toggleSelect = (id: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  };

  const toggleSelectAll = () => {
    if (selected.size === visibleCompanies.length) {
      setSelected(new Set());
    } else {
      setSelected(new Set(visibleCompanies.map((c) => c.id)));
    }
  };

  const bulkSetPlan = async (newPlan: string) => {
    if (!selected.size) return;
    setBulkBusy(true);
    const headers = await csrfHeaders();
    await Promise.all(
      [...selected].map((id) =>
        fetch(`/api/companies/${id}`, {
          method: "PATCH",
          headers,
          body: JSON.stringify({ plan: newPlan }),
        })
      )
    );
    setBulkBusy(false);
    setSelected(new Set());
    loadCompanies();
  };

  const handleDelete = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!deleteTarget) return;
    setDeleteBusy(true);
    setDeleteError("");
    try {
      const res = await fetch(`/api/companies/${deleteTarget.id}`, {
        method: "DELETE",
        headers: await csrfHeaders(),
        body: JSON.stringify({ confirm: deleteConfirm }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not delete");
      setDeleteTarget(null);
      setDeleteConfirm("");
      loadCompanies();
    } catch (err: any) {
      setDeleteError(err.message);
    } finally {
      setDeleteBusy(false);
    }
  };

  const handleImpersonate = async (company: Company) => {
    setImpersonateBusy(company.id);
    try {
      const res = await fetch(`/api/companies/${company.id}/impersonate`, {
        method: "POST",
        headers: await csrfHeaders(),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not impersonate");
      router.push("/");
    } catch (err: any) {
      alert(err.message);
    } finally {
      setImpersonateBusy(null);
    }
  };

  async function loadCompanies() {
    setError("");
    const res = await fetch("/api/companies", { credentials: "include" });
    if (!res.ok) {
      setError(res.status === 403 ? "You don't have access to manage companies." : "Could not load companies.");
      setCompanies([]);
      return;
    }
    const data = await res.json();
    setCompanies(data.companies);
  }

  useEffect(() => {
    document.title = "Developer Super Admin — NexaHR";
    loadCompanies();
  }, []);

  function handleLogoFileSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!["image/png", "image/jpeg", "image/webp", "image/svg+xml"].includes(file.type)) {
      setError("Please select a valid image file (PNG, JPG, WebP, or SVG)");
      return;
    }
    if (file.size > 20 * 1024 * 1024) {
      setError("Logo file size must be under 20MB");
      return;
    }
    setLogoFile(file);
    const previewUrl = URL.createObjectURL(file);
    setLogoPreview(previewUrl);
    setDetails((d) => ({ ...d, logoUrl: "" }));
  }

  function clearLogoFile() {
    setLogoFile(null);
    if (logoPreview) URL.revokeObjectURL(logoPreview);
    setLogoPreview(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
  }

  async function handleQuickLogoUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file || !quickUploadCompany) return;
    setQuickUploading(true);
    try {
      const form = new FormData();
      form.append("file", file);
      const res = await fetch(`/api/companies/${quickUploadCompany.id}/logo`, {
        method: "POST",
        credentials: "include",
        headers: csrfHeadersForm(),
        body: form,
      });
      const data = await res.json();
      if (res.ok && data.logoUrl) {
        setCompanies((prev) =>
          prev ? prev.map((c) => (c.id === quickUploadCompany.id ? { ...c, logo_url: data.logoUrl } : c)) : prev
        );
      } else {
        alert(data.error || "Could not upload logo.");
      }
    } catch (err: any) {
      alert(err.message || "Failed to upload logo.");
    } finally {
      setQuickUploading(false);
      setQuickUploadCompany(null);
      if (quickFileInputRef.current) quickFileInputRef.current.value = "";
    }
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setCreating(true);
    setError("");
    try {
      const res = await fetch("/api/companies", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...csrfHeaders() },
        credentials: "include",
        body: JSON.stringify({
          companyName,
          adminName,
          adminEmail,
          adminPassword,
          plan,
          legalName: details.legalName,
          registrationNumber: details.registrationNumber,
          industry: details.industry,
          website: details.website,
          supportEmail: details.supportEmail,
          phone: details.phone,
          address: details.address,
          logoUrl: details.logoUrl,
          officeName: details.officeName,
          officeLat: Number(details.officeLat) || 6.9034,
          officeLng: Number(details.officeLng) || 79.8542,
          geofenceRadiusMeters: Number(details.geofenceRadiusMeters) || 500,
          brandColor: JSON.stringify(newPalette),
          activeModules,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Could not create company.");
        return;
      }

      if (logoFile && data.company?.id) {
        try {
          const form = new FormData();
          form.append("file", logoFile);
          await fetch(`/api/companies/${data.company.id}/logo`, {
            method: "POST",
            credentials: "include",
            headers: csrfHeadersForm(),
            body: form,
          });
        } catch (uploadErr) {
          console.warn("Could not upload logo during company creation:", uploadErr);
        }
      }

      setResult(data);
      setShowForm(false);
      setShowAdvanced(false);
      setCompanyName("");
      setAdminName("");
      setAdminEmail("");
      setAdminPassword("");
      setPlan("trial");
      setDetails(emptyDetails);
      clearLogoFile();
      setNewPalette(DEFAULT_PALETTE);
      setActiveModules({ attendance: true, leave: true, payroll: true, performance: true, recruitment: true, accountant: true, stock_manager: true });
      loadCompanies();
    } finally {
      setCreating(false);
    }
  }

  function copyPassword() {
    if (!result) return;
    navigator.clipboard.writeText(result.temporaryPassword);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  function copyAllCredentials() {
    if (!result) return;
    const text = `Company: ${result.company.name}\nAdmin: ${result.admin.name}\nEmail: ${result.admin.email}\nPassword: ${result.temporaryPassword}\nLogin URL: ${window.location.origin}/login`;
    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  function copyId(id: string) {
    navigator.clipboard.writeText(id);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1500);
  }

  async function quickSetPlan(c: Company, nextPlan: (typeof PLAN_OPTIONS)[number]) {
    setOpenMenu(null);
    setRowBusy(c.id);
    try {
      const res = await fetch(`/api/companies/${c.id}`, {
        method: "PATCH",
        credentials: "include",
        headers: await csrfHeaders(),
        body: JSON.stringify({ plan: nextPlan }),
      });
      if (res.ok) {
        setCompanies((prev) => (prev ? prev.map((x) => (x.id === c.id ? { ...x, plan: nextPlan } : x)) : prev));
      }
    } finally {
      setRowBusy(null);
    }
  }

  const stats = useMemo(() => {
    const list = companies || [];
    return {
      total: list.length,
      active: list.filter((c) => c.plan === "active").length,
      trial: list.filter((c) => c.plan === "trial").length,
      suspended: list.filter((c) => c.plan === "suspended").length,
      employees: list.reduce((sum, c) => sum + (c.employee_count || 0), 0),
    };
  }, [companies]);

  const visibleCompanies = useMemo(() => {
    let list = companies || [];
    if (planFilter !== "all") list = list.filter((c) => c.plan === planFilter);
    if (query.trim()) {
      const q = query.trim().toLowerCase();
      list = list.filter(
        (c) =>
          c.name.toLowerCase().includes(q) ||
          (c.industry || "").toLowerCase().includes(q) ||
          (c.admin?.name || "").toLowerCase().includes(q) ||
          (c.admin?.email || "").toLowerCase().includes(q)
      );
    }
    const sorted = [...list];
    switch (sortKey) {
      case "oldest":
        sorted.sort((a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime());
        break;
      case "name":
        sorted.sort((a, b) => a.name.localeCompare(b.name));
        break;
      case "employees":
        sorted.sort((a, b) => b.employee_count - a.employee_count);
        break;
      default:
        sorted.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
    }
    return sorted;
  }, [companies, planFilter, query, sortKey]);

  const FILTER_CHIPS: { key: "all" | (typeof PLAN_OPTIONS)[number]; label: string; count: number }[] = [
    { key: "all", label: "All", count: stats.total },
    { key: "trial", label: "Trial", count: stats.trial },
    { key: "active", label: "Active", count: stats.active },
    { key: "suspended", label: "Suspended", count: stats.suspended },
    { key: "cancelled", label: "Cancelled", count: (companies || []).filter((c) => c.plan === "cancelled").length },
  ];

  const exportCSV = () => {
    if (!companies || companies.length === 0) return;
    const headers = ["Company ID", "Name", "Legal Name", "Plan", "Industry", "Employees", "Created At"];
    const rows = visibleCompanies.map(c => [
      c.id, 
      `"${c.name.replace(/"/g, '""')}"`,
      `"${(c as any).legal_name || ''}"`,
      c.plan,
      `"${c.industry || ''}"`,
      c.employee_count,
      new Date(c.created_at).toISOString()
    ]);
    
    const csvContent = [headers.join(","), ...rows.map(r => r.join(","))].join("\n");
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `companies-export-${new Date().toISOString().split("T")[0]}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <AppShell>
      <div className="max-w-6xl mx-auto pb-12">
        {/* Hero banner */}
        <div className="relative overflow-hidden rounded-3xl bg-gradient-vibrant p-7 mb-6 shadow-premium">
          <div className="absolute -top-10 -right-10 w-56 h-56 rounded-full bg-white/10 blur-2xl" />
          <div className="absolute -bottom-16 -left-10 w-64 h-64 rounded-full bg-white/10 blur-2xl" />
          <div className="relative flex items-center justify-between gap-4 flex-wrap">
            <div className="flex items-center gap-4">
              <div className="w-12 h-12 rounded-2xl bg-white/15 flex items-center justify-center shrink-0 ring-1 ring-white/30">
                <Building2 className="w-6 h-6 text-white" />
              </div>
              <div>
                <h1 className="text-xl font-bold text-white flex items-center gap-2">
                  Developer Super Admin <Sparkles className="w-4 h-4 text-white/80" />
                </h1>
                <p className="text-sm text-white/80">Platform Console — provision, customize, and manage all company tenants</p>
              </div>
            </div>
            <div className="flex items-center gap-2.5 flex-wrap">
              <button
                onClick={() => setShowAnalytics((v) => !v)}
                className={clsx(
                  "flex items-center gap-2 text-white text-xs font-bold px-3.5 py-2.5 rounded-xl ring-1 transition-all duration-150 cursor-pointer",
                  showAnalytics ? "bg-white/30 ring-white/50" : "bg-white/15 hover:bg-white/25 ring-white/30"
                )}
              >
                <BarChart2 className="w-4 h-4" /> Analytics
              </button>
              <button
                onClick={exportCSV}
                className="flex items-center gap-2 bg-white/15 hover:bg-white/25 text-white text-xs font-bold px-3.5 py-2.5 rounded-xl ring-1 ring-white/30 transition-colors duration-150 cursor-pointer"
              >
                <ScrollText className="w-4 h-4" /> Export CSV
              </button>
              <Link
                href="/developer-super-admin/users"
                className="flex items-center gap-2 bg-white/15 hover:bg-white/25 text-white text-xs font-bold px-3.5 py-2.5 rounded-xl ring-1 ring-white/30 transition-colors duration-150"
              >
                <Users className="w-4 h-4" /> All Accounts
              </Link>
              <button
                onClick={() => { setShowForm(true); setResult(null); }}
                className="flex items-center gap-2 bg-white hover:bg-white/95 text-slate-900 text-xs font-bold px-4 py-2.5 rounded-xl transition-all duration-150 shadow-lg shadow-black/10 cursor-pointer"
              >
                <Plus className="w-4 h-4 text-blue-600" /> New Company
              </button>
              <button
                onClick={signOut}
                disabled={signingOut}
                title="Sign out"
                className="flex items-center gap-2 bg-white/10 hover:bg-red-500/80 text-white text-xs font-bold px-3.5 py-2.5 rounded-xl ring-1 ring-white/20 transition-all duration-150 disabled:opacity-60 cursor-pointer"
              >
                {signingOut ? <Loader2 className="w-4 h-4 animate-spin" /> : <LogOut className="w-4 h-4" />}
                {signingOut ? "Signing out..." : "Sign out"}
              </button>
            </div>
          </div>
        </div>

        {/* Analytics Panel */}
        {showAnalytics && companies && (
          <div className="bg-white rounded-3xl shadow-premium ring-1 ring-slate-200 p-6 mb-6">
            <h2 className="text-sm font-bold text-slate-900 mb-4 flex items-center gap-2"><BarChart2 className="w-4 h-4 text-primary" /> Platform Overview</h2>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4 mb-6">
              {PLAN_OPTIONS.map((p) => {
                const count = companies.filter((c) => c.plan === p).length;
                const pct = companies.length > 0 ? Math.round((count / companies.length) * 100) : 0;
                return (
                  <div key={p} className="text-center">
                    <div className="relative w-16 h-16 mx-auto mb-2">
                      <svg className="w-16 h-16 -rotate-90" viewBox="0 0 36 36">
                        <circle cx="18" cy="18" r="15.9" fill="none" stroke="#f1f5f9" strokeWidth="3" />
                        <circle cx="18" cy="18" r="15.9" fill="none"
                          stroke={p === "active" ? "#10b981" : p === "trial" ? "#f59e0b" : p === "suspended" ? "#f97316" : "#ef4444"}
                          strokeWidth="3"
                          strokeDasharray={`${pct} ${100 - pct}`}
                          strokeLinecap="round" />
                      </svg>
                      <span className="absolute inset-0 flex items-center justify-center text-xs font-bold text-slate-700">{pct}%</span>
                    </div>
                    <p className="text-xs font-semibold text-slate-700 capitalize">{p}</p>
                    <p className="text-lg font-bold text-slate-900">{count}</p>
                  </div>
                );
              })}
              <div className="text-center">
                <div className="w-16 h-16 mx-auto mb-2 flex items-center justify-center bg-primary/10 rounded-full">
                  <Users className="w-7 h-7 text-primary" />
                </div>
                <p className="text-xs font-semibold text-slate-700">Total Employees</p>
                <p className="text-lg font-bold text-slate-900">{stats.employees}</p>
              </div>
            </div>
          </div>
        )}

        {/* Bulk toolbar */}
        {selected.size > 0 && (
          <div className="flex items-center gap-3 mb-4 bg-slate-900 text-white px-5 py-3 rounded-2xl shadow-premium">
            <span className="text-sm font-semibold">{selected.size} selected</span>
            <div className="flex items-center gap-2 ml-auto">
              <button onClick={() => bulkSetPlan("active")} disabled={bulkBusy} className="flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-full bg-emerald-500 hover:bg-emerald-600 text-white disabled:opacity-50">
                <PlayCircle className="w-3.5 h-3.5" /> Activate all
              </button>
              <button onClick={() => bulkSetPlan("suspended")} disabled={bulkBusy} className="flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-full bg-orange-500 hover:bg-orange-600 text-white disabled:opacity-50">
                <PauseCircle className="w-3.5 h-3.5" /> Suspend all
              </button>
              <button onClick={() => bulkSetPlan("cancelled")} disabled={bulkBusy} className="flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-full bg-red-500 hover:bg-red-600 text-white disabled:opacity-50">
                <Ban className="w-3.5 h-3.5" /> Cancel all
              </button>
              <button onClick={() => setSelected(new Set())} className="text-xs text-white/60 hover:text-white ml-1"><X className="w-4 h-4" /></button>
            </div>
          </div>
        )}

        {/* Stats Grid */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mb-6">
          <div className="rounded-2xl p-5 text-white bg-gradient-card-cyan shadow-premium">
            <p className="text-xs font-medium text-white/80 flex items-center gap-1.5"><Building2 className="w-3.5 h-3.5" /> Total Companies</p>
            <p className="text-2xl font-bold mt-1.5">{stats.total}</p>
          </div>
          <div className="rounded-2xl p-5 text-white bg-gradient-card-emerald shadow-premium">
            <p className="text-xs font-medium text-white/80 flex items-center gap-1.5"><TrendingUp className="w-3.5 h-3.5" /> Active Tenants</p>
            <p className="text-2xl font-bold mt-1.5">{stats.active}</p>
          </div>
          <div className="rounded-2xl p-5 text-white bg-gradient-card-orange shadow-premium">
            <p className="text-xs font-medium text-white/80 flex items-center gap-1.5"><Clock className="w-3.5 h-3.5" /> On Trial</p>
            <p className="text-2xl font-bold mt-1.5">{stats.trial}</p>
          </div>
          <div className="rounded-2xl p-5 text-white bg-gradient-card-purple shadow-premium">
            <p className="text-xs font-medium text-white/80 flex items-center gap-1.5"><Users className="w-3.5 h-3.5" /> Total Accounts</p>
            <p className="text-2xl font-bold mt-1.5">{stats.employees}</p>
          </div>
        </div>

        {error && (
          <div className="mb-6 bg-red-50 ring-1 ring-red-200 text-red-700 text-sm rounded-2xl px-4 py-3 font-medium">{error}</div>
        )}

        {/* ⭐ CREATED CREDENTIAL SUCCESS CARD */}
        {result && (
          <div className="mb-6 bg-gradient-to-br from-emerald-500/10 via-teal-500/5 to-emerald-500/10 rounded-3xl p-6 shadow-premium ring-2 ring-emerald-400 relative border border-emerald-200">
            <button onClick={() => setResult(null)} className="absolute top-4 right-4 text-slate-400 hover:text-slate-600 p-1 cursor-pointer">
              <X className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-3 mb-4">
              <div className="w-10 h-10 rounded-2xl bg-emerald-600 text-white flex items-center justify-center shrink-0 shadow-md">
                <CheckCircle2 className="w-6 h-6" />
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900">Company &amp; Admin Account Successfully Created!</h3>
                <p className="text-xs text-slate-500">Tenant &ldquo;{result.company.name}&rdquo; is ready. Credentials are generated below.</p>
              </div>
            </div>

            {/* Credential Details Card */}
            <div className="bg-white rounded-2xl p-5 border border-emerald-200 shadow-sm space-y-3.5">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <span className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                  <Building2 className="w-4 h-4 text-emerald-600" />
                  Tenant Name
                </span>
                <span className="text-sm font-bold text-slate-900">{result.company.name}</span>
              </div>

              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <span className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                  <UserCheck className="w-4 h-4 text-blue-600" />
                  Admin Name
                </span>
                <span className="text-sm font-semibold text-slate-900">{result.admin.name}</span>
              </div>

              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <span className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                  <Mail className="w-4 h-4 text-indigo-600" />
                  Admin Login Email
                </span>
                <code className="text-xs font-mono font-bold text-slate-900 bg-slate-100 px-2.5 py-1 rounded-lg">
                  {result.admin.email}
                </code>
              </div>

              <div className="flex items-center justify-between gap-3 pt-1">
                <span className="text-xs font-bold text-slate-700 flex items-center gap-1.5 shrink-0">
                  <KeyRound className="w-4 h-4 text-amber-600" />
                  Initial Password
                </span>
                <div className="flex items-center gap-2 bg-slate-50 border border-slate-200 rounded-xl px-3 py-1.5 flex-1 max-w-md justify-between">
                  <code className="text-sm font-mono font-bold text-slate-900">
                    {showResultPassword ? result.temporaryPassword : "••••••••••••••••"}
                  </code>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => setShowResultPassword((v) => !v)}
                      className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
                      title={showResultPassword ? "Hide password" : "Show password"}
                    >
                      {showResultPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                    <button
                      type="button"
                      onClick={copyPassword}
                      className="p-1 text-slate-400 hover:text-emerald-600 cursor-pointer"
                      title="Copy password"
                    >
                      {copied ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
                    </button>
                  </div>
                </div>
              </div>
            </div>

            <div className="mt-4 flex items-center justify-between flex-wrap gap-3">
              <p className="text-xs text-amber-800 font-semibold flex items-center gap-1">
                <ShieldCheck className="w-4 h-4 text-amber-600 shrink-0" />
                Share these credentials with the company owner securely.
              </p>

              <div className="flex items-center gap-2">
                <button
                  onClick={copyAllCredentials}
                  className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-700 bg-white hover:bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2 cursor-pointer shadow-xs"
                >
                  <Copy className="w-3.5 h-3.5 text-slate-500" />
                  {copied ? "Copied All!" : "Copy Full Login Info"}
                </button>
                <Link
                  href={`/developer-super-admin/${result.company.id}`}
                  className="inline-flex items-center gap-1.5 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl px-4 py-2 shadow-sm"
                >
                  <span>Customize Tenant &amp; Sidebar</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </Link>
              </div>
            </div>
          </div>
        )}

        {/* ⭐ NEW COMPANY CREATION FORM (STATE OF THE ART CARD) */}
        {showForm && (
          <form onSubmit={handleCreate} className="mb-6 bg-white rounded-3xl p-6 sm:p-7 shadow-premium ring-1 ring-slate-200 space-y-6">
            <div className="flex items-center justify-between border-b border-slate-100 pb-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-blue-600 to-indigo-600 text-white flex items-center justify-center shrink-0 shadow-md">
                  <Building2 className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-base font-bold text-slate-900">Provision New Company Tenant</h2>
                  <p className="text-xs text-slate-500">Create company profile, set up initial owner login credentials &amp; module access.</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowForm(false)}
                className="p-1.5 rounded-xl text-slate-400 hover:text-slate-600 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Basic Info & Plan */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="sm:col-span-2">
                <label className="text-xs font-bold text-slate-700 mb-1.5 block">
                  Company Name <span className="text-rose-500">*</span>
                </label>
                <div className="relative">
                  <Building2 className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    required
                    value={companyName}
                    onChange={(e) => setCompanyName(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 pl-10 pr-4 py-2.5 text-sm font-semibold text-slate-900 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                    placeholder="e.g. Acme Cosmetics Pvt Ltd"
                  />
                </div>
              </div>

              <div>
                <label className="text-xs font-bold text-slate-700 mb-1.5 block">Subscription Plan</label>
                <select
                  value={plan}
                  onChange={(e) => setPlan(e.target.value as (typeof PLAN_OPTIONS)[number])}
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm font-semibold text-slate-900 capitalize bg-white outline-none focus:border-blue-500"
                >
                  {PLAN_OPTIONS.map((p) => (
                    <option key={p} value={p}>{p}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="text-xs font-bold text-slate-700 mb-1.5 block">Industry / Sector</label>
                <input
                  value={details.industry}
                  onChange={(e) => setDetails({ ...details, industry: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm font-medium text-slate-900 outline-none focus:border-blue-500"
                  placeholder="e.g. Cosmetics & Retail, IT, Manufacturing"
                />
              </div>
            </div>

            {/* ⭐ SEPARATE DEDICATED ADMIN LOGIN DETAILS CARD */}
            <div className="bg-gradient-to-br from-indigo-50/90 via-purple-50/50 to-blue-50/70 p-5 rounded-2xl border-2 border-indigo-200 space-y-4 relative shadow-xs">
              <div className="flex items-center justify-between flex-wrap gap-2 border-b border-indigo-100/80 pb-3">
                <div className="flex items-center gap-2">
                  <div className="w-7 h-7 rounded-xl bg-indigo-600 text-white flex items-center justify-center shrink-0">
                    <ShieldCheck className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider">
                      Initial Admin Login Credentials Card
                    </h3>
                    <p className="text-[11px] text-slate-500">Primary Super Admin account created specifically for this company tenant.</p>
                  </div>
                </div>
                <span className="text-[10px] font-extrabold px-2.5 py-1 rounded-full bg-indigo-100 text-indigo-800 border border-indigo-300 uppercase tracking-wider">
                  🔐 Dedicated Owner Login
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="text-[11px] font-bold text-slate-700 mb-1.5 block flex items-center gap-1">
                    <UserCheck className="w-3.5 h-3.5 text-indigo-600" />
                    Admin Full Name <span className="text-rose-500">*</span>
                  </label>
                  <input
                    required
                    value={adminName}
                    onChange={(e) => setAdminName(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-semibold text-slate-900 outline-none focus:border-indigo-500"
                    placeholder="e.g. Jane Doe"
                  />
                </div>

                <div>
                  <label className="text-[11px] font-bold text-slate-700 mb-1.5 block flex items-center gap-1">
                    <Mail className="w-3.5 h-3.5 text-indigo-600" />
                    Admin Email Address <span className="text-rose-500">*</span>
                  </label>
                  <input
                    required
                    type="email"
                    value={adminEmail}
                    onChange={(e) => setAdminEmail(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-semibold text-slate-900 outline-none focus:border-indigo-500"
                    placeholder="e.g. admin@company.com"
                  />
                </div>

                <div className="sm:col-span-2">
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="text-[11px] font-bold text-slate-700 flex items-center gap-1">
                      <KeyRound className="w-3.5 h-3.5 text-indigo-600" />
                      Admin Initial Password (or auto-generate)
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        const newPass = generateStrongPassword();
                        setAdminPassword(newPass);
                        setShowAdminPassword(true);
                      }}
                      className="text-[11px] font-bold text-indigo-600 hover:text-indigo-800 flex items-center gap-1 bg-white px-2.5 py-1 rounded-lg border border-indigo-200 cursor-pointer shadow-2xs"
                    >
                      <Sparkles className="w-3 h-3 text-amber-500" /> Generate Secure Password
                    </button>
                  </div>
                  <div className="relative">
                    <input
                      type={showAdminPassword ? "text" : "password"}
                      value={adminPassword}
                      onChange={(e) => setAdminPassword(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 bg-white px-3.5 pr-10 py-2.5 text-sm font-mono font-bold text-slate-900 outline-none focus:border-indigo-500"
                      placeholder="Leave blank to auto-generate password..."
                    />
                    <button
                      type="button"
                      onClick={() => setShowAdminPassword((v) => !v)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer p-1"
                      title={showAdminPassword ? "Hide password" : "Show password"}
                    >
                      {showAdminPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                  <p className="text-[11px] text-slate-500 mt-1">
                    You can inspect or copy this password here before or after submitting.
                  </p>
                </div>
              </div>
            </div>

            {/* Optional Branding Accordion Toggle */}
            <div>
              <button
                type="button"
                onClick={() => setShowAdvanced((v) => !v)}
                className="flex items-center gap-2 text-xs font-bold text-slate-600 hover:text-slate-900 bg-slate-50 hover:bg-slate-100 border border-slate-200 px-4 py-2.5 rounded-xl cursor-pointer transition-colors"
              >
                {showAdvanced ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                <span>Branding, Legal Info &amp; Office GPS Location (Optional)</span>
              </button>

              {showAdvanced && (
                <div className="grid grid-cols-2 gap-3.5 pt-3 mt-2 border-t border-slate-100">
                  <div>
                    <label className="text-[11px] font-semibold text-slate-600 mb-1 block">Legal Business Name</label>
                    <input
                      value={details.legalName}
                      onChange={(e) => setDetails({ ...details, legalName: e.target.value })}
                      className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-xs"
                      placeholder="e.g. Acme Holdings Pvt Ltd"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-semibold text-slate-600 mb-1 block">Registration Number</label>
                    <input
                      value={details.registrationNumber}
                      onChange={(e) => setDetails({ ...details, registrationNumber: e.target.value })}
                      className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-xs"
                      placeholder="e.g. PV-123456"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-semibold text-slate-600 mb-1 block">Support Email</label>
                    <input
                      type="email"
                      value={details.supportEmail}
                      onChange={(e) => setDetails({ ...details, supportEmail: e.target.value })}
                      className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-xs"
                      placeholder="support@company.com"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-semibold text-slate-600 mb-1 block">Contact Phone</label>
                    <input
                      value={details.phone}
                      onChange={(e) => setDetails({ ...details, phone: e.target.value })}
                      className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-xs"
                      placeholder="+94 11 234 5678"
                    />
                  </div>
                </div>
              )}
            </div>

            {/* Module Access Control Matrix */}
            <div className="border-t border-slate-200 pt-5 space-y-4">
              <div className="flex items-center gap-2">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-900 flex items-center gap-1.5">
                  <SlidersHorizontal className="w-4 h-4 text-blue-600" />
                  Module Access &amp; Sidebar Controls
                </h3>
                <span className="text-[10px] bg-amber-50 text-amber-800 border border-amber-200 px-2 py-0.5 rounded-full font-bold">Affects tenant sidebar</span>
              </div>

              <div className="space-y-4">
                {/* HR & Core Operations */}
                <div>
                  <h4 className="text-[11px] font-bold text-slate-500 mb-2 uppercase tracking-wider">Core Operations &amp; Portals</h4>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {[
                      { key: "accountant", label: "Accountant Portal", description: "Enables Accountant Portal & financial subledgers", icon: "🏛️" },
                      { key: "stock_manager", label: "Stock Manager & Cosmetic Inventory", description: "Enables Cosmetic Inventory & GRN module", icon: "📦" },
                      { key: "employees", label: "Employee Directory", description: "Employee records & team management", icon: "👥" },
                      { key: "attendance", label: "Attendance Tracking", description: "Check-in, shifts & live geofence map", icon: "⌚" },
                      { key: "leave", label: "Leave Management", description: "Leave requests, balances & approval workflows", icon: "🌴" },
                      { key: "payroll", label: "Payroll & Payslips", description: "Payslips, EPF/ETF statutory calculations", icon: "💰" },
                      { key: "performance", label: "Performance Reviews", description: "Reviews, KPIs & goals", icon: "📈" },
                      { key: "recruitment", label: "Recruitment & ATS", description: "Job postings & candidate management", icon: "🎯" },
                      { key: "onboarding", label: "Onboarding Workflows", description: "New hire setup", icon: "🚀" },
                      { key: "offboarding", label: "Offboarding & Exit", description: "Exit workflows", icon: "🚪" },
                      { key: "reports", label: "Analytics & Reports", description: "Dashboards & insights", icon: "📊" },
                    ].map(({ key, label, description, icon }) => {
                      const active = activeModules[key] !== false;
                      return (
                        <button
                          key={key}
                          type="button"
                          onClick={() => setActiveModules({ ...activeModules, [key]: !active })}
                          className={clsx(
                            "flex items-start gap-3 text-left p-3 rounded-xl border-2 transition-all duration-150 w-full cursor-pointer",
                            active ? "bg-emerald-50/90 border-emerald-300 ring-1 ring-emerald-200/50" : "bg-slate-50 border-slate-200 opacity-60 hover:opacity-80"
                          )}
                        >
                          <span className="text-lg shrink-0 mt-0.5">{icon}</span>
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center justify-between gap-1">
                              <span className={clsx("text-xs font-semibold", active ? "text-slate-900" : "text-slate-500 line-through")}>{label}</span>
                              <span className={clsx(
                                "shrink-0 text-[9px] font-extrabold px-2 py-0.5 rounded-full border uppercase tracking-wider",
                                active ? "bg-emerald-100 text-emerald-800 border-emerald-300" : "bg-slate-200 text-slate-600 border-slate-300"
                              )}>{active ? "ON" : "OFF"}</span>
                            </div>
                            <p className="text-[10px] text-slate-500 truncate mt-0.5">{description}</p>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>

            {/* Actions Bar */}
            <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setShowForm(false)}
                className="px-5 py-2.5 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-xl cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={creating}
                className="inline-flex items-center gap-2 text-xs font-bold text-white bg-slate-900 hover:bg-slate-800 rounded-xl px-6 py-3 shadow-md disabled:opacity-60 cursor-pointer"
              >
                {creating ? <Loader2 className="w-4 h-4 animate-spin" /> : <Building2 className="w-4 h-4" />}
                <span>Provision Company &amp; Create Credentials</span>
              </button>
            </div>
          </form>
        )}

        {/* Toolbar: search, plan filter chips, sort, view toggle */}
        <div className="flex flex-wrap items-center gap-3 mb-4">
          <div className="relative flex-1 min-w-[220px]">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search by company or industry..."
              className="w-full rounded-xl ring-1 ring-slate-200 bg-white pl-10 pr-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-primary/40 font-medium"
            />
          </div>
          <div className="relative">
            <ArrowUpDown className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <select
              value={sortKey}
              onChange={(e) => setSortKey(e.target.value as SortKey)}
              className="appearance-none bg-white rounded-xl ring-1 ring-slate-200 pl-8 pr-8 py-2.5 text-sm text-slate-600 font-semibold"
            >
              {SORT_OPTIONS.map((s) => (
                <option key={s.key} value={s.key}>{s.label}</option>
              ))}
            </select>
          </div>
          <div className="flex items-center bg-white rounded-xl ring-1 ring-slate-200 p-1">
            <button
              onClick={() => setView("table")}
              className={clsx("p-1.5 rounded-lg cursor-pointer", view === "table" ? "bg-slate-900 text-white" : "text-slate-400 hover:text-slate-600")}
              title="Table view"
            >
              <ListIcon className="w-4 h-4" />
            </button>
            <button
              onClick={() => setView("grid")}
              className={clsx("p-1.5 rounded-lg cursor-pointer", view === "grid" ? "bg-slate-900 text-white" : "text-slate-400 hover:text-slate-600")}
              title="Grid view"
            >
              <LayoutGrid className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 mb-4">
          {FILTER_CHIPS.map((chip) => (
            <button
              key={chip.key}
              onClick={() => setPlanFilter(chip.key)}
              className={clsx(
                "flex items-center gap-1.5 text-xs font-semibold px-3.5 py-1.5 rounded-full transition-colors duration-150 cursor-pointer",
                planFilter === chip.key
                  ? "bg-slate-900 text-white"
                  : "bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50"
              )}
            >
              {chip.key !== "all" && <span className={clsx("w-1.5 h-1.5 rounded-full", PLAN_DOT[chip.key])} />}
              {chip.label} <span className="opacity-60">{chip.count}</span>
            </button>
          ))}
        </div>

        {/* Company List Table / Grid */}
        {view === "table" ? (
          <div className="bg-white rounded-3xl shadow-premium ring-1 ring-slate-200 overflow-hidden">
            {companies === null ? (
              <div className="flex items-center justify-center py-16 text-slate-400">
                <Loader2 className="w-5 h-5 animate-spin" />
              </div>
            ) : visibleCompanies.length === 0 ? (
              <div className="text-center py-16 text-sm text-slate-400">
                {companies.length === 0 ? "No companies created yet." : "No companies match your search."}
              </div>
            ) : (
              <table className="w-full text-sm text-left">
                <thead>
                  <tr className="text-xs text-slate-400 font-bold border-b border-slate-100 bg-slate-50/50">
                    <th className="py-3 pl-4 pr-2 w-8">
                      <button onClick={toggleSelectAll} className="text-slate-400 hover:text-slate-700 cursor-pointer">
                        {selected.size === visibleCompanies.length && visibleCompanies.length > 0
                          ? <CheckSquare className="w-4 h-4 text-primary" />
                          : <Square className="w-4 h-4" />}
                      </button>
                    </th>
                    <th className="py-3 px-3">Company</th>
                    <th className="py-3 px-3">Admin Contact</th>
                    <th className="py-3 px-3">Plan</th>
                    <th className="py-3 px-3">Accounts</th>
                    <th className="py-3 px-3">Created</th>
                    <th className="py-3 px-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-medium">
                  {visibleCompanies.map((c) => {
                    const isSelected = selected.has(c.id);
                    const busy = rowBusy === c.id || impersonateBusy === c.id;
                    return (
                      <tr key={c.id} className={clsx("hover:bg-slate-50/60 transition-colors", isSelected && "bg-blue-50/30", busy && "opacity-50 pointer-events-none")}>
                        <td className="py-3.5 pl-4 pr-2">
                          <button onClick={() => toggleSelect(c.id)} className="text-slate-400 hover:text-slate-700 cursor-pointer">
                            {isSelected ? <CheckSquare className="w-4 h-4 text-primary" /> : <Square className="w-4 h-4" />}
                          </button>
                        </td>
                        <td className="py-3.5 px-3">
                          <div className="flex items-center gap-3">
                            {c.logo_url ? (
                              <img src={c.logo_url} alt="" className="w-9 h-9 rounded-xl object-contain bg-white border border-slate-200 p-0.5" />
                            ) : (
                              <div className="w-9 h-9 rounded-xl bg-slate-100 flex items-center justify-center text-slate-500 font-bold text-xs border border-slate-200">
                                {c.name.slice(0, 2).toUpperCase()}
                              </div>
                            )}
                            <div>
                              <Link href={`/developer-super-admin/${c.id}`} className="font-bold text-slate-900 hover:text-blue-600 transition-colors flex items-center gap-1.5">
                                {c.name}
                              </Link>
                              {c.industry && <p className="text-[11px] text-slate-400">{c.industry}</p>}
                            </div>
                          </div>
                        </td>
                        <td className="py-3.5 px-3 text-xs text-slate-600">
                          {c.admin ? (
                            <div>
                              <p className="font-semibold text-slate-800">{c.admin.name}</p>
                              <p className="text-[11px] text-slate-400 font-mono">{c.admin.email}</p>
                            </div>
                          ) : (
                            <span className="text-slate-400 text-xs">—</span>
                          )}
                        </td>
                        <td className="py-3.5 px-3">
                          <span className={clsx("px-2.5 py-1 rounded-full text-[10px] font-extrabold border capitalize", PLAN_BADGE[c.plan] || "bg-slate-100 text-slate-700 border-slate-200")}>
                            {c.plan}
                          </span>
                        </td>
                        <td className="py-3.5 px-3 text-xs font-semibold text-slate-700">
                          {c.employee_count}
                        </td>
                        <td className="py-3.5 px-3 text-xs text-slate-400">
                          {new Date(c.created_at).toLocaleDateString()}
                        </td>
                        <td className="py-3.5 px-3 text-right">
                          <div className="flex items-center justify-end gap-2">
                            <Link
                              href={`/developer-super-admin/${c.id}`}
                              className="text-xs font-bold text-blue-600 hover:text-blue-800 bg-blue-50 hover:bg-blue-100 px-3 py-1.5 rounded-xl transition-colors"
                            >
                              Manage &amp; Customize
                            </Link>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {visibleCompanies.map((c) => (
              <div key={c.id} className="bg-white rounded-3xl p-5 shadow-premium border border-slate-200 flex flex-col justify-between space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    {c.logo_url ? (
                      <img src={c.logo_url} alt="" className="w-12 h-12 rounded-2xl object-contain bg-white border border-slate-200 p-1" />
                    ) : (
                      <div className="w-12 h-12 rounded-2xl bg-slate-100 flex items-center justify-center text-slate-600 font-bold text-sm border border-slate-200">
                        {c.name.slice(0, 2).toUpperCase()}
                      </div>
                    )}
                    <div>
                      <h4 className="font-bold text-slate-900 text-sm leading-snug">{c.name}</h4>
                      <span className={clsx("inline-block mt-1 px-2.5 py-0.5 rounded-full text-[10px] font-extrabold border capitalize", PLAN_BADGE[c.plan])}>
                        {c.plan}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="text-xs text-slate-500 space-y-1 border-t border-slate-100 pt-3">
                  {c.admin && <p><span className="font-semibold text-slate-700">Admin:</span> {c.admin.name} ({c.admin.email})</p>}
                  <p><span className="font-semibold text-slate-700">Accounts:</span> {c.employee_count}</p>
                </div>

                <Link
                  href={`/developer-super-admin/${c.id}`}
                  className="w-full text-center text-xs font-bold text-white bg-slate-900 hover:bg-slate-800 py-2.5 rounded-xl transition-all block"
                >
                  Manage &amp; Customize
                </Link>
              </div>
            ))}
          </div>
        )}
      </div>
    </AppShell>
  );
}
