"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ScrollText, Landmark, Search, Filter, Printer, Download, CheckCircle2,
  ShieldCheck, RefreshCw, Loader2, Lock, ArrowLeft, Building2, User, HelpCircle, FileText
} from "lucide-react";
import AppShell from "@/components/AppShell";
import { useStore } from "@/lib/store";
import clsx from "clsx";

type BankItem = {
  id: string;
  name: string;
  email: string;
  department: string;
  title: string;
  bank_name: string;
  bank_account_number: string;
  bank_branch: string;
  gross_salary: number;
  epf_deduction: number;
  loan_emi_deduction: number;
  total_deductions: number;
  net_payable: number;
  status: "Ready for Transfer" | "Hold";
};

export default function BankPayrollAdvicePage() {
  const { profile } = useStore();
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [selectedBank, setSelectedBank] = useState("all");
  const [holdMap, setHoldMap] = useState<Record<string, boolean>>({});

  const isAuthorized =
    (profile as any)?.isPlatformAdmin ||
    ["super_admin", "system_admin", "hr_director", "accountant"].includes(profile.role);

  const fetchAdvice = async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/accountant/bank-advice", { credentials: "include" });
      if (res.ok) {
        const d = await res.json();
        setData(d);
      }
    } catch {
      // silent
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isAuthorized) fetchAdvice();
  }, [isAuthorized]);

  const bankAdviceList: BankItem[] = data?.bankAdviceList || [];
  const bankGroups = data?.bankGroups || {};

  const availableBanks = useMemo(() => Object.keys(bankGroups), [bankGroups]);

  const filteredList = useMemo(() => {
    return bankAdviceList.filter((item) => {
      const matchesSearch =
        item.name.toLowerCase().includes(search.toLowerCase()) ||
        item.bank_name.toLowerCase().includes(search.toLowerCase()) ||
        item.bank_account_number.includes(search) ||
        item.department.toLowerCase().includes(search.toLowerCase());
      const matchesBank = selectedBank === "all" || item.bank_name === selectedBank;
      return matchesSearch && matchesBank;
    });
  }, [bankAdviceList, search, selectedBank]);

  const toggleHold = (id: string) => {
    setHoldMap((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  if (!isAuthorized) {
    return (
      <AppShell>
        <div className="p-8 text-center bg-rose-50 border border-rose-200 rounded-3xl max-w-lg mx-auto my-12 text-rose-900">
          <ShieldCheck className="w-12 h-12 text-rose-600 mx-auto mb-3" />
          <h2 className="text-lg font-black">Restricted Access</h2>
          <p className="text-xs text-rose-700 mt-1">Bank Payroll Advice is restricted to Accountants, HR Directors, and System Admins.</p>
        </div>
      </AppShell>
    );
  }

  const totalDisbursement = filteredList
    .filter((item) => !holdMap[item.id])
    .reduce((acc, curr) => acc + curr.net_payable, 0);

  const exportBankTextFile = () => {
    const activePayouts = filteredList.filter((item) => !holdMap[item.id]);
    const lines = activePayouts.map(
      (item) =>
        `${item.bank_account_number.replace(/\D/g, "")},${item.name.replace(/,/g, "")},${item.net_payable.toFixed(2)},${item.bank_name},SLIPS_SALARY_PAYMENT`
    );
    const content = `ACCOUNT_NO,BENEFICIARY_NAME,AMOUNT_LKR,BANK_NAME,PAYMENT_REF\n` + lines.join("\n");

    const blob = new Blob([content], { type: "text/plain;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.setAttribute("download", `Bank_Bulk_Payroll_Advice_${new Date().toISOString().slice(0, 10)}.txt`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const exportBankCsvFile = () => {
    const activePayouts = filteredList.filter((item) => !holdMap[item.id]);
    const headers = "EMPLOYEE_NAME,DEPARTMENT,BANK_NAME,ACCOUNT_NUMBER,BRANCH,GROSS_SALARY_LKR,EPF_8_DEDUCTION_LKR,LOAN_EMI_DEDUCTION_LKR,NET_PAYABLE_LKR,STATUS\n";
    const rows = activePayouts
      .map(
        (item) =>
          `"${item.name.replace(/"/g, '""')}","${item.department}","${item.bank_name}","'${item.bank_account_number}","${item.bank_branch}",${item.gross_salary},${item.epf_deduction},${item.loan_emi_deduction},${item.net_payable},"${holdMap[item.id] ? "Hold" : item.status}"`
      )
      .join("\n");

    const blob = new Blob([headers + rows], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.setAttribute("download", `Bank_Payroll_Advice_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <AppShell>
      <div className="space-y-6">
        {/* Header Banner */}
        <div className="rounded-3xl p-6 text-white shadow-xl bg-gradient-to-r from-blue-700 via-indigo-800 to-slate-900 border border-white/20 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 font-sans">
          <div className="space-y-1">
            <Link href="/accountant" className="inline-flex items-center gap-1.5 text-xs text-cyan-200 hover:underline mb-1 font-semibold">
              <ArrowLeft className="w-3.5 h-3.5" /> Back to Accountant Portal
            </Link>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white flex items-center gap-2.5">
              <ScrollText className="w-7 h-7 text-cyan-300" /> In-App Bank Payroll Advice Statement
            </h1>
            <p className="text-xs text-blue-100 font-normal">Live employee bank salary transfer schedule for {data?.month || "Current Pay Cycle"}</p>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <button
              onClick={exportBankCsvFile}
              className="px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-2xl shadow-md flex items-center gap-1.5 transition-all cursor-pointer"
            >
              <FileText className="w-4 h-4 text-emerald-200" /> Export Bank CSV (.CSV)
            </button>
            <button
              onClick={exportBankTextFile}
              className="px-4 py-2.5 bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs rounded-2xl shadow-md flex items-center gap-1.5 transition-all cursor-pointer"
            >
              <Download className="w-4 h-4" /> Download Bank Bulk File (.TXT)
            </button>
            <button
              onClick={() => window.print()}
              className="px-4 py-2.5 bg-white hover:bg-slate-100 text-blue-900 font-bold text-xs rounded-2xl shadow-md flex items-center gap-2 transition-all cursor-pointer"
            >
              <Printer className="w-4 h-4 text-blue-600" /> Print Official Statement
            </button>
          </div>
        </div>

        {/* Multi-Bank Group Summary Badges */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-sans">
          <div className="bg-gradient-to-br from-blue-600 to-indigo-700 text-white p-4 rounded-2xl shadow-md">
            <p className="text-[10px] font-bold text-blue-100 uppercase">Total Net Disbursement</p>
            <p className="text-xl font-mono font-bold text-white mt-0.5">LKR {totalDisbursement.toLocaleString()}</p>
          </div>
          {Object.entries(bankGroups).map(([bName, bData]: any) => (
            <div key={bName} className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs">
              <p className="text-[10px] font-bold text-slate-500 uppercase truncate">{bName}</p>
              <p className="text-lg font-black text-slate-900 mt-0.5">LKR {bData.totalAmount.toLocaleString()}</p>
              <p className="text-[10px] text-slate-400">{bData.count} Accounts</p>
            </div>
          ))}
        </div>

        {/* Filter Toolbar */}
        <div className="bg-white rounded-3xl p-6 shadow-sm ring-1 ring-slate-200/80 border border-slate-100 space-y-4">
          <div className="flex flex-col sm:flex-row items-center justify-between gap-3">
            <input
              type="text"
              placeholder="Search employee, bank, account number..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full sm:w-72 text-xs px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl outline-none focus:border-indigo-500 font-medium"
            />

            <div className="flex items-center gap-2 w-full sm:w-auto">
              <span className="text-xs font-bold text-slate-500">Bank Filter:</span>
              <select
                value={selectedBank}
                onChange={(e) => setSelectedBank(e.target.value)}
                className="text-xs font-bold px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl outline-none focus:border-indigo-500 text-slate-700"
              >
                <option value="all">All Commercial Banks</option>
                {availableBanks.map((b) => (
                  <option key={b} value={b}>{b}</option>
                ))}
              </select>
            </div>
          </div>

          {/* Bank Payroll Advice Schedule Table */}
          <div className="border border-slate-200 rounded-2xl overflow-hidden shadow-xs">
            {loading ? (
              <div className="p-8 text-center text-xs text-slate-400 space-y-2">
                <Loader2 className="w-6 h-6 animate-spin mx-auto text-indigo-600" />
                <p className="font-bold">Fetching Bank Payroll Advice Schedule...</p>
              </div>
            ) : filteredList.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-400">
                No bank transfer advice records found.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="bg-slate-900 text-white font-extrabold text-[10px] uppercase tracking-wider">
                      <th className="py-3 px-4">Employee</th>
                      <th className="py-3 px-4">Bank &amp; Account Info</th>
                      <th className="py-3 px-3 text-right">Gross Pay</th>
                      <th className="py-3 px-3 text-right">Deductions</th>
                      <th className="py-3 px-4 text-right">Net Payable Amount</th>
                      <th className="py-3 px-3 text-center">Payout Status</th>
                      <th className="py-3 px-3 text-center">Hold Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 font-medium">
                    {filteredList.map((item) => {
                      const isOnHold = !!holdMap[item.id];
                      return (
                        <tr key={item.id} className={clsx("hover:bg-slate-50/80 transition-colors", isOnHold && "bg-rose-50/60")}>
                          <td className="py-3 px-4">
                            <p className="font-black text-slate-900 text-xs">{item.name}</p>
                            <p className="text-[10px] text-slate-400">{item.department} · {item.title}</p>
                          </td>
                          <td className="py-3 px-4">
                            <p className="font-bold text-slate-900">{item.bank_name}</p>
                            <p className="text-[11px] font-mono text-indigo-700 font-bold">{item.bank_account_number}</p>
                            <p className="text-[10px] text-slate-400">{item.bank_branch}</p>
                          </td>
                          <td className="py-3 px-3 text-right font-mono font-bold text-slate-700">
                            LKR {item.gross_salary.toLocaleString()}
                          </td>
                          <td className="py-3 px-3 text-right font-mono text-rose-700">
                            -LKR {item.total_deductions.toLocaleString()}
                          </td>
                          <td className="py-3 px-4 text-right font-mono font-black text-emerald-700 text-sm">
                            LKR {item.net_payable.toLocaleString()}
                          </td>
                          <td className="py-3 px-3 text-center">
                            {isOnHold ? (
                              <span className="px-2.5 py-1 rounded-full bg-rose-100 text-rose-800 text-[10px] font-extrabold border border-rose-300">
                                🛑 ON HOLD
                              </span>
                            ) : (
                              <span className="px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-extrabold border border-emerald-300">
                                🟢 Ready for Transfer
                              </span>
                            )}
                          </td>
                          <td className="py-3 px-3 text-center">
                            <button
                              onClick={() => toggleHold(item.id)}
                              className={clsx(
                                "px-3 py-1 rounded-xl text-[10px] font-extrabold transition-all border",
                                isOnHold
                                  ? "bg-emerald-50 text-emerald-700 border-emerald-300 hover:bg-emerald-100"
                                  : "bg-rose-50 text-rose-700 border-rose-300 hover:bg-rose-100"
                              )}
                            >
                              {isOnHold ? "Release Hold" : "Hold Salary"}
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      </div>
    </AppShell>
  );
}
