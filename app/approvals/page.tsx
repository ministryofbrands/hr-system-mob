"use client";

import { useCallback, useEffect, useState } from "react";
import { ShieldCheck, Check, XCircle, ArrowRight, CalendarClock, LogOut, Wallet, PartyPopper, ShieldAlert, FileText, Home, Eye, Download, X, Paperclip, Image as ImageIcon } from "lucide-react";
import AppShell from "@/components/AppShell";
import { SkeletonRows } from "@/components/ui/Skeleton";
import EmptyState from "@/components/ui/EmptyState";
import { useToast } from "@/components/ui/Toast";
import { csrfHeaders } from "@/lib/csrf-client";
import { colorForName } from "@/lib/avatarColor";
import { useStore } from "@/lib/store";
import clsx from "clsx";

type OffboardingCase = {
  id: string;
  reason: string;
  last_working_day?: string | null;
  status: "in_progress" | "completed";
  approval_status: string;
  employee: { name: string; department: string; title: string } | null;
};

type LeaveRequest = {
  id: string;
  type: string;
  from_date: string;
  to_date: string;
  days: number;
  reason: string;
  status: string;
  hr_confirmation_note?: string;
  proof_url?: string | null;
  proof_name?: string | null;
  applicant: { name: string; department: string } | null;
  confirmedBy: { name: string } | null;
};

type Payslip = {
  id: string;
  month: string;
  year: number;
  net: number;
  approval_status: string;
  user: { name: string } | null;
};

type EmergencyCheckoutRequest = {
  id: string;
  date?: string;
  request_time?: string;
  checkout_time?: string;
  reason: string;
  proof_url?: string | null;
  proof_description?: string | null;
  status: string;
  applicant: { name: string; department: string; title?: string } | null;
};

type WfhRequest = {
  id: string;
  date: string;
  reason: string;
  status: string;
  created_at: string;
  proof_url?: string | null;
  proof_name?: string | null;
  requester: { name: string; department: string; title?: string } | null;
};

