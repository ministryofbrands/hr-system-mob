"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  UserCog, Check, ShieldCheck, Camera, Loader2, GraduationCap, Wallet, ArrowRight, Phone, Mail,
  FileText, Landmark, Upload, Trash2, X, AlertCircle, Building2, CreditCard, Lock
} from "lucide-react";
import AppShell from "@/components/AppShell";
import { useStore } from "@/lib/store";
import clsx from "clsx";

type EducationAdjustment = { id: string; qualification: string; adjustment_percentage: number; description: string | null };

const ROLE_LABEL: Record<string, string> = {
  super_admin: "Super Administrator",
  system_admin: "System Administrator",
  hr_director: "HR Director",
  hr_admin: "HR Admin",
  accountant: "Accountant",
  employee: "Employee",
  admin: "Administrator",
  hr: "HR Manager",
};

export default function ProfilePage() {
  const { profile, payslips, updateProfile, uploadAvatar } = useStore();

  const canViewSalary =
    ["super_admin", "system_admin", "hr_director", "hr_admin"].includes(profile.role) ||
    (profile as any)?.isPlatformAdmin;
  const canSetSalary =
    ["super_admin", "system_admin"].includes(profile.role) ||
    (profile as any)?.isPlatformAdmin;
  const isHrOrAdmin = ["hr_admin", "hr_director", "super_admin", "system_admin"].includes(profile.role);

  const [form, setForm] = useState({
    name: profile.name,
    title: profile.title,
    department: profile.department,
    phone: profile.phone,
    passportNumber: profile.passportNumber || "",
    nicNumber: profile.nicNumber || "",
    dateOfBirth: profile.dateOfBirth || "",
  });
  const [saved, setSaved] = useState(false);
  const [editingSalary, setEditingSalary] = useState(false);
  const [salaryInput, setSalaryInput] = useState("");
  const [savingSalary, setSavingSalary] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [avatarError, setAvatarError] = useState("");
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Personal File Modal State
  const [personalFileModalOpen, setPersonalFileModalOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<"personal" | "statutory" | "bank" | "documents">("personal");
  const [loadingPersonalFile, setLoadingPersonalFile] = useState(false);
  const [savingPersonalFile, setSavingPersonalFile] = useState(false);
  const [personalFileError, setPersonalFileError] = useState("");
  const [personalFileSaved, setPersonalFileSaved] = useState(false);

  const [personalForm, setPersonalForm] = useState({
    dob: "",
    gender: "",
    maritalStatus: "single",
    bloodGroup: "",
    permanentAddress: "",
    emergencyContactPerson: "",
    emergencyContactPhone: "",
    bankName: "",
    bankAccountNo: "",
    bankBranch: "",
    epfNumber: "",
    etfNumber: "",
    tinNumber: "",
    passportNumber: "",
    nicNumber: "",
    phone: "",
  });

  const [documents, setDocuments] = useState<any[]>([]);
  const [uploadingDoc, setUploadingDoc] = useState(false);
  const [newDocName, setNewDocName] = useState("");
  const [newDocCategory, setNewDocCategory] = useState("Other");
  const [newDocUrl, setNewDocUrl] = useState("");

  const [adjustments, setAdjustments] = useState<EducationAdjustment[]>([]);
  useEffect(() => {
    fetch("/api/education-adjustments", { credentials: "include" })
      .then((r) => (r.ok ? r.json() : { adjustments: [] }))
      .then((d) => setAdjustments(d.adjustments || []))
      .catch(() => {});
  }, []);
  const ownAdjustment = adjustments.find((a) => a.qualification === profile.educationQualification);
  const qualificationAllowance =
    ownAdjustment && profile.baseSalary ? Math.round(((profile.baseSalary * ownAdjustment.adjustment_percentage) / 100) * 100) / 100 : null;

  const latestPayslip = payslips[0];

  useEffect(() => {
    setForm({
      name: profile.name,
      title: profile.title,
      department: profile.department,
      phone: profile.phone,
      passportNumber: profile.passportNumber || "",
      nicNumber: profile.nicNumber || "",
      dateOfBirth: profile.dateOfBirth || "",
    });
  }, [profile.name, profile.title, profile.department, profile.phone, profile.passportNumber, profile.nicNumber, profile.dateOfBirth]);

  const fetchPersonalFile = async () => {
    if (!profile.id) return;
    setLoadingPersonalFile(true);
    setPersonalFileError("");
    try {
      const res = await fetch(`/api/employees/${profile.id}/personal-file`, { credentials: "include" });
      if (res.ok) {
        const data = await res.json();
        const pf = data.personalFile || {};
        setPersonalForm({
          dob: pf.dob || "",
          gender: pf.gender || "",
          maritalStatus: pf.marital_status || "single",
          bloodGroup: pf.blood_group || "",
          permanentAddress: pf.permanent_address || "",
          emergencyContactPerson: pf.emergency_contact_person || "",
          emergencyContactPhone: pf.emergency_contact_phone || "",
          bankName: pf.bank_name || "",
          bankAccountNo: pf.bank_account_no || "",
          bankBranch: pf.bank_branch || "",
          epfNumber: pf.epf_number || "",
          etfNumber: pf.etf_number || "",
          tinNumber: pf.tin_number || "",
          passportNumber: pf.passport_number || "",
          nicNumber: pf.nic_number || "",
          phone: pf.phone || "",
        });
        setDocuments(data.documents || []);
      }
    } catch (err: any) {
      setPersonalFileError(err?.message || "Failed to load personal file");
    } finally {
      setLoadingPersonalFile(false);
    }
  };

  const handleOpenPersonalFileModal = () => {
    setPersonalFileModalOpen(true);
    fetchPersonalFile();
  };

  const handleSavePersonalFile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile.id) return;
    setSavingPersonalFile(true);
    setPersonalFileError("");
    try {
      const res = await fetch(`/api/employees/${profile.id}/personal-file`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(personalForm),
        credentials: "include",
      });
      if (res.ok) {
        setPersonalFileSaved(true);
        setTimeout(() => setPersonalFileSaved(false), 2500);
        updateProfile({
          phone: personalForm.phone,
          nicNumber: personalForm.nicNumber,
          passportNumber: personalForm.passportNumber,
          dateOfBirth: personalForm.dob,
        });
      } else {
        const err = await res.json();
        setPersonalFileError(err.error || "Failed to save personal details");
      }
    } catch (err: any) {
      setPersonalFileError(err?.message || "Internal server error");
    } finally {
      setSavingPersonalFile(false);
    }
  };

  const handleUploadDocument = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newDocName || !newDocUrl || !profile.id) return;
    setUploadingDoc(true);
    try {
      const res = await fetch(`/api/employees/${profile.id}/documents`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          documentName: newDocName,
          documentCategory: newDocCategory,
          fileUrl: newDocUrl,
        }),
        credentials: "include",
      });
      if (res.ok) {
        const data = await res.json();
        setDocuments([data.document, ...documents]);
        setNewDocName("");
        setNewDocUrl("");
      }
    } catch (err) {
      console.error("Failed to upload document:", err);
    } finally {
      setUploadingDoc(false);
    }
  };

  const handleDeleteDocument = async (docId: string) => {
    if (!profile.id || !confirm("Are you sure you want to delete this document?")) return;
    try {
      const res = await fetch(`/api/employees/${profile.id}/documents?docId=${docId}`, {
        method: "DELETE",
        credentials: "include",
      });
      if (res.ok) {
        setDocuments(documents.filter((d) => d.id !== docId));
      }
    } catch (err) {
      console.error("Failed to delete document:", err);
    }
  };

  const initials = form.name.split(" ").map((p) => p[0]).slice(0, 2).join("").toUpperCase();
  const dirty =
    JSON.stringify(form) !==
    JSON.stringify({
      name: profile.name,
      title: profile.title,
      department: profile.department,
      phone: profile.phone,
      passportNumber: profile.passportNumber || "",
      nicNumber: profile.nicNumber || "",
      dateOfBirth: profile.dateOfBirth || "",
    });

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    await updateProfile({ ...form, dateOfBirth: form.dateOfBirth || null });
    setSaved(true);
    setTimeout(() => setSaved(false), 2500);
  }

  async function handleAvatarChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setAvatarError("");
    setUploading(true);
    const res = await uploadAvatar(file);
    setUploading(false);
    if (!res.ok) setAvatarError(res.error || "Could not upload photo");
    if (fileInputRef.current) fileInputRef.current.value = "";
  }

  return (
    <AppShell>
      <div className="space-y-5 w-full pb-6">
        {/* Profile Header Card */}
        <div className="bg-white rounded-xl border border-slate-200/90 p-6 shadow-[0_2px_12px_-3px_rgba(15,23,42,0.08),0_1px_4px_-1px_rgba(15,23,42,0.04)]">
          <div className="flex items-center justify-between gap-5 flex-wrap">
            <div className="flex items-center gap-4 flex-wrap">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={uploading}
                className="relative w-16 h-16 rounded-xl bg-slate-100 border border-slate-200 flex items-center justify-center text-slate-700 text-xl font-semibold shrink-0 overflow-hidden group cursor-pointer"
                title="Change photo"
              >
                {profile.avatarUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={profile.avatarUrl} alt={profile.name} className="w-full h-full object-cover" />
                ) : (
                  initials
                )}
                <span className="absolute inset-0 bg-slate-900/0 group-hover:bg-slate-900/40 flex items-center justify-center transition-colors duration-150">
                  {uploading ? <Loader2 className="w-4 h-4 text-white animate-spin" /> : <Camera className="w-4 h-4 text-white opacity-0 group-hover:opacity-100 transition-opacity duration-150" />}
                </span>
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/png,image/jpeg,image/jpg,image/webp,image/gif,image/avif,image/heic,image/heif"
                className="hidden"
                onChange={handleAvatarChange}
              />
              <div className="min-w-0">
                <h1 className="text-lg font-semibold text-slate-900">{profile.name}</h1>
                <p className="text-xs text-slate-500 mt-0.5">{profile.title} · {profile.department}</p>
                <div className="flex items-center gap-2 flex-wrap mt-2.5">
                  <span className="inline-flex items-center text-[11px] font-mono font-medium bg-slate-100 text-slate-700 border border-slate-200 rounded-md px-2.5 py-0.5 uppercase">
                    {(profile as any).employeeCode || (profile as any).employee_code || "MOB-EMP-1001"}
                  </span>
                  <span className="inline-flex items-center gap-1 text-[11px] font-medium bg-slate-50 text-slate-700 border border-slate-200 rounded-md px-2.5 py-0.5">
                    <ShieldCheck className="w-3 h-3 text-slate-500" /> {ROLE_LABEL[profile.role] || profile.role}
                  </span>
                  {profile.email && (
                    <span className="inline-flex items-center gap-1 text-[11px] text-slate-600 bg-slate-50 border border-slate-200 rounded-md px-2.5 py-0.5">
                      <Mail className="w-3 h-3 text-slate-400" /> {profile.email}
                    </span>
                  )}
                  {profile.phone && (
                    <span className="inline-flex items-center gap-1 text-[11px] text-slate-600 bg-slate-50 border border-slate-200 rounded-md px-2.5 py-0.5">
                      <Phone className="w-3 h-3 text-slate-400" /> {profile.phone}
                    </span>
                  )}
                </div>
                {avatarError && <p className="text-xs text-rose-600 mt-2">{avatarError}</p>}
              </div>
            </div>

            <button
              onClick={handleOpenPersonalFileModal}
              className="bg-slate-800 hover:bg-slate-700 text-white font-medium text-xs px-4 py-2.5 rounded-lg flex items-center gap-2 cursor-pointer transition-colors"
            >
              <FileText className="w-3.5 h-3.5" />
              <span>Personal File &amp; Bank Details</span>
            </button>
          </div>
        </div>

        {/* Salary overview — visible only to authorized admin roles */}
        {canViewSalary && (
          <div className="bg-white rounded-xl border border-slate-200/90 p-6 shadow-[0_2px_12px_-3px_rgba(15,23,42,0.08),0_1px_4px_-1px_rgba(15,23,42,0.04)]">
            <div className="flex items-center justify-between gap-4 mb-4 flex-wrap">
              <div className="flex items-center gap-2">
                <Wallet className="w-4 h-4 text-slate-500" />
                <h2 className="text-sm font-semibold text-slate-900">Salary Overview</h2>
                {latestPayslip && <span className="text-xs text-slate-400">· {latestPayslip.month} {latestPayslip.year}</span>}
              </div>
              {canSetSalary && (
                <button
                  type="button"
                  onClick={() => {
                    setSalaryInput(profile.baseSalary ? String(profile.baseSalary) : "");
                    setEditingSalary(!editingSalary);
                  }}
                  className="text-xs font-medium text-slate-700 hover:bg-slate-100 bg-slate-50 border border-slate-200 px-3 py-1.5 rounded-lg transition-colors cursor-pointer"
                >
                  {editingSalary ? "Cancel" : profile.baseSalary == null ? "Set Basic Salary" : "Edit Basic Salary"}
                </button>
              )}
            </div>

            {editingSalary && canSetSalary && (
              <div className="mb-4 p-4 rounded-lg border border-slate-200 bg-slate-50 space-y-2.5">
                <p className="text-xs font-medium text-slate-700">Basic Salary (LKR)</p>
                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    value={salaryInput}
                    onChange={(e) => setSalaryInput(e.target.value)}
                    placeholder="e.g. 150000"
                    className="w-full text-sm border border-slate-200 rounded-lg px-3 py-2 outline-none focus:border-blue-500 bg-white"
                  />
                  <button
                    type="button"
                    disabled={savingSalary || !salaryInput}
                    onClick={async () => {
                      setSavingSalary(true);
                      await updateProfile({ baseSalary: Number(salaryInput) });
                      setSavingSalary(false);
                      setEditingSalary(false);
                    }}
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-white bg-slate-800 hover:bg-slate-700 rounded-lg px-4 py-2 disabled:opacity-50 shrink-0 cursor-pointer"
                  >
                    {savingSalary ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
                    Save
                  </button>
                </div>
              </div>
            )}

            {profile.baseSalary == null && !editingSalary ? (
              <div className="py-2">
                <p className="text-xs text-slate-500 mb-3">Basic salary has not been set yet.</p>
                {canSetSalary && (
                  <button
                    type="button"
                    onClick={() => {
                      setSalaryInput("");
                      setEditingSalary(true);
                    }}
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-white bg-slate-800 hover:bg-slate-700 rounded-lg px-3.5 py-2 transition-colors cursor-pointer"
                  >
                    Set Salary
                  </button>
                )}
              </div>
            ) : (
              <>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-4">
                  <div className="rounded-lg bg-slate-50/80 border border-slate-200/90 p-3.5 shadow-[0_1px_4px_rgba(15,23,42,0.04)]">
                    <p className="text-[11px] text-slate-500 font-medium">Basic Salary</p>
                    <p className="text-sm font-semibold text-slate-900 mt-1">LKR {(profile.baseSalary ?? 0).toLocaleString()}</p>
                  </div>
                  <div className="rounded-lg bg-slate-50/80 border border-slate-200/90 p-3.5 shadow-[0_1px_4px_rgba(15,23,42,0.04)]">
                    <p className="text-[11px] text-slate-500 font-medium">Allowances</p>
                    <p className="text-sm font-semibold text-slate-900 mt-1">
                      LKR {((latestPayslip?.allowances ?? 0) + (qualificationAllowance ?? 0)).toLocaleString()}
                    </p>
                  </div>
                  <div className="rounded-lg bg-slate-50/80 border border-slate-200/90 p-3.5 shadow-[0_1px_4px_rgba(15,23,42,0.04)]">
                    <p className="text-[11px] text-slate-500 font-medium">Bonus</p>
                    <p className="text-sm font-semibold text-slate-900 mt-1">LKR {(latestPayslip?.bonus ?? 0).toLocaleString()}</p>
                  </div>
                  <div className={clsx("rounded-lg border p-3.5 shadow-[0_1px_4px_rgba(15,23,42,0.04)]", (latestPayslip?.unpaidDeduction ?? 0) > 0 ? "bg-rose-50/70 border-rose-200" : "bg-slate-50/80 border-slate-200/90")}>
                    <p className="text-[11px] text-slate-500 font-medium">Unpaid Deduction</p>
                    <p className={clsx("text-sm font-semibold mt-1", (latestPayslip?.unpaidDeduction ?? 0) > 0 ? "text-rose-700" : "text-slate-900")}>
                      − LKR {(latestPayslip?.unpaidDeduction ?? 0).toLocaleString()}
                    </p>
                  </div>
                </div>
                <Link
                  href="/payroll"
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-600 hover:text-blue-700"
                >
                  View salary breakdown &amp; payslips <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </>
            )}
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-stretch">
          {/* Education & compensation */}
          <div className="bg-white rounded-xl border border-slate-200/90 p-6 shadow-[0_2px_12px_-3px_rgba(15,23,42,0.08),0_1px_4px_-1px_rgba(15,23,42,0.04)] flex flex-col justify-between h-full">
            <div>
              <div className="flex items-center gap-2 mb-4">
                <GraduationCap className="w-4 h-4 text-slate-500" />
                <h2 className="text-sm font-semibold text-slate-900">Education &amp; Compensation</h2>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-4">
                <div className="rounded-lg bg-slate-50/80 border border-slate-200/90 p-3.5 shadow-[0_1px_4px_rgba(15,23,42,0.04)]">
                  <p className="text-[11px] text-slate-500 font-medium">Qualification</p>
                  <p className="text-sm font-semibold text-slate-900 mt-1">{profile.educationQualification || "Not set"}</p>
                </div>
                <div className="rounded-lg bg-slate-50/80 border border-slate-200/90 p-3.5 shadow-[0_1px_4px_rgba(15,23,42,0.04)]">
                  <p className="text-[11px] text-slate-500 font-medium">Qualification Allowance</p>
                  <p className="text-sm font-semibold text-slate-900 mt-1">
                    {ownAdjustment
                      ? `${ownAdjustment.adjustment_percentage}% of basic${qualificationAllowance !== null ? ` · LKR ${qualificationAllowance.toLocaleString()}` : ""}`
                      : "Not applicable"}
                  </p>
                </div>
              </div>

              {adjustments.length > 0 && (
                <div className="mb-4">
                  <p className="text-xs font-medium text-slate-500 mb-2">Allowance Schedule</p>
                  <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg overflow-hidden">
                    {adjustments.map((a) => {
                      const own = a.qualification === profile.educationQualification;
                      return (
                        <div
                          key={a.id}
                          className={clsx(
                            "flex items-center justify-between text-xs px-3.5 py-2.5",
                            own ? "bg-blue-50/70 text-blue-900 font-medium" : "bg-white text-slate-700"
                          )}
                        >
                          <span>{a.qualification}{own && " (Current)"}</span>
                          <span className="font-semibold">{a.adjustment_percentage}%</span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            <div className="pt-2">
              <Link
                href="/payroll"
                className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-600 hover:text-blue-700"
              >
                View salary breakdown &amp; payslips <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          </div>

          {/* Edit Profile Form */}
          <form onSubmit={handleSave} className="bg-white rounded-xl border border-slate-200/90 p-6 shadow-[0_2px_12px_-3px_rgba(15,23,42,0.08),0_1px_4px_-1px_rgba(15,23,42,0.04)] w-full h-full flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between mb-4">
                <div className="flex items-center gap-2">
                  <UserCog className="w-4 h-4 text-slate-500" />
                  <h2 className="text-sm font-semibold text-slate-900">Profile Details</h2>
                </div>
                {!isHrOrAdmin && (
                  <span className="text-[11px] font-medium text-slate-600 bg-slate-100 px-2.5 py-1 rounded-md border border-slate-200 flex items-center gap-1">
                    <Lock className="w-3 h-3 text-slate-500" /> HR Managed
                  </span>
                )}
              </div>

              <div className="space-y-4">
                <div>
                  <label className="text-xs font-medium text-slate-600 mb-1 block">Full name</label>
                  <input
                    value={form.name}
                    disabled={!isHrOrAdmin}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    className={clsx(
                      "w-full text-sm border border-slate-200 rounded-lg px-3 py-2 outline-none focus:border-blue-500 transition-colors",
                      !isHrOrAdmin && "bg-slate-50 text-slate-500 cursor-not-allowed"
                    )}
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="text-xs font-medium text-slate-600 mb-1 block">Job title</label>
                    <input
                      value={form.title}
                      disabled
                      className="w-full text-sm border border-slate-200 rounded-lg px-3 py-2 bg-slate-50 text-slate-500 cursor-not-allowed"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-medium text-slate-600 mb-1 block">Department</label>
                    <input
                      value={form.department}
                      disabled
                      className="w-full text-sm border border-slate-200 rounded-lg px-3 py-2 bg-slate-50 text-slate-500 cursor-not-allowed"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="text-xs font-medium text-slate-600 mb-1 block">Email</label>
                    <input
                      type="email"
                      value={profile.email}
                      disabled
                      className="w-full text-sm border border-slate-200 rounded-lg px-3 py-2 bg-slate-50 text-slate-500 cursor-not-allowed"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-medium text-slate-600 mb-1 block">Phone</label>
                    <input
                      value={form.phone}
                      disabled={!isHrOrAdmin}
                      onChange={(e) => setForm({ ...form, phone: e.target.value })}
                      className={clsx(
                        "w-full text-sm border border-slate-200 rounded-lg px-3 py-2 outline-none focus:border-blue-500 transition-colors",
                        !isHrOrAdmin && "bg-slate-50 text-slate-500 cursor-not-allowed"
                      )}
                    />
                  </div>
                </div>
              </div>
            </div>

            {isHrOrAdmin && (
              <div className="flex items-center gap-3 mt-5">
                <button
                  type="submit"
                  disabled={!dirty}
                  className="bg-slate-800 hover:bg-slate-700 text-white text-xs font-medium px-4 py-2 rounded-lg disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
                >
                  Save changes
                </button>
                {saved && (
                  <span className="flex items-center gap-1 text-xs text-emerald-600 font-medium">
                    <Check className="w-3.5 h-3.5" />
                    Saved
                  </span>
                )}
              </div>
            )}
          </form>
        </div>
      </div>

      {/* PERSONAL FILE & BANK DETAILS MODAL FOR EMPLOYEE SELF-SERVICE */}
      {personalFileModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-xl border border-slate-200 w-full max-w-4xl max-h-[90vh] flex flex-col overflow-hidden">
            {/* Header */}
            <div className="px-6 py-4 bg-white border-b border-slate-200 flex items-center justify-between">
              <div>
                <div className="flex items-center gap-2.5">
                  <span className="px-2 py-0.5 rounded-md text-[11px] font-mono font-semibold bg-slate-100 text-slate-700 border border-slate-200">
                    {(profile as any).employeeCode || (profile as any).employee_code || "MOB-EMP-1001"}
                  </span>
                  <h2 className="text-base font-semibold text-slate-900">Personal File &amp; Bank Details</h2>
                </div>
                <p className="text-xs text-slate-500 mt-0.5">
                  Personal contact details, statutory IDs, bank account, and documents.
                </p>
              </div>

              <button
                onClick={() => setPersonalFileModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Tabs */}
            <div className="bg-slate-100 px-6 py-2 border-b border-slate-200 flex items-center gap-2 overflow-x-auto text-xs font-bold">
              <button
                onClick={() => setActiveTab("personal")}
                className={clsx("px-4 py-2 rounded-xl transition-all flex items-center gap-2 cursor-pointer", activeTab === "personal" ? "bg-white text-blue-900 shadow-sm" : "text-slate-600 hover:text-slate-900")}
              >
                <UserCog className="w-4 h-4 text-blue-600" /> Personal Info
              </button>
              <button
                onClick={() => setActiveTab("statutory")}
                className={clsx("px-4 py-2 rounded-xl transition-all flex items-center gap-2 cursor-pointer", activeTab === "statutory" ? "bg-white text-blue-900 shadow-sm" : "text-slate-600 hover:text-slate-900")}
              >
                <Landmark className="w-4 h-4 text-purple-600" /> Statutory &amp; Tax
              </button>
              <button
                onClick={() => setActiveTab("bank")}
                className={clsx("px-4 py-2 rounded-xl transition-all flex items-center gap-2 cursor-pointer", activeTab === "bank" ? "bg-white text-blue-900 shadow-sm" : "text-slate-600 hover:text-slate-900")}
              >
                <CreditCard className="w-4 h-4 text-emerald-600" /> Bank Details
              </button>
              <button
                onClick={() => setActiveTab("documents")}
                className={clsx("px-4 py-2 rounded-xl transition-all flex items-center gap-2 cursor-pointer", activeTab === "documents" ? "bg-white text-blue-900 shadow-sm" : "text-slate-600 hover:text-slate-900")}
              >
                <FileText className="w-4 h-4 text-amber-600" /> Document Vault ({documents.length})
              </button>
            </div>

            {/* Body Form */}
            <div className="p-6 overflow-y-auto flex-1 space-y-6">
              {loadingPersonalFile ? (
                <div className="py-12 text-center text-slate-500 flex flex-col items-center gap-2">
                  <Loader2 className="w-8 h-8 text-blue-600 animate-spin" />
                  <p className="text-xs font-bold">Loading your personal file...</p>
                </div>
              ) : (
                <form id="personal-file-form" onSubmit={handleSavePersonalFile}>
                  {!isHrOrAdmin && (
                    <div className="mb-4 p-3.5 bg-amber-50 border border-amber-200 text-amber-900 text-xs rounded-2xl flex items-center gap-2 shadow-xs">
                      <Lock className="w-4 h-4 shrink-0 text-amber-600" />
                      <span>
                        <strong>Read-Only Access:</strong> Personal file details (DOB, NIC, Bank details, Statutory IDs) are managed by HR. Only HR administrators can add or edit these details. Contact HR to request updates.
                      </span>
                    </div>
                  )}

                  {personalFileError && (
                    <div className="mb-4 p-3 bg-rose-50 border border-rose-200 text-rose-700 text-xs rounded-xl flex items-center gap-2">
                      <AlertCircle className="w-4 h-4 shrink-0" />
                      <span>{personalFileError}</span>
                    </div>
                  )}

                  {/* TAB 1: Personal Info */}
                  {activeTab === "personal" && (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                      <div>
                        <label className="font-bold text-slate-700 block mb-1">Date of Birth</label>
                        <input
                          type="date"
                          disabled={!isHrOrAdmin}
                          value={personalForm.dob}
                          onChange={(e) => setPersonalForm({ ...personalForm, dob: e.target.value })}
                          className={clsx("w-full border border-slate-200 rounded-xl p-2.5 outline-none focus:border-blue-500", !isHrOrAdmin && "bg-slate-100 text-slate-500 cursor-not-allowed")}
                        />
                      </div>
                      <div>
                        <label className="font-bold text-slate-700 block mb-1">Gender</label>
                        <select
                          disabled={!isHrOrAdmin}
                          value={personalForm.gender}
                          onChange={(e) => setPersonalForm({ ...personalForm, gender: e.target.value })}
                          className={clsx("w-full border border-slate-200 rounded-xl p-2.5 outline-none focus:border-blue-500", !isHrOrAdmin && "bg-slate-100 text-slate-500 cursor-not-allowed")}
                        >
                          <option value="">Select Gender</option>
                          <option value="Male">Male</option>
                          <option value="Female">Female</option>
                          <option value="Other">Other</option>
                        </select>
                      </div>

                      <div>
                        <label className="font-bold text-slate-700 block mb-1">Marital Status</label>
                        <select
                          disabled={!isHrOrAdmin}
                          value={personalForm.maritalStatus}
                          onChange={(e) => setPersonalForm({ ...personalForm, maritalStatus: e.target.value })}
                          className={clsx("w-full border border-slate-200 rounded-xl p-2.5 outline-none focus:border-blue-500", !isHrOrAdmin && "bg-slate-100 text-slate-500 cursor-not-allowed")}
                        >
                          <option value="single">Single</option>
                          <option value="married">Married</option>
                          <option value="divorced">Divorced</option>
                        </select>
                      </div>

                      <div>
                        <label className="font-bold text-slate-700 block mb-1">Blood Group</label>
                        <input
                          type="text"
                          disabled={!isHrOrAdmin}
                          placeholder="e.g. O+, A+, B+"
                          value={personalForm.bloodGroup}
                          onChange={(e) => setPersonalForm({ ...personalForm, bloodGroup: e.target.value })}
                          className={clsx("w-full border border-slate-200 rounded-xl p-2.5 outline-none focus:border-blue-500", !isHrOrAdmin && "bg-slate-100 text-slate-500 cursor-not-allowed")}
                        />
                      </div>

                      <div>
                        <label className="font-bold text-slate-700 block mb-1">NIC Number</label>
                        <input
                          type="text"
                          disabled={!isHrOrAdmin}
                          placeholder="e.g. 199512345678"
                          value={personalForm.nicNumber}
                          onChange={(e) => setPersonalForm({ ...personalForm, nicNumber: e.target.value })}
                          className={clsx("w-full border border-slate-200 rounded-xl p-2.5 outline-none focus:border-blue-500", !isHrOrAdmin && "bg-slate-100 text-slate-500 cursor-not-allowed")}
                        />
                      </div>

                      <div>
                        <label className="font-bold text-slate-700 block mb-1">Passport Number</label>
                        <input
                          type="text"
                          disabled={!isHrOrAdmin}
                          placeholder="e.g. N1234567"
                          value={personalForm.passportNumber}
                          onChange={(e) => setPersonalForm({ ...personalForm, passportNumber: e.target.value })}
                          className={clsx("w-full border border-slate-200 rounded-xl p-2.5 outline-none focus:border-blue-500", !isHrOrAdmin && "bg-slate-100 text-slate-500 cursor-not-allowed")}
                        />
                      </div>

                      <div className="md:col-span-2">
                        <label className="font-bold text-slate-700 block mb-1">Permanent Residential Address</label>
                        <textarea
                          rows={2}
                          disabled={!isHrOrAdmin}
                          placeholder="Full Street Address, City, Postal Code"
                          value={personalForm.permanentAddress}
                          onChange={(e) => setPersonalForm({ ...personalForm, permanentAddress: e.target.value })}
                          className={clsx("w-full border border-slate-200 rounded-xl p-2.5 outline-none focus:border-blue-500", !isHrOrAdmin && "bg-slate-100 text-slate-500 cursor-not-allowed")}
                        />
                      </div>

                      <div>
                        <label className="font-bold text-slate-700 block mb-1">Emergency Contact Person</label>
                        <input
                          type="text"
                          disabled={!isHrOrAdmin}
                          placeholder="Spouse / Parent / Next of Kin Name"
                          value={personalForm.emergencyContactPerson}
                          onChange={(e) => setPersonalForm({ ...personalForm, emergencyContactPerson: e.target.value })}
                          className={clsx("w-full border border-slate-200 rounded-xl p-2.5 outline-none focus:border-blue-500", !isHrOrAdmin && "bg-slate-100 text-slate-500 cursor-not-allowed")}
                        />
                      </div>

                      <div>
                        <label className="font-bold text-slate-700 block mb-1">Emergency Contact Phone</label>
                        <input
                          type="text"
                          disabled={!isHrOrAdmin}
                          placeholder="+94 77 123 4567"
                          value={personalForm.emergencyContactPhone}
                          onChange={(e) => setPersonalForm({ ...personalForm, emergencyContactPhone: e.target.value })}
                          className={clsx("w-full border border-slate-200 rounded-xl p-2.5 outline-none focus:border-blue-500", !isHrOrAdmin && "bg-slate-100 text-slate-500 cursor-not-allowed")}
                        />
                      </div>
                    </div>
                  )}

                  {/* TAB 2: Statutory */}
                  {activeTab === "statutory" && (
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
                      <div>
                        <label className="font-bold text-slate-700 block mb-1">EPF Member Number</label>
                        <input
                          type="text"
                          disabled={!isHrOrAdmin}
                          placeholder="e.g. EPF-9021"
                          value={personalForm.epfNumber}
                          onChange={(e) => setPersonalForm({ ...personalForm, epfNumber: e.target.value })}
                          className={clsx("w-full border border-slate-200 rounded-xl p-2.5 outline-none focus:border-blue-500", !isHrOrAdmin && "bg-slate-100 text-slate-500 cursor-not-allowed")}
                        />
                      </div>
                      <div>
                        <label className="font-bold text-slate-700 block mb-1">ETF Registration Number</label>
                        <input
                          type="text"
                          disabled={!isHrOrAdmin}
                          placeholder="e.g. ETF-4410"
                          value={personalForm.etfNumber}
                          onChange={(e) => setPersonalForm({ ...personalForm, etfNumber: e.target.value })}
                          className={clsx("w-full border border-slate-200 rounded-xl p-2.5 outline-none focus:border-blue-500", !isHrOrAdmin && "bg-slate-100 text-slate-500 cursor-not-allowed")}
                        />
                      </div>
                      <div>
                        <label className="font-bold text-slate-700 block mb-1">APIT Income Tax TIN</label>
                        <input
                          type="text"
                          disabled={!isHrOrAdmin}
                          placeholder="e.g. TIN-88219"
                          value={personalForm.tinNumber}
                          onChange={(e) => setPersonalForm({ ...personalForm, tinNumber: e.target.value })}
                          className={clsx("w-full border border-slate-200 rounded-xl p-2.5 outline-none focus:border-blue-500", !isHrOrAdmin && "bg-slate-100 text-slate-500 cursor-not-allowed")}
                        />
                      </div>
                    </div>
                  )}

                  {/* TAB 3: Bank Details */}
                  {activeTab === "bank" && (
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
                      <div className="md:col-span-3 bg-emerald-50 border border-emerald-200 p-4 rounded-2xl">
                        <p className="font-bold text-emerald-900 text-xs">Salary Disbursement Account Notice</p>
                        <p className="text-[11px] text-emerald-700 mt-0.5">
                          Please verify your bank details carefully. Monthly net salary transfers will be remitted to this account via direct bank transfer. Contact HR to request changes.
                        </p>
                      </div>

                      <div>
                        <label className="font-bold text-slate-700 block mb-1">Bank Name</label>
                        <input
                          type="text"
                          disabled={!isHrOrAdmin}
                          placeholder="e.g. Commercial Bank / Sampath Bank / HNB"
                          value={personalForm.bankName}
                          onChange={(e) => setPersonalForm({ ...personalForm, bankName: e.target.value })}
                          className={clsx("w-full border border-slate-200 rounded-xl p-2.5 outline-none focus:border-blue-500 font-bold", !isHrOrAdmin && "bg-slate-100 text-slate-500 cursor-not-allowed")}
                        />
                      </div>

                      <div>
                        <label className="font-bold text-slate-700 block mb-1">Account Number</label>
                        <input
                          type="text"
                          disabled={!isHrOrAdmin}
                          placeholder="e.g. 8009123456"
                          value={personalForm.bankAccountNo}
                          onChange={(e) => setPersonalForm({ ...personalForm, bankAccountNo: e.target.value })}
                          className={clsx("w-full border border-slate-200 rounded-xl p-2.5 outline-none focus:border-blue-500 font-bold font-mono", !isHrOrAdmin && "bg-slate-100 text-slate-500 cursor-not-allowed")}
                        />
                      </div>

                      <div>
                        <label className="font-bold text-slate-700 block mb-1">Branch Name</label>
                        <input
                          type="text"
                          disabled={!isHrOrAdmin}
                          placeholder="e.g. Colombo Main Branch (001)"
                          value={personalForm.bankBranch}
                          onChange={(e) => setPersonalForm({ ...personalForm, bankBranch: e.target.value })}
                          className={clsx("w-full border border-slate-200 rounded-xl p-2.5 outline-none focus:border-blue-500", !isHrOrAdmin && "bg-slate-100 text-slate-500 cursor-not-allowed")}
                        />
                      </div>
                    </div>
                  )}

                  {/* TAB 4: Documents Vault */}
                  {activeTab === "documents" && (
                    <div className="space-y-6 text-xs">
                      <div className="p-4 bg-slate-50 border border-slate-200 rounded-2xl space-y-3">
                        <p className="font-bold text-slate-900">Upload Confidential Attachment (NIC, Degree Certificate, Offer Letter)</p>
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                          <input
                            type="text"
                            placeholder="Document Name (e.g. NIC Copy Front & Back)"
                            value={newDocName}
                            onChange={(e) => setNewDocName(e.target.value)}
                            className="border border-slate-200 rounded-xl p-2 outline-none focus:border-blue-500 bg-white"
                          />
                          <select
                            value={newDocCategory}
                            onChange={(e) => setNewDocCategory(e.target.value)}
                            className="border border-slate-200 rounded-xl p-2 outline-none focus:border-blue-500 bg-white"
                          >
                            <option value="NIC / Passport">NIC / Passport</option>
                            <option value="Educational Certificate">Educational Certificate</option>
                            <option value="Contract / Agreement">Contract / Agreement</option>
                            <option value="Bank Document">Bank Document</option>
                            <option value="Other">Other</option>
                          </select>
                          <input
                            type="text"
                            placeholder="File URL or Selected Local File Data"
                            value={newDocUrl}
                            onChange={(e) => setNewDocUrl(e.target.value)}
                            className="border border-slate-200 rounded-xl p-2 outline-none focus:border-blue-500 bg-white"
                          />
                        </div>

                        <div className="flex items-center justify-between gap-3 pt-2 border-t border-slate-200/60">
                          <label className="cursor-pointer inline-flex items-center gap-2 px-3 py-1.5 bg-white border border-slate-300 hover:bg-slate-100 text-slate-700 font-bold rounded-xl text-xs shadow-xs transition-all">
                            <Upload className="w-3.5 h-3.5 text-blue-600" />
                            <span>Choose Local File (PDF / Image / Doc)</span>
                            <input
                              type="file"
                              accept=".pdf,.png,.jpg,.jpeg,.doc,.docx"
                              className="hidden"
                              onChange={(e) => {
                                const file = e.target.files?.[0];
                                if (!file) return;
                                const reader = new FileReader();
                                reader.onload = () => {
                                  const dataUrl = String(reader.result || "");
                                  setNewDocName((prev) => prev || file.name);
                                  setNewDocUrl(dataUrl);
                                };
                                reader.readAsDataURL(file);
                              }}
                            />
                          </label>

                          <button
                            type="button"
                            onClick={handleUploadDocument}
                            disabled={uploadingDoc || !newDocName || !newDocUrl}
                            className="btn-press bg-blue-600 hover:bg-blue-700 text-white font-bold px-4 py-2 rounded-xl flex items-center gap-2 disabled:opacity-50 cursor-pointer shadow-md"
                          >
                            <Upload className="w-4 h-4" /> Save Document to Vault
                          </button>
                        </div>
                      </div>

                      {/* Documents List */}
                      <div className="space-y-2">
                        {documents.length === 0 ? (
                          <div className="py-8 text-center text-slate-400 font-medium border border-dashed border-slate-200 rounded-2xl">
                            No uploaded documents in your dossier vault yet.
                          </div>
                        ) : (
                          documents.map((doc) => (
                            <div key={doc.id} className="p-3 bg-white border border-slate-200 rounded-xl flex items-center justify-between">
                              <div className="flex items-center gap-3">
                                <FileText className="w-5 h-5 text-blue-600 shrink-0" />
                                <div>
                                  <p className="font-bold text-slate-900">{doc.document_name}</p>
                                  <span className="text-[10px] font-bold text-slate-500 bg-slate-100 px-2 py-0.5 rounded-md">
                                    {doc.document_category}
                                  </span>
                                </div>
                              </div>
                              <div className="flex items-center gap-2">
                                <a
                                  href={doc.file_url}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="text-xs font-bold text-blue-600 hover:underline px-3 py-1 bg-blue-50 rounded-lg"
                                >
                                  View / Download
                                </a>
                                <button
                                  type="button"
                                  onClick={() => handleDeleteDocument(doc.id)}
                                  className="p-1.5 text-rose-600 hover:bg-rose-50 rounded-lg"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              </div>
                            </div>
                          ))
                        )}
                      </div>
                    </div>
                  )}
                </form>
              )}
            </div>

            {/* Footer */}
            <div className="p-4 bg-slate-50 border-t border-slate-200 flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-500">
                {personalFileSaved && <span className="text-emerald-600 font-bold flex items-center gap-1"><Check className="w-4 h-4" /> Saved Personal File Successfully!</span>}
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setPersonalFileModalOpen(false)}
                  className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-200"
                >
                  Close
                </button>
                {isHrOrAdmin ? (
                  <button
                    type="submit"
                    form="personal-file-form"
                    disabled={savingPersonalFile}
                    className="btn-press px-5 py-2 rounded-xl text-xs font-bold bg-blue-600 hover:bg-blue-700 text-white flex items-center gap-2 shadow-md disabled:opacity-60 cursor-pointer"
                  >
                    {savingPersonalFile ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
                    <span>Save Personal Details</span>
                  </button>
                ) : (
                  <span className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-200 text-slate-700 text-xs font-bold border border-slate-300">
                    <Lock className="w-3.5 h-3.5 text-slate-500" /> Read-Only Personal File
                  </span>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}
