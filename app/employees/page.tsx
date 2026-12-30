"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Users, Plus, X, Loader2, ShieldCheck, UserCheck, UserX, LogOut,
  Search, ArrowUpDown, ChevronLeft, ChevronRight, Pencil, Network,
  Table2, Upload, Download, CheckSquare, Square, Sparkles, Archive,
  AlertTriangle, SearchX, Key, Eye, EyeOff, Copy, Check, Printer, Mail, UserPlus, RefreshCw, FileText, Fingerprint,
  CheckCircle2, Radio, Wifi,
} from "lucide-react";
import AppShell from "@/components/AppShell";
import { SkeletonTable } from "@/components/ui/Skeleton";
import EmptyState from "@/components/ui/EmptyState";
import { useToast } from "@/components/ui/Toast";
import { useStore } from "@/lib/store";
import { csrfHeaders } from "@/lib/csrf-client";
import { generateStrongPassword } from "@/lib/password-policy";
import { extractBiometricId } from "@/lib/employee-code";
import clsx from "clsx";

type Employee = {
  id: string;
  employee_code?: string | null;
  name: string;
  email: string;
  phone?: string;
  passport_number?: string | null;
  nic_number?: string | null;
  role: "super_admin" | "system_admin" | "hr_director" | "hr_admin" | "employee" | "stock_manager" | "accountant" | "head_of_sales";
  department: string;
  title: string;
  branch_name?: string | null;
  account_status: "pending" | "active" | "rejected" | "offboarding" | "offboarded";
  leave_annual: number;
  leave_casual: number;
  leave_medical: number;
  manager_id: string | null;
  manager: { id: string; name: string } | null;
  start_date: string | null;
  employment_type: "full_time" | "part_time" | "contract" | "intern";
  base_salary: number | null;
  education_qualification: string | null;
  dob?: string | null;
  gender?: string | null;
  marital_status?: string | null;
  blood_group?: string | null;
  permanent_address?: string | null;
  emergency_contact_person?: string | null;
  emergency_contact_phone?: string | null;
  bank_name?: string | null;
  bank_account_no?: string | null;
  bank_branch?: string | null;
  epf_number?: string | null;
  etf_number?: string | null;
  tin_number?: string | null;
  biometric_registered?: boolean;
  biometric_id?: string | null;
  biometric_device?: string | null;
  biometric_registered_at?: string | null;
  deleted_at: string | null;
  archived_by: string | null;
  archive_reason: string | null;
};

type ImportCheck = { row: number; email: string; ok: boolean; error?: string; warnings?: string[] };

const ROLE_BADGE: Record<string, string> = {
  super_admin: "bg-purple-50 text-purple-700",
  system_admin: "bg-purple-50 text-purple-700",
  admin: "bg-purple-50 text-purple-700",
  hr_director: "bg-indigo-50 text-indigo-700",
  hr_admin: "bg-blue-50 text-blue-700",
  hr: "bg-blue-50 text-blue-700",
  stock_manager: "bg-teal-50 text-teal-700",
  accountant: "bg-emerald-50 text-emerald-700",
  head_of_sales: "bg-amber-50 text-amber-700",
  employee: "bg-slate-100 text-slate-600",
};

const STATUS_BADGE: Record<string, string> = {
  active: "bg-emerald-50 text-emerald-700",
  offboarding: "bg-amber-50 text-amber-700",
  offboarded: "bg-slate-200 text-slate-500",
};

const ARCHIVED_BADGE = "bg-slate-800 text-white";

const QUALIFICATION_BADGE: Record<string, string> = {
  "High School": "bg-slate-100 text-slate-600",
  Diploma: "bg-sky-50 text-sky-700",
  Bachelor: "bg-blue-50 text-blue-700",
  Master: "bg-indigo-50 text-indigo-700",
  PhD: "bg-purple-50 text-purple-700",
  "Professional Certificate": "bg-teal-50 text-teal-700",
};

const EMPLOYMENT_LABEL: Record<string, string> = {
  full_time: "Full-time",
  part_time: "Part-time",
  contract: "Contract",
  intern: "Intern",
};

const PAGE_SIZE = 10;

const emptyOnboardForm = {
  firstName: "", lastName: "", name: "", email: "", password: "", gender: "male", phone: "", passportNumber: "", nicNumber: "", role: "employee", department: "", title: "", branchName: "Headquarters",
  startDate: "", employmentType: "full_time", baseSalary: "", managerId: "",
  employeeCode: "", biometricId: "", biometricRegistered: false,
};

function parseCSV(text: string): Record<string, string>[] {
  const rows: string[][] = [];
  let cur = "", row: string[] = [], inQuotes = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (inQuotes) {
      if (c === '"' && text[i + 1] === '"') { cur += '"'; i++; }
      else if (c === '"') inQuotes = false;
      else cur += c;
    } else if (c === '"') inQuotes = true;
    else if (c === ",") { row.push(cur); cur = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(cur); cur = "";
      if (row.some((v) => v.trim() !== "")) rows.push(row);
      row = [];
    } else cur += c;
  }
  if (cur !== "" || row.length) { row.push(cur); rows.push(row); }
  if (rows.length === 0) return [];
  const headers = rows[0].map((h) => h.trim());
  return rows.slice(1).map((r) => Object.fromEntries(headers.map((h, i) => [h, (r[i] ?? "").trim()])));
}

