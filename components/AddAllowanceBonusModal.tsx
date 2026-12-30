"use client";

import { useEffect, useState } from "react";
import { DollarSign, X, Loader2, Plus, Sparkles, ReceiptText, Download } from "lucide-react";
import { useToast } from "@/components/ui/Toast";
import { csrfHeaders } from "@/lib/csrf-client";

type EmployeeOption = {
  id: string;
  name: string;
  department: string;
  title: string;
};

type PayslipOption = {
  id: string;
  user_id: string;
  month: string;
  year: number;
  basic: number;
  allowances: number;
  bonus: number;
  overtime: number;
  net: number;
};

type AddAllowanceBonusModalProps = {
  open: boolean;
  onClose: () => void;
  onSuccess?: () => void;
};

export default function AddAllowanceBonusModal({ open, onClose, onSuccess }: AddAllowanceBonusModalProps) {
  const { toast } = useToast();
  const [employees, setEmployees] = useState<EmployeeOption[]>([]);
  const [payslips, setPayslips] = useState<PayslipOption[]>([]);
  const [loadingList, setLoadingList] = useState(false);

  const [selectedUserId, setSelectedUserId] = useState<string>("");
  const [adjustmentType, setAdjustmentType] = useState<"allowances" | "bonus" | "overtime">("bonus");
  const [amount, setAmount] = useState<number>(5000);
  const [reasonNote, setReasonNote] = useState<string>("");
  const [saving, setSaving] = useState(false);

  // Fetch employees & current cycle payslips when opened
  useEffect(() => {
    if (!open) return;
    (async () => {
      setLoadingList(true);
      try {
        const [empRes, payRes] = await Promise.all([
          fetch("/api/employees", { credentials: "include" }),
          fetch("/api/payroll?scope=all", { credentials: "include" }),
        ]);
        if (empRes.ok) {
          const data = await empRes.json();
          setEmployees(data.employees || []);
          if (data.employees?.length > 0) setSelectedUserId(data.employees[0].id);
        }
        if (payRes.ok) {
          const data = await payRes.json();
          setPayslips(data.payslips || []);
        }
      } catch (err) {
        console.error("Error loading employees for bonus:", err);
      } finally {
        setLoadingList(false);
      }
    })();
  }, [open]);

  if (!open) return null;

  // Find the selected employee's payslip
  const selectedEmployee = employees.find((e) => e.id === selectedUserId);
  const employeePayslip = payslips.find((p) => p.user_id === selectedUserId);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedUserId) {
      toast({ variant: "error", title: "Select an employee" });
      return;
    }
    if (!employeePayslip) {
      toast({
        variant: "error",
        title: "No active payslip found",
        description: "Please run current month payroll first before adding allowances/bonuses.",
      });
      return;
    }
    if (amount < 0) {
      toast({ variant: "error", title: "Amount must be positive" });
      return;
    }

    setSaving(true);

    // Calculate updated value (add to existing amount or set new total)
    const currentVal = Number(employeePayslip[adjustmentType] || 0);
    const newVal = currentVal + Number(amount);

    const res = await fetch(`/api/payroll/${employeePayslip.id}`, {
      method: "PATCH",
      credentials: "include",
      headers: csrfHeaders(),
      body: JSON.stringify({
        [adjustmentType]: newVal,
        reasonNote,
      }),
    });

    const data = await res.json();
    setSaving(false);

    if (res.ok) {
      toast({
        variant: "success",
        title: "Allowance / Bonus Applied & Invoice Issued!",
        description: `Added LKR ${amount.toLocaleString()} ${adjustmentType} for ${selectedEmployee?.name || "employee"}. Employee has been notified with downloadable PDF statement invoice.`,
      });
      if (onSuccess) onSuccess();
      onClose();
    } else {
      toast({ variant: "error", title: "Failed to update payroll", description: data.error });
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 overflow-y-auto"
      onClick={() => !saving && onClose()}
    >
      <div
        className="bg-white rounded-3xl p-6 sm:p-8 shadow-2xl w-full max-w-lg border border-slate-200 relative animate-in fade-in zoom-in-95 duration-150"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="flex items-center justify-between gap-3 mb-6 pb-4 border-b border-slate-100">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-emerald-500 to-teal-600 flex items-center justify-center text-white shadow-md shadow-emerald-500/20">
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-slate-900">Add Allowance &amp; Performance Bonus</h2>
              <p className="text-xs text-slate-500">Issued directly to employee payroll &amp; PDF invoice statement</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => !saving && onClose()}
            className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 flex items-center justify-center text-slate-500"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {loadingList ? (
          <div className="flex flex-col items-center justify-center py-12 text-slate-400">
            <Loader2 className="w-6 h-6 animate-spin mb-2 text-emerald-600" />
            <p className="text-xs font-medium">Loading employee roster &amp; payslips…</p>
          </div>
        ) : employees.length === 0 ? (
          <div className="py-8 text-center text-sm text-slate-500">
            No employees found in the system. Add employees first to issue allowances.
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            {/* Select Employee */}
            <div>
              <label className="text-xs font-semibold text-slate-700 block mb-1">Select Employee</label>
              <select
                value={selectedUserId}
                onChange={(e) => setSelectedUserId(e.target.value)}
                className="w-full text-sm border border-slate-200 rounded-xl px-3.5 py-2.5 outline-none focus:border-emerald-500 bg-slate-50 font-medium"
              >
                {employees.map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.name} ({e.department || "Staff"} · {e.title || "Employee"})
                  </option>
                ))}
              </select>
            </div>

            {/* Adjustment Type Tabs */}
            <div>
              <label className="text-xs font-semibold text-slate-700 block mb-1.5">Adjustment Type</label>
              <div className="grid grid-cols-3 gap-2">
                {[
                  { key: "bonus", label: "🎁 Performance Bonus", desc: "One-off reward" },
                  { key: "allowances", label: "💼 Allowance", desc: "Transport/Food" },
                  { key: "overtime", label: "⏱️ Overtime Pay", desc: "Extra hours" },
                ].map((t) => (
                  <button
                    key={t.key}
                    type="button"
                    onClick={() => setAdjustmentType(t.key as any)}
                    className={`p-3 rounded-2xl border text-left transition-all duration-150 ${
                      adjustmentType === t.key
                        ? "bg-emerald-50 border-emerald-500 text-emerald-900 font-semibold ring-2 ring-emerald-500/20"
                        : "bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100"
                    }`}
                  >
                    <p className="text-xs font-bold truncate">{t.label}</p>
                    <p className="text-[10px] text-slate-500 mt-0.5">{t.desc}</p>
                  </button>
                ))}
              </div>
            </div>

            {/* Amount */}
            <div>
              <label className="text-xs font-semibold text-slate-700 block mb-1">Amount to Add (LKR)</label>
              <div className="relative">
                <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400">LKR</span>
                <input
                  type="number"
                  min={100}
                  step={500}
                  value={amount}
                  onChange={(e) => setAmount(Number(e.target.value))}
                  required
                  className="w-full text-sm font-bold pl-12 pr-4 py-2.5 border border-slate-200 rounded-xl outline-none focus:border-emerald-500 bg-white"
                  placeholder="5000"
                />
              </div>
            </div>

            {/* Preset Amount Badges */}
            <div className="flex items-center gap-1.5 flex-wrap">
              {[2500, 5000, 10000, 25000, 50000].map((v) => (
                <button
                  key={v}
                  type="button"
                  onClick={() => setAmount(v)}
                  className={`text-[11px] font-semibold px-3 py-1 rounded-full border transition-colors ${
                    amount === v
                      ? "bg-slate-900 text-white border-slate-900"
                      : "bg-slate-100 text-slate-600 border-slate-200 hover:bg-slate-200"
                  }`}
                >
                  +LKR {v.toLocaleString()}
                </button>
              ))}
            </div>

            {/* Optional Note */}
            <div>
              <label className="text-xs font-semibold text-slate-700 block mb-1">Reason / Note (Included on PDF Statement Invoice)</label>
              <input
                type="text"
                value={reasonNote}
                onChange={(e) => setReasonNote(e.target.value)}
                placeholder="e.g. Q3 Top Performer Bonus / Special Travel Reimbursement"
                className="w-full text-xs border border-slate-200 rounded-xl px-3.5 py-2.5 outline-none focus:border-emerald-500"
              />
            </div>

            {/* Preview Banner */}
            {employeePayslip ? (
              <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 text-xs space-y-1">
                <div className="flex justify-between text-slate-700 font-medium">
                  <span>Current Base Salary:</span>
                  <span>LKR {Number(employeePayslip.basic).toLocaleString()}</span>
                </div>
                <div className="flex justify-between text-emerald-800 font-bold">
                  <span>New Total ({adjustmentType}):</span>
                  <span>LKR {(Number(employeePayslip[adjustmentType] || 0) + Number(amount)).toLocaleString()}</span>
                </div>
                <p className="text-[10px] text-emerald-600 pt-1 border-t border-emerald-200/60">
                  📄 Employee will receive an instant in-app alert &amp; PDF bonus statement invoice (`INV-${employeePayslip.month.slice(0,3).toUpperCase()}`).
                </p>
              </div>
            ) : (
              <div className="p-3 rounded-2xl bg-amber-50 border border-amber-200 text-xs text-amber-800 font-medium">
                ⚠️ No active payslip found for this employee in current cycle. Run payroll to initialize payslips.
              </div>
            )}

            {/* Actions */}
            <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={onClose}
                disabled={saving}
                className="text-xs font-semibold text-slate-500 hover:text-slate-700 px-4 py-2.5"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving || !employeePayslip}
                className="btn-press inline-flex items-center gap-2 text-xs font-semibold text-white bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 rounded-full px-5 py-2.5 shadow-md shadow-emerald-500/20 disabled:opacity-50"
              >
                {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
                Add LKR {amount.toLocaleString()} &amp; Issue Statement
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
