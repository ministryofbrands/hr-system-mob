"use client";

import { useState, useEffect } from "react";
import { DollarSign, X, Loader2, Save, Send, FileText, Calculator, AlertCircle, CheckCircle2, Clock } from "lucide-react";
import { useToast } from "@/components/ui/Toast";
import { useStore } from "@/lib/store";
import { csrfHeaders } from "@/lib/csrf-client";

type PayslipItem = {
  id: string;
  user_id: string;
  month: string;
  year: number;
  basic: number;
  allowances: number;
  bonus: number;
  overtime: number;
  epf: number;
  etf: number;
  apit: number;
  unpaid_days?: number;
  unpaid_deduction?: number;
  net: number;
  status: string;
  approval_status: string;
  employee?: {
    name: string;
    department?: string;
    title?: string;
  } | null;
};

type Props = {
  payslip: PayslipItem | null;
  open: boolean;
  onClose: () => void;
  onSuccess: () => void;
};

export default function EditEmployeePayrollModal({ payslip, open, onClose, onSuccess }: Props) {
  const { toast } = useToast();
  const [basic, setBasic] = useState<number>(0);
  const [allowances, setAllowances] = useState<number>(0);
  const [commission, setCommission] = useState<number>(0);
  const [bonus, setBonus] = useState<number>(0);
  const [perfectAttendanceBonus, setPerfectAttendanceBonus] = useState<number>(0);
  const [overtime, setOvertime] = useState<number>(0);
  const [unpaidDays, setUnpaidDays] = useState<number>(0);
  const [unpaidDeduction, setUnpaidDeduction] = useState<number>(0);
  const [advanceDeduction, setAdvanceDeduction] = useState<number>(0);
  const [shortDeduction, setShortDeduction] = useState<number>(0);

  const [saving, setSaving] = useState(false);
  const [sendingInvoice, setSendingInvoice] = useState(false);

  useEffect(() => {
    if (payslip) {
      setBasic(Number(payslip.basic) || 0);
      setAllowances(Number(payslip.allowances) || 0);
      setCommission(Number((payslip as any).commission) || 0);
      setBonus(Number(payslip.bonus) || 0);
      setPerfectAttendanceBonus(Number((payslip as any).perfect_attendance_bonus ?? (payslip as any).perfectAttendanceBonus) || 0);
      setOvertime(Number(payslip.overtime) || 0);
      setUnpaidDays(Number(payslip.unpaid_days ?? (payslip as any).unpaidDays) || 0);
      setUnpaidDeduction(Number(payslip.unpaid_deduction ?? (payslip as any).unpaidDeduction) || 0);
      setAdvanceDeduction(Number((payslip as any).advance_deduction ?? (payslip as any).advanceDeduction) || 0);
      setShortDeduction(Number((payslip as any).short_deduction ?? (payslip as any).shortDeduction) || 0);
    }
  }, [payslip]);

  const { profile } = useStore();
  if (!open || !payslip) return null;

  const compModules = profile.company?.activeModules || (profile.company as any)?.active_modules || {};
  const isEpfEtfEnabled = compModules.epf_etf !== false;
  const epf = isEpfEtfEnabled ? Math.round(basic * 0.08 * 100) / 100 : 0;
  const etf = isEpfEtfEnabled ? Math.round(basic * 0.03 * 100) / 100 : 0;
  const gross = basic + allowances + commission + bonus + perfectAttendanceBonus + overtime;
  const estimatedNet = Math.max(0, Math.round((gross - epf - unpaidDeduction - advanceDeduction - shortDeduction) * 100) / 100);

  // Quick Half-Day Calculator helper: 1 half-day = Basic / 60
  const addHalfDayDeduction = () => {
    const halfDayRate = Math.round((basic / 60) * 100) / 100;
    setUnpaidDays((prev) => Math.round((prev + 0.5) * 10) / 10);
    setUnpaidDeduction((prev) => Math.round((prev + halfDayRate) * 100) / 100);
    toast({
      variant: "info",
      title: "Half-Day Leave Added",
      description: `Added 0.5 day deduction of LKR ${halfDayRate.toLocaleString()} based on Basic ÷ 60.`,
    });
  };

  const handleSave = async (sendInvoiceDirectly = false) => {
    if (sendInvoiceDirectly) setSendingInvoice(true);
    else setSaving(true);

    try {
      const payload = {
        basic,
        allowances,
        commission,
        bonus,
        perfect_attendance_bonus: perfectAttendanceBonus,
        overtime,
        unpaid_days: unpaidDays,
        unpaid_deduction: unpaidDeduction,
        advance_deduction: advanceDeduction,
        short_deduction: shortDeduction,
      };

      if (sendInvoiceDirectly) {
        // First update values, then send invoice
        await fetch(`/api/payroll/${payslip.id}`, {
          method: "PATCH",
          credentials: "include",
          headers: csrfHeaders(),
          body: JSON.stringify(payload),
        });

        const sendRes = await fetch(`/api/payroll/${payslip.id}`, {
          method: "PATCH",
          credentials: "include",
          headers: csrfHeaders(),
          body: JSON.stringify({ send_invoice: true }),
        });

        if (sendRes.ok) {
          toast({
            variant: "success",
            title: "Invoice Sent to Employee",
            description: `Salary invoice for ${payslip.employee?.name || "employee"} (${payslip.month} ${payslip.year}) has been finalized and sent!`,
          });
          onSuccess();
          onClose();
        } else {
          toast({ variant: "error", title: "Could not send invoice" });
        }
      } else {
        const res = await fetch(`/api/payroll/${payslip.id}`, {
          method: "PATCH",
          credentials: "include",
          headers: csrfHeaders(),
          body: JSON.stringify(payload),
        });

        if (res.ok) {
          toast({
            variant: "success",
            title: "Payroll Updated",
            description: `Updated salary & deductions for ${payslip.employee?.name || "employee"}.`,
          });
          onSuccess();
          onClose();
        } else {
          const errData = await res.json().catch(() => ({}));
          toast({ variant: "error", title: errData.error || "Could not update payroll" });
        }
      }
    } catch {
      toast({ variant: "error", title: "Network error saving payroll" });
    } finally {
      setSaving(false);
      setSendingInvoice(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-slate-900/60" onClick={onClose} />
      <div className="relative bg-white rounded-3xl w-full max-w-xl shadow-2xl ring-1 ring-slate-200 overflow-hidden">
        
        {/* Header */}
        <div className="bg-gradient-to-r from-blue-600 via-indigo-600 to-purple-600 px-6 py-5 text-white flex items-center justify-between">
          <div>
            <div className="flex items-center gap-2">
              <Calculator className="w-4 h-4 text-blue-200" />
              <span className="text-xs font-bold uppercase tracking-wider text-blue-100">HR Salary & Deduction Editor</span>
            </div>
            <h3 className="text-lg font-extrabold mt-0.5">{payslip.employee?.name || "Employee"}</h3>
            <p className="text-xs text-blue-100">
              {payslip.employee?.title || "Staff"} · {payslip.employee?.department || "General"} ({payslip.month} {payslip.year})
            </p>
          </div>
          <button
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-white transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Content Form */}
        <div className="p-6 space-y-5 max-h-[70vh] overflow-y-auto text-xs">
          
          {/* Earnings Section */}
          <div className="space-y-3 bg-slate-50 p-4 rounded-2xl border border-slate-200">
            <h4 className="font-bold text-slate-900 text-xs flex items-center gap-1.5 text-blue-700">
              <DollarSign className="w-3.5 h-3.5" /> Gross Earnings Breakdown
            </h4>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="font-semibold text-slate-700 block mb-1">Basic Salary (LKR)</label>
                <input
                  type="number"
                  min="0"
                  value={basic}
                  onChange={(e) => setBasic(Number(e.target.value))}
                  className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold text-slate-900 outline-none focus:border-blue-500"
                />
              </div>

              <div>
                <label className="font-semibold text-slate-700 block mb-1">Commission (LKR)</label>
                <input
                  type="number"
                  min="0"
                  value={commission}
                  onChange={(e) => setCommission(Number(e.target.value))}
                  className="w-full bg-white border border-emerald-300 rounded-xl px-3 py-2 text-xs font-bold text-emerald-700 outline-none focus:border-emerald-500"
                />
              </div>

              <div>
                <label className="font-semibold text-slate-700 block mb-1">Allowances (LKR)</label>
                <input
                  type="number"
                  min="0"
                  value={allowances}
                  onChange={(e) => setAllowances(Number(e.target.value))}
                  className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold text-slate-900 outline-none focus:border-blue-500"
                />
              </div>

              <div>
                <label className="font-semibold text-slate-700 block mb-1">Performance Bonus (LKR)</label>
                <input
                  type="number"
                  min="0"
                  value={bonus}
                  onChange={(e) => setBonus(Number(e.target.value))}
                  className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold text-slate-900 outline-none focus:border-blue-500"
                />
              </div>

              <div>
                <label className="font-semibold text-slate-700 block mb-1">0-Leave Attendance Bonus (LKR)</label>
                <input
                  type="number"
                  min="0"
                  value={perfectAttendanceBonus}
                  onChange={(e) => setPerfectAttendanceBonus(Number(e.target.value))}
                  className="w-full bg-white border border-purple-200 rounded-xl px-3 py-2 text-xs font-bold text-purple-700 outline-none focus:border-purple-500"
                />
              </div>

              <div>
                <label className="font-semibold text-slate-700 block mb-1">Overtime Pay (LKR)</label>
                <input
                  type="number"
                  min="0"
                  value={overtime}
                  onChange={(e) => setOvertime(Number(e.target.value))}
                  className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold text-slate-900 outline-none focus:border-blue-500"
                />
              </div>
            </div>
          </div>

          {/* Half-Day & Unpaid Leave Deductions Section */}
          <div className="space-y-3 bg-rose-50/70 p-4 rounded-2xl border border-rose-200">
            <div className="flex items-center justify-between">
              <h4 className="font-bold text-rose-800 text-xs flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 text-rose-600" /> Half-Day & Unpaid Leave Deductions
              </h4>
              <button
                type="button"
                onClick={addHalfDayDeduction}
                className="btn-press text-[11px] font-bold px-2.5 py-1 bg-rose-600 text-white rounded-lg hover:bg-rose-700 transition-colors"
              >
                + Add Half-Day (0.5)
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="font-semibold text-slate-700 block mb-1">Unpaid / Excess Days</label>
                <input
                  type="number"
                  step="0.5"
                  min="0"
                  value={unpaidDays}
                  onChange={(e) => setUnpaidDays(Number(e.target.value))}
                  className="w-full bg-white border border-rose-200 rounded-xl px-3 py-2 text-xs font-bold text-slate-900 outline-none focus:border-rose-500"
                />
              </div>

              <div>
                <label className="font-semibold text-slate-700 block mb-1">Leave Deduction (LKR)</label>
                <input
                  type="number"
                  min="0"
                  value={unpaidDeduction}
                  onChange={(e) => setUnpaidDeduction(Number(e.target.value))}
                  className="w-full bg-white border border-rose-200 rounded-xl px-3 py-2 text-xs font-bold text-rose-700 outline-none focus:border-rose-500"
                />
              </div>

              <div>
                <label className="font-semibold text-slate-700 block mb-1">Advance Deduction (LKR)</label>
                <input
                  type="number"
                  min="0"
                  value={advanceDeduction}
                  onChange={(e) => setAdvanceDeduction(Number(e.target.value))}
                  className="w-full bg-white border border-rose-200 rounded-xl px-3 py-2 text-xs font-bold text-amber-700 outline-none focus:border-amber-500"
                />
              </div>

              <div>
                <label className="font-semibold text-slate-700 block mb-1">Till / Cash Shortage Cut (LKR)</label>
                <input
                  type="number"
                  min="0"
                  value={shortDeduction}
                  onChange={(e) => setShortDeduction(Number(e.target.value))}
                  placeholder="Cash/Register shortage..."
                  className="w-full bg-white border border-rose-300 rounded-xl px-3 py-2 text-xs font-bold text-rose-800 outline-none focus:border-rose-600"
                />
              </div>
            </div>
            <p className="text-[11px] text-rose-700">
              Note: Free leave entitlement = 4 days/month. Excess leaves deducted as (Leaves − 4) × (Basic ÷ 30).
            </p>
          </div>

          {/* Live Summary Preview */}
          <div className="bg-emerald-50 p-4 rounded-2xl border border-emerald-200 flex items-center justify-between">
            <div>
              <p className="text-[11px] font-semibold text-emerald-800 uppercase tracking-wider">Estimated Net Payable</p>
              <p className="text-xl font-extrabold text-emerald-900 mt-0.5">LKR {estimatedNet.toLocaleString()}</p>
            </div>
            {isEpfEtfEnabled && (
              <div className="text-right text-[11px] text-emerald-700 font-medium">
                <p>EPF (8%): LKR {epf.toLocaleString()}</p>
                <p>ETF (3%): LKR {etf.toLocaleString()}</p>
              </div>
            )}
          </div>

        </div>

        {/* Footer Buttons */}
        <div className="px-6 py-4 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-2.5">
          <button
            onClick={onClose}
            className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-200 transition-colors"
          >
            Cancel
          </button>

          <button
            onClick={() => handleSave(false)}
            disabled={saving || sendingInvoice}
            className="btn-press px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold hover:bg-slate-800 transition-colors inline-flex items-center gap-1.5"
          >
            {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />} Save Payroll
          </button>

          <button
            onClick={() => handleSave(true)}
            disabled={saving || sendingInvoice}
            className="btn-press px-4 py-2 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 text-white text-xs font-bold hover:from-emerald-700 hover:to-teal-700 transition-all shadow-md inline-flex items-center gap-1.5"
          >
            {sendingInvoice ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />} Send Invoice to Employee
          </button>
        </div>

      </div>
    </div>
  );
}
