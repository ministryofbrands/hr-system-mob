"use client";

import { useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import {
  Building2, MapPin, IdCard, Briefcase, Clock, CalendarDays, CalendarOff,
  Plus, Trash2, Loader2, Pencil, X, Check, RotateCcw, Upload, Lock, Shield,
} from "lucide-react";
import AppShell from "@/components/AppShell";
import EmptyState from "@/components/ui/EmptyState";
import { SkeletonTable } from "@/components/ui/Skeleton";
import { useToast } from "@/components/ui/Toast";
import { useStore } from "@/lib/store";
import { csrfHeaders, csrfHeadersForm } from "@/lib/csrf-client";
import BrandColorPicker, { ThemeBuilder, type BrandPalette, DEFAULT_PALETTE } from "@/components/ui/BrandColorPicker";
import WhatsAppConfigCard from "@/components/WhatsAppConfigCard";
import { parseBrandColor } from "@/lib/theme";
import clsx from "clsx";

const OfficeLocationPicker = dynamic(() => import("@/components/OfficeLocationPicker"), {
  ssr: false,
  loading: () => (
    <div className="w-full h-80 rounded-2xl bg-slate-100 flex flex-col items-center justify-center text-slate-400 gap-2 border border-slate-200">
      <Loader2 className="w-6 h-6 animate-spin text-blue-600" />
      <p className="text-xs font-semibold text-slate-600">Loading Interactive Office Map Canvas...</p>
    </div>
  ),
});

type FieldKind = "string" | "number" | "boolean" | "date" | "time";
type FieldDef = { key: string; label: string; kind: FieldKind; placeholder?: string };

type ListTabConfig = {
  key: string;
  endpoint: string; // matches the [entity] segment in /api/company-settings/[entity]
  label: string;
  icon: typeof Building2;
  titleField: string; // which field to show as the row's primary label
  fields: FieldDef[];
  softDelete: boolean;
};

const TABS: ListTabConfig[] = [
  {
    key: "departments", endpoint: "departments", label: "Departments", icon: Building2, titleField: "name", softDelete: true,
    fields: [
      { key: "name", label: "Name", kind: "string", placeholder: "e.g. Engineering" },
      { key: "description", label: "Description", kind: "string", placeholder: "Optional" },
    ],
  },
  {
    key: "branches", endpoint: "branches", label: "Branches / Locations", icon: MapPin, titleField: "name", softDelete: true,
    fields: [
      { key: "name", label: "Name", kind: "string", placeholder: "e.g. Colombo HQ" },
      { key: "city", label: "City", kind: "string", placeholder: "e.g. Colombo" },
      { key: "address", label: "Address", kind: "string", placeholder: "Optional" },
    ],
  },
  {
    key: "designations", endpoint: "designations", label: "Designations", icon: IdCard, titleField: "title", softDelete: true,
    fields: [
      { key: "title", label: "Title", kind: "string", placeholder: "e.g. Senior Software Engineer" },
      { key: "department", label: "Department", kind: "string", placeholder: "Optional" },
    ],
  },
  {
    key: "employment-types", endpoint: "employment-types", label: "Employment Types", icon: Briefcase, titleField: "name", softDelete: true,
    fields: [
      { key: "name", label: "Display name", kind: "string", placeholder: "e.g. Full-time" },
      { key: "code", label: "Code", kind: "string", placeholder: "e.g. full_time" },
    ],
  },
  {
    key: "work-shifts", endpoint: "work-shifts", label: "Work Shifts", icon: Clock, titleField: "name", softDelete: true,
    fields: [
      { key: "name", label: "Name", kind: "string", placeholder: "e.g. Morning Shift" },
      { key: "start_time", label: "Start time", kind: "time" },
      { key: "end_time", label: "End time", kind: "time" },
      { key: "grace_minutes", label: "Grace (minutes)", kind: "number", placeholder: "0" },
    ],
  },
  {
    key: "holidays", endpoint: "holidays", label: "Holidays", icon: CalendarDays, titleField: "name", softDelete: false,
    fields: [
      { key: "name", label: "Name", kind: "string", placeholder: "e.g. Independence Day" },
      { key: "date", label: "Date", kind: "date" },
      { key: "recurring_annually", label: "Repeats every year", kind: "boolean" },
      { key: "notes", label: "Notes", kind: "string", placeholder: "Optional" },
    ],
  },
  {
    key: "leave-types", endpoint: "leave-types", label: "Leave Types", icon: CalendarOff, titleField: "name", softDelete: true,
    fields: [
      { key: "name", label: "Name", kind: "string", placeholder: "e.g. Study Leave" },
      { key: "default_annual_days", label: "Default days / year", kind: "number", placeholder: "0" },
      { key: "paid", label: "Paid", kind: "boolean" },
      { key: "requires_approval", label: "Requires approval", kind: "boolean" },
    ],
  },
];

type Row = Record<string, unknown> & { id: string; active?: boolean };

function emptyDraft(fields: FieldDef[]): Record<string, unknown> {
  const draft: Record<string, unknown> = {};
  for (const f of fields) draft[f.key] = f.kind === "boolean" ? true : f.kind === "number" ? 0 : "";
  return draft;
}

function FieldInput({ field, value, onChange }: { field: FieldDef; value: unknown; onChange: (v: unknown) => void }) {
  if (field.kind === "boolean") {
    return (
      <label className="flex items-center gap-2 text-xs text-slate-600">
        <input type="checkbox" checked={!!value} onChange={(e) => onChange(e.target.checked)} className="rounded border-slate-300" />
        {field.label}
      </label>
    );
  }
  return (
    <div>
      <label className="text-[11px] text-slate-500 pl-1">{field.label}</label>
      <input
        type={field.kind === "number" ? "number" : field.kind === "date" ? "date" : field.kind === "time" ? "time" : "text"}
        value={String(value ?? "")}
        placeholder={field.placeholder}
        onChange={(e) => onChange(field.kind === "number" ? Number(e.target.value) : e.target.value)}
        className="w-full text-sm border border-slate-200 rounded-xl px-3 py-2 outline-none focus:border-blue-400"
      />
    </div>
  );
}

function ListManager({ config, canWrite }: { config: ListTabConfig; canWrite: boolean }) {
  const { toast } = useToast();
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [draft, setDraft] = useState<Record<string, unknown>>(emptyDraft(config.fields));
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState<Record<string, unknown>>({});
  const [busy, setBusy] = useState(false);
  const [showInactive, setShowInactive] = useState(false);

  async function load() {
    setLoading(true);
    const res = await fetch(`/api/company-settings/${config.endpoint}`, { credentials: "include" });
    if (res.ok) setRows((await res.json()).items || []);
    setLoading(false);
  }
  useEffect(() => { load(); }, [config.endpoint]); // eslint-disable-line react-hooks/exhaustive-deps

  async function handleCreate() {
    setBusy(true);
    const res = await fetch(`/api/company-settings/${config.endpoint}`, {
      method: "POST",
      credentials: "include",
      headers: csrfHeaders(),
      body: JSON.stringify(draft),
    });
    const data = await res.json();
    setBusy(false);
    if (!res.ok) { toast({ variant: "error", title: "Could not add item", description: data.error }); return; }
    toast({ variant: "success", title: `${config.label.replace(/s$/, "")} added` });
    setDraft(emptyDraft(config.fields));
    setCreating(false);
    load();
  }

  async function handleSaveEdit(id: string) {
    setBusy(true);
    const res = await fetch(`/api/company-settings/${config.endpoint}`, {
      method: "PATCH",
      credentials: "include",
      headers: csrfHeaders(),
      body: JSON.stringify({ id, ...editDraft }),
    });
    const data = await res.json();
    setBusy(false);
    if (!res.ok) { toast({ variant: "error", title: "Could not save changes", description: data.error }); return; }
    toast({ variant: "success", title: "Changes saved" });
    setEditingId(null);
    load();
  }

  async function handleDeactivate(id: string) {
    setBusy(true);
    const res = await fetch(`/api/company-settings/${config.endpoint}?id=${id}`, {
      method: "DELETE",
      credentials: "include",
      headers: csrfHeaders(),
    });
    setBusy(false);
    if (!res.ok) { toast({ variant: "error", title: "Could not remove item" }); return; }
    toast({ variant: "success", title: config.softDelete ? "Deactivated" : "Removed" });
    load();
  }

  async function handleReactivate(id: string) {
    setBusy(true);
    const res = await fetch(`/api/company-settings/${config.endpoint}`, {
      method: "PATCH",
      credentials: "include",
      headers: csrfHeaders(),
      body: JSON.stringify({ id, active: true }),
    });
    setBusy(false);
    if (!res.ok) { toast({ variant: "error", title: "Could not reactivate" }); return; }
    toast({ variant: "success", title: "Reactivated" });
    load();
  }

  const visibleRows = rows.filter((r) => showInactive || r.active !== false);

  return (
    <div className="bg-white rounded-3xl p-6 shadow-premium ring-1 ring-slate-200">
      <div className="flex items-center justify-between gap-3 mb-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-blue-50 flex items-center justify-center shrink-0">
            <config.icon className="w-4.5 h-4.5 text-blue-600" />
          </div>
          <div>
            <p className="text-sm font-medium text-slate-900">{config.label}</p>
            <p className="text-xs text-slate-500 mt-0.5">{rows.length} item{rows.length === 1 ? "" : "s"}</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {config.softDelete && (
            <label className="flex items-center gap-1.5 text-[11px] text-slate-500">
              <input type="checkbox" checked={showInactive} onChange={(e) => setShowInactive(e.target.checked)} className="rounded border-slate-300" />
              Show inactive
            </label>
          )}
          {canWrite && !creating && (
            <button
              onClick={() => setCreating(true)}
              className="btn-press inline-flex items-center gap-1.5 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-full px-3.5 py-2"
            >
              <Plus className="w-3.5 h-3.5" />
              Add
            </button>
          )}
        </div>
      </div>

      {creating && (
        <div className="mb-4 p-4 rounded-2xl border border-blue-100 bg-blue-50/40 space-y-3">
          <div className="grid grid-cols-2 gap-3">
            {config.fields.map((f) => (
              <div key={f.key} className={f.kind === "boolean" ? "col-span-2" : ""}>
                <FieldInput field={f} value={draft[f.key]} onChange={(v) => setDraft((d) => ({ ...d, [f.key]: v }))} />
              </div>
            ))}
          </div>
          <div className="flex items-center gap-2">
            <button disabled={busy} onClick={handleCreate} className="btn-press inline-flex items-center gap-1.5 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-full px-3.5 py-2 disabled:opacity-60">
              {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
              Save
            </button>
            <button onClick={() => { setCreating(false); setDraft(emptyDraft(config.fields)); }} className="text-xs font-medium text-slate-500 hover:text-slate-700 px-2">
              Cancel
            </button>
          </div>
        </div>
      )}

      {loading ? (
        <SkeletonTable rows={4} />
      ) : visibleRows.length === 0 ? (
        <EmptyState icon={config.icon} title={`No ${config.label.toLowerCase()} yet`} description={canWrite ? "Add one to get started." : undefined} compact />
      ) : (
        <div className="space-y-2">
          {visibleRows.map((row) => {
            const isEditing = editingId === row.id;
            return (
              <div key={row.id} className={clsx("rounded-xl border px-3 py-2.5", row.active === false ? "border-slate-100 bg-slate-50" : "border-slate-200")}>
                {isEditing ? (
                  <div className="space-y-3">
                    <div className="grid grid-cols-2 gap-3">
                      {config.fields.map((f) => (
                        <div key={f.key} className={f.kind === "boolean" ? "col-span-2" : ""}>
                          <FieldInput field={f} value={editDraft[f.key]} onChange={(v) => setEditDraft((d) => ({ ...d, [f.key]: v }))} />
                        </div>
                      ))}
                    </div>
                    <div className="flex items-center gap-2">
                      <button disabled={busy} onClick={() => handleSaveEdit(row.id)} className="btn-press inline-flex items-center gap-1 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-full px-3 py-1.5">
                        <Check className="w-3 h-3" /> Save
                      </button>
                      <button onClick={() => setEditingId(null)} className="text-xs text-slate-500 hover:text-slate-700 px-2">Cancel</button>
                    </div>
                  </div>
                ) : (
                  <div className="flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-slate-900 flex items-center gap-2">
                        {String(row[config.titleField] ?? "")}
                        {row.active === false && <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-full bg-slate-200 text-slate-500">Inactive</span>}
                      </p>
                      <p className="text-[11px] text-slate-500 truncate">
                        {config.fields
                          .filter((f) => f.key !== config.titleField && row[f.key] !== undefined && row[f.key] !== "" && f.kind !== "boolean")
                          .map((f) => String(row[f.key]))
                          .join(" · ")}
                      </p>
                    </div>
                    {canWrite && (
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          onClick={() => { setEditingId(row.id); setEditDraft(Object.fromEntries(config.fields.map((f) => [f.key, row[f.key]]))); }}
                          className="w-7 h-7 rounded-full hover:bg-slate-100 flex items-center justify-center"
                          title="Edit"
                        >
                          <Pencil className="w-3.5 h-3.5 text-slate-500" />
                        </button>
                        {row.active === false ? (
                          <button onClick={() => handleReactivate(row.id)} className="w-7 h-7 rounded-full hover:bg-slate-100 flex items-center justify-center" title="Reactivate">
                            <RotateCcw className="w-3.5 h-3.5 text-emerald-600" />
                          </button>
                        ) : (
                          <button onClick={() => handleDeactivate(row.id)} className="w-7 h-7 rounded-full hover:bg-red-50 flex items-center justify-center" title={config.softDelete ? "Deactivate" : "Remove"}>
                            <Trash2 className="w-3.5 h-3.5 text-red-500" />
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

type CompanyProfile = {
  name: string; legal_name: string; registration_number: string; industry: string;
  website: string; support_email: string; phone: string; address: string; logo_url: string;
  brand_color?: string;
  office_name?: string;
  office_lat?: number;
  office_lng?: number;
  geofence_radius_meters?: number;
  active_modules?: Record<string, any>;
};

function ProfilePanel({ canWrite }: { canWrite: boolean }) {
  const { toast } = useToast();
  const { profile: userProfile, refreshProfile } = useStore();
  const [profile, setProfile] = useState<CompanyProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [palette, setPalette] = useState<BrandPalette>(DEFAULT_PALETTE);
  const fileInputRef = useRef<HTMLInputElement>(null);

  async function load() {
    setLoading(true);
    const res = await fetch("/api/company-settings/profile", { credentials: "include" });
    if (res.ok) {
      const data = (await res.json()).profile;
      setProfile(data);
      // Parse stored palette (may be JSON or legacy hex)
      if (data?.brand_color) setPalette(parseBrandColor(data.brand_color));
    }
    setLoading(false);
  }
  useEffect(() => { load(); }, []);

  async function handleLogoChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file || !profile) return;
    setUploadingLogo(true);
    const form = new FormData();
    form.append("file", file);
    const res = await fetch("/api/company-settings/logo", {
      method: "POST",
      credentials: "include",
      headers: csrfHeadersForm(),
      body: form,
    });
    const data = await res.json();
    setUploadingLogo(false);
    if (!res.ok) { toast({ variant: "error", title: "Could not upload logo", description: data.error }); return; }
    setProfile({ ...profile, logo_url: data.logoUrl });
    toast({ variant: "success", title: "Logo updated" });
    if (fileInputRef.current) fileInputRef.current.value = "";
  }

  async function handleSave() {
    if (!profile) return;
    setSaving(true);
    // Serialize full palette into brand_color as JSON
    const res = await fetch("/api/company-settings/profile", {
      method: "PUT",
      credentials: "include",
      headers: csrfHeaders(),
      body: JSON.stringify({ ...profile, brand_color: JSON.stringify(palette) }),
    });
    const data = await res.json();
    setSaving(false);
    if (!res.ok) { toast({ variant: "error", title: "Could not save", description: data.error }); return; }
    await refreshProfile();
    toast({ variant: "success", title: "Company profile & theme saved!" });
  }

  if (loading || !profile) {
    return (
      <div className="bg-white rounded-3xl p-6 shadow-premium ring-1 ring-slate-200 flex justify-center py-10">
        <Loader2 className="w-5 h-5 animate-spin text-slate-500" />
      </div>
    );
  }

  type TextProfileKey = Exclude<keyof CompanyProfile, "active_modules">;
  const FIELDS: { key: TextProfileKey; label: string; placeholder?: string }[] = [
    { key: "name", label: "Company name" },
    { key: "legal_name", label: "Legal name" },
    { key: "registration_number", label: "Registration number" },
    { key: "industry", label: "Industry" },
    { key: "website", label: "Website", placeholder: "https://" },
    { key: "support_email", label: "Support email" },
    { key: "phone", label: "Phone" },
    { key: "address", label: "Address" },
  ];

  return (
    <div className="bg-white rounded-3xl p-6 shadow-premium ring-1 ring-slate-200 max-w-2xl">
      <div className="flex items-center justify-between gap-4 mb-6 pb-4 border-b border-slate-100 flex-wrap">
        <div className="flex items-center gap-3">
          <div className="relative shrink-0">
            {profile.logo_url ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={profile.logo_url} alt="Company Logo" className="w-14 h-14 rounded-2xl object-cover ring-2 ring-slate-200 shadow-sm" />
            ) : (
              <div className="w-14 h-14 rounded-2xl bg-slate-100 flex items-center justify-center ring-1 ring-slate-200">
                <Building2 className="w-7 h-7 text-slate-500" />
              </div>
            )}
          </div>
          <div>
            <p className="text-base font-bold text-slate-900">Company Profile &amp; Logo</p>
            <p className="text-xs text-slate-500 mt-0.5">
              Upload your company logo (PNG, JPG, WebP, SVG up to 20MB)
            </p>
          </div>
        </div>

        {canWrite && (
          <div className="flex items-center gap-2">
            <button
              onClick={() => fileInputRef.current?.click()}
              disabled={uploadingLogo}
              type="button"
              className="flex items-center gap-2 bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold px-4 py-2.5 rounded-xl transition-all duration-150 shadow-sm disabled:opacity-50"
            >
              {uploadingLogo ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
              {profile.logo_url ? "Replace Logo" : "Upload Logo"}
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp,image/svg+xml"
              onChange={handleLogoChange}
              className="hidden"
            />
          </div>
        )}
      </div>
      <div className="grid grid-cols-2 gap-3">
        {FIELDS.map((f) => (
          <div key={f.key} className={f.key === "address" ? "col-span-2" : ""}>
            <label className="text-[11px] text-slate-500 pl-1">{f.label}</label>
            <input
              disabled={!canWrite}
              value={(profile[f.key] as string) ?? ""}
              placeholder={f.placeholder}
              onChange={(e) => setProfile({ ...profile, [f.key]: e.target.value })}
              className="w-full text-sm border border-slate-200 rounded-xl px-3 py-2.5 outline-none focus:border-blue-400 disabled:bg-slate-50 disabled:text-slate-500"
            />
          </div>
        ))}
      </div>

      {/* Office Map Location & Geofencing Settings */}
      <div className="mt-6 border-t border-slate-100 pt-5 space-y-4 bg-blue-50/70 p-5 rounded-2xl border border-blue-100">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <div>
            <h4 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <span>🏢</span> Office Map Location &amp; Geofence Perimeter
            </h4>
            <p className="text-xs text-slate-500 mt-0.5">
              Defines the official office coordinates. Employees checking in outside this perimeter trigger an instant alert to HR.
            </p>
          </div>
          {!(userProfile.role === "super_admin" || (userProfile as any)?.isPlatformAdmin || !userProfile?.company) && (
            <span className="text-[11px] bg-amber-100 text-amber-900 border border-amber-300 font-bold px-3 py-1 rounded-full flex items-center gap-1.5 shadow-2xs">
              <Lock className="w-3 h-3 text-amber-700" /> Locked (System Administrator Only)
            </span>
          )}
        </div>

        <OfficeLocationPicker
          value={{
            office_name: profile.office_name,
            office_lat: profile.office_lat,
            office_lng: profile.office_lng,
            geofence_radius_meters: profile.geofence_radius_meters,
            address: profile.address,
          }}
          onChange={(patch) => setProfile((prev) => (prev ? { ...prev, ...patch } : null))}
          canWrite={canWrite && (userProfile.role === "super_admin" || (userProfile as any)?.isPlatformAdmin || !userProfile?.company)}
        />
      </div>

      <div className="mt-6 border-t border-slate-100 pt-5 space-y-6">
        {/* Full Theme Builder — all 6 color slots + presets */}
        {canWrite ? (
          <ThemeBuilder value={palette} onChange={setPalette} />
        ) : (
          <BrandColorPicker
            value={profile.brand_color || "#2563EB"}
            onChange={() => {}}
            label="Company Primary Theme Color"
          />
        )}
        {!userProfile.company && (
          <div>
            <div className="flex items-center gap-2 mb-2">
              <label className="text-sm font-semibold text-slate-900">Module Access Control</label>
              <span className="text-[11px] bg-amber-50 text-amber-700 border border-amber-200 px-2 py-0.5 rounded-full font-medium">Developer Super Admin Only</span>
            </div>
            <p className="text-xs text-slate-500 mb-4">Toggle modules on or off for this company. Disabled modules will be hidden from all users' sidebar and become inaccessible.</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {[
                { key: "employees", label: "Employee Directory", description: "Employee management & records", icon: "👥" },
                { key: "attendance", label: "Attendance Tracking", description: "Check-in, check-out, shifts", icon: "🕐" },
                { key: "leave", label: "Leave Management", description: "Requests, approvals, balances", icon: "🌴" },
                { key: "payroll", label: "Payroll & Payslips", description: "Payslips, salary processing, deductions", icon: "💰" },
                { key: "salary_tax", label: "Salary & Tax", description: "Base salary management & tax rules", icon: "🏛️" },
                { key: "performance", label: "Performance & Goals", description: "Reviews, KPIs, goal tracking", icon: "📈" },
                { key: "recruitment", label: "Recruitment", description: "Job postings, candidates, hiring pipeline", icon: "🎯" },
                { key: "onboarding", label: "Onboarding", description: "New employee setup workflows", icon: "🚀" },
                { key: "offboarding", label: "Offboarding", description: "Exit workflows, final settlements", icon: "🚪" },
                { key: "reports", label: "Analytics & Reports", description: "Dashboards, reports, insights", icon: "📊" },
              ].map(({ key, label, description, icon }) => {
                const active = profile.active_modules?.[key] !== false;
                return (
                  <button
                    key={key}
                    type="button"
                    disabled={!canWrite}
                    onClick={() => canWrite && setProfile({
                      ...profile,
                      active_modules: {
                        attendance: true, leave: true, payroll: true, performance: true,
                        recruitment: true, onboarding: true, offboarding: true, reports: true,
                        ...(profile.active_modules || {}),
                        [key]: !active,
                      }
                    })}
                    className={clsx(
                      "flex items-start gap-3 text-left p-3.5 rounded-2xl border-2 transition-all duration-150 w-full",
                      active ? "bg-emerald-50 border-emerald-300" : "bg-slate-50 border-slate-200 opacity-60",
                      canWrite ? "cursor-pointer hover:opacity-90" : "cursor-default"
                    )}
                  >
                    <span className="text-xl shrink-0 mt-0.5">{icon}</span>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <span className={clsx("text-sm font-semibold", active ? "text-slate-900" : "text-slate-500 line-through")}>{label}</span>
                        <span className={clsx(
                          "shrink-0 text-[10px] font-bold px-2 py-0.5 rounded-full border",
                          active ? "bg-emerald-100 text-emerald-700 border-emerald-300" : "bg-slate-100 text-slate-500 border-slate-300"
                        )}>{active ? "ON" : "OFF"}</span>
                      </div>
                      <p className="text-[11px] text-slate-500 mt-0.5">{description}</p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>
      {canWrite && (
        <button
          disabled={saving}
          onClick={handleSave}
          className="btn-press mt-5 inline-flex items-center gap-2 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-full px-4 py-2.5 disabled:opacity-60"
        >
          {saving && <Loader2 className="w-4 h-4 animate-spin" />}
          Save changes
        </button>
      )}
    </div>
  );
}

export default function CompanySettingsPage() {
  const { profile } = useStore();
  const isCompanyAdmin = profile.role === "super_admin" || profile.role === "hr_director" || profile.role === "hr_admin";
  const [tab, setTab] = useState("profile");

  if (!isCompanyAdmin) {
    return (
      <AppShell>
        <div className="bg-white rounded-3xl p-10 shadow-premium ring-1 ring-slate-200">
          <EmptyState
            icon={Building2}
            title="Super Admin access only"
            description="Company Settings is restricted to Super Admin accounts. Contact your Super Admin if you need something changed here."
          />
        </div>
      </AppShell>
    );
  }

  return (
    <AppShell>
      <div className="bg-white rounded-3xl p-6 shadow-premium ring-1 ring-slate-200 flex items-center gap-4">
        <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-slate-700 to-slate-900 flex items-center justify-center shrink-0 shadow-[0_3px_8px_-2px_rgba(15,23,42,0.12)]">
          <Building2 className="w-5 h-5 text-white" />
        </div>
        <div>
          <p className="text-lg font-bold text-slate-900">Company Settings</p>
          <p className="text-sm text-slate-500">Company profile, departments, branches, and org-wide reference lists</p>
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        <button
          onClick={() => setTab("profile")}
          className={clsx(
            "text-xs font-semibold px-3.5 py-2 rounded-full transition-colors",
            tab === "profile" ? "bg-slate-900 text-white" : "bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50"
          )}
        >
          Company Profile
        </button>
        <button
          onClick={() => setTab("whatsapp")}
          className={clsx(
            "text-xs font-semibold px-3.5 py-2 rounded-full transition-colors flex items-center gap-1.5",
            tab === "whatsapp" ? "bg-emerald-600 text-white" : "bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50"
          )}
        >
          <span>💬</span> WhatsApp Cloud API
        </button>
        {TABS.map((t) => (
          <button
            key={t.key}
            onClick={() => setTab(t.key)}
            className={clsx(
              "text-xs font-semibold px-3.5 py-2 rounded-full transition-colors",
              tab === t.key ? "bg-slate-900 text-white" : "bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50"
            )}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === "profile" ? (
        <ProfilePanel canWrite={true} />
      ) : tab === "whatsapp" ? (
        <WhatsAppConfigCard />
      ) : (
        <ListManager config={TABS.find((t) => t.key === tab)!} canWrite={true} />
      )}
    </AppShell>
  );
}