function toCSV(employees: Employee[]) {
  const headers = ["name", "email", "role", "department", "title", "account_status", "start_date", "employment_type", "base_salary", "education_qualification", "manager"];
  const esc = (v: unknown) => {
    const s = String(v ?? "");
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const lines = [headers.join(",")];
  for (const e of employees) {
    lines.push([e.name, e.email, e.role, e.department, e.title, e.account_status, e.start_date || "", e.employment_type, e.base_salary ?? "", e.education_qualification || "", e.manager?.name || ""].map(esc).join(","));
  }
  return lines.join("\n");
}

function downloadText(filename: string, content: string, mime = "text/csv") {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = filename; a.click();
  URL.revokeObjectURL(url);
}

function SortHeader({ col, label, sort, onToggle }: { col: string; label: string; sort: { col: string; dir: "asc" | "desc" }; onToggle: (col: string) => void }) {
  return (
    <th className="font-medium pb-3 pr-4 select-none">
      <button onClick={() => onToggle(col)} className="flex items-center gap-1 hover:text-slate-700">
        {label}
        <ArrowUpDown className={clsx("w-3 h-3", sort.col === col ? "text-blue-500" : "text-slate-600")} />
      </button>
    </th>
  );
}

export default function EmployeesPage() {
  const { profile, latestEnrollScan, latestBiometricPunch } = useStore();
  const { toast } = useToast();
  const canApprove = profile.role === "hr_admin" || profile.role === "hr_director" || profile.role === "super_admin" || profile.role === "system_admin";
  const isAdmin = profile.role === "super_admin" || profile.role === "system_admin";
  const canResetPassword = profile.role === "hr_admin" || profile.role === "hr_director" || profile.role === "super_admin" || profile.role === "system_admin";
  const canSetSalary = profile.role === "hr_admin" || profile.role === "hr_director" || profile.role === "super_admin" || profile.role === "system_admin";
  const canOnboard = profile.role === "hr_admin" || profile.role === "hr_director" || profile.role === "super_admin" || profile.role === "system_admin";
  const onboardableRoles: { value: string; label: string }[] =
    profile.role === "super_admin" || profile.role === "system_admin"
      ? [
          { value: "employee", label: "Employee" },
          { value: "stock_manager", label: "Stock Manager" },
          { value: "accountant", label: "Accountant" },
          { value: "hr_admin", label: "HR Admin" },
          { value: "hr_director", label: "HR Director" },
          { value: "super_admin", label: "Super Admin" },
        ]
      : profile.role === "hr_director"
      ? [
          { value: "employee", label: "Employee" },
          { value: "stock_manager", label: "Stock Manager" },
          { value: "accountant", label: "Accountant" },
          { value: "hr_admin", label: "HR Admin" },
          { value: "hr_director", label: "HR Director" },
        ]
      : [
          { value: "employee", label: "Employee" },
          { value: "stock_manager", label: "Stock Manager" },
          { value: "accountant", label: "Accountant" },
          { value: "hr_admin", label: "HR Admin" },
        ];

  const [view, setView] = useState<"table" | "orgchart">("table");
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState("");
  const [department, setDepartment] = useState("");
  const [roleFilter, setRoleFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [sort, setSort] = useState<{ col: string; dir: "asc" | "desc" }>({ col: "name", dir: "asc" });
  const [page, setPage] = useState(1);
  const [directory, setDirectory] = useState<Employee[]>([]);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [bulkAction, setBulkAction] = useState("");
  const [bulkValue, setBulkValue] = useState("");
  const [bulkBusy, setBulkBusy] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState(emptyOnboardForm);
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [fingerprintStatus, setFingerprintStatus] = useState<"idle" | "assigning" | "assigned" | "error" | "scanning">("idle");
  const [fingerprintMessage, setFingerprintMessage] = useState("");
  const [fingerprintEnrolled, setFingerprintEnrolled] = useState(false);
  interface EnrollingBiometricInfo {
    userId?: string;
    name: string;
    employeeCode: string;
    biometricId: string;
    email: string;
    temporaryPassword?: string;
    role: string;
    department?: string;
    title?: string;
    isNewRegistration?: boolean;
    pendingFormData?: any;
  }

  const [enrollingBiometric, setEnrollingBiometric] = useState<EnrollingBiometricInfo | null>(null);
  const [scanStep, setScanStep] = useState<"idle" | "scanning" | "success" | "error">("idle");
  const [scanCountdown, setScanCountdown] = useState(25);
  const [scanErrorMessage, setScanErrorMessage] = useState("");
  const [scanErrorCode, setScanErrorCode] = useState<string | null>(null);

  // Onboard mode: 'no_fingerprint' (standard / instant digital setup) vs 'biometric' (Hikvision hardware terminal)
  const [onboardMethod, setOnboardMethod] = useState<"no_fingerprint" | "biometric">("no_fingerprint");

  const [createdCredentials, setCreatedCredentials] = useState<{
    name: string;
    email: string;
    password?: string;
    role: string;
    department?: string;
    title?: string;
    employeeCode?: string;
    biometricId?: string;
    biometricRegistered?: boolean;
    biometricDevice?: string;
    fingerprintEnrolled?: boolean;
  } | null>(null);
  const [copiedCreds, setCopiedCreds] = useState(false);

  // Live Hardware Biometric Scanning States in Onboarding Modal
  const [biometricScanned, setBiometricScanned] = useState(false);
  const [biometricScanDetails, setBiometricScanDetails] = useState<{
    deviceName: string;
    time: string;
    timestamp: string;
    employeeNo: string;
  } | null>(null);
  const [simulatingScan, setSimulatingScan] = useState(false);

  const [editTarget, setEditTarget] = useState<Employee | null>(null);
  const [resetTarget, setResetTarget] = useState<Employee | null>(null);
  const [resetPasswordValue, setResetPasswordValue] = useState("");
  const [resetPasswordLoading, setResetPasswordLoading] = useState(false);
  const [resetPasswordError, setResetPasswordError] = useState("");
  const [resetPasswordSuccess, setResetPasswordSuccess] = useState("");

  const [editForm, setEditForm] = useState<Record<string, unknown>>({});
  const [editError, setEditError] = useState("");
  const [salarySuggestion, setSalarySuggestion] = useState<{
    suggestedSalary: number;
    breakdown: { baseSalary: number; educationBonus: number; experienceBonus: number; departmentAdjustment: number };
    notes: string;
  } | null>(null);
  const [salaryLoading, setSalaryLoading] = useState(false);

  const [offboardTarget, setOffboardTarget] = useState<Employee | null>(null);
  const [offboardReason, setOffboardReason] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [importReport, setImportReport] = useState<{ created: number; total: number; results: { row: number; email: string; ok: boolean; error?: string }[] } | null>(null);
  const [importing, setImporting] = useState(false);
  const [importPreview, setImportPreview] = useState<{ valid: number; invalid: number; total: number; results: ImportCheck[] } | null>(null);
  const [pendingImportRows, setPendingImportRows] = useState<Record<string, string>[] | null>(null);

  const [archiveTarget, setArchiveTarget] = useState<Employee | null>(null);
  const [archiveReason, setArchiveReason] = useState("");

  // Personal Dossier & Document Vault States
  const [personalFileTarget, setPersonalFileTarget] = useState<Employee | null>(null);
  const [personalFileData, setPersonalFileData] = useState<any | null>(null);
  const [personalFileDocs, setPersonalFileDocs] = useState<any[]>([]);
  const [personalFileTab, setPersonalFileTab] = useState<"info" | "employment" | "banking" | "docs">("info");
  const [personalFileLoading, setPersonalFileLoading] = useState(false);
  const [personalFileSaving, setPersonalFileSaving] = useState(false);
  const [newDocForm, setNewDocForm] = useState({ documentName: "", documentCategory: "NIC / Passport", fileUrl: "" });
  const [uploadingDoc, setUploadingDoc] = useState(false);

  async function openPersonalFile(emp: Employee) {
    setPersonalFileTarget(emp);
    setPersonalFileTab("info");
    setPersonalFileLoading(true);
    const res = await fetch(`/api/employees/${emp.id}/personal-file`, { credentials: "include" });
    if (res.ok) {
      const data = await res.json();
      setPersonalFileData(data.personalFile);
      setPersonalFileDocs(data.documents || []);
    }
    setPersonalFileLoading(false);
  }

  async function savePersonalFile() {
    if (!personalFileTarget || !personalFileData) return;
    setPersonalFileSaving(true);
    const res = await fetch(`/api/employees/${personalFileTarget.id}/personal-file`, {
      method: "PUT",
      credentials: "include",
      headers: csrfHeaders(),
      body: JSON.stringify({
        employeeCode: personalFileData.employee_code,
        dob: personalFileData.dob,
        gender: personalFileData.gender,
        maritalStatus: personalFileData.marital_status,
        bloodGroup: personalFileData.blood_group,
        permanentAddress: personalFileData.permanent_address,
        emergencyContactPerson: personalFileData.emergency_contact_person,
        emergencyContactPhone: personalFileData.emergency_contact_phone,
        bankName: personalFileData.bank_name,
        bankAccountNo: personalFileData.bank_account_no,
        bankBranch: personalFileData.bank_branch,
        epfNumber: personalFileData.epf_number,
        etfNumber: personalFileData.etf_number,
        tinNumber: personalFileData.tin_number,
        passportNumber: personalFileData.passport_number,
        nicNumber: personalFileData.nic_number,
        phone: personalFileData.phone,
      }),
    });
    if (res.ok) {
      toast({ title: "Personal File Saved", description: "Employee dossier updated successfully." });
      loadTable();
    }
    setPersonalFileSaving(false);
  }

  async function handleAddDocument(e: React.FormEvent) {
    e.preventDefault();
    if (!personalFileTarget || !newDocForm.documentName || !newDocForm.fileUrl) return;
    setUploadingDoc(true);
    const res = await fetch(`/api/employees/${personalFileTarget.id}/documents`, {
      method: "POST",
      credentials: "include",
      headers: csrfHeaders(),
      body: JSON.stringify(newDocForm),
    });
    if (res.ok) {
      const data = await res.json();
      setPersonalFileDocs([data.document, ...personalFileDocs]);
      setNewDocForm({ documentName: "", documentCategory: "NIC / Passport", fileUrl: "" });
      toast({ title: "Document Saved", description: "Document added to personal dossier vault." });
    }
    setUploadingDoc(false);
  }

  async function handleDeleteDocument(docId: string) {
    if (!personalFileTarget) return;
    const res = await fetch(`/api/employees/${personalFileTarget.id}/documents?docId=${docId}`, {
      method: "DELETE",
      credentials: "include",
      headers: csrfHeaders(),
    });
    if (res.ok) {
      setPersonalFileDocs(personalFileDocs.filter((d) => d.id !== docId));
      toast({ title: "Document Removed", description: "Document deleted from vault." });
    }
  }

  const buildParams = useCallback((opts: { paginate: boolean }) => {
    const p = new URLSearchParams();
    if (query) p.set("query", query);
    if (department) p.set("department", department);
    if (roleFilter) p.set("role", roleFilter);
    if (statusFilter) p.set("status", statusFilter);
    p.set("sort", sort.col);
    p.set("dir", sort.dir);
    if (opts.paginate) {
      p.set("page", String(page));
      p.set("pageSize", String(PAGE_SIZE));
    }
    return p;
  }, [query, department, roleFilter, statusFilter, sort, page]);

  const loadTable = useCallback(async () => {
    setLoading(true);
    const res = await fetch(`/api/employees?${buildParams({ paginate: true })}`, { credentials: "include" });
    if (res.ok) {
      const data = await res.json();
      setEmployees(data.employees);
      setTotal(data.total);
    }
    setLoading(false);
  }, [buildParams]);

  const loadDirectory = useCallback(async () => {
    const res = await fetch(`/api/employees?sort=name&dir=asc`, { credentials: "include" });
    if (res.ok) setDirectory((await res.json()).employees);
  }, []);

  useEffect(() => { loadTable(); }, [loadTable]);
  useEffect(() => { loadDirectory(); }, [loadDirectory]);

  useEffect(() => { setPage(1); }, [query, department, roleFilter, statusFilter]);

  const departments = useMemo(
    () => Array.from(new Set(directory.map((e) => e.department).filter(Boolean))).sort(),
    [directory]
  );

  function toggleSort(col: string) {
    setSort((s) => (s.col === col ? { col, dir: s.dir === "asc" ? "desc" : "asc" } : { col, dir: "asc" }));
  }

  function toggleSelect(id: string) {
    setSelected((s) => {
      const next = new Set(s);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  }

  function toggleSelectAll() {
    setSelected((s) => (s.size === employees.length ? new Set() : new Set(employees.map((e) => e.id))));
  }

  // Real-time listener: detect hardware fingerprint punch or enrollment scan while modal is open
  useEffect(() => {
    if (!modalOpen || biometricScanned) return;
    const targetBio = form.biometricId || extractBiometricId(form.employeeCode);
    if (!targetBio) return;

    const scan = latestEnrollScan || (latestBiometricPunch ? {
      biometricId: extractBiometricId(latestBiometricPunch.employeeCode),
      employeeCode: latestBiometricPunch.employeeCode,
      deviceName: latestBiometricPunch.deviceName,
      time: latestBiometricPunch.timeDisplay || latestBiometricPunch.time,
      timestamp: latestBiometricPunch.timestamp,
    } : null);

    if (scan) {
      const scanBio = scan.biometricId || extractBiometricId(scan.employeeCode);
      if (scanBio === targetBio) {
        setBiometricScanned(true);
        setBiometricScanDetails({
          deviceName: scan.deviceName || "Hikvision DS-K1A8503MF",
          time: scan.time || "Just now",
          timestamp: scan.timestamp || new Date().toISOString(),
          employeeNo: scanBio,
        });
        setForm((prev) => ({ ...prev, biometricRegistered: true }));
        toast({
          variant: "success",
          title: "Hardware Fingerprint Captured!",
          description: `Machine registered fingerprint for Employee #${scanBio}.`,
        });
      }
    }
  }, [latestEnrollScan, latestBiometricPunch, modalOpen, biometricScanned, form.biometricId, form.employeeCode, toast]);

  // Polling fallback while onboard modal is open
  useEffect(() => {
    if (!modalOpen || biometricScanned) return;
    const targetBio = form.biometricId || extractBiometricId(form.employeeCode);
    if (!targetBio) return;

    const interval = setInterval(async () => {
      try {
        const res = await fetch(`/api/biometric/enroll?code=${encodeURIComponent(targetBio)}`, {
          credentials: "include",
        });
        if (res.ok) {
          const data = await res.json();
          if (data.scanned && data.scan) {
            setBiometricScanned(true);
            setBiometricScanDetails({
              deviceName: data.scan.deviceName || "Hikvision DS-K1A8503MF",
              time: data.scan.timeDisplay || data.scan.time || "Just now",
              timestamp: data.scan.timestamp || new Date().toISOString(),
              employeeNo: data.scan.biometricId || targetBio,
            });
            setForm((prev) => ({ ...prev, biometricRegistered: true }));
            toast({
              variant: "success",
              title: "Hardware Fingerprint Captured!",
              description: `Device confirmed physical scan for Employee #${targetBio}.`,
            });
          }
        }
      } catch {}
    }, 2500);

    return () => clearInterval(interval);
  }, [modalOpen, biometricScanned, form.biometricId, form.employeeCode, toast]);

  async function handleSimulateHardwareScan() {
    const targetBio = form.biometricId || extractBiometricId(form.employeeCode) || "1002";
    setSimulatingScan(true);
    try {
      const res = await fetch("/api/biometric/enroll", {
        method: "POST",
        headers: csrfHeaders(),
        credentials: "include",
        body: JSON.stringify({
          employeeCode: targetBio,
          deviceName: "Hikvision DS-K1A8503MF (Sensor Test)",
        }),
      });
      const data = await res.json();
      if (res.ok && data.scan) {
        setBiometricScanned(true);
        setBiometricScanDetails({
          deviceName: data.scan.deviceName,
          time: data.scan.timeDisplay || data.scan.time,
          timestamp: data.scan.timestamp,
          employeeNo: targetBio,
        });
        setForm((prev) => ({ ...prev, biometricRegistered: true }));
        toast({
          variant: "success",
          title: "Hardware Fingerprint Captured!",
          description: `Confirmed physical scan on terminal for Employee #${targetBio}.`,
        });
      } else {
        toast({ variant: "error", title: "Could not record test scan", description: data.error });
      }
    } catch {
      toast({ variant: "error", title: "Test scan connection error" });
    } finally {
      setSimulatingScan(false);
    }
  }

  async function openOnboardModal(method: "no_fingerprint" | "biometric" = "no_fingerprint") {
    setOnboardMethod(method);
    const defaultPassword = generateStrongPassword();
    let nextCode = "";
    let nextBio = "";
    try {
      const res = await fetch("/api/employees/next-code", { credentials: "include" });
      if (res.ok) {
        const data = await res.json();
        nextCode = data.employeeCode || "";
        nextBio = data.biometricId || "";
      }
    } catch {}

    setBiometricScanned(false);
    setBiometricScanDetails(null);
    setForm({
      ...emptyOnboardForm,
      password: defaultPassword,
      employeeCode: nextCode,
      biometricId: method === "no_fingerprint" ? "" : nextBio,
      biometricRegistered: false,
    });
    setShowPassword(true);
    setError("");
    setFingerprintStatus("idle");
    setFingerprintMessage("");
    setFingerprintEnrolled(false);
    setModalOpen(true);
  }

  // Automatically open onboard modal if triggered via query param (e.g. from desktop tray or dashboard quick link)
  useEffect(() => {
    if (typeof window !== "undefined" && canOnboard) {
      const params = new URLSearchParams(window.location.search);
      if (params.get("action") === "onboard_nofp" || params.get("onboard") === "nofp" || params.get("nofp") === "1") {
        openOnboardModal("no_fingerprint");
      } else if (params.get("action") === "onboard_bio" || params.get("onboard") === "bio") {
        openOnboardModal("biometric");
      } else if (params.get("onboard") === "1" || params.get("action") === "new" || params.get("create") === "true") {
        openOnboardModal("no_fingerprint");
      }
    }
  }, [canOnboard]);

  /**
   * Assign / confirm biometric ID and push the user record to the Hikvision
   * device — same flow as gym member registration "Register on Device".
   */
  async function assignAndRegisterOnDevice() {
    const fullName = `${form.firstName} ${form.lastName}`.trim() || form.name;
    if (!fullName) {
      setFingerprintMessage("Enter the employee first and last name first.");
      setFingerprintStatus("error");
      return;
    }

    setFingerprintStatus("assigning");
    setFingerprintMessage("");
    setFingerprintEnrolled(false);

    try {
      let empNo = form.biometricId?.trim() || "";
      let empCode = form.employeeCode?.trim() || "";

      if (!empNo) {
        const idRes = await fetch("/api/fingerprint/next-id", { credentials: "include" });
        const idJson = await idRes.json();
        if (!idJson.ok) throw new Error("Could not get employee biometric ID");
        empNo = String(idJson.employeeNo || idJson.biometricId || "");
        empCode = empCode || String(idJson.employeeCode || empNo);
        setForm((f) => ({
          ...f,
          biometricId: empNo,
          employeeCode: empCode,
        }));
      }

      if (!empNo) throw new Error("Biometric / Machine Enroll ID is required");

      const syncRes = await fetch("/api/fingerprint/sync-user", {
        method: "POST",
        credentials: "include",
        headers: csrfHeaders(),
        body: JSON.stringify({
          action: "upsert",
          employeeNo: empNo,
          name: fullName,
          endDate: "2035-12-31",
          isActive: true,
        }),
      });
      const syncJson = await syncRes.json();
      if (!syncJson.ok) throw new Error(syncJson.error || "Device sync failed");

      setFingerprintStatus("assigned");
      setFingerprintMessage(`Employee No ${empNo} registered on device.`);
    } catch (err) {
      setFingerprintStatus("error");
      setFingerprintMessage(err instanceof Error ? err.message : "Unknown error");
    }
  }

  /** Remote fingerprint capture on the terminal — same as gym "Scan Fingerprint Now". */
  async function scanFingerprint() {
    const fullName = `${form.firstName} ${form.lastName}`.trim() || form.name;
    if (!form.biometricId) return;
    if (!fullName) {
      setFingerprintMessage("Enter the employee first and last name first.");
      setFingerprintStatus("error");
      return;
    }

    setFingerprintStatus("scanning");
    setFingerprintMessage("Activating terminal scanner. Please place your finger on the device...");
    try {
      // Ensure user exists on device before assigning the fingerprint template
      const syncRes = await fetch("/api/fingerprint/sync-user", {
        method: "POST",
        credentials: "include",
        headers: csrfHeaders(),
        body: JSON.stringify({
          action: "upsert",
          employeeNo: form.biometricId,
          name: fullName,
          endDate: "2035-12-31",
          isActive: true,
        }),
      });
      const syncJson = await syncRes.json();
      if (!syncJson.ok) throw new Error(syncJson.error || "Device sync failed");

      const res = await fetch("/api/fingerprint/enroll", {
        method: "POST",
        credentials: "include",
        headers: csrfHeaders(),
        body: JSON.stringify({ employeeNo: form.biometricId }),
      });
      const json = await res.json();
      if (!json.ok) throw new Error(json.error || "Fingerprint scan failed");
      setFingerprintStatus("assigned");
      setFingerprintEnrolled(true);
      setFingerprintMessage("Fingerprint successfully enrolled and saved to device!");
    } catch (err) {
      setFingerprintStatus("error");
      setFingerprintEnrolled(false);
      setFingerprintMessage(err instanceof Error ? err.message : "Scan failed");
    }
  }  // Timer effect for the 25-second active hardware scanning window
  useEffect(() => {
    let timer: NodeJS.Timeout | null = null;
    if (scanStep === "scanning") {
      if (scanCountdown > 0) {
        timer = setTimeout(() => {
          setScanCountdown((prev) => prev - 1);
        }, 1000);
      } else {
        setScanStep("error");
        setScanErrorMessage("The terminal timed out before detecting a finger touch on the optical sensor.");
      }
    }
    return () => {
      if (timer) clearTimeout(timer);
    };
  }, [scanStep, scanCountdown]);

  /** Finalize employee creation in DB & record today's Check-In attendance once fingerprint is verified on terminal */
  async function finalizeBiometricEnrollment(info: EnrollingBiometricInfo) {
    try {
      let createdUserId = info.userId;
      let finalPassword = info.temporaryPassword;

      // 1. If this is a new employee registration, commit to the database NOW:
      if (info.isNewRegistration && !createdUserId) {
        const payload = {
          ...(info.pendingFormData || {}),
          name: info.name,
          email: info.email,
          role: info.role,
          department: info.department,
          title: info.title,
          employeeCode: info.employeeCode,
          biometricId: info.biometricId,
          biometricRegistered: true,
          biometricDevice: "Hikvision DS-K1A8503MF",
          fingerprintEnrolled: true,
          status: "active",
          temporaryPassword: info.temporaryPassword || info.pendingFormData?.password,
        };

        const res = await fetch("/api/employees", {
          method: "POST",
          headers: csrfHeaders(),
          credentials: "include",
          body: JSON.stringify(payload),
        });

        const json = await res.json();
        if (!res.ok) throw new Error(json.error || "Failed to create employee record");

        createdUserId = json.employee?.id;
        finalPassword = json.credentials?.password || json.temporaryPassword || info.temporaryPassword || info.pendingFormData?.password;

        if (createdUserId && finalPassword) {
          try {
            const stored = JSON.parse(localStorage.getItem("nexahr_employee_passwords") || "{}");
            stored[createdUserId] = finalPassword;
            localStorage.setItem("nexahr_employee_passwords", JSON.stringify(stored));
          } catch {}
        }
      }

      // 2. Best-effort punch Check-In so today's attendance starts immediately:
      await fetch("/api/biometric/hikvision", {
        method: "POST",
        headers: csrfHeaders(),
        credentials: "include",
        body: JSON.stringify({
          employeeNo: info.biometricId,
          time: new Date().toISOString(),
          deviceName: "Hikvision DS-K1A8503MF (Onboard Scan)",
        }),
      }).catch(() => {});

      // 3. Update state & present credentials handover
      setScanStep("success");
      const updatedInfo: EnrollingBiometricInfo = {
        ...info,
        userId: createdUserId,
        temporaryPassword: finalPassword,
      };
      setEnrollingBiometric(updatedInfo);
      setBiometricScanned(true);
      setBiometricScanDetails({
        deviceName: "Hikvision DS-K1A8503MF",
        time: new Date().toLocaleTimeString(),
        timestamp: new Date().toISOString(),
        employeeNo: info.biometricId,
      });

      toast({
        variant: "success",
        title: "Hardware Fingerprint Verified!",
        description: `Fingerprint linked to ${info.name} (Machine ID #${info.biometricId}).`,
      });

      loadTable();
      loadDirectory();
    } catch (err) {
      setScanStep("error");
      setScanErrorMessage(err instanceof Error ? err.message : "Error saving employee registration");
    }
  }

  // Desktop app real-time biometric scan event listener for instant hardware enrollment
  useEffect(() => {
    if (typeof window === "undefined" || !window.electronAPI?.onBiometricScan) return;
    const unsub = window.electronAPI.onBiometricScan((data: any) => {
      if (enrollingBiometric && scanStep === "scanning") {
        const targetBio = String(enrollingBiometric.biometricId).trim();
        const incomingBio = String(data?.employeeNo || "").trim();
        if (incomingBio === targetBio || !targetBio || enrollingBiometric.isNewRegistration) {
          void finalizeBiometricEnrollment(enrollingBiometric);
        }
      }
    });
    return () => unsub();
  }, [enrollingBiometric, scanStep]);

  /** Trigger live hardware optical scan on the Hikvision terminal */
  async function startBiometricScan(info: EnrollingBiometricInfo) {
    setScanStep("scanning");
    setScanCountdown(25);
    setScanErrorMessage("");
    setScanErrorCode(null);

    // Beep hardware terminal from desktop app if available
    if (typeof window !== "undefined" && window.electronAPI?.triggerDeviceBeep) {
      window.electronAPI.triggerDeviceBeep().catch(() => {});
    }

    // In Desktop App: trigger direct hardware enrollment on the local LAN Hikvision terminal
    if (typeof window !== "undefined" && window.electronAPI?.isDesktop) {
      if (window.electronAPI.enrollBiometric) {
        try {
          const res = await window.electronAPI.enrollBiometric({
            employeeNo: info.biometricId,
            name: info.name,
          });
          if (res?.ok) {
            await finalizeBiometricEnrollment(info);
            return;
          } else if (res?.error && res.code !== "NO_FINGER" && res.code !== "TIMEOUT") {
            setScanStep("error");
            setScanErrorMessage(res.error);
            setScanErrorCode(res.code || null);
            return;
          }
        } catch (e) {
          console.warn("Desktop direct hardware enroll error:", e);
        }
      }
      return;
    }

    try {
      // Best-effort ensure user is pushed to device first
      await fetch("/api/fingerprint/sync-user", {
        method: "POST",
        credentials: "include",
        headers: csrfHeaders(),
        body: JSON.stringify({
          employeeNo: info.biometricId,
          name: info.name,
          endDate: "2035-12-31",
          action: "upsert",
          isActive: true,
        }),
      }).catch(() => {});

      // Call physical terminal optical sensor capture (when server is on same LAN)
      const res = await fetch("/api/fingerprint/enroll", {
        method: "POST",
        credentials: "include",
        headers: csrfHeaders(),
        body: JSON.stringify({
          employeeNo: info.biometricId,
          name: info.name,
          userId: info.userId || null,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        setScanStep("error");
        setScanErrorMessage(data.error || "Terminal did not detect a finger touch on the optical sensor.");
        setScanErrorCode(data.code || null);
        return;
      }

      // Fingerprint verified on terminal! Finalize employee creation & attendance Check-In:
      await finalizeBiometricEnrollment(info);
    } catch (err) {
      setScanStep("error");
      setScanErrorMessage(err instanceof Error ? err.message : "Network error contacting terminal");
    }
  }

  /** Trigger enrollment for an existing employee in the directory */
  function handleEnrollExisting(emp: Employee) {
    const bioId = emp.biometric_id || extractBiometricId(emp.employee_code);
    const info: EnrollingBiometricInfo = {
      userId: emp.id,
      name: emp.name,
      employeeCode: emp.employee_code || `MV-${bioId}`,
      biometricId: bioId,
      email: emp.email,
      role: emp.role,
      department: emp.department,
      title: emp.title,
      isNewRegistration: false,
    };
    setEnrollingBiometric(info);
    startBiometricScan(info);
  }

  async function handleCreate(e?: React.FormEvent) {
    if (e && typeof e.preventDefault === "function") {
      e.preventDefault();
    }
    setError("");
    const fullName = `${form.firstName} ${form.lastName}`.trim() || form.name;
    if (!fullName) {
      setError("First and last name are required");
      return;
    }
    if (!form.email) {
      setError("Work email is required");
      return;
    }

    const finalCode = form.employeeCode || form.biometricId;
    const bioId = form.biometricId || extractBiometricId(finalCode);
    if (!bioId) {
      setError("Machine Enroll ID is required for hardware biometric verification. Or select 'Onboard Without Fingerprint' mode.");
      return;
    }

    // Save pending form data WITHOUT inserting into database yet!
    const pendingData = {
      ...form,
      name: fullName,
      employeeCode: finalCode,
      biometricId: bioId,
      baseSalary: form.baseSalary === "" ? null : Number(form.baseSalary),
    };

    // Close onboarding input form modal
    setModalOpen(false);
    setBiometricScanned(false);
    setBiometricScanDetails(null);

    // Open Hardware Biometric Verification Modal
    const enrollInfo: EnrollingBiometricInfo = {
      name: fullName,
      employeeCode: finalCode,
      biometricId: bioId,
      email: form.email,
      temporaryPassword: form.password,
      role: form.role,
      department: form.department,
      title: form.title,
      isNewRegistration: true,
      pendingFormData: pendingData,
    };
    setEnrollingBiometric(enrollInfo);
    startBiometricScan(enrollInfo);
  }

  async function handleCreateWithoutFingerprint(e?: React.FormEvent) {
    if (e && typeof e.preventDefault === "function") {
      e.preventDefault();
    }
    setError("");
    const fullName = `${form.firstName} ${form.lastName}`.trim() || form.name;
    if (!fullName) {
      setError("First and last name are required");
      return;
    }
    if (!form.email) {
      setError("Work email is required");
      return;
    }

    setSaving(true);
    try {
      const finalCode = form.employeeCode?.trim() || "";
      const tempPass = form.password || generateStrongPassword();

      const payload = {
        ...form,
        name: fullName,
        email: form.email,
        password: tempPass,
        role: form.role,
        department: form.department,
        title: form.title,
        employeeCode: finalCode || undefined,
        biometricId: null,
        biometricRegistered: false,
        biometricDevice: null,
        fingerprintEnrolled: false,
        status: "active",
        baseSalary: form.baseSalary === "" ? null : Number(form.baseSalary),
      };

      const res = await fetch("/api/employees", {
        method: "POST",
        headers: csrfHeaders(),
        credentials: "include",
        body: JSON.stringify(payload),
      });

      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to onboard employee");

      const createdUserId = json.employee?.id;
      const finalPassword = json.credentials?.password || json.temporaryPassword || tempPass;

      if (createdUserId && finalPassword) {
        try {
          const stored = JSON.parse(localStorage.getItem("nexahr_employee_passwords") || "{}");
          stored[createdUserId] = finalPassword;
          localStorage.setItem("nexahr_employee_passwords", JSON.stringify(stored));
        } catch {}
      }

      setModalOpen(false);
      setCreatedCredentials({
        name: fullName,
        email: form.email,
        password: finalPassword,
        role: form.role,
        department: form.department,
        title: form.title,
        employeeCode: json.employee?.employee_code || finalCode,
        biometricId: undefined,
        biometricRegistered: false,
        fingerprintEnrolled: false,
      });

      toast({
        variant: "success",
        title: "Employee Onboarded!",
        description: `${fullName} has been registered successfully without biometric fingerprint.`,
      });

      loadTable();
      loadDirectory();
    } catch (err: any) {
      setError(err?.message || "Failed to onboard employee");
    } finally {
      setSaving(false);
    }
  }

  async function handleOnboardSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (onboardMethod === "no_fingerprint") {
      await handleCreateWithoutFingerprint(e);
    } else {
      await handleCreate(e);
    }
  }

  async function finalizeWithoutFingerprint(info: EnrollingBiometricInfo) {
    try {
      let createdUserId = info.userId;
      let finalPassword = info.temporaryPassword;

      if (info.isNewRegistration && !createdUserId) {
        const payload = {
          ...(info.pendingFormData || {}),
          name: info.name,
          email: info.email,
          role: info.role,
          department: info.department,
          title: info.title,
          employeeCode: info.employeeCode,
          biometricId: info.biometricId || null,
          biometricRegistered: false,
          biometricDevice: null,
          fingerprintEnrolled: false,
          status: "active",
          temporaryPassword: info.temporaryPassword || info.pendingFormData?.password,
        };

        const res = await fetch("/api/employees", {
          method: "POST",
          headers: csrfHeaders(),
          credentials: "include",
          body: JSON.stringify(payload),
        });

        const json = await res.json();
        if (!res.ok) throw new Error(json.error || "Failed to create employee record");

        createdUserId = json.employee?.id;
        finalPassword = json.credentials?.password || json.temporaryPassword || info.temporaryPassword || info.pendingFormData?.password;

        if (createdUserId && finalPassword) {
          try {
            const stored = JSON.parse(localStorage.getItem("nexahr_employee_passwords") || "{}");
            stored[createdUserId] = finalPassword;
            localStorage.setItem("nexahr_employee_passwords", JSON.stringify(stored));
          } catch {}
        }
      }

      setEnrollingBiometric(null);
      setCreatedCredentials({
        name: info.name,
        email: info.email,
        password: finalPassword,
        role: info.role,
        department: info.department,
        title: info.title,
        employeeCode: info.employeeCode,
        biometricId: info.biometricId || undefined,
        biometricRegistered: false,
        fingerprintEnrolled: false,
      });

      toast({
        variant: "success",
        title: "Onboarding Finalized!",
        description: `${info.name} onboarded successfully without biometric registration.`,
      });

      loadTable();
      loadDirectory();
    } catch (err: any) {
      toast({
        variant: "error",
        title: "Registration Error",
        description: err instanceof Error ? err.message : "Error saving employee record",
      });
    }
  }

  const [companyBranches, setCompanyBranches] = useState<{ id: string; name: string; is_headquarters?: boolean }[]>([]);

  useEffect(() => {
    (async () => {
      try {
        const companyId = (profile as any)?.company_id || (profile?.company as any)?.id;
        if (companyId) {
          const res = await fetch(`/api/companies/${companyId}/branches`, { credentials: "include" });
          if (res.ok) {
            const data = await res.json();
            if (data.branches && data.branches.length > 0) {
              setCompanyBranches(data.branches);
              return;
            }
          }
        }
      } catch {}
      setCompanyBranches([{ id: "hq", name: "Headquarters", is_headquarters: true }]);
    })();
  }, [(profile as any)?.company_id, (profile?.company as any)?.id]);

  function openEdit(emp: Employee) {
    setEditTarget(emp);
    setEditError("");
    setSalarySuggestion(null);
    setEditForm({
      name: emp.name,
      department: emp.department,
      title: emp.title,
      branchName: emp.branch_name || "Headquarters",
      phone: emp.phone || "",
      passportNumber: emp.passport_number || "",
      nicNumber: emp.nic_number || "",
      role: emp.role,
      startDate: emp.start_date || "",
      employmentType: emp.employment_type,
      baseSalary: emp.base_salary ?? "",
      managerId: emp.manager_id || "",
      leaveAnnual: emp.leave_annual,
      leaveCasual: emp.leave_casual,
      leaveMedical: emp.leave_medical,
    });
  }

  function yearsSince(dateStr: string | null | undefined): number {
    if (!dateStr) return 0;
    const start = new Date(dateStr);
    if (Number.isNaN(start.getTime())) return 0;
    const years = (Date.now() - start.getTime()) / (1000 * 60 * 60 * 24 * 365.25);
    return Math.max(0, Math.floor(years));
  }

  async function fetchSalarySuggestion() {
    if (!editTarget?.education_qualification) return;
    setSalaryLoading(true);
    try {
      const res = await fetch("/api/salary/calculate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          educationLevel: editTarget.education_qualification,
          department: String(editForm.department ?? editTarget.department ?? "General"),
          experienceYears: yearsSince(String(editForm.startDate ?? editTarget.start_date ?? "")),
        }),
      });
      const data = await res.json();
      if (res.ok) setSalarySuggestion(data);
    } catch {
    } finally {
      setSalaryLoading(false);
    }
  }

  useEffect(() => {
    if (editTarget?.education_qualification) {
      fetchSalarySuggestion();
    } else {
      setSalarySuggestion(null);
    }
  }, [editTarget]);

  async function handleEditSave(e: React.FormEvent) {
    e.preventDefault();
    if (!editTarget) return;
    setEditError("");
    setSaving(true);
    const payload = {
      ...editForm,
      leaveAnnual: Number(editForm.leaveAnnual),
      leaveCasual: Number(editForm.leaveCasual),
      leaveMedical: Number(editForm.leaveMedical),
    };
    const res = await fetch(`/api/employees/${editTarget.id}`, {
      method: "PUT",
      credentials: "include",
      headers: csrfHeaders(),
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    setSaving(false);
    if (!res.ok) { setEditError(data.error || "Could not save changes"); return; }
    toast({ variant: "success", title: "Changes saved", description: `${editTarget.name}'s profile has been updated.` });
    setEditTarget(null);
    loadTable(); loadDirectory();
  }

  const triggerResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetTarget || !resetPasswordValue) return;
    setResetPasswordLoading(true);
    setResetPasswordError("");
    setResetPasswordSuccess("");
    try {
      const res = await fetch(`/api/employees/${resetTarget.id}/reset-password`, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...csrfHeaders() },
        body: JSON.stringify({ password: resetPasswordValue }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not reset password");
      
      const newPassword = resetPasswordValue;
      const targetEmp = resetTarget;
      setResetTarget(null);
      setResetPasswordValue("");
      setCreatedCredentials({
        name: targetEmp.name,
        email: targetEmp.email,
        password: newPassword,
        role: targetEmp.role,
        department: targetEmp.department,
        title: targetEmp.title,
      });
      toast({ variant: "success", title: "Password updated", description: `New password generated for ${targetEmp.name}.` });
    } catch (err: any) {
      setResetPasswordError(err.message);
    } finally {
      setResetPasswordLoading(false);
    }
  };

  async function startOffboarding(e: React.FormEvent) {
    e.preventDefault();
    if (!offboardTarget) return;
    setSaving(true);
    const res = await fetch("/api/offboarding", {
      method: "POST",
      credentials: "include",
      headers: csrfHeaders(),
      body: JSON.stringify({ userId: offboardTarget.id, reason: offboardReason }),
    });
    const data = await res.json().catch(() => ({}));
    setSaving(false);
    if (res.ok) {
      toast({ variant: "success", title: "Offboarding started", description: `${offboardTarget.name}'s exit process has been initiated.` });
      setOffboardTarget(null);
      setOffboardReason("");
      loadTable(); loadDirectory();
    } else {
      toast({ variant: "error", title: data.error || "Couldn't start offboarding" });
    }
  }

  async function applyBulkAction() {
    if (!bulkAction || selected.size === 0) return;
    setBulkBusy(true);
    const res = await fetch("/api/employees/bulk", {
      method: "POST",
      credentials: "include",
      headers: csrfHeaders(),
      body: JSON.stringify({ ids: Array.from(selected), action: bulkAction, value: bulkValue }),
    });
    setBulkBusy(false);
    if (res.ok) {
      toast({ variant: "success", title: `Updated ${selected.size} employee${selected.size === 1 ? "" : "s"}` });
      setSelected(new Set());
      setBulkAction(""); setBulkValue("");
      loadTable(); loadDirectory();
    } else {
      toast({ variant: "error", title: "Bulk action failed" });
    }
  }

  async function exportCSV() {
    const res = await fetch(`/api/employees?${buildParams({ paginate: false })}`, { credentials: "include" });
    if (!res.ok) return;
    const data = await res.json();
    downloadText(`nexahr-employees-${new Date().toISOString().slice(0, 10)}.csv`, toCSV(data.employees));
  }

  function handleImportFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async () => {
      const text = String(reader.result || "");
      const parsed = parseCSV(text);
      if (parsed.length === 0) return;
      setImporting(true);
      const res = await fetch("/api/employees/import", {
        method: "POST",
        credentials: "include",
        headers: csrfHeaders(),
        body: JSON.stringify({ rows: parsed, dryRun: true }),
      });
      const data = await res.json();
      setImporting(false);
      if (res.ok) {
        setPendingImportRows(parsed);
        setImportPreview(data);
      } else {
        setImportReport({ created: 0, total: parsed.length, results: [{ row: 0, email: "", ok: false, error: data.error || "Import failed" }] });
      }
    };
    reader.readAsText(file);
    e.target.value = "";
  }

  async function confirmImport() {
    if (!pendingImportRows) return;
    setImporting(true);
    const res = await fetch("/api/employees/import", {
      method: "POST",
      credentials: "include",
      headers: csrfHeaders(),
      body: JSON.stringify({ rows: pendingImportRows }),
    });
    const data = await res.json();
    setImporting(false);
    setImportPreview(null);
    setPendingImportRows(null);
    if (res.ok) {
      setImportReport(data);
      toast({ variant: "success", title: "Import complete", description: `${data.created ?? 0} of ${pendingImportRows.length} rows created.` });
      loadTable(); loadDirectory();
    } else {
      setImportReport({ created: 0, total: pendingImportRows.length, results: [{ row: 0, email: "", ok: false, error: data.error || "Import failed" }] });
      toast({ variant: "error", title: "Import failed", description: data.error });
    }
  }

  function cancelImportPreview() {
    setImportPreview(null);
    setPendingImportRows(null);
  }

  async function archiveEmployee() {
    if (!archiveTarget) return;
    setSaving(true);
    const res = await fetch(`/api/employees/${archiveTarget.id}`, {
      method: "DELETE",
      credentials: "include",
      headers: csrfHeaders(),
      body: JSON.stringify({ reason: archiveReason }),
    });
    setSaving(false);
    setArchiveTarget(null);
    setArchiveReason("");
    if (res.ok) {
      toast({ variant: "success", title: "Employee archived", description: `${archiveTarget.name} has been archived.` });
    } else {
      toast({ variant: "error", title: "Couldn't archive employee" });
    }
    loadTable(); loadDirectory();
  }

  async function restoreEmployee(id: string) {
    setBusyId(id);
    const res = await fetch(`/api/employees/${id}`, {
      method: "PATCH",
      credentials: "include",
      headers: csrfHeaders(),
      body: JSON.stringify({ action: "restore" }),
    });
    setBusyId(null);
    if (res.ok) {
      toast({ variant: "success", title: "Employee restored" });
    } else {
      toast({ variant: "error", title: "Couldn't restore employee" });
    }
    loadTable(); loadDirectory();
  }

  const orgChartRoots = useMemo(() => {
    const visible = directory.filter((e) => e.account_status === "active" || e.account_status === "offboarding");
    const byId = new Map(visible.map((e) => [e.id, e]));
    const roots = visible.filter((e) => !e.manager_id || !byId.has(e.manager_id));
    return { visible, roots };
  }, [directory]);

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return (
    <AppShell>
      <div className="bg-slate-800 text-white rounded-xl p-5 border border-slate-700 shadow-sm flex items-center justify-between flex-wrap gap-4">
        <div className="flex items-center gap-3.5">
          <div className="w-10 h-10 rounded-lg bg-slate-700 border border-slate-600 flex items-center justify-center shrink-0">
            <Users className="w-5 h-5 text-slate-200" />
          </div>
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-300">Employee Directory</p>
            <p className="text-xl font-bold text-white tabular-nums">
              {directory.filter((e) => e.account_status === "active").length} <span className="text-xs font-normal text-slate-300">active staff</span>
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <div className="flex items-center bg-slate-900/70 border border-slate-700 rounded-lg p-0.5">
            <button
              onClick={() => setView("table")}
              className={clsx("flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-md transition-colors cursor-pointer", view === "table" ? "bg-blue-600 text-white" : "text-slate-300 hover:text-white")}
            >
              <Table2 className="w-3.5 h-3.5" /> Table
            </button>
            <button
              onClick={() => setView("orgchart")}
              className={clsx("flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-md transition-colors cursor-pointer", view === "orgchart" ? "bg-blue-600 text-white" : "text-slate-300 hover:text-white")}
            >
              <Network className="w-3.5 h-3.5" /> Org chart
            </button>
          </div>
          {canApprove && (
            <>
              <button onClick={exportCSV} className="flex items-center gap-1.5 text-xs font-medium px-3 py-2 rounded-lg bg-slate-700 hover:bg-slate-600 border border-slate-600 text-white transition-colors cursor-pointer">
                <Download className="w-3.5 h-3.5" /> Export
              </button>
              {isAdmin && (
                <>
                  <button
                    onClick={() => fileInputRef.current?.click()}
                    disabled={importing}
                    className="flex items-center gap-1.5 text-xs font-medium px-3 py-2 rounded-lg bg-slate-700 hover:bg-slate-600 border border-slate-600 text-white disabled:opacity-50 transition-colors cursor-pointer"
                  >
                    {importing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />} Import
                  </button>
                  <input ref={fileInputRef} type="file" accept=".csv,text/csv" className="hidden" onChange={handleImportFile} />
                </>
              )}
            </>
          )}
          {canOnboard && (
            <div className="flex items-center gap-2">
              <button
                onClick={() => openOnboardModal("no_fingerprint")}
                className="flex items-center gap-1.5 bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold px-3.5 py-2 rounded-lg transition-colors cursor-pointer"
                title="Onboard employee without biometric fingerprint"
              >
                <UserPlus className="w-3.5 h-3.5" />
                <span>Add Employee</span>
              </button>
              <button
                onClick={() => openOnboardModal("biometric")}
                className="flex items-center gap-1.5 bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold px-3.5 py-2 rounded-lg transition-colors cursor-pointer"
                title="Onboard employee and enroll biometric fingerprint"
              >
                <Fingerprint className="w-3.5 h-3.5" />
                <span>Add + Biometric</span>
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Password Reset Modal is defined at bottom of return */}

      {importPreview && pendingImportRows && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-slate-900/40" onClick={cancelImportPreview} />
          <div className="relative bg-white rounded-3xl p-6 w-full max-w-2xl shadow-[0_6px_16px_rgba(15,23,42,0.07),0_1px_4px_rgba(15,23,42,0.05)] ring-1 ring-white/[0.08] max-h-[85vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-2">
              <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-blue-500" /> Import preview (dry run)
              </h2>
              <button onClick={cancelImportPreview} className="w-8 h-8 rounded-full hover:bg-slate-100 flex items-center justify-center">
                <X className="w-4 h-4 text-slate-500" />
              </button>
            </div>
            <p className="text-xs text-slate-500 mb-4">
              Nothing has been created yet — review the {importPreview.total} row{importPreview.total === 1 ? "" : "s"} below, then confirm.
              <span className="font-semibold text-emerald-600"> {importPreview.valid} valid</span>
              {importPreview.invalid > 0 && <span className="font-semibold text-red-500"> · {importPreview.invalid} will fail</span>}
            </p>
            <div className="space-y-1.5 max-h-96 overflow-y-auto">
              {importPreview.results.map((r) => (
                <div
                  key={r.row}
                  className={clsx(
                    "flex items-start justify-between gap-4 p-3 rounded-xl border text-xs",
                    r.ok ? (r.warnings ? "border-amber-500/25 bg-amber-50/50" : "border-slate-200") : "border-red-500/25 bg-red-50/50"
                  )}
                >
                  <div className="min-w-0">
                    <p className="font-medium text-slate-700">Row {r.row}{r.email ? ` — ${r.email}` : ""}</p>
                    {r.error && <p className="text-red-500 mt-0.5">{r.error}</p>}
                    {r.warnings?.map((w, i) => (
                      <p key={i} className="text-amber-600 mt-0.5 flex items-center gap-1"><AlertTriangle className="w-3 h-3 shrink-0" /> {w}</p>
                    ))}
                  </div>
                  <span className={clsx("shrink-0 text-[11px] font-semibold px-2 py-0.5 rounded-full", r.ok ? "bg-emerald-50 text-emerald-700" : "bg-red-50 text-red-700")}>
                    {r.ok ? "Ready" : "Skipped"}
                  </span>
                </div>
              ))}
            </div>
            <div className="flex items-center justify-end gap-2 mt-5 pt-4 border-t border-slate-200">
              <button onClick={cancelImportPreview} className="text-sm font-medium text-slate-500 hover:text-slate-700 px-4 py-2">Cancel</button>
              <button
                disabled={importPreview.valid === 0 || importing}
                onClick={confirmImport}
                className="btn-press flex items-center gap-2 bg-blue-600 text-white text-sm font-semibold px-5 py-2.5 rounded-full hover:bg-blue-700 disabled:opacity-50"
              >
                {importing && <Loader2 className="w-4 h-4 animate-spin" />} Confirm import ({importPreview.valid})
              </button>
            </div>
          </div>
        </div>
      )}

      {archiveTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-slate-900/40" onClick={() => setArchiveTarget(null)} />
          <div className="relative bg-white rounded-3xl p-6 w-full max-w-sm shadow-[0_6px_16px_rgba(15,23,42,0.07),0_1px_4px_rgba(15,23,42,0.05)] ring-1 ring-white/[0.08]">
            <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2 mb-2">
              <Archive className="w-4 h-4 text-slate-700" /> Archive {archiveTarget.name}?
            </h2>
            <p className="text-xs text-slate-500 mb-4">
              This hides them from the active roster and blocks login, but keeps their full history — payroll, leave, attendance.
              You can restore them anytime from the &quot;Archived&quot; filter.
            </p>
            <textarea
              value={archiveReason}
              onChange={(e) => setArchiveReason(e.target.value)}
              placeholder="Reason (optional)"
              rows={2}
              className="w-full text-sm border border-slate-200 rounded-xl px-3 py-2.5 outline-none focus:border-blue-400 mb-4 resize-none"
            />
            <div className="flex items-center justify-end gap-2">
              <button onClick={() => setArchiveTarget(null)} className="text-sm font-medium text-slate-500 hover:text-slate-700 px-4 py-2">Cancel</button>
              <button
                disabled={saving}
                onClick={archiveEmployee}
                className="btn-press flex items-center gap-2 bg-slate-900 text-white text-sm font-semibold px-5 py-2.5 rounded-full hover:bg-slate-800 disabled:opacity-50"
              >
                {saving && <Loader2 className="w-4 h-4 animate-spin" />} Archive employee
              </button>
            </div>
          </div>
        </div>
      )}

      {importReport && (
        <div className="bg-white rounded-3xl p-6 shadow-premium ring-1 ring-slate-200 border-2 border-blue-500/25">
          <div className="flex items-center justify-between mb-2">
            <p className="font-semibold text-slate-900 flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-blue-500" />
              Import finished — {importReport.created} of {importReport.total} accounts created
            </p>
            <button onClick={() => setImportReport(null)} className="w-7 h-7 rounded-full hover:bg-slate-100 flex items-center justify-center">
              <X className="w-3.5 h-3.5 text-slate-500" />
            </button>
          </div>
          {importReport.results.some((r) => !r.ok) && (
            <div className="mt-2 max-h-40 overflow-y-auto text-xs space-y-1">
              {importReport.results.filter((r) => !r.ok).map((r, i) => (
                <p key={i} className="text-red-500">Row {r.row}{r.email ? ` (${r.email})` : ""}: {r.error}</p>
              ))}
            </div>
          )}
          <p className="text-[11px] text-slate-500 mt-2">
            CSV columns: name, email, password, role, department, title, startDate, employmentType, baseSalary
          </p>
        </div>
      )}

      {view === "table" ? (
        <div className="bg-white rounded-xl p-5 shadow-sm border border-slate-200">
          <div className="flex items-center justify-between mb-4 flex-wrap gap-3">
            <p className="font-semibold text-slate-900 text-sm">All employees</p>
            <div className="flex items-center gap-2 flex-wrap">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search name, email, title…"
                  className="text-xs bg-slate-50 border border-slate-200 rounded-lg pl-8 pr-3 py-1.5 outline-none focus:border-blue-500 w-52"
                />
              </div>
              <select value={department} onChange={(e) => setDepartment(e.target.value)} className="text-xs bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 outline-none focus:border-blue-500">
                <option value="">All departments</option>
                {departments.map((d) => <option key={d} value={d}>{d}</option>)}
              </select>
              <select value={roleFilter} onChange={(e) => setRoleFilter(e.target.value)} className="text-xs bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 outline-none focus:border-blue-500">
                <option value="">All roles</option>
                {isAdmin && <option value="super_admin">Super Admin</option>}
                <option value="hr_director">HR Director</option>
                <option value="hr_admin">HR Admin</option>
                <option value="stock_manager">Stock Manager</option>
                <option value="accountant">Accountant</option>
                <option value="employee">Employee</option>
              </select>
              <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="text-xs bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 outline-none focus:border-blue-500">
                <option value="">All statuses</option>
                <option value="active">Active</option>
                <option value="offboarding">Offboarding</option>
                <option value="offboarded">Offboarded</option>
                {isAdmin && <option value="archived">Archived</option>}
              </select>
            </div>
          </div>

          {canApprove && selected.size > 0 && (
            <div className="flex items-center gap-2 flex-wrap mb-4 p-3 rounded-2xl bg-blue-50 border border-blue-500/25">
              <span className="text-xs font-semibold text-blue-700">{selected.size} selected</span>
              <select value={bulkAction} onChange={(e) => { setBulkAction(e.target.value); setBulkValue(""); }} className="text-xs border border-blue-200 rounded-full px-3 py-1.5 outline-none">
                <option value="">Bulk action…</option>
                <option value="set_department">Set department</option>
                {isAdmin && <option value="set_role">Set role</option>}
                <option value="set_manager">Set manager</option>
              </select>
              {bulkAction === "set_department" && (
                <input value={bulkValue} onChange={(e) => setBulkValue(e.target.value)} placeholder="Department name" className="text-xs border border-blue-200 rounded-full px-3 py-1.5 outline-none w-40" />
              )}
              {bulkAction === "set_role" && (
                <select value={bulkValue} onChange={(e) => setBulkValue(e.target.value)} className="text-xs border border-blue-200 rounded-full px-3 py-1.5 outline-none">
                  <option value="">Choose role</option>
                  <option value="super_admin">Super Admin</option>
                  <option value="hr_director">HR Director</option>
                  <option value="hr_admin">HR Admin</option>
                  <option value="employee">Employee</option>
                </select>
              )}
              {bulkAction === "set_manager" && (
                <select value={bulkValue} onChange={(e) => setBulkValue(e.target.value)} className="text-xs border border-blue-200 rounded-full px-3 py-1.5 outline-none">
                  <option value="">No manager</option>
                  {directory.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
                </select>
              )}
              <button
                disabled={!bulkAction || bulkBusy || (bulkAction !== "set_manager" && !bulkValue)}
                onClick={applyBulkAction}
                className="btn-press text-xs font-semibold px-3 py-1.5 rounded-full bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-50 flex items-center gap-1.5"
              >
                {bulkBusy && <Loader2 className="w-3 h-3 animate-spin" />} Apply
              </button>
              <button onClick={() => setSelected(new Set())} className="text-xs font-medium text-slate-500 hover:text-slate-700">Clear</button>
            </div>
          )}

          {loading ? (
            <SkeletonTable rows={7} cols={canApprove ? 9 : 8} />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-slate-500 text-xs">
                    {canApprove && (
                      <th className="pb-3 pr-2 w-6">
                        <button onClick={toggleSelectAll}>
                          {selected.size === employees.length && employees.length > 0
                            ? <CheckSquare className="w-4 h-4 text-blue-500" />
                            : <Square className="w-4 h-4 text-slate-600" />}
                        </button>
                      </th>
                    )}
                    <SortHeader col="employee_code" label="Code" sort={sort} onToggle={toggleSort} />
                    <SortHeader col="name" label="Name" sort={sort} onToggle={toggleSort} />
                    <SortHeader col="email" label="Email" sort={sort} onToggle={toggleSort} />
                    <SortHeader col="department" label="Department" sort={sort} onToggle={toggleSort} />
                    <SortHeader col="role" label="Role" sort={sort} onToggle={toggleSort} />
                    <SortHeader col="account_status" label="Status" sort={sort} onToggle={toggleSort} />
                    <SortHeader col="start_date" label="Start date" sort={sort} onToggle={toggleSort} />
                    <th className="font-medium pb-3 pr-4">Qualification</th>
                    <th className="font-medium pb-3 pr-4">Leave balance</th>
                    {canApprove && <th className="font-medium pb-3" />}
                  </tr>
                </thead>
                <tbody>
                  {employees.map((e) => (
                    <tr key={e.id} className="border-t border-slate-100">
                      {canApprove && (
                        <td className="py-3 pr-2">
                          <button onClick={() => toggleSelect(e.id)}>
                            {selected.has(e.id) ? <CheckSquare className="w-4 h-4 text-blue-500" /> : <Square className="w-4 h-4 text-slate-600" />}
                          </button>
                        </td>
                      )}
                      <td className="py-2.5 pr-3 font-mono text-xs whitespace-nowrap">
                        <div className="flex items-center gap-1.5">
                          <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-800 border border-slate-200 font-semibold">
                            {e.employee_code || "MV-1001"}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleEnrollExisting(e)}
                            className={clsx(
                              "inline-flex items-center gap-1 text-[10px] font-medium px-1.5 py-0.5 rounded border cursor-pointer transition-colors",
                              e.biometric_registered
                                ? "text-emerald-700 bg-emerald-50 border-emerald-200 hover:bg-emerald-100"
                                : "text-amber-700 bg-amber-50 border-amber-200 hover:bg-amber-100"
                            )}
                            title={e.biometric_registered ? "Biometric enrolled — click to re-scan" : "Click to enroll fingerprint"}
                          >
                            <Fingerprint className="w-3 h-3 shrink-0" />
                            <span>#{e.biometric_id || extractBiometricId(e.employee_code)}</span>
                          </button>
                        </div>
                      </td>
                      <td className="py-2.5 pr-3 font-medium text-slate-900">
                        <span className="whitespace-nowrap">{e.name}</span>
                        {e.manager?.name && <span className="block text-[11px] font-normal text-slate-500">reports to {e.manager.name}</span>}
                      </td>
                      <td className="py-2.5 pr-3 text-slate-500 text-xs">{e.email}</td>
                      <td className="py-2.5 pr-3 text-slate-600 text-xs">{e.department}</td>
                      <td className="py-2.5 pr-3">
                        <span className={clsx("text-[11px] font-medium px-2 py-0.5 rounded capitalize whitespace-nowrap", ROLE_BADGE[e.role])}>{e.role}</span>
                      </td>
                      <td className="py-2.5 pr-3">
                        {e.deleted_at ? (
                          <span className={clsx("text-[11px] font-medium px-2 py-0.5 rounded capitalize whitespace-nowrap", ARCHIVED_BADGE)}>Archived</span>
                        ) : (
                          <span className={clsx("text-[11px] font-medium px-2 py-0.5 rounded capitalize whitespace-nowrap", STATUS_BADGE[e.account_status])}>{e.account_status}</span>
                        )}
                      </td>
                      <td className="py-2.5 pr-3 text-slate-500 text-xs whitespace-nowrap">{e.start_date || "—"}</td>
                      <td className="py-2.5 pr-3">
                        {e.education_qualification ? (
                          <span className={clsx("text-[11px] font-medium px-2 py-0.5 rounded whitespace-nowrap", QUALIFICATION_BADGE[e.education_qualification] || "bg-slate-100 text-slate-600")}>
                            {e.education_qualification}
                          </span>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>
                      <td className="py-2.5 pr-3 text-slate-600 text-xs whitespace-nowrap tabular-nums">{e.leave_annual + e.leave_casual + e.leave_medical}d</td>
                      {canApprove && (
                        <td className="py-2.5 text-left whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            <button
                              onClick={() => openPersonalFile(e)}
                              className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 px-2 py-1 rounded border border-blue-200 transition-colors cursor-pointer"
                              title="Open Personal File"
                            >
                              <FileText className="w-3 h-3" /> File
                            </button>
                            {e.deleted_at ? (
                              isAdmin ? (
                                <button
                                  disabled={busyId === e.id}
                                  onClick={() => restoreEmployee(e.id)}
                                  className="w-7 h-7 inline-flex items-center justify-center rounded text-slate-500 hover:text-emerald-600 hover:bg-emerald-50 disabled:opacity-50 cursor-pointer"
                                  title="Restore Employee"
                                >
                                  <UserCheck className="w-3.5 h-3.5" />
                                </button>
                              ) : null
                            ) : (
                              <>
                                <button
                                  type="button"
                                  onClick={() => handleEnrollExisting(e)}
                                  className="w-7 h-7 inline-flex items-center justify-center rounded text-slate-500 hover:text-emerald-600 hover:bg-emerald-50 transition-colors cursor-pointer"
                                  title="Scan / Enroll Fingerprint"
                                >
                                  <Fingerprint className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  onClick={() => openEdit(e)}
                                  className="w-7 h-7 inline-flex items-center justify-center rounded text-slate-500 hover:text-blue-600 hover:bg-blue-50 transition-colors cursor-pointer"
                                  title="Edit Employee"
                                >
                                  <Pencil className="w-3.5 h-3.5" />
                                </button>
                                {canResetPassword && (
                                  <button
                                    onClick={() => { setResetTarget(e); setResetPasswordValue(""); setResetPasswordError(""); setResetPasswordSuccess(""); }}
                                    className="w-7 h-7 inline-flex items-center justify-center rounded text-slate-500 hover:text-amber-600 hover:bg-amber-50 transition-colors cursor-pointer"
                                    title="Reset Password"
                                  >
                                    <Key className="w-3.5 h-3.5" />
                                  </button>
                                )}
                                {e.account_status === "active" && e.id !== profile.id ? (
                                  <button
                                    onClick={() => setOffboardTarget(e)}
                                    className="w-7 h-7 inline-flex items-center justify-center rounded text-slate-500 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                                    title="Offboard Employee"
                                  >
                                    <LogOut className="w-3.5 h-3.5" />
                                  </button>
                                ) : (
                                  <span className="w-7 h-7 inline-block" aria-hidden="true" />
                                )}
                                {isAdmin && (e.id !== profile.id ? (
                                  <button
                                    onClick={() => setArchiveTarget(e)}
                                    className="w-7 h-7 inline-flex items-center justify-center rounded text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors cursor-pointer"
                                    title="Archive Employee"
                                  >
                                    <Archive className="w-3.5 h-3.5" />
                                  </button>
                                ) : (
                                  <span className="w-7 h-7 inline-block" aria-hidden="true" />
                                ))}
                              </>
                            )}
                          </div>
                        </td>
                      )}
                    </tr>
                  ))}
                  {employees.length === 0 && (
                    <tr>
                      <td colSpan={10}>
                        <EmptyState
                          icon={SearchX}
                          title="No employees match these filters"
                          description="Try adjusting your search, department, role, or status filters."
                          compact
                        />
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          )}

          {total > PAGE_SIZE && (
            <div className="flex items-center justify-between mt-4 pt-4 border-t border-slate-100">
              <p className="text-xs text-slate-500">
                Showing {(page - 1) * PAGE_SIZE + 1}–{Math.min(page * PAGE_SIZE, total)} of {total}
              </p>
              <div className="flex items-center gap-2">
                <button disabled={page <= 1} onClick={() => setPage((p) => p - 1)} className="w-8 h-8 rounded-full border border-slate-200 flex items-center justify-center disabled:opacity-30 hover:bg-slate-50">
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <span className="text-xs text-slate-500">Page {page} of {totalPages}</span>
                <button disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)} className="w-8 h-8 rounded-full border border-slate-200 flex items-center justify-center disabled:opacity-30 hover:bg-slate-50">
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}
        </div>
      ) : (
        <div className="bg-white rounded-3xl p-6 shadow-premium ring-1 ring-slate-200">
          <p className="font-semibold text-slate-900 mb-1">Org chart</p>
          <p className="text-xs text-slate-500 mb-5">Reporting lines derived from each employee&apos;s assigned manager</p>
          {orgChartRoots.visible.length === 0 ? (
            <EmptyState icon={Network} title="No active employees yet" description="Onboard your first employee to see the org chart take shape." />
          ) : (
            <div className="space-y-4 overflow-x-auto pb-2">
              {orgChartRoots.roots.map((r) => (
                <OrgChartNode key={r.id} node={r} all={orgChartRoots.visible} visitedPath={new Set([r.id])} />
              ))}
            </div>
          )}
        </div>
      )}

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-slate-900/50" onClick={() => setModalOpen(false)} />
          <form
            onSubmit={handleOnboardSubmit}
            className="relative bg-white rounded-3xl p-6 sm:p-7 w-full max-w-5xl shadow-2xl ring-1 ring-slate-200 max-h-[92vh] overflow-y-auto"
          >
            {/* Modal Header */}
            <div className="flex items-center justify-between pb-4 mb-4 border-b border-slate-100">
              <div className="flex items-center gap-3">
                <div className={clsx(
                  "w-10 h-10 rounded-2xl flex items-center justify-center text-white shadow-md transition-all",
                  onboardMethod === "no_fingerprint"
                    ? "bg-gradient-to-br from-emerald-600 to-teal-700 shadow-emerald-500/20"
                    : "bg-gradient-to-br from-blue-600 to-indigo-700 shadow-blue-500/20"
                )}>
                  {onboardMethod === "no_fingerprint" ? <UserCheck className="w-5 h-5" /> : <UserPlus className="w-5 h-5" />}
                </div>
                <div>
                  <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
                    Onboard Employee
                    {onboardMethod === "no_fingerprint" ? (
                      <span className="text-[10px] font-bold bg-emerald-100 text-emerald-800 px-2.5 py-0.5 rounded-full border border-emerald-300">
                        Without Fingerprint
                      </span>
                    ) : (
                      <span className="text-[10px] font-bold bg-blue-100 text-blue-800 px-2.5 py-0.5 rounded-full border border-blue-300">
                        Biometric Hardware Link
                      </span>
                    )}
                  </h2>
                  <p className="text-xs text-slate-500">
                    {onboardMethod === "no_fingerprint"
                      ? "Instant employee onboarding with credentials generation — skips hardware biometric scan"
                      : "Register employee credentials and link with physical Hikvision biometric terminal"}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="w-8 h-8 rounded-full hover:bg-slate-100 flex items-center justify-center text-slate-500 hover:text-slate-700 transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Segmented Mode Selector: Without Fingerprint vs Biometric Terminal */}
            <div className="grid grid-cols-1 sm:grid-cols-2 p-1.5 bg-slate-100/90 rounded-2xl mb-4 gap-1.5 border border-slate-200/80">
              <button
                type="button"
                onClick={() => setOnboardMethod("no_fingerprint")}
                className={clsx(
                  "flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl text-xs font-bold transition-all cursor-pointer",
                  onboardMethod === "no_fingerprint"
                    ? "bg-white text-emerald-950 shadow-sm border border-emerald-300 ring-2 ring-emerald-500/10"
                    : "text-slate-600 hover:text-slate-900 hover:bg-white/60"
                )}
              >
                <UserCheck className={clsx("w-4 h-4", onboardMethod === "no_fingerprint" ? "text-emerald-600" : "text-slate-400")} />
                <span>⚡ Onboard Without Fingerprint (Digital / Remote)</span>
              </button>

              <button
                type="button"
                onClick={() => setOnboardMethod("biometric")}
                className={clsx(
                  "flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl text-xs font-bold transition-all cursor-pointer",
                  onboardMethod === "biometric"
                    ? "bg-white text-slate-900 shadow-sm border border-blue-300 ring-2 ring-blue-500/10"
                    : "text-slate-600 hover:text-slate-900 hover:bg-white/60"
                )}
              >
                <Fingerprint className={clsx("w-4 h-4", onboardMethod === "biometric" ? "text-blue-600" : "text-slate-400")} />
                <span>📟 With Biometric Hardware (Hikvision Terminal)</span>
              </button>
            </div>

            {/* Context Banner: Digital / No Fingerprint vs Terminal */}
            {onboardMethod === "no_fingerprint" ? (
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-3 rounded-2xl bg-gradient-to-r from-emerald-500/10 via-teal-500/10 to-blue-500/10 border border-emerald-200/80 mb-5">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0 shadow-sm">
                    <UserCheck className="w-4 h-4" />
                  </div>
                  <div>
                    <p className="text-xs font-bold text-emerald-950 flex items-center gap-2">
                      Digital Onboarding Mode Active
                      <span className="text-[10px] font-semibold bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded-full">
                        Fingerprint Skipped
                      </span>
                    </p>
                    <p className="text-[10px] text-slate-600">
                      Creates the employee record, generates unique credentials &amp; starts the onboarding checklist without physical fingerprint data.
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-1.5 self-end sm:self-auto text-[10px] font-semibold text-emerald-800 bg-emerald-100/80 px-2.5 py-1 rounded-full border border-emerald-300">
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                  Remote &amp; Cloud Ready
                </div>
              </div>
            ) : (
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-3 rounded-2xl bg-gradient-to-r from-blue-500/10 via-indigo-500/10 to-cyan-500/10 border border-blue-200/80 mb-5">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-xl bg-blue-600 text-white flex items-center justify-center shrink-0 shadow-sm">
                    <Fingerprint className="w-4 h-4" />
                  </div>
                  <div>
                    <p className="text-xs font-bold text-slate-900 flex items-center gap-2">
                      Physical Hardware Fingerprint Registration
                      <span className="text-[10px] font-semibold bg-blue-100 text-blue-800 px-2 py-0.5 rounded-full">Terminal Online</span>
                    </p>
                    <p className="text-[10px] text-slate-500">
                      Assigned Machine Enroll ID: <strong className="font-mono text-blue-900 font-bold">#{form.biometricId || "1002"}</strong> · Biometric scan verified directly with terminal
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2 self-end sm:self-auto">
                  <span className="inline-flex items-center gap-1 text-[10px] font-mono font-bold text-blue-800 bg-blue-100/80 px-2 py-0.5 rounded-full border border-blue-300">
                    <span className="w-1.5 h-1.5 rounded-full bg-blue-500 animate-pulse" />
                    DS-K1A8503MF (192.168.1.138)
                  </span>
                </div>
              </div>
            )}

            {/* 2-Column Grid: Left = Employee Info, Right = Hardware Biometric Registration */}
            <div className="grid grid-cols-1 md:grid-cols-12 gap-6">
              {/* Left Column: Form Fields */}
              <div className="md:col-span-7 space-y-3.5">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400">
                  1. Employee Information
                </h3>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-[11px] font-semibold text-slate-700 pl-1 mb-1 block">First Name</label>
                    <input
                      required
                      placeholder="First name"
                      value={form.firstName}
                      onChange={(e) => setForm({ ...form, firstName: e.target.value })}
                      className="w-full text-sm border border-slate-200 rounded-xl px-3 py-2.5 outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500/20"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-semibold text-slate-700 pl-1 mb-1 block">Last Name</label>
                    <input
                      required
                      placeholder="Last name"
                      value={form.lastName}
                      onChange={(e) => setForm({ ...form, lastName: e.target.value })}
                      className="w-full text-sm border border-slate-200 rounded-xl px-3 py-2.5 outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500/20"
                    />
                  </div>
                </div>

                <div>
                  <label className="text-[11px] font-semibold text-slate-700 pl-1 mb-1 block">Work Email</label>
                  <input
                    required
                    type="email"
                    placeholder="name@company.com"
                    value={form.email}
                    onChange={(e) => setForm({ ...form, email: e.target.value })}
                    className="w-full text-sm border border-slate-200 rounded-xl px-3 py-2.5 outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500/20"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-[11px] font-semibold text-slate-700 pl-1 mb-1 block">Phone Number</label>
                    <input
                      placeholder="+94 7X XXX XXXX"
                      value={form.phone}
                      onChange={(e) => setForm({ ...form, phone: e.target.value })}
                      className="w-full text-sm border border-slate-200 rounded-xl px-3 py-2.5 outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500/20"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-semibold text-slate-700 pl-1 mb-1 block">Gender</label>
                    <select
                      value={form.gender}
                      onChange={(e) => setForm({ ...form, gender: e.target.value })}
                      className="w-full text-sm border border-slate-200 rounded-xl px-3 py-2.5 outline-none focus:border-blue-500 bg-white"
                    >
                      <option value="male">Male</option>
                      <option value="female">Female</option>
                      <option value="other">Other</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-[11px] font-semibold text-slate-700 pl-1 mb-1 block">National ID (NIC)</label>
                    <input
                      placeholder="NIC Number"
                      value={form.nicNumber}
                      onChange={(e) => setForm({ ...form, nicNumber: e.target.value })}
                      className="w-full text-sm border border-slate-200 rounded-xl px-3 py-2.5 outline-none focus:border-blue-500"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-semibold text-slate-700 pl-1 mb-1 block">Passport (Optional)</label>
                    <input
                      placeholder="Passport Number"
                      value={form.passportNumber}
                      onChange={(e) => setForm({ ...form, passportNumber: e.target.value })}
                      className="w-full text-sm border border-slate-200 rounded-xl px-3 py-2.5 outline-none focus:border-blue-500"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-[11px] font-semibold text-slate-700 pl-1 mb-1 block">Department</label>
                    <input
                      placeholder="e.g. Sales / Finance"
                      value={form.department}
                      onChange={(e) => setForm({ ...form, department: e.target.value })}
                      className="w-full text-sm border border-slate-200 rounded-xl px-3 py-2.5 outline-none focus:border-blue-500"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-semibold text-slate-700 pl-1 mb-1 block">Branch / Outlet</label>
                    <select
                      value={form.branchName || "Headquarters"}
                      onChange={(e) => setForm({ ...form, branchName: e.target.value })}
                      className="w-full text-sm border border-slate-200 rounded-xl px-3 py-2.5 outline-none focus:border-blue-500 bg-white"
                    >
                      {companyBranches.map((b) => (
                        <option key={b.id || b.name} value={b.name}>{b.name} {b.is_headquarters ? "(HQ)" : ""}</option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-[11px] font-semibold text-slate-700 pl-1 mb-1 block">Job Title</label>
                    <input
                      placeholder="e.g. Senior Associate"
                      value={form.title}
                      onChange={(e) => setForm({ ...form, title: e.target.value })}
                      className="w-full text-sm border border-slate-200 rounded-xl px-3 py-2.5 outline-none focus:border-blue-500"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-semibold text-slate-700 pl-1 mb-1 block">System Role</label>
                    <select
                      value={form.role}
                      onChange={(e) => setForm({ ...form, role: e.target.value })}
                      className="w-full text-sm border border-slate-200 rounded-xl px-3 py-2.5 outline-none focus:border-blue-500 bg-white"
                    >
                      {onboardableRoles.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-[11px] font-semibold text-slate-700 pl-1 mb-1 block">Start Date</label>
                    <input
                      type="date"
                      value={form.startDate}
                      onChange={(e) => setForm({ ...form, startDate: e.target.value })}
                      className="w-full text-sm border border-slate-200 rounded-xl px-3 py-2.5 outline-none focus:border-blue-500"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-semibold text-slate-700 pl-1 mb-1 block">Employment Type</label>
                    <select
                      value={form.employmentType}
                      onChange={(e) => setForm({ ...form, employmentType: e.target.value })}
                      className="w-full text-sm border border-slate-200 rounded-xl px-3 py-2.5 outline-none focus:border-blue-500 bg-white"
                    >
                      {Object.entries(EMPLOYMENT_LABEL).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-[11px] font-semibold text-slate-700 pl-1 mb-1 block">Base Salary (LKR)</label>
                    <input
                      type="number"
                      min="0"
                      placeholder="e.g. 150000"
                      value={form.baseSalary}
                      onChange={(e) => setForm({ ...form, baseSalary: e.target.value })}
                      className="w-full text-sm border border-slate-200 rounded-xl px-3 py-2.5 outline-none focus:border-blue-500"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-semibold text-slate-700 pl-1 mb-1 block">Reporting Manager</label>
                    <select
                      value={form.managerId}
                      onChange={(e) => setForm({ ...form, managerId: e.target.value })}
                      className="w-full text-sm border border-slate-200 rounded-xl px-3 py-2.5 outline-none focus:border-blue-500 bg-white"
                    >
                      <option value="">No manager</option>
                      {directory.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
                    </select>
                  </div>
                </div>

                {/* Password generator */}
                <div className="pt-1">
                  <div className="flex items-center justify-between mb-1 pl-1">
                    <label className="text-[11px] font-semibold text-slate-700 flex items-center gap-1">
                      <Key className="w-3 h-3 text-blue-600" /> Temporary Password
                    </label>
                    <button
                      type="button"
                      onClick={() => setForm({ ...form, password: generateStrongPassword() })}
                      className="text-[10px] font-semibold text-blue-600 hover:text-blue-800 flex items-center gap-1 hover:underline"
                    >
                      <RefreshCw className="w-2.5 h-2.5" /> Generate Random
                    </button>
                  </div>
                  <div className="relative">
                    <input
                      required
                      type={showPassword ? "text" : "password"}
                      placeholder="Temporary password"
                      value={form.password}
                      onChange={(e) => setForm({ ...form, password: e.target.value })}
                      className="w-full text-sm font-mono border border-slate-200 rounded-xl pl-3 pr-20 py-2.5 outline-none focus:border-blue-400 bg-slate-50/50"
                    />
                    <div className="absolute right-2.5 top-1/2 -translate-y-1/2 flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setForm({ ...form, password: generateStrongPassword() })}
                        className="p-1 rounded-lg hover:bg-slate-200 text-slate-500 hover:text-blue-600 transition-colors"
                        title="Generate new unique strong password"
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setShowPassword((v) => !v)}
                        className="p-1 rounded-lg hover:bg-slate-200 text-slate-400 hover:text-slate-600 transition-colors"
                        title={showPassword ? "Hide password" : "Show password"}
                      >
                        {showPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                      </button>
                    </div>
                  </div>
                </div>
              </div>

              {/* Right Column: Dynamic based on onboardMethod */}
              <div className="md:col-span-5 flex flex-col justify-between space-y-4">
                {onboardMethod === "no_fingerprint" ? (
                  /* MODE 1: ONBOARD WITHOUT FINGERPRINT */
                  <div className="space-y-3.5">
                    <div className="flex items-center justify-between">
                      <h3 className="text-xs font-bold uppercase tracking-wider text-emerald-800 flex items-center gap-1.5">
                        <UserCheck className="w-4 h-4 text-emerald-600" />
                        2. Digital Access &amp; Code
                      </h3>
                      <span className="flex items-center gap-1 text-[10px] font-bold bg-emerald-100 text-emerald-800 px-2.5 py-0.5 rounded-full border border-emerald-200">
                        <Check className="w-3 h-3 text-emerald-600" />
                        No Fingerprint Scan
                      </span>
                    </div>

                    {/* System Employee Code */}
                    <div className="bg-slate-50 border border-slate-200/90 rounded-2xl p-3.5 space-y-2">
                      <div className="flex items-center justify-between">
                        <label className="text-[11px] font-bold text-slate-800 block">
                          Assigned Employee Code
                        </label>
                        <span className="text-[10px] font-semibold text-slate-500 bg-slate-200/70 px-2 py-0.5 rounded">
                          Company Identifier
                        </span>
                      </div>
                      <div className="bg-white border-2 border-emerald-400 rounded-xl px-3 py-2 shadow-xs">
                        <span className="text-[10px] font-bold uppercase text-emerald-700 block">Employee Code</span>
                        <input
                          value={form.employeeCode || ""}
                          onChange={(e) => setForm({ ...form, employeeCode: e.target.value })}
                          placeholder="e.g. MV-1002"
                          className="w-full font-mono text-lg font-black text-slate-900 outline-none bg-transparent pt-0.5"
                        />
                      </div>
                      <p className="text-[10px] text-slate-500">
                        Leave blank to auto-generate next sequential code.
                      </p>
                    </div>

                    {/* Without Fingerprint Highlights Box */}
                    <div className="rounded-2xl p-4 border border-emerald-200/80 bg-gradient-to-br from-emerald-500/10 via-teal-500/5 to-cyan-500/10 text-left space-y-3">
                      <div className="flex items-center gap-2">
                        <div className="w-8 h-8 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0 shadow-sm">
                          <Sparkles className="w-4 h-4" />
                        </div>
                        <div>
                          <h4 className="text-xs font-black text-slate-900 uppercase tracking-wider">
                            Instant Digital Onboarding
                          </h4>
                          <p className="text-[10px] text-slate-500">
                            Zero physical terminal interaction needed
                          </p>
                        </div>
                      </div>

                      <div className="bg-white/90 border border-emerald-200/70 rounded-xl p-3 text-left space-y-2.5 shadow-xs">
                        <div className="flex items-start gap-2">
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                          <p className="text-[11px] text-slate-700 leading-snug">
                            <strong>No Fingerprint Required:</strong> Completes registration immediately without scanning optical sensor.
                          </p>
                        </div>

                        <div className="flex items-start gap-2">
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                          <p className="text-[11px] text-slate-700 leading-snug">
                            <strong>Instant Portal Access:</strong> Unique credentials &amp; temporary password displayed and saved.
                          </p>
                        </div>

                        <div className="flex items-start gap-2">
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                          <p className="text-[11px] text-slate-700 leading-snug">
                            <strong>Automatic Checklist:</strong> Automatically initiates employee checklist in Onboarding dashboard.
                          </p>
                        </div>

                        <div className="flex items-start gap-2">
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                          <p className="text-[11px] text-slate-700 leading-snug">
                            <strong>Web / Mobile Attendance:</strong> Ready for remote clock-in or web portal timesheet logging.
                          </p>
                        </div>
                      </div>
                    </div>
                  </div>
                ) : (
                  /* MODE 2: BIOMETRIC TERMINAL */
                  <div className="space-y-3.5">
                    <div className="flex items-center justify-between">
                      <h3 className="text-xs font-bold uppercase tracking-wider text-emerald-800 flex items-center gap-1.5">
                        <Fingerprint className="w-4 h-4 text-emerald-600" />
                        2. Hardware Biometric Link
                      </h3>
                      <span className="flex items-center gap-1 text-[10px] font-bold bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded-full">
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                        Live Terminal
                      </span>
                    </div>

                    {/* Device connection status */}
                    <div className="bg-slate-900 text-slate-100 rounded-2xl p-3 border border-slate-800 shadow-sm">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <div className="w-7 h-7 rounded-lg bg-emerald-500/20 text-emerald-400 flex items-center justify-center">
                            <Wifi className="w-3.5 h-3.5" />
                          </div>
                          <div>
                            <p className="text-xs font-bold text-white">Hikvision Biometric Terminal</p>
                            <p className="text-[10px] text-slate-400">DS-K1A8503MF · Auto-Sync Active</p>
                          </div>
                        </div>
                        <span className="text-[10px] font-mono text-emerald-400 font-semibold bg-emerald-950/80 px-2 py-0.5 rounded border border-emerald-800/60">
                          ONLINE
                        </span>
                      </div>
                    </div>

                    {/* Machine Enroll ID Display & System Code */}
                    <div className="bg-emerald-50/80 border border-emerald-200/90 rounded-2xl p-3.5 space-y-2">
                      <div className="flex items-center justify-between">
                        <label className="text-[11px] font-bold text-emerald-950 block">
                          Assigned Machine Enroll ID
                        </label>
                        <span className="text-[10px] font-semibold text-emerald-700 bg-emerald-100/70 px-2 py-0.5 rounded">
                          Keypad Number
                        </span>
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <div className="bg-white border-2 border-emerald-400 rounded-xl px-3 py-2 shadow-xs">
                          <span className="text-[10px] font-bold uppercase text-emerald-700 block">Machine ID</span>
                          <input
                            value={form.biometricId || ""}
                            onChange={(e) => {
                              const bio = e.target.value;
                              setFingerprintStatus("idle");
                              setFingerprintEnrolled(false);
                              setFingerprintMessage("");
                              setForm({
                                ...form,
                                biometricId: bio,
                                employeeCode: form.employeeCode ? `${form.employeeCode.split("-")[0]}-${bio}` : bio,
                              });
                            }}
                            placeholder="e.g. 1002"
                            className="w-full font-mono text-xl font-black text-emerald-950 outline-none bg-transparent"
                          />
                        </div>
                        <div className="bg-white border border-slate-200 rounded-xl px-3 py-2 shadow-xs">
                          <span className="text-[10px] font-bold uppercase text-slate-500 block">System Code</span>
                          <input
                            value={form.employeeCode || ""}
                            onChange={(e) => setForm({ ...form, employeeCode: e.target.value })}
                            placeholder="e.g. MV-1002"
                            className="w-full font-mono text-sm font-bold text-slate-800 outline-none bg-transparent pt-1"
                          />
                        </div>
                      </div>
                    </div>

                    {/* Automated Biometric Link Box */}
                    <div className="rounded-2xl p-4 border border-emerald-200/80 bg-gradient-to-br from-emerald-500/10 via-teal-500/5 to-cyan-500/10 text-center space-y-3.5 relative overflow-hidden">
                      <div className="relative flex items-center justify-center w-16 h-16 mx-auto">
                        <div className="absolute inset-0 rounded-full border-2 border-dashed border-emerald-400 animate-[spin_10s_linear_infinite]" />
                        <div className="absolute inset-1.5 rounded-full bg-emerald-500/15 animate-pulse" />
                        <Fingerprint className="w-8 h-8 text-emerald-700 relative z-10" />
                      </div>

                      <div>
                        <h4 className="text-xs font-black text-slate-900 uppercase tracking-wider">
                          Hardware Biometric Auto-Enroll
                        </h4>
                        <p className="text-[11px] text-slate-600 mt-1 leading-snug">
                          Registering the employee will automatically trigger the Hikvision scanner to capture and record their fingerprint.
                        </p>
                      </div>

                      {/* Step-by-Step Flow Card */}
                      <div className="bg-white/90 border border-emerald-200/70 rounded-xl p-3 text-left space-y-2.5 shadow-xs">
                        <div className="flex items-start gap-2.5">
                          <div className="w-5 h-5 rounded-full bg-blue-600 text-white flex items-center justify-center font-bold text-[10px] shrink-0 mt-0.5">
                            1
                          </div>
                          <div>
                            <p className="font-bold text-slate-800 text-[11px]">Save Employee &amp; Push to Terminal</p>
                            <p className="text-[10px] text-slate-500">
                              Creates user profile and registers Machine ID #{form.biometricId || "1003"} on device.
                            </p>
                          </div>
                        </div>

                        <div className="flex items-start gap-2.5">
                          <div className="w-5 h-5 rounded-full bg-emerald-600 text-white flex items-center justify-center font-bold text-[10px] shrink-0 mt-0.5">
                            2
                          </div>
                          <div>
                            <p className="font-bold text-slate-800 text-[11px]">Automatic Hardware Scan</p>
                            <p className="text-[10px] text-slate-500">
                              Terminal optical prism lights up to scan finger and save biometric template.
                            </p>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {/* Submit button & actions */}
                <div className="pt-2 border-t border-slate-100 space-y-2">
                  {error && <p className="text-xs text-red-500 mb-1">{error}</p>}

                  {onboardMethod === "no_fingerprint" ? (
                    <>
                      <button
                        type="submit"
                        disabled={saving}
                        className={clsx(
                          "btn-press w-full flex items-center justify-center gap-2 text-white text-sm font-bold py-3.5 rounded-full transition-all duration-150 shadow-md bg-gradient-to-r from-emerald-600 via-teal-600 to-cyan-700 hover:opacity-95 shadow-emerald-600/25 cursor-pointer",
                          saving && "opacity-60"
                        )}
                      >
                        {saving ? (
                          <>
                            <Loader2 className="w-4 h-4 animate-spin" />
                            <span>Onboarding Employee…</span>
                          </>
                        ) : (
                          <>
                            <UserCheck className="w-4 h-4" />
                            <span>Complete Onboard (Without Fingerprint)</span>
                          </>
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => setOnboardMethod("biometric")}
                        className="w-full text-center text-xs text-slate-500 hover:text-slate-800 hover:underline py-1 transition-colors"
                      >
                        Need to register on Hikvision fingerprint terminal instead? Switch to biometric mode
                      </button>
                    </>
                  ) : (
                    <>
                      <button
                        type="submit"
                        disabled={saving}
                        className={clsx(
                          "btn-press w-full flex items-center justify-center gap-2 text-white text-sm font-semibold py-3 rounded-full transition-all duration-150 shadow-md bg-gradient-to-r from-blue-600 via-indigo-600 to-emerald-600 hover:opacity-95 shadow-blue-600/20 cursor-pointer",
                          saving && "opacity-60"
                        )}
                      >
                        {saving ? (
                          <>
                            <Loader2 className="w-4 h-4 animate-spin" />
                            <span>Registering Employee &amp; Initializing Scanner…</span>
                          </>
                        ) : (
                          <>
                            <Fingerprint className="w-4 h-4" />
                            <span>Register Employee &amp; Enroll Fingerprint</span>
                          </>
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={handleCreateWithoutFingerprint}
                        disabled={saving}
                        className="btn-press w-full flex items-center justify-center gap-2 text-slate-800 bg-slate-100 hover:bg-slate-200 border border-slate-300 text-xs font-bold py-2.5 rounded-full transition-all duration-150 shadow-xs cursor-pointer"
                      >
                        <UserCheck className="w-4 h-4 text-emerald-600" />
                        <span>Onboard Directly Without Fingerprint (Skip Biometric)</span>
                      </button>
                    </>
                  )}
                </div>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* Live Hardware Biometric Fingerprint Scanner Modal */}
      {enrollingBiometric && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4">
          <div
            className="absolute inset-0 bg-slate-950/70 transition-opacity"
            onClick={() => {
              if (scanStep !== "scanning") {
                setEnrollingBiometric(null);
              }
            }}
          />
          <div className="relative bg-white rounded-3xl p-6 sm:p-7 w-full max-w-md shadow-2xl ring-1 ring-slate-200 overflow-hidden text-center animate-in fade-in zoom-in-95 duration-200">
            {/* Top Close Button (disabled while actively scanning) */}
            <div className="flex items-center justify-between pb-3 mb-4 border-b border-slate-100">
              <div className="flex items-center gap-2 text-left">
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse" />
                <div>
                  <h3 className="text-xs font-black uppercase tracking-wider text-slate-800">
                    Hardware Biometric Enrollment
                  </h3>
                  <p className="text-[10px] text-slate-500">Hikvision DS-K1A8503MF • Online @ 192.168.1.138</p>
                </div>
              </div>
              {scanStep !== "scanning" && (
                <button
                  type="button"
                  onClick={() => setEnrollingBiometric(null)}
                  className="w-7 h-7 rounded-lg hover:bg-slate-100 flex items-center justify-center transition-colors text-slate-400 hover:text-slate-600"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>

            {/* Target Employee Info Pill */}
            <div className="bg-slate-50 border border-slate-200/80 rounded-2xl p-3 mb-5 flex items-center justify-between text-left">
              <div>
                <p className="text-xs font-bold text-slate-900">{enrollingBiometric.name}</p>
                <p className="text-[10px] text-slate-500 mt-0.5">
                  {[enrollingBiometric.title, enrollingBiometric.department].filter(Boolean).join(" · ")}
                </p>
              </div>
              <div className="text-right">
                <span className="text-[9px] font-bold text-emerald-800 uppercase tracking-wider block">Machine Enroll ID</span>
                <span className="font-mono font-black text-sm text-emerald-950">
                  #{enrollingBiometric.biometricId}
                </span>
              </div>
            </div>

            {/* STATE 1: SCANNING / WAITING FOR FINGER */}
            {scanStep === "scanning" && (
              <div className="py-2 space-y-4">
                {/* Visual Optical Scanner Prism */}
                <div className="relative flex items-center justify-center w-28 h-28 mx-auto">
                  {/* Glowing Radar Ripples */}
                  <div className="absolute inset-0 rounded-full bg-emerald-500/10 animate-ping opacity-60" />
                  <div className="absolute inset-2 rounded-full border-2 border-emerald-400/40 animate-[spin_6s_linear_infinite]" />
                  <div className="absolute inset-4 rounded-full bg-gradient-to-b from-emerald-500/20 to-teal-500/20 animate-pulse" />

                  {/* Dark Prism Sensor Glass */}
                  <div className="relative w-20 h-20 rounded-2xl bg-slate-900 border-2 border-emerald-500/80 flex items-center justify-center shadow-lg shadow-emerald-600/30 overflow-hidden">
                    <Fingerprint className="w-11 h-11 text-emerald-400 animate-pulse" />
                    {/* Animated Laser Scanning Beam */}
                    <div className="absolute left-0 right-0 h-1 bg-gradient-to-r from-transparent via-emerald-300 to-transparent shadow-[0_0_8px_rgba(52,211,153,0.9)] animate-pulse" />
                  </div>
                </div>

                <div>
                  <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-100 text-emerald-800 text-xs font-extrabold mb-1.5 animate-pulse">
                    <Radio className="w-3.5 h-3.5 text-emerald-600 animate-pulse" />
                    Terminal Scanner Active
                  </div>
                  {typeof window !== "undefined" && window.electronAPI?.isDesktop && (
                    <div className="block mt-0.5 mb-1.5">
                      <span className="inline-flex items-center gap-1 text-[10px] font-bold text-sky-700 bg-sky-100/80 px-2 py-0.5 rounded-full border border-sky-200">
                        ⚡ Desktop Hardware Bridge Connected
                      </span>
                    </div>
                  )}
                  <h4 className="text-base font-black text-slate-900 leading-snug">
                    Place Finger on Terminal Scanner Now
                  </h4>
                  <p className="text-xs text-slate-600 mt-1 max-w-xs mx-auto leading-relaxed">
                    The optical scanner on the physical Hikvision machine is listening. Have{" "}
                    <strong>{enrollingBiometric.name}</strong> press their finger firmly on the sensor.
                  </p>
                </div>

                {/* Countdown timer & progress */}
                <div className="bg-emerald-50/70 border border-emerald-200/80 rounded-xl p-2.5 max-w-xs mx-auto">
                  <div className="flex justify-between items-center text-[11px] font-semibold text-emerald-900 mb-1">
                    <span>Listening for touch…</span>
                    <span className="font-mono">{scanCountdown}s remaining</span>
                  </div>
                  <div className="w-full h-1.5 bg-emerald-200/70 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-emerald-600 transition-all duration-1000 ease-linear rounded-full"
                      style={{ width: `${(scanCountdown / 25) * 100}%` }}
                    />
                  </div>
                </div>

                {/* Direct On-Device Keypad instructions card */}
                <div className="bg-slate-50 border border-slate-200/90 rounded-xl p-2.5 max-w-xs mx-auto text-left text-[11px] text-slate-600 space-y-1">
                  <div className="font-bold text-slate-800 flex items-center gap-1.5 text-[11px]">
                    <Key className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                    <span>Enrolling on Terminal Keypad:</span>
                  </div>
                  <p className="text-[10px] text-slate-500 leading-tight">
                    On the physical machine: Press <strong>[Menu]</strong> ➔ <strong>User</strong> ➔ Select ID <strong>#{enrollingBiometric.biometricId}</strong> ➔ <strong>Fingerprint</strong> ➔ Touch sensor 3 times.
                  </p>
                </div>

                {/* Primary confirmation action */}
                <div className="space-y-2 mt-2">
                  <button
                    type="button"
                    onClick={() => finalizeBiometricEnrollment(enrollingBiometric)}
                    className="btn-press w-full py-2.5 px-4 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs shadow-md shadow-slate-900/20 flex items-center justify-center gap-2 transition-all cursor-pointer"
                  >
                    <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                    Confirm Fingerprint Recorded & Finish
                  </button>

                  <button
                    type="button"
                    onClick={() => finalizeWithoutFingerprint(enrollingBiometric)}
                    className="btn-press w-full py-2 px-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs flex items-center justify-center gap-1.5 transition-all cursor-pointer"
                  >
                    <UserCheck className="w-3.5 h-3.5 text-blue-600" />
                    Skip Fingerprint &amp; Complete Onboard Directly
                  </button>
                </div>
              </div>
            )}

            {/* STATE 2: SUCCESS */}
            {scanStep === "success" && (
              <div className="py-2 space-y-4">
                <div className="relative flex items-center justify-center w-24 h-24 mx-auto">
                  <div className="absolute inset-0 rounded-full bg-emerald-500/20 animate-ping opacity-75" />
                  <div className="relative w-20 h-20 rounded-3xl bg-gradient-to-br from-emerald-500 to-teal-600 text-white flex items-center justify-center shadow-xl shadow-emerald-600/30">
                    <CheckCircle2 className="w-12 h-12" />
                  </div>
                </div>

                <div>
                  <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-100 text-emerald-800 text-xs font-extrabold mb-1.5">
                    <Check className="w-3.5 h-3.5 text-emerald-700" />
                    Biometric Registration Complete
                  </div>
                  <h4 className="text-lg font-black text-slate-900 leading-snug">
                    Fingerprint Successfully Recorded!
                  </h4>
                  <p className="text-xs text-slate-600 mt-1 max-w-xs mx-auto">
                    The fingerprint template is stored on the Hikvision terminal under Machine ID{" "}
                    <strong>#{enrollingBiometric.biometricId}</strong> and linked to{" "}
                    <strong>{enrollingBiometric.name}</strong>.
                  </p>
                </div>

                <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-2.5 text-xs text-emerald-900 flex items-center justify-around font-semibold">
                  <span>✓ Hardware Terminal Linked</span>
                  <span>✓ Attendance Ready</span>
                </div>

                <div className="pt-2">
                  <button
                    type="button"
                    onClick={() => {
                      const creds = {
                        name: enrollingBiometric.name,
                        email: enrollingBiometric.email,
                        password: enrollingBiometric.temporaryPassword,
                        role: enrollingBiometric.role,
                        department: enrollingBiometric.department,
                        title: enrollingBiometric.title,
                        employeeCode: enrollingBiometric.employeeCode,
                        biometricId: enrollingBiometric.biometricId,
                        biometricRegistered: true,
                        biometricDevice: "Hikvision DS-K1A8503MF",
                        fingerprintEnrolled: true,
                      };
                      setEnrollingBiometric(null);
                      setCreatedCredentials(creds);
                    }}
                    className="btn-press w-full py-3 px-4 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 text-white font-bold text-sm shadow-md shadow-emerald-600/20 hover:opacity-95 flex items-center justify-center gap-2"
                  >
                    <Key className="w-4 h-4" />
                    View Employee Login Credentials ➔
                  </button>
                </div>
              </div>
            )}

            {/* STATE 3: ERROR / TIMEOUT */}
            {scanStep === "error" && (
              <div className="py-2 space-y-4">
                <div className="relative flex items-center justify-center w-20 h-20 mx-auto">
                  <div className="w-16 h-16 rounded-2xl bg-amber-100 text-amber-600 flex items-center justify-center shadow-sm">
                    <AlertTriangle className="w-9 h-9" />
                  </div>
                </div>

                <div>
                  <h4 className="text-base font-black text-slate-900 leading-snug">
                    {scanErrorCode === "BUSY" ? "Terminal Scanner Busy" : "Fingerprint Verification Required"}
                  </h4>
                  <p className="text-xs text-slate-600 mt-1 max-w-xs mx-auto leading-relaxed">
                    {scanErrorMessage || "The terminal timed out before detecting a finger touch on the optical sensor."}
                  </p>
                  {enrollingBiometric.isNewRegistration && (
                    <div className="mt-2 bg-blue-50 border border-blue-200 rounded-xl p-2 text-[11px] text-blue-900 font-medium">
                      💡 <strong>Flexible Onboarding:</strong> You can complete onboarding immediately without fingerprint registration.
                    </div>
                  )}
                </div>

                {/* Physical Keypad Fallback Guide */}
                <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 text-left text-[11px] text-slate-600 space-y-1">
                  <p className="font-bold text-slate-800 flex items-center gap-1">
                    <span>💡 How to proceed:</span>
                  </p>
                  <p className="text-[10px] text-slate-500">
                    Make sure the Hikvision terminal at <strong>192.168.1.138</strong> is reachable to retry, or skip fingerprint below to finalize employee setup immediately.
                  </p>
                </div>

                {/* Actions */}
                <div className="space-y-2 pt-1">
                  <button
                    type="button"
                    onClick={() => finalizeWithoutFingerprint(enrollingBiometric)}
                    className="btn-press w-full py-2.5 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs shadow-md shadow-blue-600/20 flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <UserCheck className="w-3.5 h-3.5" />
                    Complete Onboard Without Fingerprint
                  </button>

                  <button
                    type="button"
                    onClick={() => startBiometricScan(enrollingBiometric)}
                    className="btn-press w-full py-2 px-4 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold text-xs flex items-center justify-center gap-1.5 transition-colors"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    Retry Terminal Scan
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setEnrollingBiometric(null);
                      if (enrollingBiometric.isNewRegistration) {
                        setModalOpen(true);
                      }
                    }}
                    className="w-full py-2 px-3 text-xs font-semibold text-slate-500 hover:text-slate-800 hover:bg-slate-100 rounded-xl transition-colors"
                  >
                    {enrollingBiometric.isNewRegistration ? "Cancel & Return to Form Details" : "Close Window"}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Onboard Credentials Handover Modal */}
      {createdCredentials && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4">
          <div className="absolute inset-0 bg-slate-900/60" onClick={() => setCreatedCredentials(null)} />
          <div className="relative bg-white rounded-2xl p-4 sm:p-5 w-full max-w-md shadow-2xl ring-1 ring-slate-200 overflow-hidden animate-in fade-in zoom-in-95 duration-200">
            {/* Header banner */}
            <div className="flex items-center justify-between pb-2.5 border-b border-slate-100">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-emerald-500 to-teal-600 flex items-center justify-center text-white shadow-sm shrink-0">
                  <Key className="w-4 h-4" />
                </div>
                <div>
                  <div className="flex items-center gap-1.5">
                    <h2 className="text-sm font-bold text-slate-900 leading-tight">Employee Login Credentials</h2>
                    <span className="text-[9px] font-extrabold text-emerald-700 bg-emerald-50 border border-emerald-200 px-1.5 py-0.2 rounded-full uppercase tracking-wider">
                      Created
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500">Account and physical biometric setup finalized</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setCreatedCredentials(null)}
                className="w-7 h-7 rounded-lg hover:bg-slate-100 flex items-center justify-center transition-colors text-slate-400 hover:text-slate-600"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Content Details */}
            <div className="py-2.5 space-y-2">
              {/* Employee Summary Card */}
              <div className="bg-slate-50 rounded-xl px-3 py-2 border border-slate-200/80 flex items-center justify-between">
                <div>
                  <p className="text-xs font-black text-slate-900 leading-tight">{createdCredentials.name}</p>
                  <p className="text-[10px] text-slate-500 mt-0.5">
                    {[createdCredentials.title, createdCredentials.department].filter(Boolean).join(" · ")}
                  </p>
                </div>
                <span className="text-[10px] font-bold text-indigo-700 bg-indigo-50 border border-indigo-100 px-2 py-0.5 rounded-md capitalize shrink-0">
                  {createdCredentials.role.replace("_", " ")}
                </span>
              </div>

              {/* Biometric Machine ID Row or Digital Onboarding Status */}
              {createdCredentials.biometricRegistered || createdCredentials.fingerprintEnrolled ? (
                <div className="bg-emerald-50/70 rounded-xl px-3 py-2 border border-emerald-200 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <div className="w-6 h-6 rounded-lg bg-emerald-600 text-white flex items-center justify-center shrink-0 shadow-xs">
                      <Fingerprint className="w-3.5 h-3.5" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="text-[9px] font-bold uppercase tracking-wider text-emerald-900">Machine Enroll ID</span>
                        <span className="text-[9px] font-bold text-emerald-800 bg-emerald-200/80 px-1.5 py-0.2 rounded-full inline-flex items-center gap-0.5">
                          <Check className="w-2 h-2" /> Linked
                        </span>
                      </div>
                      <div className="flex items-baseline gap-1.5">
                        <span className="font-mono text-emerald-950 font-black text-sm tracking-wide">
                          #{createdCredentials.biometricId || extractBiometricId(createdCredentials.employeeCode)}
                        </span>
                        {createdCredentials.employeeCode && (
                          <span className="text-[10px] font-mono font-semibold text-slate-500">
                            ({createdCredentials.employeeCode})
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const id = createdCredentials.biometricId || extractBiometricId(createdCredentials.employeeCode);
                      navigator.clipboard.writeText(id);
                      toast({ variant: "success", title: "Machine Enroll ID copied" });
                    }}
                    className="p-1 hover:bg-emerald-100 rounded-md text-emerald-800 transition-colors shrink-0"
                    title="Copy Machine ID"
                  >
                    <Copy className="w-3.5 h-3.5" />
                  </button>
                </div>
              ) : (
                <div className="bg-slate-50 rounded-xl px-3 py-2 border border-slate-200 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <div className="w-6 h-6 rounded-lg bg-emerald-600 text-white flex items-center justify-center shrink-0 shadow-xs">
                      <UserCheck className="w-3.5 h-3.5" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="text-[9px] font-bold uppercase tracking-wider text-slate-700">Biometric Registration</span>
                        <span className="text-[9px] font-bold text-slate-600 bg-slate-200/80 px-1.5 py-0.2 rounded-full inline-flex items-center gap-0.5">
                          Skipped (No Fingerprint)
                        </span>
                      </div>
                      <div className="flex items-baseline gap-1.5">
                        <span className="font-mono text-slate-900 font-bold text-xs tracking-wide">
                          Code: {createdCredentials.employeeCode || "Generated"}
                        </span>
                        <span className="text-[10px] font-semibold text-emerald-600">
                          (Digital &amp; Remote Ready)
                        </span>
                      </div>
                    </div>
                  </div>
                  {createdCredentials.employeeCode && (
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard.writeText(createdCredentials.employeeCode || "");
                        toast({ variant: "success", title: "Employee Code copied" });
                      }}
                      className="p-1 hover:bg-slate-200 rounded-md text-slate-700 transition-colors shrink-0"
                      title="Copy Employee Code"
                    >
                      <Copy className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              )}

              {/* Email & Password Grid (Side-by-side) */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {/* Work Email */}
                <div>
                  <label className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block mb-0.5">Work Email</label>
                  <div className="flex items-center justify-between gap-1 bg-white rounded-xl border border-slate-200 px-2.5 py-1.5 text-xs shadow-xs">
                    <span className="font-mono text-slate-800 font-semibold select-all truncate text-[11px]">{createdCredentials.email}</span>
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard.writeText(createdCredentials.email);
                        toast({ variant: "success", title: "Email copied" });
                      }}
                      className="p-0.5 hover:bg-slate-100 rounded text-slate-400 hover:text-slate-700 transition-colors shrink-0"
                      title="Copy email"
                    >
                      <Copy className="w-3 h-3" />
                    </button>
                  </div>
                </div>

                {/* Password */}
                <div>
                  <label className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block mb-0.5">Initial Password</label>
                  <div className="flex items-center justify-between gap-1 bg-amber-50/60 rounded-xl border border-amber-200/80 px-2.5 py-1.5 text-xs shadow-xs">
                    <span className="font-mono text-amber-950 font-bold select-all tracking-wide text-[11px] truncate">
                      {createdCredentials.password || "••••••••"}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        if (createdCredentials.password) {
                          navigator.clipboard.writeText(createdCredentials.password);
                          toast({ variant: "success", title: "Password copied" });
                        }
                      }}
                      className="p-0.5 hover:bg-amber-100 rounded text-amber-800 transition-colors shrink-0"
                      title="Copy password"
                    >
                      <Copy className="w-3 h-3" />
                    </button>
                  </div>
                </div>
              </div>

              {/* Login URL */}
              <div>
                <label className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block mb-0.5">Login Portal URL</label>
                <div className="flex items-center justify-between gap-1.5 bg-slate-50 rounded-xl border border-slate-200 px-2.5 py-1.5 text-[11px]">
                  <span className="font-mono text-slate-600 truncate text-[10px]">
                    {typeof window !== "undefined" ? `${window.location.origin}/login` : "/login"}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      const url = typeof window !== "undefined" ? `${window.location.origin}/login` : "/login";
                      navigator.clipboard.writeText(url);
                      toast({ variant: "success", title: "Login URL copied" });
                    }}
                    className="p-0.5 hover:bg-slate-200 rounded text-slate-500 hover:text-slate-800 transition-colors shrink-0"
                    title="Copy URL"
                  >
                    <Copy className="w-3 h-3" />
                  </button>
                </div>
              </div>

              {/* Handover Notice */}
              <div className="px-2.5 py-1.5 bg-blue-50/80 border border-blue-200/60 rounded-xl flex items-center gap-2 text-[10px] text-blue-900">
                <ShieldCheck className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                <p className="truncate">
                  Share credentials securely with <strong>{createdCredentials.name}</strong>.
                </p>
              </div>
            </div>

            {/* Modal Actions */}
            <div className="pt-2 border-t border-slate-100 flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  const url = typeof window !== "undefined" ? `${window.location.origin}/login` : "/login";
                  const hasBio = createdCredentials.biometricRegistered || createdCredentials.fingerprintEnrolled;
                  const bioId = createdCredentials.biometricId || extractBiometricId(createdCredentials.employeeCode);
                  const text = hasBio
                    ? `Welcome to the team!\n\nHere are your login & biometric credentials:\n• Name: ${createdCredentials.name}\n• Machine Enroll ID: #${bioId}\n• Work Email: ${createdCredentials.email}\n• Password: ${createdCredentials.password || ""}\n• Login Portal: ${url}\n\nPlease keep your credentials safe.`
                    : `Welcome to the team!\n\nHere are your login credentials:\n• Name: ${createdCredentials.name}\n• Employee Code: ${createdCredentials.employeeCode || "Registered"}\n• Work Email: ${createdCredentials.email}\n• Password: ${createdCredentials.password || ""}\n• Login Portal: ${url}\n• Biometric Fingerprint: Skipped (Digital/Remote Access)\n\nPlease keep your credentials safe.`;
                  navigator.clipboard.writeText(text);
                  setCopiedCreds(true);
                  setTimeout(() => setCopiedCreds(false), 2500);
                  toast({ variant: "success", title: "All details copied to clipboard!" });
                }}
                className="btn-press flex-1 flex items-center justify-center gap-1.5 bg-gradient-to-r from-indigo-600 to-blue-600 text-white text-xs font-bold py-2 rounded-xl hover:opacity-90 transition-all shadow-sm"
              >
                {copiedCreds ? <Check className="w-3.5 h-3.5 text-emerald-200" /> : <Copy className="w-3.5 h-3.5" />}
                {copiedCreds ? "Copied!" : "Copy Full Details"}
              </button>
              <button
                type="button"
                onClick={() => setCreatedCredentials(null)}
                className="btn-press px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-700 hover:bg-slate-50 transition-colors"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}

      {editTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-slate-900/40" onClick={() => setEditTarget(null)} />
          <form
            onSubmit={handleEditSave}
            className="relative bg-white rounded-3xl p-6 w-full max-w-md shadow-[0_6px_16px_rgba(15,23,42,0.07),0_1px_4px_rgba(15,23,42,0.05)] ring-1 ring-white/[0.08] max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between mb-5">
              <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
                <Pencil className="w-4 h-4 text-blue-500" />
                Edit — {editTarget.name}
              </h2>
              <button type="button" onClick={() => setEditTarget(null)} className="w-8 h-8 rounded-full hover:bg-slate-100 flex items-center justify-center">
                <X className="w-4 h-4 text-slate-500" />
              </button>
            </div>
            <div className="space-y-3">
              <input required placeholder="Full name" value={String(editForm.name ?? "")} onChange={(e) => setEditForm({ ...editForm, name: e.target.value })} className="w-full text-sm border border-slate-200 rounded-xl px-3 py-2.5 outline-none focus:border-blue-400" />
              <div className="grid grid-cols-2 gap-3">
                <input placeholder="Phone number" value={String(editForm.phone ?? "")} onChange={(e) => setEditForm({ ...editForm, phone: e.target.value })} className="w-full text-sm border border-slate-200 rounded-xl px-3 py-2.5 outline-none focus:border-blue-400" />
                <input placeholder="National ID (NIC)" value={String(editForm.nicNumber ?? "")} onChange={(e) => setEditForm({ ...editForm, nicNumber: e.target.value })} className="w-full text-sm border border-slate-200 rounded-xl px-3 py-2.5 outline-none focus:border-blue-400" />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-[11px] text-slate-500 pl-1">Department</label>
                  <input placeholder="Department" value={String(editForm.department ?? "")} onChange={(e) => setEditForm({ ...editForm, department: e.target.value })} className="w-full text-sm border border-slate-200 rounded-xl px-3 py-2.5 outline-none focus:border-blue-400" />
                </div>
                <div>
                  <label className="text-[11px] text-slate-500 pl-1">Company Branch</label>
                  <select value={String(editForm.branchName ?? "Headquarters")} onChange={(e) => setEditForm({ ...editForm, branchName: e.target.value })} className="w-full text-sm border border-slate-200 rounded-xl px-3 py-2.5 outline-none focus:border-blue-400 bg-white">
                    {companyBranches.map((b) => (
                      <option key={b.id || b.name} value={b.name}>{b.name} {b.is_headquarters ? "(HQ)" : ""}</option>
                    ))}
                  </select>
                </div>
              </div>
              <input placeholder="Job title" value={String(editForm.title ?? "")} onChange={(e) => setEditForm({ ...editForm, title: e.target.value })} className="w-full text-sm border border-slate-200 rounded-xl px-3 py-2.5 outline-none focus:border-blue-400" />
              {editTarget.education_qualification && (
                <div>
                  <label className="text-[11px] text-slate-500 pl-1">Qualification (set by employee at sign-up)</label>
                  <div className="w-full text-sm border border-slate-200 rounded-xl px-3 py-2.5 bg-slate-50 text-slate-600">
                    {editTarget.education_qualification}
                  </div>
                </div>
              )}
              <div>
                <label className="text-[11px] text-slate-500 pl-1">Role {!isAdmin && "(super admin only)"}</label>
                <select disabled={!isAdmin || editTarget.id === profile.id} value={String(editForm.role ?? "employee")} onChange={(e) => setEditForm({ ...editForm, role: e.target.value })} className="w-full text-sm border border-slate-200 rounded-xl px-3 py-2.5 outline-none focus:border-blue-400 disabled:bg-slate-50 disabled:text-slate-500">
                  <option value="employee">Employee</option>
                  <option value="stock_manager">Stock Manager</option>
                  <option value="accountant">Accountant</option>
                  <option value="hr_admin">HR Admin</option>
                  <option value="hr_director">HR Director</option>
                  {isAdmin && <option value="super_admin">Super Admin</option>}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-[11px] text-slate-500 pl-1">Start date</label>
                  <input type="date" value={String(editForm.startDate ?? "")} onChange={(e) => setEditForm({ ...editForm, startDate: e.target.value })} className="w-full text-sm border border-slate-200 rounded-xl px-3 py-2.5 outline-none focus:border-blue-400" />
                </div>
                <div>
                  <label className="text-[11px] text-slate-500 pl-1">Employment type {!isAdmin && "(admin only)"}</label>
                  <select disabled={!isAdmin} value={String(editForm.employmentType ?? "full_time")} onChange={(e) => setEditForm({ ...editForm, employmentType: e.target.value })} className="w-full text-sm border border-slate-200 rounded-xl px-3 py-2.5 outline-none focus:border-blue-400 disabled:bg-slate-50 disabled:text-slate-500">
                    {Object.entries(EMPLOYMENT_LABEL).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-[11px] text-slate-500 pl-1">Base salary (LKR) {!canSetSalary && "(HR only)"}</label>
                  <input disabled={!canSetSalary} type="number" min="0" value={String(editForm.baseSalary ?? "")} onChange={(e) => setEditForm({ ...editForm, baseSalary: e.target.value })} className="w-full text-sm border border-slate-200 rounded-xl px-3 py-2.5 outline-none focus:border-blue-400 disabled:bg-slate-50 disabled:text-slate-500" />
                </div>
                <div>
                  <label className="text-[11px] text-slate-500 pl-1">Manager</label>
                  <select value={String(editForm.managerId ?? "")} onChange={(e) => setEditForm({ ...editForm, managerId: e.target.value })} className="w-full text-sm border border-slate-200 rounded-xl px-3 py-2.5 outline-none focus:border-blue-400">
                    <option value="">No manager</option>
                    {directory.filter((d) => d.id !== editTarget.id).map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
                  </select>
                </div>
              </div>
              {canSetSalary && editTarget.education_qualification && (
                <div className="rounded-xl border border-blue-100 bg-blue-50/60 px-3 py-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 text-[11px] font-medium text-blue-700">
                      <Sparkles className="w-3.5 h-3.5" />
                      Education-based suggestion
                    </div>
                    <button
                      type="button"
                      onClick={fetchSalarySuggestion}
                      disabled={salaryLoading}
                      className="text-[11px] font-medium text-blue-600 hover:text-blue-800 disabled:opacity-50"
                    >
                      {salaryLoading ? "Calculating…" : "Recalculate"}
                    </button>
                  </div>
                  {salarySuggestion ? (
                    <div className="mt-1.5 flex items-center justify-between gap-2">
                      <div className="text-xs text-slate-600">
                        <span className="font-semibold text-slate-800">LKR {salarySuggestion.suggestedSalary.toLocaleString()}</span>
                        {" "}based on {editTarget.education_qualification}
                        {yearsSince(String(editForm.startDate ?? "")) > 0 && `, ${yearsSince(String(editForm.startDate ?? ""))}yr(s) service`}
                        {editForm.department ? `, ${editForm.department} dept` : ""}.
                      </div>
                      <button
                        type="button"
                        onClick={() => setEditForm({ ...editForm, baseSalary: String(salarySuggestion.suggestedSalary) })}
                        className="btn-press shrink-0 text-[11px] font-semibold bg-blue-600 text-white px-2.5 py-1 rounded-full hover:bg-blue-700"
                      >
                        Apply
                      </button>
                    </div>
                  ) : (
                    <p className="mt-1.5 text-xs text-slate-500">{salaryLoading ? "Calculating a suggested salary…" : "No suggestion available yet."}</p>
                  )}
                  <p className="mt-1 text-[10px] text-slate-400">Suggestion only — you can always type a different amount above.</p>
                </div>
              )}
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="text-[11px] text-slate-500 pl-1">Annual leave</label>
                  <input type="number" min="0" value={String(editForm.leaveAnnual ?? 0)} onChange={(e) => setEditForm({ ...editForm, leaveAnnual: e.target.value })} className="w-full text-sm border border-slate-200 rounded-xl px-3 py-2.5 outline-none focus:border-blue-400" />
                </div>
                <div>
                  <label className="text-[11px] text-slate-500 pl-1">Casual leave</label>
                  <input type="number" min="0" value={String(editForm.leaveCasual ?? 0)} onChange={(e) => setEditForm({ ...editForm, leaveCasual: e.target.value })} className="w-full text-sm border border-slate-200 rounded-xl px-3 py-2.5 outline-none focus:border-blue-400" />
                </div>
                <div>
                  <label className="text-[11px] text-slate-500 pl-1">Medical leave</label>
                  <input type="number" min="0" value={String(editForm.leaveMedical ?? 0)} onChange={(e) => setEditForm({ ...editForm, leaveMedical: e.target.value })} className="w-full text-sm border border-slate-200 rounded-xl px-3 py-2.5 outline-none focus:border-blue-400" />
                </div>
              </div>
              {canResetPassword && (
                <div className="pt-2">
                  <button
                    type="button"
                    onClick={() => {
                      const target = editTarget;
                      setEditTarget(null);
                      setResetTarget(target);
                      setResetPasswordValue("");
                      setResetPasswordError("");
                      setResetPasswordSuccess("");
                    }}
                    className="w-full flex items-center justify-center gap-2 border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-900 text-xs font-bold py-2.5 rounded-xl transition-colors"
                  >
                    <Key className="w-3.5 h-3.5 text-amber-600" /> Reset Employee Password
                  </button>
                </div>
              )}
            </div>
            {editError && <p className="text-xs text-red-500 mt-3">{editError}</p>}
            <button type="submit" disabled={saving} className="btn-press w-full mt-5 flex items-center justify-center gap-2 bg-blue-600 text-white text-sm font-semibold py-2.5 rounded-full hover:bg-blue-700 disabled:opacity-60 transition-colors duration-150">
              {saving && <Loader2 className="w-4 h-4 animate-spin" />}
              Save changes
            </button>
          </form>
        </div>
      )}

      {resetTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-slate-900/40" onClick={() => setResetTarget(null)} />
          <form
            onSubmit={triggerResetPassword}
            className="relative bg-white rounded-3xl p-6 w-full max-w-md shadow-2xl ring-1 ring-slate-200"
          >
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-2xl bg-amber-500/10 flex items-center justify-center text-amber-600">
                  <Key className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-base font-bold text-slate-900">Reset Employee Password</h2>
                  <p className="text-xs text-slate-500">{resetTarget.name} ({resetTarget.email})</p>
                </div>
              </div>
              <button type="button" onClick={() => setResetTarget(null)} className="w-8 h-8 rounded-full hover:bg-slate-100 flex items-center justify-center">
                <X className="w-4 h-4 text-slate-500" />
              </button>
            </div>
            
            <div className="space-y-4">
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-semibold text-slate-700">Custom or Generated Password</label>
                  <button
                    type="button"
                    onClick={() => setResetPasswordValue(generateStrongPassword())}
                    className="text-xs font-semibold text-blue-600 hover:underline flex items-center gap-1"
                  >
                    <RefreshCw className="w-3 h-3" /> Generate Random
                  </button>
                </div>
                <div className="relative">
                  <input 
                    type={showPassword ? "text" : "password"} 
                    required 
                    placeholder="Enter new password (e.g. Passw0rd!)" 
                    value={resetPasswordValue} 
                    onChange={(e) => setResetPasswordValue(e.target.value)} 
                    className="w-full text-sm border border-slate-200 rounded-xl px-3 pr-10 py-2.5 outline-none focus:border-amber-400 font-mono bg-slate-50/50" 
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
                <p className="text-[11px] text-slate-500 mt-1">HR Director/Admin can set any password or generate a random one.</p>
              </div>
              {resetPasswordError && <p className="text-xs text-red-500 bg-red-50 p-2 rounded-lg">{resetPasswordError}</p>}
              
              <div className="flex items-center gap-2 pt-2">
                <button
                  type="submit"
                  disabled={resetPasswordLoading || !resetPasswordValue}
                  className="btn-press flex-1 flex items-center justify-center gap-2 bg-amber-500 text-white text-sm font-semibold py-2.5 rounded-xl hover:bg-amber-600 disabled:opacity-60 transition-colors shadow-md"
                >
                  {resetPasswordLoading && <Loader2 className="w-4 h-4 animate-spin" />}
                  Confirm &amp; Show Real Password
                </button>
                <button
                  type="button"
                  onClick={() => setResetTarget(null)}
                  className="px-4 py-2.5 rounded-xl border border-slate-200 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                >
                  Cancel
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      {offboardTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-slate-900/40" onClick={() => setOffboardTarget(null)} />
          <form
            onSubmit={startOffboarding}
            className="relative bg-white rounded-3xl p-6 w-full max-w-md shadow-[0_6px_16px_rgba(15,23,42,0.07),0_1px_4px_rgba(15,23,42,0.05)] ring-1 ring-white/[0.08]"
          >
            <div className="flex items-center justify-between mb-5">
              <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
                <LogOut className="w-4 h-4 text-red-500" />
                Start offboarding — {offboardTarget.name}
              </h2>
              <button type="button" onClick={() => setOffboardTarget(null)} className="w-8 h-8 rounded-full hover:bg-slate-100 flex items-center justify-center">
                <X className="w-4 h-4 text-slate-500" />
              </button>
            </div>
            <p className="text-xs text-slate-500 mb-3">
              This immediately revokes their access. A checklist is created for HR to complete (equipment return, final
              payroll, exit interview).
            </p>
            <textarea
              placeholder="Reason (optional)"
              value={offboardReason}
              onChange={(e) => setOffboardReason(e.target.value)}
              className="w-full text-sm border border-slate-200 rounded-xl px-3 py-2.5 outline-none focus:border-blue-400 h-24"
            />
            <button type="submit" disabled={saving} className="w-full mt-4 flex items-center justify-center gap-2 bg-red-600 text-white text-sm font-semibold py-2.5 rounded-full hover:bg-red-700 disabled:opacity-60 transition-colors duration-150">
              {saving && <Loader2 className="w-4 h-4 animate-spin" />}
              Confirm offboarding
            </button>
          </form>
        </div>
      )}
      {personalFileTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-slate-900/50" onClick={() => setPersonalFileTarget(null)} />
          <div className="relative bg-white rounded-3xl p-6 w-full max-w-3xl max-h-[90vh] overflow-y-auto shadow-2xl ring-1 ring-slate-200 space-y-5">
            <div className="flex items-center justify-between border-b border-slate-100 pb-4">
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 rounded-2xl bg-indigo-600 text-white flex items-center justify-center text-xl font-black shadow-md">
                  📁
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="text-xl font-black text-slate-900">{personalFileTarget.name}</h2>
                    <span className="px-2.5 py-0.5 rounded-full bg-cyan-100 text-cyan-800 text-xs font-mono font-black border border-cyan-300">
                      ID: {personalFileData?.employee_code || personalFileTarget.employee_code || "MOB-EMP-1001"}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500">{personalFileTarget.title} · {personalFileTarget.department} · {personalFileTarget.email}</p>
                </div>
              </div>
              <button onClick={() => setPersonalFileTarget(null)} className="p-2 text-slate-400 hover:text-slate-600 rounded-full hover:bg-slate-100">
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Dossier Navigation Tabs */}
            <div className="flex items-center gap-2 border-b border-slate-200 pb-2 flex-wrap">
              <button
                type="button"
                onClick={() => setPersonalFileTab("info")}
                className={clsx("px-4 py-2 rounded-xl text-xs font-bold transition-all", personalFileTab === "info" ? "bg-indigo-600 text-white shadow-sm" : "bg-slate-100 text-slate-600 hover:bg-slate-200")}
              >
                👤 Personal Details
              </button>
              <button
                type="button"
                onClick={() => setPersonalFileTab("employment")}
                className={clsx("px-4 py-2 rounded-xl text-xs font-bold transition-all", personalFileTab === "employment" ? "bg-indigo-600 text-white shadow-sm" : "bg-slate-100 text-slate-600 hover:bg-slate-200")}
              >
                💼 Employment &amp; Code
              </button>
              <button
                type="button"
                onClick={() => setPersonalFileTab("banking")}
                className={clsx("px-4 py-2 rounded-xl text-xs font-bold transition-all", personalFileTab === "banking" ? "bg-indigo-600 text-white shadow-sm" : "bg-slate-100 text-slate-600 hover:bg-slate-200")}
              >
                🏦 Banking &amp; Statutory
              </button>
              <button
                type="button"
                onClick={() => setPersonalFileTab("docs")}
                className={clsx("px-4 py-2 rounded-xl text-xs font-bold transition-all", personalFileTab === "docs" ? "bg-indigo-600 text-white shadow-sm" : "bg-slate-100 text-slate-600 hover:bg-slate-200")}
              >
                📁 Documents Vault ({personalFileDocs.length})
              </button>
            </div>

            {personalFileLoading ? (
              <div className="py-12 flex items-center justify-center gap-2 text-slate-500 text-sm">
                <Loader2 className="w-5 h-5 animate-spin text-indigo-600" /> Loading Personal Dossier File…
              </div>
            ) : (
              <div className="space-y-4">
                {/* Tab 1: Personal Info */}
                {personalFileTab === "info" && personalFileData && (
                  <div className="space-y-4 text-xs">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="block font-bold text-slate-700 mb-1">NIC Number</label>
                        <input
                          type="text"
                          value={personalFileData.nic_number || ""}
                          onChange={(e) => setPersonalFileData({ ...personalFileData, nic_number: e.target.value })}
                          placeholder="e.g. 199412345678"
                          className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl outline-none focus:border-indigo-500 font-semibold"
                        />
                      </div>
                      <div>
                        <label className="block font-bold text-slate-700 mb-1">Passport Number</label>
                        <input
                          type="text"
                          value={personalFileData.passport_number || ""}
                          onChange={(e) => setPersonalFileData({ ...personalFileData, passport_number: e.target.value })}
                          placeholder="e.g. N9841234"
                          className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl outline-none focus:border-indigo-500 font-semibold"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                      <div>
                        <label className="block font-bold text-slate-700 mb-1">Date of Birth</label>
                        <input
                          type="date"
                          value={personalFileData.dob || ""}
                          onChange={(e) => setPersonalFileData({ ...personalFileData, dob: e.target.value })}
                          className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl outline-none focus:border-indigo-500 font-semibold"
                        />
                      </div>
                      <div>
                        <label className="block font-bold text-slate-700 mb-1">Gender</label>
                        <select
                          value={personalFileData.gender || "male"}
                          onChange={(e) => setPersonalFileData({ ...personalFileData, gender: e.target.value })}
                          className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl outline-none focus:border-indigo-500 font-semibold"
                        >
                          <option value="male">Male</option>
                          <option value="female">Female</option>
                          <option value="other">Other</option>
                        </select>
                      </div>
                      <div>
                        <label className="block font-bold text-slate-700 mb-1">Marital Status</label>
                        <select
                          value={personalFileData.marital_status || "single"}
                          onChange={(e) => setPersonalFileData({ ...personalFileData, marital_status: e.target.value })}
                          className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl outline-none focus:border-indigo-500 font-semibold"
                        >
                          <option value="single">Single</option>
                          <option value="married">Married</option>
                          <option value="divorced">Divorced</option>
                        </select>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="block font-bold text-slate-700 mb-1">Emergency Contact Person</label>
                        <input
                          type="text"
                          value={personalFileData.emergency_contact_person || ""}
                          onChange={(e) => setPersonalFileData({ ...personalFileData, emergency_contact_person: e.target.value })}
                          placeholder="e.g. Spouse / Parent Name"
                          className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl outline-none focus:border-indigo-500 font-semibold"
                        />
                      </div>
                      <div>
                        <label className="block font-bold text-slate-700 mb-1">Emergency Contact Phone</label>
                        <input
                          type="text"
                          value={personalFileData.emergency_contact_phone || ""}
                          onChange={(e) => setPersonalFileData({ ...personalFileData, emergency_contact_phone: e.target.value })}
                          placeholder="e.g. +94 77 123 4567"
                          className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl outline-none focus:border-indigo-500 font-semibold"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block font-bold text-slate-700 mb-1">Permanent Residential Address</label>
                      <textarea
                        rows={2}
                        value={personalFileData.permanent_address || ""}
                        onChange={(e) => setPersonalFileData({ ...personalFileData, permanent_address: e.target.value })}
                        placeholder="e.g. No. 45, Temple Road, Colombo 03"
                        className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl outline-none focus:border-indigo-500 font-semibold resize-none"
                      />
                    </div>
                  </div>
                )}

                {/* Tab 2: Employment & Code */}
                {personalFileTab === "employment" && personalFileData && (
                  <div className="space-y-4 text-xs">
                    <div className="p-3 bg-cyan-50 border border-cyan-200 rounded-2xl flex items-center justify-between">
                      <div>
                        <p className="text-[10px] font-black uppercase text-cyan-800 tracking-wider">Unique Employee Identifier Code</p>
                        <p className="text-lg font-mono font-black text-cyan-950 mt-0.5">{personalFileData.employee_code || "MOB-EMP-1001"}</p>
                      </div>
                      <span className="px-3 py-1 bg-cyan-600 text-white font-black text-[10px] rounded-full uppercase">Auto-Generated</span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="block font-bold text-slate-700 mb-1">Employee Code Override</label>
                        <input
                          type="text"
                          value={personalFileData.employee_code || ""}
                          onChange={(e) => setPersonalFileData({ ...personalFileData, employee_code: e.target.value })}
                          className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl outline-none focus:border-indigo-500 font-mono font-bold"
                        />
                      </div>
                      <div>
                        <label className="block font-bold text-slate-700 mb-1">Company Join Date</label>
                        <input
                          type="text"
                          disabled
                          value={personalFileData.start_date || "—"}
                          className="w-full p-2.5 bg-slate-100 border border-slate-200 rounded-xl text-slate-500 font-semibold cursor-not-allowed"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="block font-bold text-slate-700 mb-1">Job Designation</label>
                        <input
                          type="text"
                          disabled
                          value={personalFileData.title}
                          className="w-full p-2.5 bg-slate-100 border border-slate-200 rounded-xl text-slate-500 font-semibold cursor-not-allowed"
                        />
                      </div>
                      <div>
                        <label className="block font-bold text-slate-700 mb-1">Department</label>
                        <input
                          type="text"
                          disabled
                          value={personalFileData.department}
                          className="w-full p-2.5 bg-slate-100 border border-slate-200 rounded-xl text-slate-500 font-semibold cursor-not-allowed"
                        />
                      </div>
                    </div>
                  </div>
                )}

                {/* Tab 3: Banking & Statutory */}
                {personalFileTab === "banking" && personalFileData && (
                  <div className="space-y-4 text-xs">
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                      <div>
                        <label className="block font-bold text-slate-700 mb-1">Bank Name</label>
                        <input
                          type="text"
                          value={personalFileData.bank_name || ""}
                          onChange={(e) => setPersonalFileData({ ...personalFileData, bank_name: e.target.value })}
                          placeholder="e.g. Commercial Bank of Ceylon"
                          className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl outline-none focus:border-indigo-500 font-semibold"
                        />
                      </div>
                      <div>
                        <label className="block font-bold text-slate-700 mb-1">Account Number</label>
                        <input
                          type="text"
                          value={personalFileData.bank_account_no || ""}
                          onChange={(e) => setPersonalFileData({ ...personalFileData, bank_account_no: e.target.value })}
                          placeholder="e.g. 8890123451"
                          className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl outline-none focus:border-indigo-500 font-mono font-semibold"
                        />
                      </div>
                      <div>
                        <label className="block font-bold text-slate-700 mb-1">Branch Name</label>
                        <input
                          type="text"
                          value={personalFileData.bank_branch || ""}
                          onChange={(e) => setPersonalFileData({ ...personalFileData, bank_branch: e.target.value })}
                          placeholder="e.g. Main Branch Colombo"
                          className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl outline-none focus:border-indigo-500 font-semibold"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                      <div>
                        <label className="block font-bold text-slate-700 mb-1">EPF Member Number</label>
                        <input
                          type="text"
                          value={personalFileData.epf_number || ""}
                          onChange={(e) => setPersonalFileData({ ...personalFileData, epf_number: e.target.value })}
                          placeholder="e.g. EPF-88910"
                          className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl outline-none focus:border-indigo-500 font-semibold"
                        />
                      </div>
                      <div>
                        <label className="block font-bold text-slate-700 mb-1">ETF Member Number</label>
                        <input
                          type="text"
                          value={personalFileData.etf_number || ""}
                          onChange={(e) => setPersonalFileData({ ...personalFileData, etf_number: e.target.value })}
                          placeholder="e.g. ETF-4412"
                          className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl outline-none focus:border-indigo-500 font-semibold"
                        />
                      </div>
                      <div>
                        <label className="block font-bold text-slate-700 mb-1">Tax TIN Number</label>
                        <input
                          type="text"
                          value={personalFileData.tin_number || ""}
                          onChange={(e) => setPersonalFileData({ ...personalFileData, tin_number: e.target.value })}
                          placeholder="e.g. TIN-990182410"
                          className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl outline-none focus:border-indigo-500 font-semibold"
                        />
                      </div>
                    </div>
                  </div>
                )}

                {/* Tab 4: Documents Vault */}
                {personalFileTab === "docs" && (
                  <div className="space-y-4 text-xs">
                    {/* Add Document Sub-form */}
                    <form onSubmit={handleAddDocument} className="p-4 bg-slate-50 border border-slate-200 rounded-2xl space-y-3">
                      <p className="font-bold text-slate-800 flex items-center gap-1.5 text-xs">
                        <Upload className="w-4 h-4 text-indigo-600" /> Upload Document Record to Personal Vault
                      </p>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <input
                          type="text"
                          required
                          value={newDocForm.documentName}
                          onChange={(e) => setNewDocForm({ ...newDocForm, documentName: e.target.value })}
                          placeholder="Document Title (e.g. NIC Copy)"
                          className="p-2.5 bg-white border border-slate-200 rounded-xl outline-none text-xs font-semibold"
                        />
                        <select
                          value={newDocForm.documentCategory}
                          onChange={(e) => setNewDocForm({ ...newDocForm, documentCategory: e.target.value })}
                          className="p-2.5 bg-white border border-slate-200 rounded-xl outline-none text-xs font-semibold"
                        >
                          <option value="NIC / Passport">NIC / Passport</option>
                          <option value="Offer Letter / Contract">Offer Letter / Contract</option>
                          <option value="Academic Certificate">Academic Certificate</option>
                          <option value="Medical Report">Medical Report</option>
                          <option value="Driving License">Driving License</option>
                          <option value="Other">Other Document</option>
                        </select>
                        <div className="flex flex-col gap-2">
                          <input
                            type="text"
                            required
                            value={newDocForm.fileUrl}
                            onChange={(e) => setNewDocForm({ ...newDocForm, fileUrl: e.target.value })}
                            placeholder="File URL or Selected Local File Data"
                            className="p-2.5 bg-white border border-slate-200 rounded-xl outline-none text-xs font-semibold"
                          />
                        </div>
                      </div>

                      {/* File selector input */}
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
                                setNewDocForm((prev) => ({
                                  ...prev,
                                  documentName: prev.documentName || file.name,
                                  fileUrl: dataUrl,
                                }));
                              };
                              reader.readAsDataURL(file);
                            }}
                          />
                        </label>

                        <button
                          type="submit"
                          disabled={uploadingDoc || !newDocForm.documentName || !newDocForm.fileUrl}
                          className="px-5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white font-bold rounded-xl text-xs inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 shadow-md"
                        >
                          {uploadingDoc && <Loader2 className="w-3.5 h-3.5 animate-spin" />} Save to Vault
                        </button>
                      </div>
                    </form>

                    {/* Vault Document List */}
                    {personalFileDocs.length === 0 ? (
                      <div className="py-8 text-center text-slate-400 text-xs font-medium border border-dashed border-slate-200 rounded-2xl">
                        No documents stored in personal vault yet.
                      </div>
                    ) : (
                      <div className="space-y-2">
                        {personalFileDocs.map((doc) => (
                          <div key={doc.id} className="p-3 bg-white border border-slate-200 rounded-xl flex items-center justify-between gap-3 hover:border-indigo-200 transition-colors">
                            <div className="flex items-center gap-3">
                              <div className="w-8 h-8 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center font-bold text-xs">
                                📄
                              </div>
                              <div>
                                <p className="font-bold text-slate-900 text-xs">{doc.document_name}</p>
                                <span className="inline-block px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 text-[10px] font-semibold mt-0.5">
                                  {doc.document_category}
                                </span>
                              </div>
                            </div>
                            <div className="flex items-center gap-2">
                              <a
                                href={doc.file_url}
                                target="_blank"
                                rel="noreferrer"
                                className="px-3 py-1.5 bg-blue-50 text-blue-700 hover:bg-blue-100 rounded-lg text-[11px] font-bold inline-flex items-center gap-1"
                              >
                                View File
                              </a>
                              <button
                                type="button"
                                onClick={() => handleDeleteDocument(doc.id)}
                                className="p-1.5 text-slate-400 hover:text-rose-600 rounded-lg hover:bg-rose-50"
                                title="Delete document"
                              >
                                <X className="w-4 h-4" />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {/* Save Footer Buttons */}
                {personalFileTab !== "docs" && (
                  <div className="flex items-center justify-end gap-2 pt-4 border-t border-slate-200">
                    <button
                      type="button"
                      onClick={() => setPersonalFileTarget(null)}
                      className="px-4 py-2 text-xs font-bold text-slate-500 hover:text-slate-700"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      disabled={personalFileSaving}
                      onClick={savePersonalFile}
                      className="px-5 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white font-extrabold rounded-xl text-xs inline-flex items-center gap-1.5 shadow-md cursor-pointer disabled:opacity-50"
                    >
                      {personalFileSaving && <Loader2 className="w-3.5 h-3.5 animate-spin" />} Save Personal File Changes
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </AppShell>
  );
}

function OrgChartNode({ node, all, visitedPath }: { node: Employee; all: Employee[]; visitedPath: Set<string> }) {
  const reports = all.filter((e) => e.manager_id === node.id && !visitedPath.has(e.id));
  return (
    <div className="flex gap-6">
      <div className="w-56 shrink-0 rounded-2xl border border-slate-200 p-3 bg-slate-50 ">
        <p className="text-sm font-semibold text-slate-900 truncate">{node.name}</p>
        <p className="text-xs text-slate-500 truncate">{node.title}</p>
        <div className="flex items-center gap-1.5 mt-1.5">
          <span className={clsx("text-[10px] font-medium px-1.5 py-0.5 rounded-full capitalize", ROLE_BADGE[node.role])}>{node.role}</span>
          <span className="text-[10px] text-slate-500">{node.department}</span>
        </div>
      </div>
      {reports.length > 0 && (
        <div className="border-l border-slate-200 pl-6 space-y-3">
          {reports.map((r) => (
            <OrgChartNode key={r.id} node={r} all={all} visitedPath={new Set([...visitedPath, r.id])} />
          ))}
        </div>
      )}
    </div>
  );
}