export default function ApprovalsPage() {
  const { toast } = useToast();
  const { profile } = useStore();
  const [offboarding, setOffboarding] = useState<OffboardingCase[]>([]);
  const [leave, setLeave] = useState<LeaveRequest[]>([]);
  const [payslips, setPayslips] = useState<Payslip[]>([]);
  const [emergencyCheckouts, setEmergencyCheckouts] = useState<EmergencyCheckoutRequest[]>([]);
  const [wfhRequests, setWfhRequests] = useState<WfhRequest[]>([]);
  const [previewProof, setPreviewProof] = useState<{ url: string; name: string; title: string; employeeName: string } | null>(null);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);

  const canConfirm = profile?.role === "hr_admin" || profile?.role === "hr_director" || profile?.role === "super_admin";
  const canDecide = profile?.role === "hr_director" || profile?.role === "super_admin";

  const load = useCallback(async () => {
    setLoading(true);
    const [o, l, p, e, w] = await Promise.all([
      fetch("/api/offboarding", { credentials: "include" }).then((r) => (r.ok ? r.json() : null)),
      fetch("/api/leave", { credentials: "include" }).then((r) => (r.ok ? r.json() : null)),
      fetch("/api/payroll?scope=all", { credentials: "include" }).then((r) => (r.ok ? r.json() : null)),
      fetch("/api/attendance/emergency-checkout", { credentials: "include" }).then((r) => (r.ok ? r.json() : null)),
      fetch("/api/wfh", { credentials: "include" }).then((r) => (r.ok ? r.json() : null)),
    ]);
    setOffboarding((o?.cases || []).filter((c: OffboardingCase) => (c.approval_status?.includes("pending") || c.status === "in_progress") && c.status !== "completed"));
    setLeave((l?.requests || []).filter((r: LeaveRequest) => r.status?.toLowerCase().includes("pending")));
    setPayslips((p?.payslips || []).filter((s: Payslip) => s.approval_status?.includes("pending") || s.approval_status === "draft"));
    setEmergencyCheckouts((e?.requests || []).filter((reqItem: EmergencyCheckoutRequest) => reqItem.status?.toLowerCase() === "pending"));
    const pendingWfh = (w?.requests || []).filter((wfhItem: WfhRequest) => wfhItem.status?.toLowerCase() === "pending");
    setWfhRequests(pendingWfh);
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  // Executive Termination Decision & Reason Modal State
  const [decisionCase, setDecisionCase] = useState<{ caseItem: OffboardingCase; isApprove: boolean } | null>(null);
  const [decisionReason, setDecisionReason] = useState("");
  const [decisionLastWorkingDay, setDecisionLastWorkingDay] = useState("");

  const handleOpenDecisionModal = (c: OffboardingCase, isApprove: boolean) => {
    setDecisionCase({ caseItem: c, isApprove });
    setDecisionReason(c.reason || "Resignation Approved (Mutual Exit)");
    setDecisionLastWorkingDay(
      c.last_working_day || new Date().toISOString().slice(0, 10)
    );
  };

  async function submitTerminationDecision() {
    if (!decisionCase) return;
    const { caseItem, isApprove } = decisionCase;
    setBusyId(caseItem.id);
    try {
      const res = await fetch(`/api/offboarding/${caseItem.id}`, {
        method: "PATCH",
        credentials: "include",
        headers: csrfHeaders(),
        body: JSON.stringify({
          ...(isApprove ? { complete: true } : { reject: true }),
          reason: decisionReason,
          lastWorkingDay: decisionLastWorkingDay,
        }),
      });
      if (res.ok) {
        toast({
          variant: isApprove ? "success" : "info",
          title: isApprove ? "Employee Terminated Successfully!" : "Termination Request Cancelled",
          description: isApprove
            ? `${caseItem.employee?.name || "Employee"}'s termination has been approved for "${decisionReason}".`
            : `Termination case for ${caseItem.employee?.name || "Employee"} was rejected.`,
        });
      } else {
        const data = await res.json().catch(() => ({}));
        toast({ variant: "error", title: "Couldn't update termination case", description: data.error });
      }
    } catch {
      toast({ variant: "error", title: "Network error updating termination case" });
    } finally {
      setBusyId(null);
      setDecisionCase(null);
      load();
    }
  }

  async function decideOffboarding(c: OffboardingCase, approve: boolean) {
    handleOpenDecisionModal(c, approve);
  }

  async function confirmLeave(r: LeaveRequest) {
    setBusyId(r.id);
    const res = await fetch(`/api/leave/${r.id}`, {
      method: "PATCH",
      credentials: "include",
      headers: csrfHeaders(),
      body: JSON.stringify({ action: "confirm" }),
    });
    setBusyId(null);
    if (res.ok) {
      toast({
        variant: "success",
        title: "Forwarded to HR Director",
        description: `${r.applicant?.name || "The employee"}'s request is now awaiting director approval.`,
      });
    } else {
      const data = await res.json().catch(() => ({}));
      toast({ variant: "error", title: "Couldn't confirm request", description: data.error });
    }
    load();
  }

  async function decideLeave(r: LeaveRequest, status: "Approved" | "Rejected") {
    setBusyId(r.id);
    const res = await fetch(`/api/leave/${r.id}`, {
      method: "PATCH",
      credentials: "include",
      headers: csrfHeaders(),
      body: JSON.stringify({ action: status === "Approved" ? "approve" : "reject" }),
    });
    setBusyId(null);
    if (res.ok) {
      toast({
        variant: status === "Approved" ? "success" : "info",
        title: status === "Approved" ? "Leave request approved" : "Leave request rejected",
        description: `${r.applicant?.name || "The employee"} has been notified.`,
      });
    } else {
      const data = await res.json().catch(() => ({}));
      toast({ variant: "error", title: "Couldn't update this request", description: data.error });
    }
    load();
  }

  async function decideEmergencyCheckout(reqItem: EmergencyCheckoutRequest, approve: boolean) {
    setBusyId(reqItem.id);
    const res = await fetch(`/api/attendance/emergency-checkout/${reqItem.id}`, {
      method: "PATCH",
      credentials: "include",
      headers: csrfHeaders(),
      body: JSON.stringify({ action: approve ? "approve" : "reject" }),
    });
    setBusyId(null);
    if (res.ok) {
      toast({
        variant: approve ? "success" : "info",
        title: approve ? "Emergency checkout approved" : "Emergency checkout rejected",
        description: `${reqItem.applicant?.name || "Employee"} has been notified and attendance updated.`,
      });
    } else {
      const data = await res.json().catch(() => ({}));
      toast({ variant: "error", title: "Couldn't update emergency request", description: data.error });
    }
    load();
  }

  async function decideWfhRequest(wfhItem: WfhRequest, approve: boolean) {
    setBusyId(wfhItem.id);
    const res = await fetch(`/api/wfh/${wfhItem.id}`, {
      method: "PATCH",
      credentials: "include",
      headers: csrfHeaders(),
      body: JSON.stringify({ approve }),
    });
    setBusyId(null);
    if (res.ok) {
      toast({
        variant: approve ? "success" : "info",
        title: approve ? "WFH request approved 🏠" : "WFH request rejected",
        description: `${wfhItem.requester?.name || "Employee"} has been notified.`,
      });
    } else {
      const data = await res.json().catch(() => ({}));
      toast({ variant: "error", title: "Couldn't update WFH request", description: data.error });
    }
    load();
  }

  async function finalizePayrollCycle(month: string, year: number) {
    const key = `${month}-${year}`;
    setBusyId(key);
    const res = await fetch("/api/payroll", {
      method: "PATCH",
      credentials: "include",
      headers: csrfHeaders(),
      body: JSON.stringify({ month, year }),
    });
    setBusyId(null);
    if (res.ok) {
      const data = await res.json();
      toast({ variant: "success", title: "Payroll finalized", description: `${data.finalized} payslip(s) for ${month} ${year} are now visible to employees.` });
    } else {
      const data = await res.json().catch(() => ({}));
      toast({ variant: "error", title: "Couldn't finalize payroll", description: data.error });
    }
    load();
  }

  const payrollCycles = Array.from(
    payslips.reduce((map, s) => {
      const key = `${s.month}-${s.year}`;
      const entry = map.get(key) || { month: s.month, year: s.year, count: 0, total: 0 };
      entry.count += 1;
      entry.total += Number(s.net) || 0;
      map.set(key, entry);
      return map;
    }, new Map<string, { month: string; year: number; count: number; total: number }>())
  ).map(([, v]) => v);

  const totalPending = offboarding.length + leave.length + payslips.length + emergencyCheckouts.length + wfhRequests.length;

  // WhatsApp Approval State
  const [activeTab, setActiveTab] = useState<"whatsapp" | "rules" | "standard">("whatsapp");
  const [waRequests, setWaRequests] = useState<any[]>([]);
  const [rulesList, setRulesList] = useState<any[]>([]);
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [usersList, setUsersList] = useState<any[]>([]);
  const [selectedReqDetail, setSelectedReqDetail] = useState<any | null>(null);

  // New Request Form
  const [newType, setNewType] = useState("leave_request");
  const [newTitle, setNewTitle] = useState("");
  const [newDesc, setNewDesc] = useState("");
  const [newAmount, setNewAmount] = useState("");
  const [newEmployeeId, setNewEmployeeId] = useState("");
  const [newApproverId, setNewApproverId] = useState("");
  const [creatingWaReq, setCreatingWaReq] = useState(false);

  // Load WhatsApp Requests & Rules
  const loadWhatsAppWorkflows = useCallback(async () => {
    try {
      const [rRes, ruleRes, uRes] = await Promise.all([
        fetch("/api/approvals", { credentials: "include" }),
        fetch("/api/approvals/rules", { credentials: "include" }),
        fetch("/api/employees", { credentials: "include" }),
      ]);
      if (rRes.ok) setWaRequests((await rRes.json()).requests || []);
      if (ruleRes.ok) setRulesList((await ruleRes.json()).rules || []);
      if (uRes.ok) setUsersList((await uRes.json()).employees || (await uRes.json()).users || []);
    } catch {
      // quiet catch
    }
  }, []);

  useEffect(() => {
    load();
    loadWhatsAppWorkflows();
  }, [load, loadWhatsAppWorkflows]);

  const handleCreateApprovalRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle || !newApproverId) {
      toast({ variant: "error", title: "Missing fields", description: "Title and assigned approver are required." });
      return;
    }

    setCreatingWaReq(true);
    try {
      const res = await fetch("/api/approvals", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...csrfHeaders() },
        credentials: "include",
        body: JSON.stringify({
          requestType: newType,
          title: newTitle,
          description: newDesc,
          amount: newAmount ? Number(newAmount) : null,
          employeeId: newEmployeeId || null,
          assignedApproverId: newApproverId,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        toast({ variant: "error", title: "Failed to create request", description: data.error });
      } else {
        toast({ variant: "success", title: "Approval Request Created", description: "WhatsApp notification dispatched!" });
        setCreateModalOpen(false);
        setNewTitle("");
        setNewDesc("");
        setNewAmount("");
        loadWhatsAppWorkflows();
      }
    } catch {
      toast({ variant: "error", title: "Error", description: "Network error creating request" });
    } finally {
      setCreatingWaReq(false);
    }
  };

  const handleResendWhatsApp = async (id: string) => {
    setBusyId(id);
    try {
      const res = await fetch(`/api/approvals/${id}/resend-whatsapp`, {
        method: "POST",
        headers: csrfHeaders(),
        credentials: "include",
      });
      const data = await res.json();
      if (!res.ok) {
        toast({ variant: "error", title: "Resend failed", description: data.error });
      } else {
        toast({ variant: "success", title: "WhatsApp Resent", description: "Fresh single-use link sent to approver." });
        loadWhatsAppWorkflows();
      }
    } catch {
      toast({ variant: "error", title: "Error", description: "Failed to resend WhatsApp" });
    } finally {
      setBusyId(null);
    }
  };

  const viewRequestDetails = async (id: string) => {
    try {
      const res = await fetch(`/api/approvals/${id}`, { credentials: "include" });
      if (res.ok) {
        const data = await res.json();
        setSelectedReqDetail(data);
      }
    } catch {
      toast({ variant: "error", title: "Error loading details" });
    }
  };

  return (
    <AppShell>
      {/* Header Banner */}
      <div className="bg-gradient-to-br from-slate-900 via-emerald-950 to-slate-950 rounded-3xl p-6 pt-[22px] text-white flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-xl border border-slate-800">
        <div className="flex items-center gap-4">
          <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-emerald-400 to-teal-600 flex items-center justify-center shrink-0 shadow-lg shadow-emerald-500/20">
            <ShieldCheck className="w-6 h-6 text-white" />
          </div>
          <div>
            <p className="text-lg font-bold">MOB HR Centralized Approvals</p>
            <p className="text-xs text-emerald-300">
              Meta WhatsApp Cloud API Automated Approval Workflow Engine
            </p>
          </div>
        </div>

        {canDecide && (
          <button
            onClick={() => setCreateModalOpen(true)}
            className="px-4 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-xs rounded-2xl shadow-lg shadow-emerald-600/30 transition flex items-center gap-2"
          >
            + Create Approval Request
          </button>
        )}
      </div>

      {/* Navigation Tabs */}
      <div className="flex items-center gap-2 border-b border-slate-200 pb-3 pt-2">
        <button
          onClick={() => setActiveTab("whatsapp")}
          className={`px-4 py-2 rounded-2xl text-xs font-bold transition flex items-center gap-2 ${
            activeTab === "whatsapp"
              ? "bg-slate-900 text-white shadow-md"
              : "bg-white text-slate-600 hover:bg-slate-100 border border-slate-200"
          }`}
        >
          <span>💬</span> WhatsApp Approval Requests
          {waRequests.filter((r) => r.status === "Pending" || r.status === "WhatsApp Sent" || r.status === "Viewed").length > 0 && (
            <span className="px-2 py-0.5 rounded-full text-[10px] bg-emerald-500 text-white font-bold">
              {waRequests.filter((r) => r.status === "Pending" || r.status === "WhatsApp Sent" || r.status === "Viewed").length}
            </span>
          )}
        </button>

        <button
          onClick={() => setActiveTab("rules")}
          className={`px-4 py-2 rounded-2xl text-xs font-bold transition flex items-center gap-2 ${
            activeTab === "rules"
              ? "bg-slate-900 text-white shadow-md"
              : "bg-white text-slate-600 hover:bg-slate-100 border border-slate-200"
          }`}
        >
          <span>⚙️</span> Approval Rules Engine
        </button>

        <button
          onClick={() => setActiveTab("standard")}
          className={`px-4 py-2 rounded-2xl text-xs font-bold transition flex items-center gap-2 ${
            activeTab === "standard"
              ? "bg-slate-900 text-white shadow-md"
              : "bg-white text-slate-600 hover:bg-slate-100 border border-slate-200"
          }`}
        >
          <span>📋</span> Standard HR Requests
          {totalPending > 0 && (
            <span className="px-2 py-0.5 rounded-full text-[10px] bg-amber-500 text-white font-bold">{totalPending}</span>
          )}
        </button>
      </div>

      {/* Tab 1: WhatsApp Approval Workflows */}
      {activeTab === "whatsapp" && (
        <div className="space-y-4">
          <div className="bg-white rounded-3xl p-6 shadow-premium ring-1 ring-slate-200/70 border-t-[3px] border-t-emerald-500">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h3 className="font-bold text-slate-900 text-base">WhatsApp Approval Workflows</h3>
                <p className="text-xs text-slate-500">Real-time status tracking and single-use mobile links</p>
              </div>
              <button
                onClick={loadWhatsAppWorkflows}
                className="p-2 bg-slate-100 hover:bg-slate-200 rounded-xl text-slate-600 text-xs font-semibold transition"
              >
                Refresh List
              </button>
            </div>

            {waRequests.length === 0 ? (
              <EmptyState icon={PartyPopper} title="No WhatsApp approval requests found" description="Create a new approval request to send a WhatsApp notification." compact />
            ) : (
              <div className="space-y-3">
                {waRequests.map((reqItem) => {
                  const isPending = reqItem.status === "Pending" || reqItem.status === "WhatsApp Sent" || reqItem.status === "Viewed";
                  return (
                    <div
                      key={reqItem.id}
                      className="p-4 rounded-2xl border border-slate-200 bg-white hover:bg-slate-50/60 shadow-sm transition flex flex-col md:flex-row md:items-center justify-between gap-4"
                    >
                      <div className="space-y-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-xs font-mono font-bold text-slate-500 bg-slate-100 px-2 py-0.5 rounded-md">
                            {reqItem.request_number}
                          </span>
                          <span className="text-xs font-bold uppercase tracking-wider text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 rounded-full">
                            {reqItem.request_type.replace(/_/g, " ")}
                          </span>
                          {reqItem.high_risk && (
                            <span className="text-[10px] font-bold uppercase tracking-wider text-amber-700 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded-full flex items-center gap-1">
                              <ShieldAlert className="w-3 h-3 text-amber-600" /> High Risk
                            </span>
                          )}
                        </div>
                        <p className="text-sm font-bold text-slate-900">{reqItem.title}</p>
                        <p className="text-xs text-slate-500 truncate">
                          Employee: <strong className="text-slate-700">{reqItem.employee?.name || "N/A"}</strong> • Approver: <strong className="text-slate-700">{reqItem.assigned_approver?.name}</strong> • Created by: {reqItem.created_by?.name}
                        </p>
                      </div>

                      <div className="flex items-center gap-3 shrink-0 flex-wrap">
                        {/* WhatsApp Delivery Status Badge */}
                        <div className="text-right">
                          <div className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider mb-0.5">WhatsApp Delivery</div>
                          {reqItem.whatsapp_delivery_status === "read" ? (
                            <span className="inline-flex items-center gap-1 text-xs font-bold text-blue-600 bg-blue-50 border border-blue-200 px-2.5 py-1 rounded-full">
                              Read ✓✓
                            </span>
                          ) : reqItem.whatsapp_delivery_status === "delivered" ? (
                            <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-600 bg-emerald-50 border border-emerald-200 px-2.5 py-1 rounded-full">
                              Delivered ✓✓
                            </span>
                          ) : reqItem.whatsapp_delivery_status === "sent" ? (
                            <span className="inline-flex items-center gap-1 text-xs font-semibold text-slate-600 bg-slate-100 border border-slate-200 px-2.5 py-1 rounded-full">
                              Sent ✓
                            </span>
                          ) : reqItem.whatsapp_delivery_status === "failed" ? (
                            <span className="inline-flex items-center gap-1 text-xs font-bold text-red-600 bg-red-50 border border-red-200 px-2.5 py-1 rounded-full">
                              Failed ✕
                            </span>
                          ) : (
                            <span className="text-xs text-slate-400">Pending</span>
                          )}
                        </div>

                        {/* Status Badge */}
                        <span
                          className={`px-3 py-1 rounded-full text-xs font-bold border ${
                            reqItem.status === "Approved"
                              ? "bg-emerald-100 text-emerald-700 border-emerald-300"
                              : reqItem.status === "Rejected"
                              ? "bg-red-100 text-red-700 border-red-300"
                              : reqItem.status === "Changes Requested"
                              ? "bg-amber-100 text-amber-700 border-amber-300"
                              : "bg-blue-100 text-blue-700 border-blue-300"
                          }`}
                        >
                          {reqItem.status}
                        </span>

                        {isPending && (
                          <button
                            onClick={() => handleResendWhatsApp(reqItem.id)}
                            disabled={busyId === reqItem.id}
                            className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold rounded-xl border border-slate-200 transition"
                          >
                            Resend WA
                          </button>
                        )}

                        <button
                          onClick={() => viewRequestDetails(reqItem.id)}
                          className="px-3 py-1.5 bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold rounded-xl transition"
                        >
                          Audit & Details
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Tab 2: Approval Rules Engine */}
      {activeTab === "rules" && (
        <div className="bg-white rounded-3xl p-6 shadow-premium ring-1 ring-slate-200/70 border-t-[3px] border-t-blue-500 space-y-4">
          <div>
            <h3 className="font-bold text-slate-900 text-base">Approval Routing Rules Engine</h3>
            <p className="text-xs text-slate-500">Configure hierarchical multi-tier approval rules based on request category and monetary threshold.</p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {rulesList.map((rule) => (
              <div key={rule.id} className="p-4 bg-slate-50 border border-slate-200 rounded-2xl space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-900">{rule.name}</span>
                  <span className="text-[10px] font-bold bg-blue-100 text-blue-700 px-2 py-0.5 rounded-full uppercase">
                    Step {rule.step_order}
                  </span>
                </div>
                <p className="text-xs text-slate-500">Type: <strong className="text-slate-700">{rule.request_type}</strong></p>
                <p className="text-xs text-slate-500">Approver Role: <strong className="text-slate-700">{rule.approver_role}</strong></p>
                {rule.min_amount > 0 && (
                  <p className="text-xs text-slate-500">Min Amount: <strong className="text-slate-700">LKR {Number(rule.min_amount).toLocaleString()}</strong></p>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Tab 3: Standard HR Requests */}
      {activeTab === "standard" && (
        <>
          {/* Terminations */}
          <div className="bg-gradient-to-br from-white to-amber-50 rounded-3xl p-6 pt-[22px] shadow-premium ring-1 ring-slate-200/70 border-t-[3px] border-t-amber-500">
            <div className="flex items-center gap-2 mb-4">
              <LogOut className="w-4 h-4 text-amber-600" />
              <p className="font-semibold text-slate-900">Terminations awaiting approval</p>
              <span className="text-xs font-medium bg-amber-100 text-amber-700 rounded-full px-2 py-0.5">{offboarding.length}</span>
            </div>
            {offboarding.length === 0 ? (
              <EmptyState icon={PartyPopper} title="Nothing waiting on you" compact />
            ) : (
              <div className="space-y-2">
                {offboarding.map((c) => (
                  <div key={c.id} className="flex items-center justify-between gap-3 p-3 rounded-2xl border border-slate-100 bg-white/60">
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className="w-9 h-9 rounded-full flex items-center justify-center text-white text-xs font-semibold shrink-0"
                        style={{ backgroundColor: colorForName(c.employee?.name || "") }}
                      >
                        {(c.employee?.name || "?").slice(0, 1).toUpperCase()}
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-slate-900 truncate">{c.employee?.name}</p>
                        <p className="text-xs text-slate-500 truncate">
                          {c.employee?.title} · {c.employee?.department}
                          {c.reason ? ` · ${c.reason}` : ""}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        onClick={() => decideOffboarding(c, true)}
                        disabled={busyId === c.id}
                        aria-label="Approve"
                        className="btn-press w-8 h-8 rounded-full bg-emerald-50 text-emerald-600 hover:bg-emerald-100 flex items-center justify-center disabled:opacity-40"
                      >
                        <Check className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => decideOffboarding(c, false)}
                        disabled={busyId === c.id}
                        aria-label="Reject"
                        className="btn-press w-8 h-8 rounded-full bg-red-50 text-red-600 hover:bg-red-100 flex items-center justify-center disabled:opacity-40"
                      >
                        <XCircle className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Leave pending director decision */}
          <div className="bg-gradient-to-br from-white to-rose-50 rounded-3xl p-6 pt-[22px] shadow-premium ring-1 ring-slate-200/70 border-t-[3px] border-t-rose-500">
            <div className="flex items-center gap-2 mb-4">
              <CalendarClock className="w-4 h-4 text-rose-600" />
              <p className="font-semibold text-slate-900">Leave requests awaiting approval &amp; proof verification</p>
              <span className="text-xs font-medium bg-rose-100 text-rose-700 rounded-full px-2 py-0.5">{leave.length}</span>
            </div>
            {leave.length === 0 ? (
              <EmptyState icon={PartyPopper} title="No leave requests waiting on you" compact />
            ) : (
              <div className="space-y-3">
                {leave.map((r) => {
                  const isImage = r.proof_url && (r.proof_url.startsWith("data:image/") || /\.(png|jpe?g|webp|gif|avif|heic)(\?|$)/i.test(r.proof_url));
                  return (
                    <div key={r.id} className="p-4 rounded-2xl border border-slate-200 bg-white shadow-sm space-y-3">
                      <div className="flex items-center justify-between gap-3 flex-wrap">
                        <div className="flex items-center gap-3 min-w-0">
                          <div
                            className="w-10 h-10 rounded-full flex items-center justify-center text-white text-xs font-semibold shrink-0 shadow-sm"
                            style={{ backgroundColor: colorForName(r.applicant?.name || "") }}
                          >
                            {(r.applicant?.name || "?").slice(0, 1).toUpperCase()}
                          </div>
                          <div className="min-w-0">
                            <p className="text-sm font-bold text-slate-900 truncate">{r.applicant?.name}</p>
                            <p className="text-xs text-slate-500 truncate">
                              {r.applicant?.department || "Employee"} · <span className="font-semibold text-slate-700">{r.type} leave</span> · {r.days} day{r.days > 1 ? "s" : ""}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          {canConfirm && !canDecide && r.status === "Pending" && (
                            <button
                              onClick={() => confirmLeave(r)}
                              disabled={busyId === r.id}
                              className="btn-press text-xs font-semibold px-4 py-2 rounded-full bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-50 shadow-sm"
                            >
                              Confirm &amp; send to Director
                            </button>
                          )}
                          {canConfirm && !canDecide && r.status === "Pending Director Approval" && (
                            <span className="text-xs font-semibold px-3 py-1.5 rounded-full bg-blue-50 text-blue-700 border border-blue-200">
                              Forwarded to HR Director
                            </span>
                          )}
                          {canDecide && (
                            <>
                              <button
                                onClick={() => decideLeave(r, "Approved")}
                                disabled={busyId === r.id}
                                className="btn-press text-xs font-semibold px-4 py-2 rounded-full bg-emerald-600 text-white hover:bg-emerald-700 flex items-center gap-1.5 shadow-sm disabled:opacity-40"
                              >
                                <Check className="w-3.5 h-3.5" /> Approve Leave
                              </button>
                              <button
                                onClick={() => decideLeave(r, "Rejected")}
                                disabled={busyId === r.id}
                                className="btn-press text-xs font-semibold px-4 py-2 rounded-full bg-rose-50 text-rose-600 hover:bg-rose-100 flex items-center gap-1.5 border border-rose-200/60 disabled:opacity-40"
                              >
                                <XCircle className="w-3.5 h-3.5" /> Reject
                              </button>
                            </>
                          )}
                        </div>
                      </div>

                      {/* Leave details & Proof Section */}
                      <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-100 text-xs space-y-2">
                        <div className="flex items-center justify-between text-slate-500 flex-wrap gap-2">
                          <span>Duration: <strong className="text-slate-800">{r.from_date}</strong> to <strong className="text-slate-800">{r.to_date}</strong> ({r.days} day{r.days > 1 ? "s" : ""})</span>
                          {r.status === "Pending Director Approval" ? (
                            <span className="text-blue-700 font-semibold bg-blue-50 px-2 py-0.5 rounded-full border border-blue-100">
                              Confirmed by {r.confirmedBy?.name || "HR Admin"}
                            </span>
                          ) : (
                            <span className="text-amber-700 font-semibold bg-amber-50 px-2 py-0.5 rounded-full border border-amber-100">
                              Direct Decision
                            </span>
                          )}
                        </div>

                        {r.reason && (
                          <p className="text-slate-700">
                            <strong className="text-slate-800 font-medium">Reason: </strong> {r.reason}
                          </p>
                        )}

                        {/* Attached Proof Picture / Medical Certificate */}
                        {r.proof_url ? (
                          <div className="mt-2 pt-2 border-t border-slate-200/70">
                            <div className="flex items-center justify-between gap-2 mb-2">
                              <span className="font-bold text-slate-800 flex items-center gap-1.5">
                                <Paperclip className="w-3.5 h-3.5 text-blue-600" />
                                Attached Medical / Document Proof:
                              </span>
                              <button
                                type="button"
                                onClick={() => setPreviewProof({
                                  url: r.proof_url!,
                                  name: r.proof_name || "Leave_Proof",
                                  title: `${r.type} Leave Proof`,
                                  employeeName: r.applicant?.name || "Employee",
                                })}
                                className="text-blue-600 hover:text-blue-800 font-bold flex items-center gap-1 hover:underline text-[11px]"
                              >
                                <Eye className="w-3 h-3" /> View Full Picture / Doc
                              </button>
                            </div>

                            {isImage ? (
                              <div className="flex items-center gap-3 p-2 bg-white rounded-xl border border-slate-200 hover:border-blue-300 transition-all">
                                {/* eslint-disable-next-line @next/next/no-img-element */}
                                <img
                                  src={r.proof_url}
                                  alt="Proof preview"
                                  onClick={() => setPreviewProof({
                                    url: r.proof_url!,
                                    name: r.proof_name || "Leave_Proof",
                                    title: `${r.type} Leave Proof`,
                                    employeeName: r.applicant?.name || "Employee",
                                  })}
                                  className="w-16 h-16 object-cover rounded-lg border border-slate-200 cursor-pointer hover:opacity-90 hover:scale-105 transition-all shadow-xs"
                                />
                                <div className="min-w-0 flex-1">
                                  <p className="font-semibold text-slate-800 truncate text-xs">{r.proof_name || "Medical_Proof_Image"}</p>
                                  <p className="text-slate-400 text-[10px]">Click thumbnail or button to inspect in high resolution</p>
                                  <button
                                    type="button"
                                    onClick={() => setPreviewProof({
                                      url: r.proof_url!,
                                      name: r.proof_name || "Leave_Proof",
                                      title: `${r.type} Leave Proof`,
                                      employeeName: r.applicant?.name || "Employee",
                                    })}
                                    className="mt-1 inline-flex items-center gap-1 text-[11px] font-bold text-blue-600 hover:text-blue-800"
                                  >
                                    <Eye className="w-3 h-3" /> Open Photo Viewer
                                  </button>
                                </div>
                              </div>
                            ) : (
                              <div className="flex items-center justify-between p-2.5 bg-white rounded-xl border border-slate-200">
                                <div className="flex items-center gap-2 min-w-0">
                                  <FileText className="w-4 h-4 text-blue-600 shrink-0" />
                                  <span className="font-semibold text-slate-800 truncate">{r.proof_name || "Proof Document"}</span>
                                </div>
                                <a
                                  href={r.proof_url}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="btn-press text-[11px] font-bold text-blue-600 hover:text-blue-800 bg-blue-50 px-2.5 py-1 rounded-lg border border-blue-200/60 flex items-center gap-1 shrink-0"
                                >
                                  <Eye className="w-3 h-3" /> View / Download ↗
                                </a>
                              </div>
                            )}
                          </div>
                        ) : r.type === "Medical" ? (
                          <div className="mt-2 pt-2 border-t border-slate-200/70 flex items-center gap-1.5 text-amber-700 bg-amber-50/60 p-2 rounded-lg text-[11px]">
                            <ShieldAlert className="w-3.5 h-3.5 shrink-0 text-amber-600" />
                            <span>No medical certificate was uploaded with this request.</span>
                          </div>
                        ) : null}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Emergency Checkout Requests */}
          <div className="bg-gradient-to-br from-white to-indigo-50 rounded-3xl p-6 pt-[22px] shadow-premium ring-1 ring-slate-200/70 border-t-[3px] border-t-indigo-600">
            <div className="flex items-center gap-2 mb-4">
              <ShieldAlert className="w-4 h-4 text-indigo-600" />
              <p className="font-semibold text-slate-900">Emergency checkout requests awaiting approval</p>
              <span className="text-xs font-medium bg-indigo-100 text-indigo-700 rounded-full px-2 py-0.5">{emergencyCheckouts.length}</span>
            </div>
            {emergencyCheckouts.length === 0 ? (
              <EmptyState icon={PartyPopper} title="No emergency checkout requests pending" compact />
            ) : (
              <div className="space-y-3">
                {emergencyCheckouts.map((reqItem) => (
                  <div key={reqItem.id} className="p-4 rounded-2xl border border-slate-200 bg-white shadow-sm space-y-2">
                    <div className="flex items-center justify-between gap-3 flex-wrap">
                      <div className="flex items-center gap-3 min-w-0">
                        <div
                          className="w-10 h-10 rounded-full flex items-center justify-center text-white text-xs font-semibold shrink-0"
                          style={{ backgroundColor: colorForName(reqItem.applicant?.name || "") }}
                        >
                          {(reqItem.applicant?.name || "?").slice(0, 1).toUpperCase()}
                        </div>
                        <div className="min-w-0">
                          <p className="text-sm font-bold text-slate-900 truncate">{reqItem.applicant?.name}</p>
                          <p className="text-xs text-slate-500 truncate">
                            {reqItem.applicant?.title} · {reqItem.applicant?.department}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          onClick={() => decideEmergencyCheckout(reqItem, true)}
                          disabled={busyId === reqItem.id}
                          className="btn-press text-xs font-semibold px-3 py-1.5 rounded-full bg-emerald-600 text-white hover:bg-emerald-700 flex items-center gap-1 disabled:opacity-40"
                        >
                          <Check className="w-3.5 h-3.5" /> Approve &amp; Checkout
                        </button>
                        <button
                          onClick={() => decideEmergencyCheckout(reqItem, false)}
                          disabled={busyId === reqItem.id}
                          className="btn-press text-xs font-semibold px-3 py-1.5 rounded-full bg-rose-50 text-rose-600 hover:bg-rose-100 flex items-center gap-1 disabled:opacity-40"
                        >
                          <XCircle className="w-3.5 h-3.5" /> Reject
                        </button>
                      </div>
                    </div>

                    <div className="bg-slate-50 p-3 rounded-xl border border-slate-100 text-xs space-y-1">
                      <div className="flex items-center justify-between text-slate-500">
                        <span>Date: <strong className="text-slate-800">{reqItem.date}</strong></span>
                        <span>Requested Time: <strong className="text-slate-800 font-mono">{reqItem.request_time}</strong></span>
                      </div>
                      <p className="text-slate-800 font-medium pt-1">Reason: <span className="font-normal text-slate-600">{reqItem.reason}</span></p>
                      {(reqItem.proof_url || reqItem.proof_description) && (
                        <div className="flex items-start gap-1.5 text-indigo-700 pt-1 border-t border-slate-200/60 mt-1">
                          <FileText className="w-3.5 h-3.5 text-indigo-600 shrink-0 mt-0.5" />
                          <div className="flex-1">
                            <span className="font-semibold">Attached Proof / Document: </span>
                            {reqItem.proof_description && <span>{reqItem.proof_description} </span>}
                            {reqItem.proof_url && (
                              <a href={reqItem.proof_url} target="_blank" rel="noreferrer" className="underline font-semibold hover:text-indigo-900">
                                View Proof Document ↗
                              </a>
                            )}
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* WFH Requests */}
          <div className="bg-gradient-to-br from-white to-cyan-50 rounded-3xl p-6 pt-[22px] shadow-premium ring-1 ring-slate-200/70 border-t-[3px] border-t-cyan-500">
            <div className="flex items-center gap-2 mb-4">
              <Home className="w-4 h-4 text-cyan-600" />
              <p className="font-semibold text-slate-900">Work From Home requests awaiting approval</p>
              <span className="text-xs font-medium bg-cyan-100 text-cyan-700 rounded-full px-2 py-0.5">{wfhRequests.length}</span>
            </div>
            {wfhRequests.length === 0 ? (
              <EmptyState icon={PartyPopper} title="No WFH requests pending" compact />
            ) : (
              <div className="space-y-3">
                {wfhRequests.map((wfhItem) => (
                  <div key={wfhItem.id} className="p-4 rounded-2xl border border-slate-200 bg-white shadow-sm space-y-2">
                    <div className="flex items-center justify-between gap-3 flex-wrap">
                      <div className="flex items-center gap-3 min-w-0">
                        <div
                          className="w-9 h-9 rounded-xl shrink-0 flex items-center justify-center text-sm font-bold text-white"
                          style={{ background: colorForName(wfhItem.requester?.name || "?") }}
                        >
                          {(wfhItem.requester?.name || "?").slice(0, 1).toUpperCase()}
                        </div>
                        <div className="min-w-0">
                          <p className="text-sm font-bold text-slate-900 truncate">{wfhItem.requester?.name}</p>
                          <p className="text-xs text-slate-500 truncate">
                            {wfhItem.requester?.title} · {wfhItem.requester?.department}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          onClick={() => decideWfhRequest(wfhItem, true)}
                          disabled={busyId === wfhItem.id}
                          className="btn-press text-xs font-semibold px-3 py-1.5 rounded-full bg-cyan-600 text-white hover:bg-cyan-700 flex items-center gap-1 disabled:opacity-40"
                        >
                          <Check className="w-3.5 h-3.5" /> Approve WFH
                        </button>
                        <button
                          onClick={() => decideWfhRequest(wfhItem, false)}
                          disabled={busyId === wfhItem.id}
                          className="btn-press text-xs font-semibold px-3 py-1.5 rounded-full bg-rose-50 text-rose-600 hover:bg-rose-100 flex items-center gap-1 disabled:opacity-40"
                        >
                          <XCircle className="w-3.5 h-3.5" /> Reject
                        </button>
                      </div>
                    </div>

                    <div className="bg-slate-50 p-3 rounded-xl border border-slate-100 text-xs space-y-1">
                      <div className="flex items-center justify-between text-slate-500">
                        <span>WFH Date: <strong className="text-slate-800">{wfhItem.date}</strong></span>
                        <span>Submitted: <strong className="text-slate-800">{new Date(wfhItem.created_at).toLocaleDateString()}</strong></span>
                      </div>
                      <p className="text-slate-800 font-medium pt-1">Reason: <span className="font-normal text-slate-600">{wfhItem.reason}</span></p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Payroll finalization */}

          <div className="bg-gradient-to-br from-white to-purple-50 rounded-3xl p-6 pt-[22px] shadow-premium ring-1 ring-slate-200/70 border-t-[3px] border-t-purple-500">
            <div className="flex items-center gap-2 mb-4">
              <Wallet className="w-4 h-4 text-purple-600" />
              <p className="font-semibold text-slate-900">Payroll cycles awaiting finalization</p>
              <span className="text-xs font-medium bg-purple-100 text-purple-700 rounded-full px-2 py-0.5">{payrollCycles.length}</span>
            </div>
            {payrollCycles.length === 0 ? (
              <EmptyState icon={PartyPopper} title="No payroll cycles waiting on you" compact />
            ) : (
              <div className="space-y-2">
                {payrollCycles.map((cycle) => (
                  <div key={`${cycle.month}-${cycle.year}`} className="flex items-center justify-between gap-3 p-3 rounded-2xl border border-slate-100 bg-white/60">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-slate-900">{cycle.month} {cycle.year}</p>
                      <p className="text-xs text-slate-500">{cycle.count} payslip(s) · LKR {cycle.total.toLocaleString()} total net</p>
                    </div>
                    <button
                      onClick={() => finalizePayrollCycle(cycle.month, cycle.year)}
                      disabled={busyId === `${cycle.month}-${cycle.year}`}
                      className="btn-press text-xs font-semibold bg-slate-900 text-white px-4 py-2 rounded-full hover:bg-slate-800 disabled:opacity-40 flex items-center gap-1.5 shrink-0"
                    >
                      Finalize <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </>
      )}

      {/* Proof Preview Modal for full-size inspection */}
      {previewProof && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-slate-900/60" onClick={() => setPreviewProof(null)} />
          <div className="relative bg-white rounded-3xl p-6 w-full max-w-2xl max-h-[90vh] shadow-2xl ring-1 ring-slate-900/10 flex flex-col overflow-hidden animate-in fade-in zoom-in-95">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200">
              <div className="min-w-0">
                <h3 className="font-bold text-slate-900 text-base truncate">{previewProof.title}</h3>
                <p className="text-xs text-slate-500 truncate">Submitted by {previewProof.employeeName} · {previewProof.name}</p>
              </div>
              <div className="flex items-center gap-2">
                <a
                  href={previewProof.url}
                  target="_blank"
                  rel="noreferrer"
                  download={previewProof.name}
                  className="btn-press p-2 rounded-full hover:bg-slate-100 text-slate-600 transition-colors"
                  title="Download or Open in New Tab"
                >
                  <Download className="w-4 h-4" />
                </a>
                <button
                  onClick={() => setPreviewProof(null)}
                  className="btn-press p-2 rounded-full hover:bg-slate-100 text-slate-500 transition-colors"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-auto p-4 flex items-center justify-center bg-slate-950/5 rounded-2xl my-3">
              {previewProof.url.startsWith("data:image/") || /\.(png|jpe?g|webp|gif|avif|heic)(\?|$)/i.test(previewProof.url) ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={previewProof.url}
                  alt={previewProof.name}
                  className="max-h-[60vh] max-w-full object-contain rounded-xl shadow-lg ring-1 ring-black/10"
                />
              ) : (
                <iframe
                  src={previewProof.url}
                  title="Document Preview"
                  className="w-full h-[60vh] rounded-xl border border-slate-200 bg-white"
                />
              )}
            </div>

            <div className="pt-2 flex items-center justify-between text-xs text-slate-500">
              <span>Inspect the employee&apos;s proof document before confirming your decision.</span>
              <button
                type="button"
                onClick={() => setPreviewProof(null)}
                className="btn-press font-bold text-slate-700 hover:text-slate-900 bg-slate-100 hover:bg-slate-200 px-4 py-2 rounded-full transition-colors"
              >
                Close Preview
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Create WhatsApp Approval Request Modal */}
      {createModalOpen && (
        <div className="fixed inset-0 bg-slate-950/80 flex items-center justify-center p-4 z-50">
          <div className="w-full max-w-lg bg-white rounded-3xl p-6 shadow-2xl space-y-4 border border-slate-200 animate-in fade-in zoom-in-95">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200">
              <h3 className="font-bold text-slate-900 text-base flex items-center gap-2">
                <span>💬</span> Create WhatsApp Approval Request
              </h3>
              <button onClick={() => setCreateModalOpen(false)} className="text-slate-400 hover:text-slate-600">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateApprovalRequest} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Request Category *</label>
                <select
                  value={newType}
                  onChange={(e) => setNewType(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl p-2.5 text-xs text-slate-800 focus:outline-none focus:border-emerald-500 font-semibold"
                >
                  <option value="leave_request">Leave Request</option>
                  <option value="payroll_approval">Payroll Run Approval (High Risk)</option>
                  <option value="salary_change">Salary / Compensation Change (High Risk)</option>
                  <option value="bank_account_change">Bank Account Detail Change (High Risk)</option>
                  <option value="employee_termination">Employee Termination (High Risk)</option>
                  <option value="expense_claim">Expense Claim Approval</option>
                  <option value="wfh_request">Work From Home Request</option>
                  <option value="purchase_request">Purchase Request</option>
                  <option value="custom_approval">Custom Executive Approval</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Request Title *</label>
                <input
                  type="text"
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  placeholder="e.g. Q3 Payroll Adjustment Sign-off"
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl p-2.5 text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:border-emerald-500"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Target Employee (Optional)</label>
                  <select
                    value={newEmployeeId}
                    onChange={(e) => setNewEmployeeId(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl p-2.5 text-xs text-slate-800 focus:outline-none focus:border-emerald-500"
                  >
                    <option value="">-- Select Employee --</option>
                    {usersList.map((u) => (
                      <option key={u.id} value={u.id}>{u.name} ({u.department || "General"})</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Assign Approver / Admin *</label>
                  <select
                    value={newApproverId}
                    onChange={(e) => setNewApproverId(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl p-2.5 text-xs text-slate-800 focus:outline-none focus:border-emerald-500 font-semibold"
                  >
                    <option value="">-- Select Approver --</option>
                    {usersList.map((u) => (
                      <option key={u.id} value={u.id}>{u.name} ({u.role ? u.role.replace(/_/g, " ") : "Admin"})</option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Monetary Amount (LKR, Optional)</label>
                <input
                  type="number"
                  value={newAmount}
                  onChange={(e) => setNewAmount(e.target.value)}
                  placeholder="0.00"
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl p-2.5 text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:border-emerald-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Description / Notes</label>
                <textarea
                  value={newDesc}
                  onChange={(e) => setNewDesc(e.target.value)}
                  placeholder="Additional context for the approver..."
                  rows={2}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl p-2.5 text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:border-emerald-500"
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-3">
                <button
                  type="button"
                  onClick={() => setCreateModalOpen(false)}
                  className="px-4 py-2 text-xs font-semibold text-slate-500 hover:text-slate-800"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creatingWaReq}
                  className="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold rounded-xl shadow-lg shadow-emerald-600/20 transition"
                >
                  {creatingWaReq ? "Submitting..." : "Submit & Send WhatsApp"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Audit Detail & History Modal */}
      {selectedReqDetail && (
        <div className="fixed inset-0 bg-slate-950/80 flex items-center justify-center p-4 z-50">
          <div className="w-full max-w-xl bg-white rounded-3xl p-6 shadow-2xl space-y-4 border border-slate-200 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200">
              <div>
                <span className="text-[10px] font-mono font-bold text-slate-400 uppercase">{selectedReqDetail.request.request_number}</span>
                <h3 className="font-bold text-slate-900 text-base">{selectedReqDetail.request.title}</h3>
              </div>
              <button onClick={() => setSelectedReqDetail(null)} className="text-slate-400 hover:text-slate-600">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-4 text-xs">
              <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 grid grid-cols-2 gap-2">
                <div>
                  <span className="text-slate-400">Current Status: </span>
                  <strong className="text-slate-900 font-bold">{selectedReqDetail.request.status}</strong>
                </div>
                <div>
                  <span className="text-slate-400">WhatsApp Delivery: </span>
                  <strong className="text-emerald-600 font-bold">{selectedReqDetail.request.whatsapp_delivery_status}</strong>
                </div>
              </div>

              <div>
                <h4 className="font-bold text-slate-900 mb-2">Immutable Audit Trail Log</h4>
                <div className="space-y-2 border-l-2 border-emerald-500 pl-3">
                  {selectedReqDetail.auditLogs.map((log: any) => (
                    <div key={log.id} className="bg-slate-50 p-2.5 rounded-xl border border-slate-100 space-y-0.5">
                      <div className="flex items-center justify-between text-slate-700 font-semibold">
                        <span className="capitalize text-emerald-700 font-bold">{log.action.replace(/_/g, " ")}</span>
                        <span className="text-[10px] text-slate-400">{new Date(log.action_taken_at || log.created_at).toLocaleString()}</span>
                      </div>
                      {log.reason_or_comment && (
                        <p className="text-slate-600 italic">&quot;{log.reason_or_comment}&quot;</p>
                      )}
                      {log.actor && (
                        <p className="text-[10px] text-slate-400">By: {log.actor.name} ({log.actor.role})</p>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <div className="pt-2 text-right">
              <button
                onClick={() => setSelectedReqDetail(null)}
                className="px-4 py-2 bg-slate-900 text-white font-bold text-xs rounded-xl"
              >
                Close Audit View
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Executive Termination Decision & Reason Modal */}
      {decisionCase && (
        <div className="fixed inset-0 z-[100] bg-slate-950/70 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-3xl max-w-lg w-full p-6 shadow-2xl border border-slate-100 space-y-5 text-slate-900 animate-in fade-in">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-3">
                <div className={clsx("w-10 h-10 rounded-2xl flex items-center justify-center font-bold text-white", decisionCase.isApprove ? "bg-emerald-600" : "bg-rose-600")}>
                  {decisionCase.isApprove ? <Check className="w-5 h-5" /> : <XCircle className="w-5 h-5" />}
                </div>
                <div>
                  <h3 className="text-base font-black text-slate-900">
                    {decisionCase.isApprove ? "Approve & Confirm Employee Termination" : "Reject Employee Termination Case"}
                  </h3>
                  <p className="text-xs text-slate-500 font-medium">
                    HR Executive decision studio for {decisionCase.caseItem.employee?.name}
                  </p>
                </div>
              </div>
              <button onClick={() => setDecisionCase(null)} className="text-slate-400 hover:text-slate-600">
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Employee Card Preview */}
            <div className="p-3.5 bg-slate-50 rounded-2xl border border-slate-200/80 flex items-center gap-3">
              <div
                className="w-10 h-10 rounded-full flex items-center justify-center text-white text-xs font-black"
                style={{ backgroundColor: colorForName(decisionCase.caseItem.employee?.name || "") }}
              >
                {(decisionCase.caseItem.employee?.name || "?").slice(0, 1).toUpperCase()}
              </div>
              <div>
                <p className="text-sm font-extrabold text-slate-900">{decisionCase.caseItem.employee?.name}</p>
                <p className="text-xs text-slate-500 font-semibold">{decisionCase.caseItem.employee?.title} · {decisionCase.caseItem.employee?.department}</p>
              </div>
            </div>

            {/* Reason Selection */}
            <div className="space-y-2">
              <label className="block text-xs font-black uppercase text-slate-700 tracking-wider">
                Termination Reason / Decision Remarks
              </label>
              <div className="flex flex-wrap gap-1.5 mb-2">
                {[
                  "Resignation Approved (Mutual Exit)",
                  "Performance Termination",
                  "Contract Expiry",
                  "Company Restructuring / Redundancy",
                  "Disciplinary / Policy Breach"
                ].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setDecisionReason(preset)}
                    className={clsx(
                      "px-2.5 py-1 rounded-xl text-[11px] font-bold transition-all border cursor-pointer",
                      decisionReason === preset
                        ? "bg-slate-900 text-white border-slate-900"
                        : "bg-slate-100 hover:bg-slate-200 text-slate-700 border-slate-200"
                    )}
                  >
                    {preset}
                  </button>
                ))}
              </div>
              <textarea
                rows={3}
                value={decisionReason}
                onChange={(e) => setDecisionReason(e.target.value)}
                placeholder="Enter official termination reason or HR decision remarks..."
                className="w-full text-xs p-3 bg-slate-50 border border-slate-200 rounded-2xl outline-none focus:border-indigo-500 font-semibold text-slate-800"
              />
            </div>

            {/* Effective Last Working Date */}
            <div className="space-y-1">
              <label className="block text-xs font-black uppercase text-slate-700 tracking-wider">
                Effective Last Working Day
              </label>
              <input
                type="date"
                value={decisionLastWorkingDay}
                onChange={(e) => setDecisionLastWorkingDay(e.target.value)}
                className="w-full text-xs p-3 bg-slate-50 border border-slate-200 rounded-2xl outline-none focus:border-indigo-500 font-semibold text-slate-800"
              />
            </div>

            {/* Action Buttons */}
            <div className="pt-3 flex items-center justify-end gap-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setDecisionCase(null)}
                className="px-4 py-2 rounded-xl text-slate-600 font-bold hover:bg-slate-100 text-xs"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busyId === decisionCase.caseItem.id}
                onClick={submitTerminationDecision}
                className={clsx(
                  "px-5 py-2.5 rounded-2xl font-black text-xs text-white shadow-lg cursor-pointer transition-all flex items-center gap-1.5",
                  decisionCase.isApprove ? "bg-emerald-600 hover:bg-emerald-700 shadow-emerald-600/20" : "bg-rose-600 hover:bg-rose-700 shadow-rose-600/20"
                )}
              >
                {decisionCase.isApprove ? <Check className="w-4 h-4" /> : <XCircle className="w-4 h-4" />}
                <span>{decisionCase.isApprove ? "Confirm & Terminate Employee" : "Confirm Rejection"}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}
