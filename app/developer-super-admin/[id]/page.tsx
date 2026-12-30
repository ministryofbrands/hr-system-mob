"use client";

import { useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import {
  ArrowLeft, Building2, Loader2, Upload, Users, Plus, Copy, Check, X, Shield,
  Lock, Unlock, KeyRound, Activity, LayoutDashboard, PauseCircle, PlayCircle,
  Sparkles, Calendar, Clock, Image as ImageIcon, Trash2, CheckCircle2, MapPin,
  Package, Landmark, TrendingUp, Laptop, CalendarOff, Wallet, Briefcase, UserPlus,
  LogOut, BarChart3, Settings2, SlidersHorizontal, UserCheck, Phone, Map, ChevronRight,
  Palette, Layers, Compass, Eye,
} from "lucide-react";
import { csrfHeaders, csrfHeadersForm } from "@/lib/csrf-client";
import BrandColorPicker, { ThemeBuilder } from "@/components/ui/BrandColorPicker";
import { parseBrandColor } from "@/lib/theme";
import AppShell from "@/components/AppShell";
import clsx from "clsx";
import type { Role } from "@/lib/store";

const OfficeLocationPicker = dynamic(() => import("@/components/OfficeLocationPicker"), {
  ssr: false,
  loading: () => (
    <div className="w-full h-80 rounded-2xl bg-slate-100 flex flex-col items-center justify-center text-slate-400 gap-2 border border-slate-200">
      <Loader2 className="w-6 h-6 animate-spin text-blue-600" />
      <p className="text-xs font-semibold text-slate-600">Loading Interactive Office Map Canvas...</p>
    </div>
  ),
});

type CompanyDetail = {
  id: string;
  name: string;
  legal_name: string;
  registration_number: string;
  industry: string;
  website: string;
  support_email: string;
  phone: string;
  address: string;
  logo_url: string;
  plan: string;
  suspended_at: string | null;
  suspended_reason: string | null;
  created_at: string;
  brand_color: string;
  office_name?: string;
  office_lat?: number;
  office_lng?: number;
  geofence_radius_meters?: number;
  active_modules: Record<string, any>;
};

type CompanyUser = {
  id: string;
  name: string;
  email: string;
  role: Role;
  branch_name?: string;
  account_status: string;
  created_at: string;
  locked_until?: string | null;
};

type Branch = {
  id: string;
  company_id: string;
  name: string;
  code?: string;
  address?: string;
  city?: string;
  phone?: string;
  is_headquarters: boolean;
  employee_count?: number;
};

type ActivityLog = { id: string; actor_name: string; action: string; target: string; meta: Record<string, unknown>; created_at: string };

const PLAN_OPTIONS = ["trial", "active", "suspended", "cancelled"] as const;

const PLAN_BANNER: Record<string, string> = {
  trial: "from-amber-500 via-orange-500 to-amber-600",
  active: "from-emerald-500 via-teal-500 to-emerald-600",
  suspended: "from-orange-500 via-red-500 to-orange-600",
  cancelled: "from-slate-500 via-slate-600 to-slate-700",
};

const ROLE_LABEL: Record<Role, string> = {
  super_admin: "Super Admin",
  system_admin: "System Administrator",
  stock_manager: "Stock Manager",
  accountant: "Accountant / Finance",
  hr_director: "HR Director",
  hr_admin: "HR Administrator",
  head_of_sales: "Head of Sales",
  employee: "Employee",
};

const ROLE_BADGE: Record<Role, string> = {
  super_admin: "bg-purple-100 text-purple-700 border-purple-200",
  system_admin: "bg-indigo-100 text-indigo-700 border-indigo-200",
  stock_manager: "bg-amber-100 text-amber-800 border-amber-300",
  accountant: "bg-emerald-100 text-emerald-800 border-emerald-300",
  hr_director: "bg-blue-100 text-blue-800 border-blue-200",
  hr_admin: "bg-sky-100 text-sky-800 border-sky-200",
  head_of_sales: "bg-rose-100 text-rose-800 border-rose-200",
  employee: "bg-slate-100 text-slate-700 border-slate-200",
};

const MAP_COLOR_OPTIONS = [
  { hex: "#2563eb", name: "Sapphire Blue" },
  { hex: "#10b981", name: "Emerald Green" },
  { hex: "#8b5cf6", name: "Royal Purple" },
  { hex: "#e11d48", name: "Ruby Rose" },
  { hex: "#f59e0b", name: "Amber Gold" },
  { hex: "#0f172a", name: "Midnight Black" },
];

const FIELDS: { key: keyof CompanyDetail; label: string; placeholder?: string; span2?: boolean }[] = [
  { key: "name", label: "Company name" },
  { key: "legal_name", label: "Legal name" },
  { key: "registration_number", label: "Registration number" },
  { key: "industry", label: "Industry" },
  { key: "website", label: "Website", placeholder: "https://" },
  { key: "support_email", label: "Support email" },
  { key: "phone", label: "Phone" },
  { key: "address", label: "Address", span2: true },
];

const TABS = [
  { key: "overview", label: "Overview & Map", icon: LayoutDashboard },
  { key: "sidebar_modules", label: "Sidebar & Modules Customization", icon: SlidersHorizontal },
  { key: "admins", label: "User Provisioning & Roles", icon: Users },
  { key: "branches", label: "Company Branches", icon: MapPin },
  { key: "activity", label: "Platform Logs", icon: Activity },
] as const;
type TabKey = (typeof TABS)[number]["key"];

function isLocked(user: CompanyUser): boolean {
  return !!user.locked_until && new Date(user.locked_until).getFullYear() >= 2099;
}

function actionLabel(action: string): string {
  return action
    .replace(/^companies\./, "")
    .replace(/_/g, " ")
    .replace(/^\w/, (c) => c.toUpperCase());
}

function actionColor(action: string): string {
  if (action.includes("locked")) return "bg-orange-100 text-orange-600";
  if (action.includes("unlocked") || action.includes("created")) return "bg-emerald-100 text-emerald-600";
  if (action.includes("password_reset")) return "bg-purple-100 text-purple-600";
  if (action.includes("updated")) return "bg-sky-100 text-sky-600";
  return "bg-slate-100 text-slate-600";
}

export default function CompanyDetailPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();

  const [company, setCompany] = useState<CompanyDetail | null>(null);
  const [admins, setAdmins] = useState<CompanyUser[]>([]);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [employeeCount, setEmployeeCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ kind: "success" | "error"; text: string } | null>(null);
  const [tab, setTab] = useState<TabKey>("overview");

  const [uploadingLogo, setUploadingLogo] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // User Provisioning State
  const [showAddUser, setShowAddUser] = useState(false);
  const [newUserName, setNewUserName] = useState("");
  const [newUserEmail, setNewUserEmail] = useState("");
  const [newUserRole, setNewUserRole] = useState<Role>("system_admin");
  const [newUserBranch, setNewUserBranch] = useState("Headquarters");
  const [addingUser, setAddingUser] = useState(false);
  const [newUserResult, setNewUserResult] = useState<{ email: string; password: string; role: Role } | null>(null);
  const [copied, setCopied] = useState(false);

  // Admin Account Actions
  const [adminBusy, setAdminBusy] = useState<string | null>(null);
  const [resetResult, setResetResult] = useState<{ email: string; password: string } | null>(null);
  const [resetCopied, setResetCopied] = useState(false);
  const [planBusy, setPlanBusy] = useState(false);

  // Branch Management State
  const [showAddBranch, setShowAddBranch] = useState(false);
  const [branchName, setBranchName] = useState("");
  const [branchCode, setBranchCode] = useState("");
  const [branchAddress, setBranchAddress] = useState("");
  const [branchCity, setBranchCity] = useState("");
  const [branchPhone, setBranchPhone] = useState("");
  const [branchIsHq, setBranchIsHq] = useState(false);
  const [addingBranch, setAddingBranch] = useState(false);

  // Activity Log State
  const [activity, setActivity] = useState<ActivityLog[] | null>(null);
  const [activityLoading, setActivityLoading] = useState(false);

  async function load() {
    setLoading(true);
    const res = await fetch(`/api/companies/${id}`, { credentials: "include" });
    if (res.status === 404) { setNotFound(true); setLoading(false); return; }
    if (res.ok) {
      const data = await res.json();
      setCompany(data.company);
      setAdmins(data.admins || []);
      setBranches(data.branches || []);
      setEmployeeCount(data.employeeCount || 0);
    }
    setLoading(false);
  }

  async function loadBranches() {
    const res = await fetch(`/api/companies/${id}/branches`, { credentials: "include" });
    if (res.ok) {
      const data = await res.json();
      setBranches(data.branches || []);
    }
  }

  useEffect(() => { load(); }, [id]); // eslint-disable-line react-hooks/exhaustive-deps

  async function loadActivity() {
    setActivityLoading(true);
    const res = await fetch(`/api/companies/${id}/activity`, { credentials: "include" });
    if (res.ok) setActivity((await res.json()).logs);
    setActivityLoading(false);
  }

  useEffect(() => {
    if (tab === "activity" && activity === null) loadActivity();
    if (tab === "branches") loadBranches();
  }, [tab]); // eslint-disable-line react-hooks/exhaustive-deps

  async function handleSave() {
    if (!company) return;
    setSaving(true);
    setMessage(null);
    const res = await fetch(`/api/companies/${id}`, {
      method: "PATCH",
      credentials: "include",
      headers: csrfHeaders(),
      body: JSON.stringify({
        name: company.name,
        legal_name: company.legal_name,
        registration_number: company.registration_number,
        industry: company.industry,
        website: company.website,
        support_email: company.support_email,
        phone: company.phone,
        address: company.address,
        plan: company.plan,
        suspendedReason: company.suspended_reason,
        brand_color: company.brand_color,
        office_name: company.office_name,
        office_lat: Number(company.office_lat) || 6.9034,
        office_lng: Number(company.office_lng) || 79.8542,
        geofence_radius_meters: Number(company.geofence_radius_meters) || 500,
        active_modules: company.active_modules,
      }),
    });
    const data = await res.json();
    setSaving(false);
    if (!res.ok) { setMessage({ kind: "error", text: data.error || "Could not save changes." }); return; }
    setCompany(data.company);
    setMessage({ kind: "success", text: "Sidebar navigation, colors & company settings saved successfully." });
  }

  async function quickTogglePlan() {
    if (!company) return;
    const nextPlan = company.plan === "suspended" ? "active" : "suspended";
    setPlanBusy(true);
    setMessage(null);
    const res = await fetch(`/api/companies/${id}`, {
      method: "PATCH",
      credentials: "include",
      headers: csrfHeaders(),
      body: JSON.stringify({ plan: nextPlan }),
    });
    const data = await res.json();
    setPlanBusy(false);
    if (!res.ok) { setMessage({ kind: "error", text: data.error || "Could not update plan." }); return; }
    setCompany(data.company);
    setMessage({ kind: "success", text: nextPlan === "suspended" ? "Company suspended." : "Company reactivated." });
  }

  async function handleLogoChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file || !company) return;
    setUploadingLogo(true);
    setMessage(null);
    const form = new FormData();
    form.append("file", file);
    const res = await fetch(`/api/companies/${id}/logo`, {
      method: "POST",
      credentials: "include",
      headers: csrfHeadersForm(),
      body: form,
    });
    const data = await res.json();
    setUploadingLogo(false);
    if (!res.ok) { setMessage({ kind: "error", text: data.error || "Could not upload logo." }); return; }
    setCompany({ ...company, logo_url: data.logoUrl });
    if (fileInputRef.current) fileInputRef.current.value = "";
  }

  async function handleAddUser(e: React.FormEvent) {
    e.preventDefault();
    setAddingUser(true);
    setMessage(null);
    const res = await fetch(`/api/companies/${id}/admins`, {
      method: "POST",
      credentials: "include",
      headers: csrfHeaders(),
      body: JSON.stringify({
        adminName: newUserName,
        adminEmail: newUserEmail,
        role: newUserRole,
        branchName: newUserBranch,
      }),
    });
    const data = await res.json();
    setAddingUser(false);
    if (!res.ok) { setMessage({ kind: "error", text: data.error || "Could not create user account." }); return; }
    setNewUserResult({ email: data.admin.email, password: data.temporaryPassword, role: data.admin.role });
    setShowAddUser(false);
    setNewUserName("");
    setNewUserEmail("");
    load();
  }

  async function handleAddBranch(e: React.FormEvent) {
    e.preventDefault();
    setAddingBranch(true);
    setMessage(null);
    const res = await fetch(`/api/companies/${id}/branches`, {
      method: "POST",
      credentials: "include",
      headers: csrfHeaders(),
      body: JSON.stringify({
        name: branchName,
        code: branchCode,
        address: branchAddress,
        city: branchCity,
        phone: branchPhone,
        is_headquarters: branchIsHq,
      }),
    });
    const data = await res.json();
    setAddingBranch(false);
    if (!res.ok) { setMessage({ kind: "error", text: data.error || "Could not create branch." }); return; }
    setShowAddBranch(false);
    setBranchName("");
    setBranchCode("");
    setBranchAddress("");
    setBranchCity("");
    setBranchPhone("");
    setBranchIsHq(false);
    loadBranches();
    setMessage({ kind: "success", text: `Branch "${data.branch.name}" created successfully.` });
  }

  async function handleDeleteBranch(branchId: string, name: string) {
    if (!confirm(`Are you sure you want to remove branch "${name}"?`)) return;
    setMessage(null);
    const res = await fetch(`/api/companies/${id}/branches?branchId=${branchId}`, {
      method: "DELETE",
      credentials: "include",
      headers: csrfHeaders(),
    });
    const data = await res.json();
    if (!res.ok) { setMessage({ kind: "error", text: data.error || "Could not delete branch." }); return; }
    loadBranches();
    setMessage({ kind: "success", text: data.message });
  }

  async function toggleLock(user: CompanyUser) {
    setAdminBusy(user.id);
    setMessage(null);
    const res = await fetch(`/api/companies/${id}/admins/${user.id}`, {
      method: "PATCH",
      credentials: "include",
      headers: csrfHeaders(),
      body: JSON.stringify({ action: isLocked(user) ? "unlock" : "lock" }),
    });
    const data = await res.json();
    setAdminBusy(null);
    if (!res.ok) { setMessage({ kind: "error", text: data.error || "Could not update account status." }); return; }
    setAdmins((prev) => prev.map((a) => (a.id === user.id ? { ...a, ...data.admin } : a)));
  }

  async function resetAdminPassword(user: CompanyUser) {
    setAdminBusy(user.id);
    setMessage(null);
    const res = await fetch(`/api/companies/${id}/admins/${user.id}/reset-password`, {
      method: "POST",
      credentials: "include",
      headers: csrfHeaders(),
    });
    const data = await res.json();
    setAdminBusy(null);
    if (!res.ok) { setMessage({ kind: "error", text: data.error || "Could not reset password." }); return; }
    setResetResult({ email: user.email, password: data.temporaryPassword });
  }

  function copyPassword() {
    if (!newUserResult) return;
    navigator.clipboard.writeText(newUserResult.password);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  function copyResetPassword() {
    if (!resetResult) return;
    navigator.clipboard.writeText(resetResult.password);
    setResetCopied(true);
    setTimeout(() => setResetCopied(false), 2000);
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center">
        <Loader2 className="w-6 h-6 animate-spin text-slate-400" />
      </div>
    );
  }

  if (notFound || !company) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center gap-3">
        <p className="text-sm text-slate-500">Company not found.</p>
        <Link href="/developer-super-admin" className="text-sm text-primary hover:underline">Back to Companies</Link>
      </div>
    );
  }

  return (
    <AppShell>
      <div className="max-w-4xl mx-auto pb-12">
        <button
          onClick={() => router.push("/developer-super-admin")}
          className="flex items-center gap-1.5 text-sm text-slate-500 hover:text-slate-700 mb-6 font-medium cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" /> Back to Developer Super Admin Console
        </button>

        {message && (
          <div className={`mb-6 text-sm rounded-2xl px-4 py-3 ring-1 font-medium ${message.kind === "success" ? "bg-emerald-50 ring-emerald-200 text-emerald-700" : "bg-red-50 ring-red-200 text-red-700"}`}>
            {message.text}
          </div>
        )}

        {/* Header Banner */}
        <div className={clsx("relative overflow-hidden rounded-3xl p-6 mb-6 shadow-premium bg-gradient-to-br text-white", PLAN_BANNER[company.plan] || "from-slate-700 to-slate-900")}>
          <div className="absolute -top-10 -right-10 w-48 h-48 rounded-full bg-white/10 blur-2xl" />
          <div className="relative flex items-center justify-between gap-4 flex-wrap">
            <div className="flex items-center gap-5">
              <div className="relative shrink-0">
                {company.logo_url ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={company.logo_url} alt="" className="w-16 h-16 rounded-2xl object-cover ring-2 ring-white/40 bg-white" />
                ) : (
                  <div className="w-16 h-16 rounded-2xl bg-white/15 flex items-center justify-center ring-2 ring-white/40">
                    <Building2 className="w-6 h-6 text-white" />
                  </div>
                )}
                <button
                  onClick={() => fileInputRef.current?.click()}
                  disabled={uploadingLogo}
                  className="absolute -bottom-1 -right-1 w-6 h-6 rounded-full bg-slate-900 text-white flex items-center justify-center hover:bg-slate-700 disabled:opacity-50 ring-2 ring-white cursor-pointer"
                  title="Upload logo"
                >
                  {uploadingLogo ? <Loader2 className="w-3 h-3 animate-spin" /> : <Upload className="w-3 h-3" />}
                </button>
                <input ref={fileInputRef} type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml" onChange={handleLogoChange} className="hidden" />
              </div>
              <div>
                <h1 className="text-xl font-bold flex items-center gap-2">{company.name} <Sparkles className="w-4 h-4 text-white/70" /></h1>
                <p className="text-sm text-white/85 flex items-center gap-2 flex-wrap mt-1">
                  <span className="inline-flex items-center gap-1"><Users className="w-3.5 h-3.5" /> {employeeCount} account{employeeCount === 1 ? "" : "s"}</span>
                  <span className="opacity-60">·</span>
                  <span className="inline-flex items-center gap-1"><MapPin className="w-3.5 h-3.5" /> {branches.length} branch{branches.length === 1 ? "" : "es"}</span>
                  <span className="opacity-60">·</span>
                  <span className="inline-flex items-center gap-1"><Calendar className="w-3.5 h-3.5" /> Created {new Date(company.created_at).toLocaleDateString()}</span>
                  <span className="opacity-60">·</span>
                  <span className="text-xs px-2.5 py-0.5 rounded-full bg-white/20 capitalize font-bold">{company.plan}</span>
                </p>
              </div>
            </div>
            <button
              onClick={quickTogglePlan}
              disabled={planBusy || company.plan === "cancelled"}
              className="flex items-center gap-2 bg-white/15 hover:bg-white/25 text-white text-sm font-semibold px-4 py-2.5 rounded-xl ring-1 ring-white/30 transition-colors duration-150 disabled:opacity-50 cursor-pointer"
            >
              {planBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : company.plan === "suspended" ? <PlayCircle className="w-4 h-4" /> : <PauseCircle className="w-4 h-4" />}
              {company.plan === "suspended" ? "Reactivate Tenant" : "Suspend Tenant"}
            </button>
          </div>
        </div>

        {/* Tab Navigation */}
        <div className="flex flex-wrap gap-2 mb-6 bg-slate-100 p-1.5 rounded-2xl border border-slate-200">
          {TABS.map((t) => (
            <button
              key={t.key}
              onClick={() => setTab(t.key)}
              className={clsx(
                "flex items-center gap-2 text-xs font-bold rounded-xl px-4 py-2.5 transition-all duration-150 cursor-pointer",
                tab === t.key ? "bg-white text-slate-900 shadow-sm border border-slate-200/80" : "text-slate-600 hover:text-slate-900 hover:bg-slate-50"
              )}
            >
              <t.icon className="w-4 h-4 text-slate-500" />
              <span>{t.label}</span>
              {t.key === "admins" && <span className="text-[10px] bg-slate-200 text-slate-700 px-2 py-0.5 rounded-full font-bold">{admins.length}</span>}
              {t.key === "branches" && <span className="text-[10px] bg-slate-200 text-slate-700 px-2 py-0.5 rounded-full font-bold">{branches.length}</span>}
            </button>
          ))}
        </div>

        {/* TAB 1: OVERVIEW & MAP */}
        {tab === "overview" && (
          <div className="bg-white rounded-3xl p-6 shadow-premium ring-1 ring-slate-200 mb-6 space-y-6">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">Company Information &amp; Branding</h3>
              <button
                disabled={saving}
                onClick={handleSave}
                className="inline-flex items-center gap-2 text-xs font-bold text-white bg-slate-900 hover:bg-slate-800 rounded-xl px-4 py-2.5 shadow-xs disabled:opacity-60 cursor-pointer"
              >
                {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                Save Changes
              </button>
            </div>

            {/* Logo Management */}
            <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200">
              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                <div className="flex items-center gap-4">
                  {company.logo_url ? (
                    <img
                      src={company.logo_url}
                      alt="Company Logo"
                      className="w-16 h-16 rounded-2xl object-contain bg-white border border-slate-200 p-1.5 shadow-xs shrink-0"
                    />
                  ) : (
                    <div className="w-16 h-16 rounded-2xl bg-white border-2 border-dashed border-slate-300 flex items-center justify-center text-slate-400 shrink-0">
                      <ImageIcon className="w-6 h-6" />
                    </div>
                  )}
                  <div>
                    <h4 className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                      <ImageIcon className="w-3.5 h-3.5 text-primary" />
                      Company Logo &amp; Brand Emblem
                    </h4>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      Upload high-res PNG, JPG, WebP or SVG logo.
                    </p>
                    {company.logo_url && (
                      <p className="text-[10px] text-emerald-600 font-semibold mt-1 flex items-center gap-1">
                        <CheckCircle2 className="w-3 h-3" /> Logo active
                      </p>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-2 flex-wrap">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={uploadingLogo}
                    className="btn-press flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold transition-all shadow-xs disabled:opacity-50 cursor-pointer"
                  >
                    {uploadingLogo ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
                    <span>{company.logo_url ? "Upload New File" : "Upload File"}</span>
                  </button>

                  {company.logo_url && (
                    <button
                      type="button"
                      onClick={() => setCompany({ ...company, logo_url: "" })}
                      className="btn-press p-2 rounded-xl text-rose-600 hover:bg-rose-50 border border-rose-200 transition-colors cursor-pointer"
                      title="Remove Logo"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>

              <div className="mt-3 pt-3 border-t border-slate-200 flex items-center gap-2">
                <span className="text-[11px] font-semibold text-slate-500 shrink-0">Logo URL:</span>
                <input
                  value={company.logo_url || ""}
                  placeholder="https://example.com/logo.png"
                  onChange={(e) => setCompany({ ...company, logo_url: e.target.value })}
                  className="flex-1 text-xs border border-slate-200 rounded-xl px-3 py-1.5 outline-none focus:border-blue-400 bg-white"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              {FIELDS.map((f) => (
                <div key={f.key} className={f.span2 ? "col-span-2" : ""}>
                  <label className="text-[11px] font-semibold text-slate-600 pl-1">{f.label}</label>
                  <input
                    value={(company[f.key] as string) ?? ""}
                    placeholder={f.placeholder}
                    onChange={(e) => setCompany({ ...company, [f.key]: e.target.value })}
                    className="w-full text-sm border border-slate-200 rounded-xl px-3.5 py-2.5 outline-none focus:border-blue-500 font-medium"
                  />
                </div>
              ))}
              <div>
                <label className="text-[11px] font-semibold text-slate-600 pl-1">Subscription Plan</label>
                <select
                  value={company.plan}
                  onChange={(e) => setCompany({ ...company, plan: e.target.value })}
                  className="w-full text-sm border border-slate-200 rounded-xl px-3.5 py-2.5 outline-none focus:border-blue-500 bg-white capitalize font-semibold"
                >
                  {PLAN_OPTIONS.map((p) => (
                    <option key={p} value={p}>{p}</option>
                  ))}
                </select>
              </div>
              {company.plan === "suspended" && (
                <div className="col-span-2">
                  <label className="text-[11px] font-semibold text-slate-600 pl-1">Suspension Reason (displayed on user login)</label>
                  <input
                    value={company.suspended_reason ?? ""}
                    placeholder="e.g. Payment overdue — contact billing to reactivate"
                    onChange={(e) => setCompany({ ...company, suspended_reason: e.target.value })}
                    className="w-full text-sm border border-slate-200 rounded-xl px-3.5 py-2.5 outline-none focus:border-blue-500"
                  />
                </div>
              )}
            </div>

            {/* Office Map Location */}
            <div className="border-t border-slate-100 pt-4 bg-blue-50/70 p-4 rounded-2xl border border-blue-100 space-y-3">
              <div>
                <p className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                  <span>🏢</span> Office Map Location &amp; Geofencing Boundary
                </p>
                <p className="text-[11px] text-slate-500">Employees checking in outside this perimeter trigger an instant alert to HR.</p>
              </div>
              <OfficeLocationPicker
                value={{
                  office_name: company.office_name,
                  office_lat: company.office_lat,
                  office_lng: company.office_lng,
                  geofence_radius_meters: company.geofence_radius_meters,
                  address: company.address,
                }}
                onChange={(patch) => setCompany((prev) => (prev ? { ...prev, ...patch } : prev))}
                canWrite={true}
              />
            </div>

            {/* Theme Builder */}
            <div className="border-t border-slate-100 pt-4">
              <ThemeBuilder
                value={parseBrandColor(company.brand_color)}
                onChange={(p) => setCompany({ ...company, brand_color: JSON.stringify(p) })}
              />
            </div>
          </div>
        )}

        {/* TAB 2: SIDEBAR & MODULES CUSTOMIZATION */}
        {tab === "sidebar_modules" && (
          <div className="bg-white rounded-3xl p-6 shadow-premium ring-1 ring-slate-200 mb-6 space-y-6">
            <div className="flex items-center justify-between flex-wrap gap-4 border-b border-slate-100 pb-4">
              <div>
                <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                  <SlidersHorizontal className="w-5 h-5 text-blue-600" />
                  Sidebar Navigation &amp; Module Customization Matrix
                </h3>
                <p className="text-xs text-slate-500 mt-1">
                  Developer Super Admin can toggle ANY individual module or sidebar menu option ON or OFF per company.
                  Disabled options are hidden instantly from every user in this tenant company.
                </p>
              </div>
              <button
                disabled={saving}
                onClick={handleSave}
                className="inline-flex items-center gap-2 text-xs font-bold text-white bg-slate-900 hover:bg-slate-800 rounded-xl px-4 py-2.5 shadow-xs disabled:opacity-60 cursor-pointer"
              >
                {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                Save Customizations
              </button>
            </div>

            {/* Live Map Color Customization */}
            <div className="p-4 rounded-2xl bg-indigo-50/70 border border-indigo-200 space-y-3">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-bold text-slate-900 flex items-center gap-2">
                  <Palette className="w-4 h-4 text-indigo-600" />
                  Live Map &amp; Geofence Circle Color Customization
                </h4>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-800 border border-indigo-300">
                  Interactive Map Styles
                </span>
              </div>
              <p className="text-[11px] text-slate-500">
                Customize the geofence circle color and live tracking marker highlight for this company.
              </p>
              <div className="flex items-center gap-3 flex-wrap pt-1">
                {MAP_COLOR_OPTIONS.map((c) => {
                  const currentMapColor = company.active_modules?.map_color || "#2563eb";
                  const selected = currentMapColor === c.hex;
                  return (
                    <button
                      key={c.hex}
                      type="button"
                      onClick={() => setCompany({
                        ...company,
                        active_modules: { ...company.active_modules, map_color: c.hex }
                      })}
                      className={clsx(
                        "flex items-center gap-2 px-3 py-1.5 rounded-xl border text-xs font-semibold cursor-pointer transition-all",
                        selected
                          ? "bg-white text-slate-900 border-indigo-400 ring-2 ring-indigo-300 shadow-xs"
                          : "bg-white/60 text-slate-600 border-slate-200 hover:bg-white"
                      )}
                    >
                      <span className="w-3.5 h-3.5 rounded-full border border-black/10" style={{ backgroundColor: c.hex }} />
                      <span>{c.name}</span>
                      {selected && <Check className="w-3.5 h-3.5 text-indigo-600" />}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Section 1: Main Portals & Key Sidebar Navigation */}
            <div>
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-900 mb-3 flex items-center gap-2">
                <span>🧭</span> 1. Specialized Portals &amp; Major Modules
              </h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {[
                  { key: "accountant", label: "Accountant Portal", description: "Enables Accountant Portal & financial subledgers", icon: "🏛️" },
                  { key: "stock_manager", label: "Stock Manager & Cosmetic Inventory", description: "Enables Cosmetic Inventory, Goods Received Notes (GRN) & stock management", icon: "📦" },
                  { key: "sales", label: "Sales & Revenue", description: "Enables Sales dashboard & revenue tracking", icon: "📈" },
                  { key: "wfh", label: "WFH & Activity Monitoring", description: "Enables WFH requests & live activity monitoring", icon: "💻" },
                  { key: "attendance", label: "Attendance & Geofence Map", description: "Enables shift check-in, live map & attendance logs", icon: "🕐" },
                  { key: "leave", label: "Leave Management", description: "Enables leave requests, balances & approval workflows", icon: "🌴" },
                  { key: "payroll", label: "Payroll & Payslips", description: "Enables salary calculations, payslips & bank files", icon: "💰" },
                  { key: "performance", label: "Performance & KPIs", description: "Enables performance reviews & employee goals", icon: "🎯" },
                  { key: "recruitment", label: "Recruitment & ATS", description: "Enables job postings, candidates & candidate screening", icon: "💼" },
                  { key: "onboarding", label: "Onboarding Workflows", description: "Enables new hire onboarding pipelines", icon: "🚀" },
                  { key: "offboarding", label: "Offboarding & Exit", description: "Enables employee exit tasks & clearance", icon: "🚪" },
                  { key: "reports", label: "Analytics & Reports", description: "Enables executive reports & data export", icon: "📊" },
                ].map(({ key, label, description, icon }) => {
                  const active = company.active_modules?.[key] !== false;
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setCompany({
                        ...company,
                        active_modules: { ...company.active_modules, [key]: !active }
                      })}
                      className={clsx(
                        "flex items-start gap-3 text-left p-4 rounded-2xl border-2 transition-all duration-150 w-full cursor-pointer",
                        active
                          ? "bg-emerald-50/80 border-emerald-300 ring-1 ring-emerald-200/60"
                          : "bg-slate-50 border-slate-200 opacity-60 hover:opacity-80"
                      )}
                    >
                      <span className="text-2xl shrink-0 mt-0.5">{icon}</span>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between gap-2">
                          <span className={clsx("text-sm font-bold", active ? "text-slate-900" : "text-slate-500 line-through")}>{label}</span>
                          <span className={clsx(
                            "shrink-0 text-[10px] font-extrabold px-2.5 py-0.5 rounded-full border uppercase tracking-wider",
                            active
                              ? "bg-emerald-100 text-emerald-800 border-emerald-300"
                              : "bg-slate-200 text-slate-600 border-slate-300"
                          )}>
                            {active ? "ON" : "OFF"}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-500 mt-1 leading-snug">{description}</p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Section 2: Detailed Accounting & Finance Options */}
            <div>
              <h4 className="text-xs font-bold uppercase tracking-wider text-blue-600 mb-2 flex items-center gap-2">
                <span>💳</span> 2. Accountant Subledger &amp; Finance Features
              </h4>
              <p className="text-[11px] text-slate-500 mb-3">Fine-tune individual sidebar items inside the Accountant Portal.</p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {[
                  { key: "accounts_payable", label: "Accounts Payable (AP) Suite", description: "Vendors, POs, Receipts, Invoices, AP Aging & Payments", icon: "💳" },
                  { key: "chart_of_accounts", label: "Chart of Accounts", description: "General Ledger structure & account codes", icon: "🏛️" },
                  { key: "journal_entries", label: "Journal Entries", description: "Manual journal vouchers & double-entry posting", icon: "📜" },
                  { key: "bank_reconciliation", label: "Bank Reconciliation", description: "Bank statement import & auto-matching", icon: "🏦" },
                  { key: "statutory_compliance", label: "Statutory Tax Compliance", description: "Tax filings, IRD schedules & compliance", icon: "📋" },
                  { key: "bank_payroll_advice", label: "Bank Payroll Advice", description: "Bank settlement files & direct debit instructions", icon: "💸" },
                  { key: "petty_cash", label: "Petty Cash Reconciliation", description: "Petty cash vouchers & imprest management", icon: "💼" },
                  { key: "financial_reports", label: "Financial Reports", description: "Balance sheets, Income statements & Trial balance", icon: "📊" },
                  { key: "audit_dossier", label: "Audit Inspection Dossier", description: "External auditor export & compliance dossier", icon: "📁" },
                  { key: "cfo_console", label: "CFO Intelligence Console", description: "Executive financial dashboards & board reports", icon: "👑" },
                ].map(({ key, label, description, icon }) => {
                  const active = company.active_modules?.[key] !== false;
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setCompany({
                        ...company,
                        active_modules: { ...company.active_modules, [key]: !active }
                      })}
                      className={clsx(
                        "flex items-start gap-3 text-left p-3.5 rounded-2xl border-2 transition-all duration-150 w-full cursor-pointer",
                        active
                          ? "bg-blue-50/70 border-blue-300 ring-1 ring-blue-200/60"
                          : "bg-slate-50 border-slate-200 opacity-60 hover:opacity-80"
                      )}
                    >
                      <span className="text-xl shrink-0 mt-0.5">{icon}</span>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between gap-2">
                          <span className={clsx("text-sm font-semibold", active ? "text-slate-900" : "text-slate-500 line-through")}>{label}</span>
                          <span className={clsx(
                            "shrink-0 text-[10px] font-bold px-2 py-0.5 rounded-full border",
                            active
                              ? "bg-blue-100 text-blue-800 border-blue-300"
                              : "bg-slate-100 text-slate-500 border-slate-300"
                          )}>
                            {active ? "ENABLED" : "DISABLED"}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-500 mt-0.5 truncate">{description}</p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Section 3: Secondary & Individual Sidebar Menu Items */}
            <div>
              <h4 className="text-xs font-bold uppercase tracking-wider text-purple-700 mb-2 flex items-center gap-2">
                <span>⚡</span> 3. Secondary Sidebar Menu Items
              </h4>
              <p className="text-[11px] text-slate-500 mb-3">Customizable secondary navigation links in the sidebar.</p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {[
                  { key: "dashboard", label: "Main Dashboard", description: "Home dashboard view", icon: "📊" },
                  { key: "notifications", label: "Notifications Center", description: "System alerts & notifications", icon: "🔔" },
                  { key: "profile", label: "My Profile", description: "Personal profile page", icon: "👤" },
                  { key: "team", label: "My Team", description: "Direct manager & team members", icon: "🎴" },
                  { key: "teams", label: "Teams Directory", description: "Departmental team listings", icon: "👥" },
                  { key: "org_chart", label: "Org Chart", description: "Visual company org structure", icon: "🏢" },
                  { key: "culture", label: "Culture & Kudos", description: "Peer recognition & kudos awards", icon: "✨" },
                  { key: "learning", label: "LMS & Certifications", description: "Learning modules & employee tests", icon: "🎓" },
                  { key: "employees", label: "Employees List", description: "Employee roster & profiles", icon: "👥" },
                  { key: "credentials", label: "Employee Credentials", description: "License & ID credentials", icon: "🔑" },
                  { key: "monitoring", label: "Activity Tracking", description: "Live employee status logs", icon: "📈" },
                  { key: "company_settings", label: "Company Settings", description: "Tenant configuration", icon: "⚙️" },
                  { key: "analytics", label: "Analytics Console", description: "HR & operational analytics", icon: "📊" },
                  { key: "approvals", label: "Approvals Center", description: "HR & manager approvals", icon: "🛡️" },
                  { key: "audit_log", label: "Audit Log", description: "System security audit logs", icon: "📜" },
                  { key: "settings", label: "Account Settings", description: "Personal user settings", icon: "⚙️" },
                ].map(({ key, label, description, icon }) => {
                  const active = company.active_modules?.[key] !== false;
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setCompany({
                        ...company,
                        active_modules: { ...company.active_modules, [key]: !active }
                      })}
                      className={clsx(
                        "flex items-start gap-3 text-left p-3.5 rounded-2xl border-2 transition-all duration-150 w-full cursor-pointer",
                        active
                          ? "bg-purple-50/70 border-purple-300 ring-1 ring-purple-200/60"
                          : "bg-slate-50 border-slate-200 opacity-60 hover:opacity-80"
                      )}
                    >
                      <span className="text-xl shrink-0 mt-0.5">{icon}</span>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between gap-2">
                          <span className={clsx("text-sm font-semibold", active ? "text-slate-900" : "text-slate-500 line-through")}>{label}</span>
                          <span className={clsx(
                            "shrink-0 text-[10px] font-bold px-2 py-0.5 rounded-full border",
                            active
                              ? "bg-purple-100 text-purple-800 border-purple-300"
                              : "bg-slate-100 text-slate-500 border-slate-300"
                          )}>
                            {active ? "ON" : "OFF"}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-500 mt-0.5 truncate">{description}</p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Section 4: Physical Fingerprint Hardware & Security Governance */}
            <div className="p-5 rounded-3xl bg-gradient-to-br from-amber-50 via-amber-50/60 to-orange-50/50 border-2 border-amber-200/80 shadow-xs space-y-4">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <h4 className="text-xs font-bold text-slate-900 flex items-center gap-2 uppercase tracking-wider">
                  <span className="text-lg">👆</span>
                  4. Hardware Fingerprint Machine &amp; Security Lock Controls
                </h4>
                <span className="text-[10px] font-extrabold px-3 py-1 rounded-full bg-amber-200 text-amber-950 border border-amber-300 uppercase tracking-wider">
                  Biometric Hardware Governance
                </span>
              </div>
              <p className="text-[11px] text-slate-600 leading-relaxed">
                Configure physical biometric fingerprint reader devices (ZKTeco, Hikvision, eSSL) and enforce hardware-only verification by locking manual screen touch scanning across kiosks and attendance cards.
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                {[
                  {
                    key: "biometric_hardware_enabled",
                    label: "Physical Fingerprint Machine Integration",
                    description: "Enables hardware biometric API listener & ADMS push protocol for ZKTeco/Hikvision readers",
                    icon: "📠",
                    accent: "amber",
                  },
                  {
                    key: "disable_manual_touch_biometric",
                    label: "Disable Manual Screen Touch Biometric",
                    description: "Strictly locks screen touch scanning on attendance kiosks/cards so employees MUST use physical fingerprint hardware reader",
                    icon: "🔒",
                    accent: "rose",
                  },
                ].map(({ key, label, description, icon, accent }) => {
                  const active = company.active_modules?.[key] === true;
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setCompany({
                        ...company,
                        active_modules: { ...company.active_modules, [key]: !active }
                      })}
                      className={clsx(
                        "flex items-start gap-3.5 text-left p-4 rounded-2xl border-2 transition-all duration-150 w-full cursor-pointer shadow-xs",
                        active
                          ? accent === "rose"
                            ? "bg-rose-50/90 border-rose-400 ring-2 ring-rose-200"
                            : "bg-amber-100/90 border-amber-400 ring-2 ring-amber-200"
                          : "bg-white/80 border-slate-200 opacity-65 hover:opacity-90"
                      )}
                    >
                      <span className="text-2xl shrink-0 mt-0.5">{icon}</span>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between gap-2">
                          <span className={clsx("text-sm font-bold", active ? "text-slate-900" : "text-slate-500")}>{label}</span>
                          <span className={clsx(
                            "shrink-0 text-[10px] font-extrabold px-2.5 py-0.5 rounded-full border uppercase tracking-wider",
                            active
                              ? accent === "rose"
                                ? "bg-rose-200 text-rose-900 border-rose-300"
                                : "bg-amber-300 text-amber-950 border-amber-400"
                              : "bg-slate-200 text-slate-600 border-slate-300"
                          )}>
                            {active ? "ACTIVE" : "OFF"}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-600 mt-1 leading-snug">{description}</p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* TAB 3: USER PROVISIONING & ROLES */}
        {tab === "admins" && (
          <div className="bg-white rounded-3xl p-6 shadow-premium ring-1 ring-slate-200 mb-6">
            <div className="flex items-center justify-between mb-4 flex-wrap gap-3">
              <div>
                <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                  <Shield className="w-5 h-5 text-purple-600" />
                  User Account Provisioning &amp; Role Management
                </h3>
                <p className="text-xs text-slate-500">Create System Administrators, Stock Managers, Accountants, HR Admins, and assign company branches.</p>
              </div>
              <button
                onClick={() => setShowAddUser((v) => !v)}
                className="flex items-center gap-2 text-xs font-bold text-white bg-slate-900 hover:bg-slate-800 px-4 py-2.5 rounded-xl shadow-xs cursor-pointer"
              >
                <Plus className="w-4 h-4" /> Create User Account
              </button>
            </div>

            {newUserResult && (
              <div className="mb-4 bg-white rounded-2xl p-4 ring-2 ring-emerald-300 relative shadow-sm">
                <button onClick={() => setNewUserResult(null)} className="absolute top-3 right-3 text-slate-400 hover:text-slate-600 cursor-pointer">
                  <X className="w-4 h-4" />
                </button>
                <p className="text-xs text-slate-600 font-bold mb-1 flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                  Account created successfully for {newUserResult.email} ({ROLE_LABEL[newUserResult.role]})
                </p>
                <div className="flex items-center gap-2 bg-slate-50 ring-1 ring-slate-200 rounded-xl px-3.5 py-2.5 mt-2">
                  <span className="text-xs font-semibold text-slate-500">Temporary password:</span>
                  <code className="text-sm font-mono font-bold text-slate-900 flex-1">{newUserResult.password}</code>
                  <button onClick={copyPassword} className="text-slate-400 hover:text-slate-600 p-1 cursor-pointer">
                    {copied ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
                  </button>
                </div>
                <p className="text-[11px] text-amber-700 font-medium mt-2">Share this temporary credential with the user. It will not be shown again.</p>
              </div>
            )}

            {resetResult && (
              <div className="mb-4 bg-white rounded-2xl p-4 ring-2 ring-purple-300 relative shadow-sm">
                <button onClick={() => setResetResult(null)} className="absolute top-3 right-3 text-slate-400 hover:text-slate-600 cursor-pointer">
                  <X className="w-4 h-4" />
                </button>
                <p className="text-xs text-slate-600 font-bold mb-1">Password reset for: {resetResult.email}</p>
                <div className="flex items-center gap-2 bg-slate-50 ring-1 ring-slate-200 rounded-xl px-3.5 py-2.5 mt-2">
                  <span className="text-xs font-semibold text-slate-500">New password:</span>
                  <code className="text-sm font-mono font-bold text-slate-900 flex-1">{resetResult.password}</code>
                  <button onClick={copyResetPassword} className="text-slate-400 hover:text-slate-600 p-1 cursor-pointer">
                    {resetCopied ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
                  </button>
                </div>
              </div>
            )}

            {showAddUser && (
              <form onSubmit={handleAddUser} className="mb-6 grid grid-cols-1 sm:grid-cols-2 gap-3 bg-slate-50 rounded-2xl p-5 border border-slate-200">
                <div className="sm:col-span-2">
                  <h4 className="text-xs font-bold text-slate-900 mb-1">Provision New Account for {company.name}</h4>
                  <p className="text-[11px] text-slate-500">Select role carefully. System Admins and Stock Managers get role-specific dashboard controls.</p>
                </div>
                <div>
                  <label className="text-[11px] font-semibold text-slate-600 pl-1">Full Name</label>
                  <input
                    required
                    placeholder="e.g. Priyantha Perera"
                    value={newUserName}
                    onChange={(e) => setNewUserName(e.target.value)}
                    className="w-full text-sm border border-slate-200 rounded-xl px-3.5 py-2.5 outline-none focus:border-blue-500 bg-white"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-semibold text-slate-600 pl-1">Email Address</label>
                  <input
                    required
                    type="email"
                    placeholder="e.g. sysadmin@company.com"
                    value={newUserEmail}
                    onChange={(e) => setNewUserEmail(e.target.value)}
                    className="w-full text-sm border border-slate-200 rounded-xl px-3.5 py-2.5 outline-none focus:border-blue-500 bg-white"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-semibold text-slate-600 pl-1">Assign User Role</label>
                  <select
                    value={newUserRole}
                    onChange={(e) => setNewUserRole(e.target.value as Role)}
                    className="w-full text-sm border border-slate-200 rounded-xl px-3.5 py-2.5 outline-none focus:border-blue-500 bg-white font-semibold capitalize"
                  >
                    <option value="system_admin">System Administrator (Full Admin Control)</option>
                    <option value="stock_manager">Stock Manager (Cosmetics &amp; GRN Access Only)</option>
                    <option value="accountant">Accountant (Accounts Payable &amp; General Ledger)</option>
                    <option value="hr_director">HR Director (HR Approval Authority)</option>
                    <option value="hr_admin">HR Administrator</option>
                    <option value="super_admin">Super Admin (Company Owner)</option>
                    <option value="employee">Employee / Staff Member</option>
                  </select>
                </div>
                <div>
                  <label className="text-[11px] font-semibold text-slate-600 pl-1">Assign Company Branch</label>
                  <select
                    value={newUserBranch}
                    onChange={(e) => setNewUserBranch(e.target.value)}
                    className="w-full text-sm border border-slate-200 rounded-xl px-3.5 py-2.5 outline-none focus:border-blue-500 bg-white font-medium"
                  >
                    {branches.map((b) => (
                      <option key={b.id || b.name} value={b.name}>{b.name} {b.is_headquarters ? "(HQ)" : ""}</option>
                    ))}
                    {branches.length === 0 && <option value="Headquarters">Headquarters</option>}
                  </select>
                </div>
                <div className="sm:col-span-2 flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setShowAddUser(false)}
                    className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-200 rounded-xl cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={addingUser}
                    className="inline-flex items-center gap-2 text-xs font-bold text-white bg-slate-900 hover:bg-slate-800 rounded-xl px-5 py-2.5 disabled:opacity-60 cursor-pointer"
                  >
                    {addingUser && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    Create Account
                  </button>
                </div>
              </form>
            )}

            {admins.length === 0 ? (
              <p className="text-sm text-slate-400 py-8 text-center">No user accounts found for this company.</p>
            ) : (
              <div className="overflow-hidden rounded-2xl border border-slate-200">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="bg-slate-50 text-slate-500 font-bold border-b border-slate-200">
                      <th className="py-3 px-4">User</th>
                      <th className="py-3 px-4">Role</th>
                      <th className="py-3 px-4">Branch</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 font-medium text-slate-700">
                    {admins.map((a) => {
                      const locked = isLocked(a);
                      const busy = adminBusy === a.id;
                      return (
                        <tr key={a.id} className={clsx("hover:bg-slate-50/60 transition-colors", busy && "opacity-50 pointer-events-none")}>
                          <td className="py-3 px-4">
                            <div className="flex items-center gap-3">
                              <div className={clsx("w-8 h-8 rounded-full flex items-center justify-center shrink-0 text-white font-bold text-xs uppercase shadow-xs", locked ? "bg-red-500" : "bg-slate-800")}>
                                {a.name.slice(0, 2)}
                              </div>
                              <div>
                                <p className="font-bold text-slate-900">{a.name}</p>
                                <p className="text-[11px] text-slate-400">{a.email}</p>
                              </div>
                            </div>
                          </td>
                          <td className="py-3 px-4">
                            <span className={clsx("px-2.5 py-1 rounded-full text-[10px] font-bold border capitalize", ROLE_BADGE[a.role] || "bg-slate-100 text-slate-700 border-slate-200")}>
                              {ROLE_LABEL[a.role] || a.role}
                            </span>
                          </td>
                          <td className="py-3 px-4 text-slate-600 font-medium">
                            <span className="inline-flex items-center gap-1">
                              <MapPin className="w-3 h-3 text-slate-400" />
                              {a.branch_name || "Headquarters"}
                            </span>
                          </td>
                          <td className="py-3 px-4">
                            <span className={clsx("px-2.5 py-0.5 rounded-full text-[10px] font-bold", locked ? "bg-red-100 text-red-700" : "bg-emerald-100 text-emerald-700")}>
                              {locked ? "Locked Out" : a.account_status || "Active"}
                            </span>
                          </td>
                          <td className="py-3 px-4 text-right">
                            <div className="flex items-center justify-end gap-1">
                              <button
                                onClick={() => resetAdminPassword(a)}
                                title="Reset password"
                                className="p-1.5 rounded-lg text-slate-400 hover:text-purple-600 hover:bg-purple-50 cursor-pointer"
                              >
                                <KeyRound className="w-4 h-4" />
                              </button>
                              <button
                                onClick={() => toggleLock(a)}
                                title={locked ? "Unlock account" : "Lock account"}
                                className={clsx("p-1.5 rounded-lg cursor-pointer", locked ? "text-emerald-600 hover:bg-emerald-50" : "text-slate-400 hover:text-orange-600 hover:bg-orange-50")}
                              >
                                {locked ? <Unlock className="w-4 h-4" /> : <Lock className="w-4 h-4" />}
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* TAB 4: COMPANY BRANCHES */}
        {tab === "branches" && (
          <div className="bg-white rounded-3xl p-6 shadow-premium ring-1 ring-slate-200 mb-6">
            <div className="flex items-center justify-between mb-4 flex-wrap gap-3">
              <div>
                <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                  <MapPin className="w-5 h-5 text-emerald-600" />
                  Multi-Branch &amp; Outlet Management
                </h3>
                <p className="text-xs text-slate-500">Add offices, regional branches, and store outlets for this company.</p>
              </div>
              <button
                onClick={() => setShowAddBranch((v) => !v)}
                className="flex items-center gap-2 text-xs font-bold text-white bg-slate-900 hover:bg-slate-800 px-4 py-2.5 rounded-xl shadow-xs cursor-pointer"
              >
                <Plus className="w-4 h-4" /> Add Company Branch
              </button>
            </div>

            {showAddBranch && (
              <form onSubmit={handleAddBranch} className="mb-6 grid grid-cols-1 sm:grid-cols-2 gap-3 bg-slate-50 rounded-2xl p-5 border border-slate-200">
                <div className="sm:col-span-2">
                  <h4 className="text-xs font-bold text-slate-900 mb-1">Create New Company Branch / Outlet</h4>
                </div>
                <div>
                  <label className="text-[11px] font-semibold text-slate-600 pl-1">Branch Name</label>
                  <input
                    required
                    placeholder="e.g. Kandy Regional Branch"
                    value={branchName}
                    onChange={(e) => setBranchName(e.target.value)}
                    className="w-full text-sm border border-slate-200 rounded-xl px-3.5 py-2.5 outline-none focus:border-blue-500 bg-white font-medium"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-semibold text-slate-600 pl-1">Branch Code / Ref</label>
                  <input
                    placeholder="e.g. KDY-002"
                    value={branchCode}
                    onChange={(e) => setBranchCode(e.target.value)}
                    className="w-full text-sm border border-slate-200 rounded-xl px-3.5 py-2.5 outline-none focus:border-blue-500 bg-white font-medium"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-semibold text-slate-600 pl-1">City / Location</label>
                  <input
                    placeholder="e.g. Kandy"
                    value={branchCity}
                    onChange={(e) => setBranchCity(e.target.value)}
                    className="w-full text-sm border border-slate-200 rounded-xl px-3.5 py-2.5 outline-none focus:border-blue-500 bg-white"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-semibold text-slate-600 pl-1">Contact Phone</label>
                  <input
                    placeholder="e.g. +94 81 222 3344"
                    value={branchPhone}
                    onChange={(e) => setBranchPhone(e.target.value)}
                    className="w-full text-sm border border-slate-200 rounded-xl px-3.5 py-2.5 outline-none focus:border-blue-500 bg-white"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="text-[11px] font-semibold text-slate-600 pl-1">Full Street Address</label>
                  <input
                    placeholder="e.g. 124 Peradeniya Road, Kandy"
                    value={branchAddress}
                    onChange={(e) => setBranchAddress(e.target.value)}
                    className="w-full text-sm border border-slate-200 rounded-xl px-3.5 py-2.5 outline-none focus:border-blue-500 bg-white"
                  />
                </div>
                <div className="sm:col-span-2 flex items-center gap-2 pt-1">
                  <input
                    type="checkbox"
                    id="isHq"
                    checked={branchIsHq}
                    onChange={(e) => setBranchIsHq(e.target.checked)}
                    className="w-4 h-4 rounded text-blue-600 focus:ring-blue-500 border-slate-300 cursor-pointer"
                  />
                  <label htmlFor="isHq" className="text-xs font-semibold text-slate-700 cursor-pointer">
                    Set as Primary Headquarters (HQ) for {company.name}
                  </label>
                </div>
                <div className="sm:col-span-2 flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setShowAddBranch(false)}
                    className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-200 rounded-xl cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={addingBranch}
                    className="inline-flex items-center gap-2 text-xs font-bold text-white bg-slate-900 hover:bg-slate-800 rounded-xl px-5 py-2.5 disabled:opacity-60 cursor-pointer"
                  >
                    {addingBranch && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    Create Branch
                  </button>
                </div>
              </form>
            )}

            {branches.length === 0 ? (
              <p className="text-sm text-slate-400 py-8 text-center">No branches added yet.</p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {branches.map((b) => (
                  <div key={b.id || b.name} className="p-4 rounded-2xl border-2 border-slate-200 bg-slate-50/50 hover:bg-slate-50 transition-colors relative flex flex-col justify-between gap-3">
                    <div>
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <h4 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                          <Building2 className="w-4 h-4 text-slate-600" />
                          {b.name}
                        </h4>
                        {b.is_headquarters ? (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-300">
                            HQ Primary
                          </span>
                        ) : (
                          <button
                            onClick={() => handleDeleteBranch(b.id, b.name)}
                            className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                            title="Remove branch"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                      {b.code && <p className="text-[11px] text-slate-400 font-mono">Ref Code: {b.code}</p>}
                      {b.address && <p className="text-xs text-slate-600 mt-2">{b.address}</p>}
                      {b.phone && <p className="text-[11px] text-slate-500 mt-1 flex items-center gap-1"><Phone className="w-3 h-3" /> {b.phone}</p>}
                    </div>
                    <div className="border-t border-slate-200/80 pt-2 flex items-center justify-between text-xs text-slate-500">
                      <span className="flex items-center gap-1 font-medium">
                        <Users className="w-3.5 h-3.5 text-slate-400" />
                        {b.employee_count || 0} assigned employee{(b.employee_count || 0) === 1 ? "" : "s"}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* TAB 5: PLATFORM LOGS */}
        {tab === "activity" && (
          <div className="bg-white rounded-3xl p-6 shadow-premium ring-1 ring-slate-200">
            <div className="flex items-center gap-2 mb-4">
              <Activity className="w-4 h-4 text-slate-400" />
              <h3 className="text-sm font-bold text-slate-900">Platform Activity Audit Trail</h3>
            </div>
            {activityLoading ? (
              <div className="flex items-center justify-center py-10 text-slate-400">
                <Loader2 className="w-5 h-5 animate-spin" />
              </div>
            ) : !activity || activity.length === 0 ? (
              <p className="text-sm text-slate-400 py-8 text-center">No platform activity recorded for this company yet.</p>
            ) : (
              <ul className="space-y-1">
                {activity.map((log) => (
                  <li key={log.id} className="flex items-start gap-3 py-2.5 px-2 rounded-xl hover:bg-slate-50">
                    <div className={clsx("w-7 h-7 rounded-lg flex items-center justify-center shrink-0 mt-0.5", actionColor(log.action))}>
                      <Clock className="w-3.5 h-3.5" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm text-slate-900">
                        <span className="font-semibold">{log.actor_name}</span> — {actionLabel(log.action)}
                      </p>
                      <p className="text-[11px] text-slate-400">{new Date(log.created_at).toLocaleString()}</p>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </div>
    </AppShell>
  );
}
