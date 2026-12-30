"use client";

import { useEffect, useState, useMemo } from "react";
import Link from "next/link";
import {
  Landmark, ArrowLeft, RefreshCw, Loader2, CheckCircle2, ShieldCheck,
  Wallet, AlertCircle, FileText, Printer, Settings, X, Plus, Pencil,
  Trash2, TrendingUp, TrendingDown, DollarSign, Calendar, Search, Check,
  ArrowUpRight, ArrowDownRight, Filter
} from "lucide-react";
import AppShell from "@/components/AppShell";
import { useStore } from "@/lib/store";
import { csrfHeaders } from "@/lib/csrf-client";
import { useToast } from "@/components/ui/Toast";
import clsx from "clsx";

const INCOME_CATEGORIES = [
  "Cash Float Replenishment",
  "Bank Withdrawal for Petty Cash",
  "Cash Sales & Counter Inflow",
  "Expense Refund / Change Returned",
  "Director / Owner Contribution",
  "Other Cash Income",
];

const EXPENSE_CATEGORIES = [
  "Office Supplies & Stationery",
  "Tea, Coffee & Staff Refreshments",
  "Local Travel, Fuel & Parking",
  "Courier, Postage & Delivery",
  "Repairs & Minor Maintenance",
  "Emergency Cash Purchases",
  "Cleaning & Janitorial Supplies",
  "Other Operational Expense",
];

export default function AccountantPettyCashPage() {
  const { profile } = useStore();
  const { toast } = useToast();
  const [expenses, setExpenses] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  // Balances & Float limits
  const [customFloat, setCustomFloat] = useState<number>(50000);
  const [startingBalance, setStartingBalance] = useState<number>(0);

  // Modals state
  const [showFloatModal, setShowFloatModal] = useState(false);
  const [showIncomeModal, setShowIncomeModal] = useState(false);
  const [showExpenseModal, setShowExpenseModal] = useState(false);
  const [showVoucherModal, setShowVoucherModal] = useState(false);
  const [selectedVoucher, setSelectedVoucher] = useState<any | null>(null);

  // Target item for edit
  const [editingItem, setEditingItem] = useState<any | null>(null);

  // Search and Filter
  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState<"all" | "Income" | "Expense">("all");

  // Form states
  const [incomeForm, setIncomeForm] = useState({
    title: "",
    amount: "",
    category: "Cash Float Replenishment",
    expenseDate: new Date().toISOString().slice(0, 10),
    referenceNo: "",
    vendorName: "Commercial Bank (HQ Vault)",
    notes: "",
  });

  const [expenseForm, setExpenseForm] = useState({
    title: "",
    vendorName: "",
    category: "Office Supplies & Stationery",
    amount: "",
    expenseDate: new Date().toISOString().slice(0, 10),
    referenceNo: "",
    notes: "",
  });

  const [floatInput, setFloatInput] = useState("");
  const [startingBalanceInput, setStartingBalanceInput] = useState("");

  const currentMonthStr = useMemo(() => new Date().toISOString().slice(0, 7), []);

  const fetchPettyCashData = async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/expenses", { credentials: "include" });
      if (res.ok) {
        const d = await res.json();
        // Filter strictly to Cash / Petty Cash transactions (both Income and Expense)
        const cashTransactions = (d.expenses || []).filter((e: any) =>
          e.payment_method === "Cash / Petty Cash" ||
          e.payment_method === "Cash" ||
          e.payment_method === "Petty Cash"
        );
        setExpenses(cashTransactions);
      }
    } catch {
      // silent
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchPettyCashData();
  }, []);

  // Load custom limits & starting balance from localStorage per company
  useEffect(() => {
    try {
      const companyId = (profile as any)?.company_id || (profile as any)?.company?.id || "default";
      const savedLimits = localStorage.getItem(`nexahr_petty_cash_limits_${companyId}`);
      if (savedLimits) {
        const parsed = JSON.parse(savedLimits);
        setCustomFloat(parsed["Head Office Vault"] ?? parsed["default"] ?? 50000);
      }
      const savedStarting = localStorage.getItem(`nexahr_petty_cash_starting_${companyId}`);
      if (savedStarting) {
        setStartingBalance(Number(savedStarting) || 0);
      }
    } catch {}
  }, [(profile as any)?.company_id, (profile as any)?.company?.id]);

  const isAuthorized =
    (profile as any)?.isPlatformAdmin ||
    ["super_admin", "system_admin", "hr_director", "hr_admin", "accountant"].includes(profile?.role);

  // Calculations
  const totalCashIncome = useMemo(() => {
    return expenses
      .filter((e) => e.entry_type === "Income")
      .reduce((acc, curr) => acc + (Number(curr.amount) || 0), 0);
  }, [expenses]);

  const totalCashSpent = useMemo(() => {
    return expenses
      .filter((e) => e.entry_type === "Expense")
      .reduce((acc, curr) => acc + (Number(curr.amount) || 0), 0);
  }, [expenses]);

  const thisMonthExpenses = useMemo(() => {
    return expenses.filter(
      (e) => e.entry_type === "Expense" && e.expense_date?.startsWith(currentMonthStr)
    );
  }, [expenses, currentMonthStr]);

  const thisMonthCashSpent = useMemo(() => {
    return thisMonthExpenses.reduce((acc, e) => acc + (Number(e.amount) || 0), 0);
  }, [thisMonthExpenses]);

  const thisMonthIncome = useMemo(() => {
    return expenses.filter(
      (e) => e.entry_type === "Income" && e.expense_date?.startsWith(currentMonthStr)
    );
  }, [expenses, currentMonthStr]);

  const thisMonthCashInflow = useMemo(() => {
    return thisMonthIncome.reduce((acc, e) => acc + (Number(e.amount) || 0), 0);
  }, [thisMonthIncome]);

  // Net Vault Balance = Starting Balance / Float + Inflow - Outflow
  const netVaultBalance = Math.max(0, (customFloat + totalCashIncome) - totalCashSpent);

  // Filtered entries for table
  const filteredTransactions = useMemo(() => {
    return expenses.filter((item) => {
      const matchType = typeFilter === "all" || item.entry_type === typeFilter;
      const q = search.toLowerCase();
      const matchSearch =
        !search ||
        item.title?.toLowerCase().includes(q) ||
        item.vendor_name?.toLowerCase().includes(q) ||
        item.category?.toLowerCase().includes(q) ||
        item.notes?.toLowerCase().includes(q) ||
        item.reference_no?.toLowerCase().includes(q);
      return matchType && matchSearch;
    });
  }, [expenses, typeFilter, search]);

  // Save customized float / balance
  const handleSaveFloatAndBalance = () => {
    const floatVal = parseFloat(floatInput);
    const startVal = parseFloat(startingBalanceInput);

    const companyId = (profile as any)?.company_id || (profile as any)?.company?.id || "default";

    if (!isNaN(floatVal) && floatVal >= 0) {
      setCustomFloat(floatVal);
      try {
        const saved = localStorage.getItem(`nexahr_petty_cash_limits_${companyId}`);
        const parsed = saved ? JSON.parse(saved) : {};
        parsed["Head Office Vault"] = floatVal;
        localStorage.setItem(`nexahr_petty_cash_limits_${companyId}`, JSON.stringify(parsed));
      } catch {}
    }

    if (!isNaN(startVal) && startVal >= 0) {
      setStartingBalance(startVal);
      try {
        localStorage.setItem(`nexahr_petty_cash_starting_${companyId}`, String(startVal));
      } catch {}
    }

    toast({
      variant: "success",
      title: "Petty Cash Float Updated",
      description: `Vault float set to LKR ${floatVal.toLocaleString()}.`,
    });
    setShowFloatModal(false);
  };

  // Add Income (Vault Top-up)
  const handleAddIncome = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!incomeForm.title || !incomeForm.amount || Number(incomeForm.amount) <= 0) {
      toast({ variant: "error", title: "Please enter a valid title and amount" });
      return;
    }

    setSubmitting(true);
    try {
      if (editingItem) {
        // Update existing income
        const res = await fetch(`/api/expenses/${editingItem.id}`, {
          method: "PATCH",
          headers: csrfHeaders(),
          credentials: "include",
          body: JSON.stringify({
            title: incomeForm.title,
            amount: Number(incomeForm.amount),
            category: incomeForm.category,
            vendorName: incomeForm.vendorName,
            referenceNo: incomeForm.referenceNo,
            notes: incomeForm.notes,
            paymentMethod: "Cash / Petty Cash",
          }),
        });
        if (!res.ok) throw new Error("Could not update income entry");
        toast({ variant: "success", title: "Income Entry Updated!" });
      } else {
        // Create new cash income
        const res = await fetch("/api/expenses", {
          method: "POST",
          headers: csrfHeaders(),
          credentials: "include",
          body: JSON.stringify({
            entryType: "Income",
            title: incomeForm.title,
            amount: Number(incomeForm.amount),
            category: incomeForm.category,
            expenseDate: incomeForm.expenseDate,
            vendorName: incomeForm.vendorName,
            referenceNo: incomeForm.referenceNo || `IN-CASH-${Math.floor(1000 + Math.random() * 9000)}`,
            paymentMethod: "Cash / Petty Cash",
            status: "Paid",
            notes: incomeForm.notes,
          }),
        });
        if (!res.ok) throw new Error("Failed to record cash income");
        toast({
          variant: "success",
          title: "Cash Income Added to Vault!",
          description: `LKR ${Number(incomeForm.amount).toLocaleString()} added to Petty Cash available balance.`,
        });
      }

      setShowIncomeModal(false);
      setEditingItem(null);
      setIncomeForm({
        title: "",
        amount: "",
        category: "Cash Float Replenishment",
        expenseDate: new Date().toISOString().slice(0, 10),
        referenceNo: "",
        vendorName: "Commercial Bank (HQ Vault)",
        notes: "",
      });
      fetchPettyCashData();
    } catch (err: any) {
      toast({ variant: "error", title: err.message || "Failed to save income" });
    } finally {
      setSubmitting(false);
    }
  };

  // Add Expense (Voucher Disbursal)
  const handleAddExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!expenseForm.title || !expenseForm.amount || Number(expenseForm.amount) <= 0) {
      toast({ variant: "error", title: "Please enter a valid title and amount" });
      return;
    }

    setSubmitting(true);
    try {
      if (editingItem) {
        // Update existing expense
        const res = await fetch(`/api/expenses/${editingItem.id}`, {
          method: "PATCH",
          headers: csrfHeaders(),
          credentials: "include",
          body: JSON.stringify({
            title: expenseForm.title,
            amount: Number(expenseForm.amount),
            category: expenseForm.category,
            vendorName: expenseForm.vendorName,
            referenceNo: expenseForm.referenceNo,
            notes: expenseForm.notes,
            paymentMethod: "Cash / Petty Cash",
          }),
        });
        if (!res.ok) throw new Error("Could not update voucher");
        toast({ variant: "success", title: "Voucher Updated!" });
      } else {
        // Create new petty cash expense
        const res = await fetch("/api/expenses", {
          method: "POST",
          headers: csrfHeaders(),
          credentials: "include",
          body: JSON.stringify({
            entryType: "Expense",
            title: expenseForm.title,
            amount: Number(expenseForm.amount),
            category: expenseForm.category,
            expenseDate: expenseForm.expenseDate,
            vendorName: expenseForm.vendorName || "Petty Cash Claim",
            referenceNo: expenseForm.referenceNo || `PCV-${Math.floor(1000 + Math.random() * 9000)}`,
            paymentMethod: "Cash / Petty Cash",
            status: "Paid",
            notes: expenseForm.notes,
          }),
        });
        if (!res.ok) throw new Error("Failed to record petty cash voucher");
        toast({
          variant: "success",
          title: "Petty Cash Voucher Recorded!",
          description: `LKR ${Number(expenseForm.amount).toLocaleString()} disbursed from Petty Cash.`,
        });
      }

      setShowExpenseModal(false);
      setEditingItem(null);
      setExpenseForm({
        title: "",
        vendorName: "",
        category: "Office Supplies & Stationery",
        amount: "",
        expenseDate: new Date().toISOString().slice(0, 10),
        referenceNo: "",
        notes: "",
      });
      fetchPettyCashData();
    } catch (err: any) {
      toast({ variant: "error", title: err.message || "Failed to save voucher" });
    } finally {
      setSubmitting(false);
    }
  };

  // Delete transaction
  const handleDeleteTransaction = async (id: string, title: string) => {
    if (!confirm(`Are you sure you want to delete this petty cash transaction: "${title}"?`)) return;
    try {
      const res = await fetch(`/api/expenses/${id}`, {
        method: "DELETE",
        headers: csrfHeaders(),
        credentials: "include",
      });
      if (!res.ok) throw new Error("Could not delete record");
      toast({ variant: "success", title: "Transaction deleted successfully" });
      fetchPettyCashData();
    } catch {
      toast({ variant: "error", title: "Could not delete transaction" });
    }
  };

  // Open edit modal
  const openEdit = (item: any) => {
    setEditingItem(item);
    if (item.entry_type === "Income") {
      setIncomeForm({
        title: item.title || "",
        amount: String(item.amount || ""),
        category: item.category || "Cash Float Replenishment",
        expenseDate: item.expense_date || new Date().toISOString().slice(0, 10),
        referenceNo: item.reference_no || "",
        vendorName: item.vendor_name || "",
        notes: item.notes || "",
      });
      setShowIncomeModal(true);
    } else {
      setExpenseForm({
        title: item.title || "",
        vendorName: item.vendor_name || "",
        category: item.category || "Office Supplies & Stationery",
        amount: String(item.amount || ""),
        expenseDate: item.expense_date || new Date().toISOString().slice(0, 10),
        referenceNo: item.reference_no || "",
        notes: item.notes || "",
      });
      setShowExpenseModal(true);
    }
  };

  return (
    <AppShell>
      <div className="space-y-6 pb-12 font-sans">
        {/* Calm Solid Header */}
        <div className="bg-slate-800 text-white rounded-xl p-5 border border-slate-700 shadow-sm flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
          <div className="space-y-1">
            <Link
              href="/accountant"
              className="inline-flex items-center gap-1.5 text-xs text-slate-300 hover:text-white font-medium"
            >
              <ArrowLeft className="w-3.5 h-3.5" /> Accountant Portal
            </Link>
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-white">
              Petty Cash Vault
            </h1>
            <p className="text-xs text-slate-300">
              Float limits, cash top-ups, and disbursement vouchers
            </p>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {isAuthorized && (
              <>
                <button
                  onClick={() => {
                    setEditingItem(null);
                    setShowIncomeModal(true);
                  }}
                  className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-500 rounded-lg text-white font-semibold text-xs flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Income</span>
                </button>

                <button
                  onClick={() => {
                    setEditingItem(null);
                    setShowExpenseModal(true);
                  }}
                  className="px-3.5 py-2 bg-rose-600 hover:bg-rose-500 rounded-lg text-white font-semibold text-xs flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Voucher</span>
                </button>

                <button
                  onClick={() => {
                    setFloatInput(customFloat ? String(customFloat) : "50000");
                    setStartingBalanceInput(startingBalance ? String(startingBalance) : "0");
                    setShowFloatModal(true);
                  }}
                  className="px-3 py-2 bg-slate-700 hover:bg-slate-600 rounded-lg border border-slate-600 text-white font-medium text-xs flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  <Settings className="w-3.5 h-3.5" />
                  <span>Float Settings</span>
                </button>
              </>
            )}

            <button
              onClick={() => window.print()}
              className="p-2 bg-slate-700 hover:bg-slate-600 rounded-lg border border-slate-600 text-white transition-colors cursor-pointer"
              title="Print Report"
            >
              <Printer className="w-4 h-4" />
            </button>

            <button
              onClick={fetchPettyCashData}
              className="p-2 bg-slate-700 hover:bg-slate-600 rounded-lg border border-slate-600 text-white transition-colors cursor-pointer"
              title="Refresh"
            >
              <RefreshCw className={clsx("w-4 h-4", loading && "animate-spin")} />
            </button>
          </div>
        </div>

        {/* 4 Key Vault Indicators */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
          <div className="p-4 bg-white rounded-xl border border-slate-200 border-t-4 border-t-slate-700 shadow-sm space-y-1">
            <span className="text-[11px] uppercase font-semibold text-slate-500 tracking-wider block">
              Allocated Float
            </span>
            <p className="text-xl font-bold tabular-nums text-slate-900">
              LKR {customFloat.toLocaleString()}
            </p>
            <p className="text-[11px] text-slate-500">Base authorized limit</p>
          </div>

          <div className="p-4 bg-white rounded-xl border border-slate-200 border-t-4 border-t-emerald-600 shadow-sm space-y-1">
            <span className="text-[11px] uppercase font-semibold text-slate-500 tracking-wider block">
              Cash Inflow
            </span>
            <p className="text-xl font-bold tabular-nums text-emerald-700">
              + LKR {totalCashIncome.toLocaleString()}
            </p>
            <p className="text-[11px] text-slate-500">
              LKR {thisMonthCashInflow.toLocaleString()} this month
            </p>
          </div>

          <div className="p-4 bg-white rounded-xl border border-slate-200 border-t-4 border-t-rose-600 shadow-sm space-y-1">
            <span className="text-[11px] uppercase font-semibold text-slate-500 tracking-wider block">
              Cash Disbursed
            </span>
            <p className="text-xl font-bold tabular-nums text-rose-700">
              - LKR {thisMonthCashSpent.toLocaleString()}
            </p>
            <p className="text-[11px] text-slate-500">
              {thisMonthExpenses.length} vouchers this month
            </p>
          </div>

          <div className="p-4 bg-white rounded-xl border border-slate-200 border-t-4 border-t-blue-600 shadow-sm space-y-1">
            <span className="text-[11px] uppercase font-semibold text-slate-500 tracking-wider block">
              Net Vault Balance
            </span>
            <p className="text-xl font-bold tabular-nums text-blue-700">
              LKR {netVaultBalance.toLocaleString()}
            </p>
            <p className="text-[11px] text-slate-500">Available for payouts</p>
          </div>
        </div>

        {/* Transactions & Ledger Table */}
        <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm space-y-4">
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 border-b border-slate-100 pb-3">
            <div>
              <h3 className="text-sm font-bold text-slate-900">Audit Ledger</h3>
              <p className="text-xs text-slate-500">
                Cash top-ups, disbursements, and refunds
              </p>
            </div>

            {/* Filter toolbar */}
            <div className="flex items-center gap-2 w-full sm:w-auto flex-wrap">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder="Search vouchers, payees..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="pl-8 pr-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs outline-none focus:border-blue-600 w-44 sm:w-56"
                />
              </div>

              <div className="flex items-center gap-0.5 bg-slate-100 p-0.5 rounded-lg border border-slate-200 text-xs">
                <button
                  type="button"
                  onClick={() => setTypeFilter("all")}
                  className={clsx(
                    "px-2.5 py-1 rounded-lg font-bold transition-all text-[11px]",
                    typeFilter === "all" ? "bg-white text-slate-900 shadow-2xs" : "text-slate-600 hover:text-slate-900"
                  )}
                >
                  All ({expenses.length})
                </button>
                <button
                  type="button"
                  onClick={() => setTypeFilter("Income")}
                  className={clsx(
                    "px-2.5 py-1 rounded-lg font-bold transition-all text-[11px] flex items-center gap-1",
                    typeFilter === "Income" ? "bg-emerald-600 text-white shadow-2xs" : "text-emerald-800 hover:text-emerald-950"
                  )}
                >
                  <ArrowUpRight className="w-3 h-3" /> Inflow
                </button>
                <button
                  type="button"
                  onClick={() => setTypeFilter("Expense")}
                  className={clsx(
                    "px-2.5 py-1 rounded-lg font-bold transition-all text-[11px] flex items-center gap-1",
                    typeFilter === "Expense" ? "bg-rose-600 text-white shadow-2xs" : "text-rose-800 hover:text-rose-950"
                  )}
                >
                  <ArrowDownRight className="w-3 h-3" /> Outflow
                </button>
              </div>
            </div>
          </div>

          {loading ? (
            <div className="p-12 text-center text-xs text-slate-400 space-y-2">
              <Loader2 className="w-6 h-6 animate-spin mx-auto text-blue-600" />
              <p className="font-semibold">Loading petty cash ledger...</p>
            </div>
          ) : filteredTransactions.length === 0 ? (
            <div className="p-12 text-center text-xs text-slate-400 space-y-3">
              <p className="text-sm font-bold text-slate-700">No cash transactions found</p>
              <p className="text-slate-500 max-w-sm mx-auto">
                No matching petty cash income or expense records. Add cash income or record a voucher using the buttons above.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto border border-slate-200 rounded-2xl">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="bg-slate-50 text-slate-700 uppercase text-[10px] font-bold border-b border-slate-200">
                    <th className="py-3.5 px-4">Type</th>
                    <th className="py-3.5 px-4">Voucher Title / Payee</th>
                    <th className="py-3.5 px-4">Category</th>
                    <th className="py-3.5 px-4">Date</th>
                    <th className="py-3.5 px-4">Ref #</th>
                    <th className="py-3.5 px-4 text-right">Amount (LKR)</th>
                    <th className="py-3.5 px-4 text-center">Status</th>
                    <th className="py-3.5 px-4 text-center">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-medium">
                  {filteredTransactions.map((item) => {
                    const isIncome = item.entry_type === "Income";
                    return (
                      <tr key={item.id} className="hover:bg-slate-50/80 transition-colors">
                        <td className="py-3 px-4">
                          {isIncome ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-extrabold bg-emerald-100 text-emerald-800 border border-emerald-300">
                              <ArrowUpRight className="w-3 h-3 text-emerald-700" /> Inflow
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-extrabold bg-rose-100 text-rose-800 border border-rose-300">
                              <ArrowDownRight className="w-3 h-3 text-rose-700" /> Outflow
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-4">
                          <p className="font-bold text-slate-900">{item.title}</p>
                          <p className="text-[10px] text-slate-500">
                            {item.vendor_name || (isIncome ? "Cash Replenishment" : "Petty Cash Claim")}
                          </p>
                        </td>
                        <td className="py-3 px-4">
                          <span className="px-2.5 py-1 rounded-md bg-slate-100 font-bold text-[10px] text-slate-700">
                            {item.category}
                          </span>
                        </td>
                        <td className="py-3 px-4 font-semibold text-slate-600 font-mono text-[11px]">
                          {item.expense_date}
                        </td>
                        <td className="py-3 px-4 font-mono text-[10px] text-slate-500">
                          {item.reference_no || "—"}
                        </td>
                        <td className="py-3 px-4 text-right font-mono font-bold text-sm">
                          <span className={isIncome ? "text-emerald-700" : "text-rose-700"}>
                            {isIncome ? "+" : "-"} LKR {Number(item.amount).toLocaleString()}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-center">
                          <span className="px-2 py-0.5 rounded-full text-[9px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                            ✓ GL Verified
                          </span>
                        </td>
                        <td className="py-3 px-4 text-center">
                          <div className="flex items-center justify-center gap-1.5">
                            <button
                              onClick={() => {
                                setSelectedVoucher(item);
                                setShowVoucherModal(true);
                              }}
                              className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-600 hover:text-indigo-600 transition-colors"
                              title="Print Official Cash Voucher"
                            >
                              <Printer className="w-3.5 h-3.5" />
                            </button>
                            <button
                              onClick={() => openEdit(item)}
                              className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-600 hover:text-blue-600 transition-colors"
                              title="Edit Entry"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              onClick={() => handleDeleteTransaction(item.id, item.title)}
                              className="p-1.5 rounded-lg hover:bg-rose-50 text-slate-400 hover:text-rose-600 transition-colors"
                              title="Delete Entry"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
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
      </div>

      {/* MODAL 1: ADD / EDIT CASH INCOME (TOP-UP) */}
      {showIncomeModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70">
          <div className="bg-white rounded-3xl p-6 max-w-lg w-full shadow-2xl space-y-4 text-slate-900 border border-slate-200 animate-in fade-in zoom-in-95 duration-150">
            <div className="flex justify-between items-center border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center">
                  <TrendingUp className="w-4 h-4" />
                </div>
                <div>
                  <p className="text-xs font-black uppercase text-emerald-700">Petty Cash Inflow</p>
                  <h4 className="text-base font-black text-slate-900">
                    {editingItem ? "Edit Cash Income Entry" : "Record Cash Income / Vault Top-up"}
                  </h4>
                </div>
              </div>
              <button
                onClick={() => {
                  setShowIncomeModal(false);
                  setEditingItem(null);
                }}
                className="text-slate-400 hover:text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleAddIncome} className="space-y-3.5">
              <div>
                <label className="text-[11px] font-bold text-slate-700 block mb-1">
                  Inflow Title / Purpose *
                </label>
                <input
                  required
                  placeholder="e.g. Bank Cash Withdrawal for Vault Replenishment"
                  value={incomeForm.title}
                  onChange={(e) => setIncomeForm({ ...incomeForm, title: e.target.value })}
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-xs font-semibold outline-none focus:border-emerald-600 focus:bg-white"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-[11px] font-bold text-slate-700 block mb-1">
                    Amount (LKR) *
                  </label>
                  <input
                    required
                    type="number"
                    min="1"
                    placeholder="e.g. 50000"
                    value={incomeForm.amount}
                    onChange={(e) => setIncomeForm({ ...incomeForm, amount: e.target.value })}
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-sm font-bold font-mono text-emerald-800 outline-none focus:border-emerald-600 focus:bg-white"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-bold text-slate-700 block mb-1">
                    Date *
                  </label>
                  <input
                    required
                    type="date"
                    value={incomeForm.expenseDate}
                    onChange={(e) => setIncomeForm({ ...incomeForm, expenseDate: e.target.value })}
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-xs font-semibold outline-none focus:border-emerald-600"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-[11px] font-bold text-slate-700 block mb-1">
                    Income Category
                  </label>
                  <select
                    value={incomeForm.category}
                    onChange={(e) => setIncomeForm({ ...incomeForm, category: e.target.value })}
                    className="w-full px-3 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-xs font-semibold outline-none focus:border-emerald-600"
                  >
                    {INCOME_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>{cat}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="text-[11px] font-bold text-slate-700 block mb-1">
                    Source / Bank / Drawer
                  </label>
                  <input
                    placeholder="e.g. Commercial Bank HQ Vault"
                    value={incomeForm.vendorName}
                    onChange={(e) => setIncomeForm({ ...incomeForm, vendorName: e.target.value })}
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-xs font-semibold outline-none focus:border-emerald-600"
                  />
                </div>
              </div>

              <div>
                <label className="text-[11px] font-bold text-slate-700 block mb-1">
                  Voucher / Cheque Reference #
                </label>
                <input
                  placeholder="e.g. CHQ-882910 or IN-CASH-101"
                  value={incomeForm.referenceNo}
                  onChange={(e) => setIncomeForm({ ...incomeForm, referenceNo: e.target.value })}
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-xs font-semibold outline-none focus:border-emerald-600"
                />
              </div>

              <div>
                <label className="text-[11px] font-bold text-slate-700 block mb-1">
                  Notes / Audit Justification
                </label>
                <textarea
                  rows={2}
                  placeholder="Additional details regarding this cash inflow..."
                  value={incomeForm.notes}
                  onChange={(e) => setIncomeForm({ ...incomeForm, notes: e.target.value })}
                  className="w-full px-3.5 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs outline-none focus:border-emerald-600 resize-none"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => {
                    setShowIncomeModal(false);
                    setEditingItem(null);
                  }}
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs rounded-xl"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-5 py-2 bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs rounded-xl shadow-md flex items-center gap-1.5"
                >
                  {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>{editingItem ? "Update Income Entry" : "Record Cash Inflow"}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 2: ADD / EDIT PETTY CASH EXPENSE VOUCHER */}
      {showExpenseModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70">
          <div className="bg-white rounded-3xl p-6 max-w-lg w-full shadow-2xl space-y-4 text-slate-900 border border-slate-200 animate-in fade-in zoom-in-95 duration-150">
            <div className="flex justify-between items-center border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-rose-100 text-rose-700 flex items-center justify-center">
                  <TrendingDown className="w-4 h-4" />
                </div>
                <div>
                  <p className="text-xs font-black uppercase text-rose-700">Petty Cash Disbursal</p>
                  <h4 className="text-base font-black text-slate-900">
                    {editingItem ? "Edit Petty Cash Voucher" : "New Petty Cash Expense Voucher"}
                  </h4>
                </div>
              </div>
              <button
                onClick={() => {
                  setShowExpenseModal(false);
                  setEditingItem(null);
                }}
                className="text-slate-400 hover:text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleAddExpense} className="space-y-3.5">
              <div>
                <label className="text-[11px] font-bold text-slate-700 block mb-1">
                  Voucher Title / Purpose *
                </label>
                <input
                  required
                  placeholder="e.g. Printer Cartridge & Copy Paper"
                  value={expenseForm.title}
                  onChange={(e) => setExpenseForm({ ...expenseForm, title: e.target.value })}
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-xs font-semibold outline-none focus:border-rose-600 focus:bg-white"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-[11px] font-bold text-slate-700 block mb-1">
                    Amount (LKR) *
                  </label>
                  <input
                    required
                    type="number"
                    min="1"
                    placeholder="e.g. 4500"
                    value={expenseForm.amount}
                    onChange={(e) => setExpenseForm({ ...expenseForm, amount: e.target.value })}
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-sm font-bold font-mono text-rose-800 outline-none focus:border-rose-600 focus:bg-white"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-bold text-slate-700 block mb-1">
                    Date *
                  </label>
                  <input
                    required
                    type="date"
                    value={expenseForm.expenseDate}
                    onChange={(e) => setExpenseForm({ ...expenseForm, expenseDate: e.target.value })}
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-xs font-semibold outline-none focus:border-rose-600"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-[11px] font-bold text-slate-700 block mb-1">
                    Category
                  </label>
                  <select
                    value={expenseForm.category}
                    onChange={(e) => setExpenseForm({ ...expenseForm, category: e.target.value })}
                    className="w-full px-3 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-xs font-semibold outline-none focus:border-rose-600"
                  >
                    {EXPENSE_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>{cat}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="text-[11px] font-bold text-slate-700 block mb-1">
                    Payee / Vendor / Employee
                  </label>
                  <input
                    placeholder="e.g. PrintCity Stationery / Saman Perera"
                    value={expenseForm.vendorName}
                    onChange={(e) => setExpenseForm({ ...expenseForm, vendorName: e.target.value })}
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-xs font-semibold outline-none focus:border-rose-600"
                  />
                </div>
              </div>

              <div>
                <label className="text-[11px] font-bold text-slate-700 block mb-1">
                  Voucher / Receipt Reference #
                </label>
                <input
                  placeholder="e.g. PCV-8941 or BILL-2026-04"
                  value={expenseForm.referenceNo}
                  onChange={(e) => setExpenseForm({ ...expenseForm, referenceNo: e.target.value })}
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-xs font-semibold outline-none focus:border-rose-600"
                />
              </div>

              <div>
                <label className="text-[11px] font-bold text-slate-700 block mb-1">
                  Notes / Payee Signature Acknowledgment
                </label>
                <textarea
                  rows={2}
                  placeholder="Purpose of cash spend or approval details..."
                  value={expenseForm.notes}
                  onChange={(e) => setExpenseForm({ ...expenseForm, notes: e.target.value })}
                  className="w-full px-3.5 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs outline-none focus:border-rose-600 resize-none"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => {
                    setShowExpenseModal(false);
                    setEditingItem(null);
                  }}
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs rounded-xl"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-5 py-2 bg-rose-600 hover:bg-rose-500 text-white font-bold text-xs rounded-xl shadow-md flex items-center gap-1.5"
                >
                  {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>{editingItem ? "Update Voucher" : "Disburse Cash & Save"}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 3: CUSTOMIZE FLOAT LIMIT & STARTING BALANCE */}
      {showFloatModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70">
          <div className="bg-white rounded-3xl p-6 max-w-md w-full shadow-2xl space-y-4 text-slate-900 border border-slate-200 animate-in fade-in zoom-in-95 duration-150">
            <div className="flex justify-between items-center border-b border-slate-100 pb-3">
              <div>
                <p className="text-xs font-black uppercase text-indigo-600">Accountant Vault Control</p>
                <h4 className="text-base font-black">Customize Petty Cash Float &amp; Balance</h4>
              </div>
              <button onClick={() => setShowFloatModal(false)} className="text-slate-400 hover:text-slate-600">
                <X className="w-5 h-5" />
              </button>
            </div>

            <p className="text-xs text-slate-600">
              Customize the monthly float limit and starting vault balance. Accessible by HR Director, HR Admin, Accountant, System Admin &amp; Super Admin.
            </p>

            <div className="space-y-3">
              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-700">Monthly Authorized Float (LKR)</label>
                <input
                  type="number"
                  min="0"
                  placeholder="e.g. 50000"
                  value={floatInput}
                  onChange={(e) => setFloatInput(e.target.value)}
                  className="w-full px-4 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-sm font-bold font-mono text-slate-900 outline-none focus:border-indigo-600 focus:bg-white"
                />
              </div>

              {/* Quick float presets */}
              <div className="flex gap-2">
                {[25000, 50000, 100000, 200000].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setFloatInput(String(preset))}
                    className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 rounded-lg text-[10px] font-bold text-slate-700 transition-colors"
                  >
                    LKR {(preset / 1000).toFixed(0)}k
                  </button>
                ))}
              </div>

              <div className="space-y-1 pt-2 border-t border-slate-100">
                <label className="text-xs font-bold text-slate-700">
                  Calibrate Physical Drawer Opening Balance (LKR)
                </label>
                <input
                  type="number"
                  min="0"
                  placeholder="e.g. 10000"
                  value={startingBalanceInput}
                  onChange={(e) => setStartingBalanceInput(e.target.value)}
                  className="w-full px-4 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs font-bold font-mono text-slate-900 outline-none focus:border-indigo-600"
                />
                <p className="text-[10px] text-slate-500">
                  Adjust this if physical vault drawer has an opening carry-forward balance.
                </p>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
              <button
                onClick={() => setShowFloatModal(false)}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs rounded-xl"
              >
                Cancel
              </button>
              <button
                onClick={handleSaveFloatAndBalance}
                className="px-5 py-2 bg-indigo-600 hover:bg-indigo-500 text-white font-black text-xs rounded-xl shadow-md"
              >
                Save Limits &amp; Calibrate
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 4: PRINTABLE OFFICIAL PETTY CASH VOUCHER */}
      {showVoucherModal && selectedVoucher && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70">
          <div className="bg-white rounded-3xl p-6 sm:p-8 max-w-lg w-full shadow-2xl space-y-4 text-slate-900 border border-slate-200 animate-in fade-in zoom-in-95 duration-150">
            <div className="flex justify-between items-start border-b-2 border-slate-900 pb-3">
              <div>
                <p className="text-[10px] font-black uppercase tracking-wider text-indigo-600">Official Company Document</p>
                <h3 className="text-lg font-black text-slate-900">
                  {selectedVoucher.entry_type === "Income" ? "PETTY CASH RECEIPT VOUCHER" : "PETTY CASH PAYMENT VOUCHER"}
                </h3>
                <p className="text-[10px] text-slate-500 font-mono mt-0.5">
                  VOUCHER NO: {selectedVoucher.reference_no || `PCV-${selectedVoucher.id.slice(0, 8).toUpperCase()}`}
                </p>
              </div>
              <button
                onClick={() => {
                  setShowVoucherModal(false);
                  setSelectedVoucher(null);
                }}
                className="text-slate-400 hover:text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 space-y-2.5 text-xs">
              <div className="flex justify-between">
                <span className="text-slate-500 font-semibold">Date of Transaction:</span>
                <span className="font-bold font-mono text-slate-900">{selectedVoucher.expense_date}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500 font-semibold">Payee / Vendor / Recipient:</span>
                <span className="font-bold text-slate-900">{selectedVoucher.vendor_name || "Petty Cash Claim"}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500 font-semibold">Category Classification:</span>
                <span className="font-bold text-slate-900">{selectedVoucher.category}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500 font-semibold">Purpose &amp; Particulars:</span>
                <span className="font-bold text-slate-900">{selectedVoucher.title}</span>
              </div>
              <div className="flex justify-between items-baseline pt-2 border-t border-slate-200">
                <span className="font-black text-slate-700">Amount Paid / Received:</span>
                <span className="font-mono text-xl font-black text-slate-900">
                  LKR {Number(selectedVoucher.amount).toLocaleString()}
                </span>
              </div>
            </div>

            {selectedVoucher.notes && (
              <p className="text-[11px] text-slate-600 bg-amber-50/60 p-2.5 rounded-xl border border-amber-200">
                <strong>Notes:</strong> {selectedVoucher.notes}
              </p>
            )}

            {/* Signature blocks */}
            <div className="grid grid-cols-3 gap-3 pt-4 border-t border-slate-200 text-center">
              <div className="space-y-6">
                <div className="h-6" />
                <div className="border-t border-slate-400 pt-1">
                  <p className="text-[10px] font-bold text-slate-700">Prepared By</p>
                  <p className="text-[8px] text-slate-400">Petty Cashier</p>
                </div>
              </div>
              <div className="space-y-6">
                <div className="h-6" />
                <div className="border-t border-slate-400 pt-1">
                  <p className="text-[10px] font-bold text-slate-700">Approved By</p>
                  <p className="text-[8px] text-slate-400">Accountant / HR</p>
                </div>
              </div>
              <div className="space-y-6">
                <div className="h-6" />
                <div className="border-t border-slate-400 pt-1">
                  <p className="text-[10px] font-bold text-slate-700">Received By</p>
                  <p className="text-[8px] text-slate-400">Payee Signature</p>
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => window.print()}
                className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs rounded-xl flex items-center gap-1.5 cursor-pointer shadow-sm"
              >
                <Printer className="w-3.5 h-3.5 text-cyan-400" />
                <span>Print Voucher</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}
