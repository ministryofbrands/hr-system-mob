"use client";

import { useEffect, useMemo, useState, Suspense } from "react";
import { useSearchParams } from "next/navigation";
import {
  CreditCard, Plus, Search, Filter, Download, Trash2, CheckCircle2,
  AlertCircle, DollarSign, Calendar, Tag, FileText, Loader2, ArrowUpRight,
  TrendingDown, ShieldAlert, Sparkles, X, Check, Building, Hash, Printer,
  BarChart3, PieChart as PieChartIcon, ArrowRight, Receipt, ChevronDown,
  FileDown, ExternalLink, ShieldCheck, Settings
} from "lucide-react";
import {
  ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid, Cell, PieChart, Pie
} from "recharts";
import AppShell from "@/components/AppShell";
import { useStore } from "@/lib/store";
import { csrfHeaders } from "@/lib/csrf-client";
import clsx from "clsx";

type CompanyExpense = {
  id: string;
  company_id: string;
  entry_type?: "Expense" | "Income" | null;
  title: string;
  vendor_name?: string | null;
  reference_no?: string | null;
  category: string;
  amount: number;
  tax_amount?: number | null;
  expense_date: string;
  payment_method: string;
  status: "Paid" | "Pending" | "Cancelled";
  receipt_url?: string | null;
  notes?: string | null;
  created_at: string;
  created_by?: { name: string; email: string } | null;
};

const EXPENSE_CATEGORIES = [
  "Office Supplies",
  "Travel & Fuel",
  "Utilities & Rent",
  "Software & IT",
  "Payroll & Bonus",
  "Maintenance & Repair",
  "Marketing & Ads",
  "Legal & Professional",
  "Other Expense",
];

const INCOME_CATEGORIES = [
  "Client Retainer & Services",
  "Product Sales & Subscriptions",
  "Consulting & Advisory",
  "Investment & Grant Inflow",
  "Commission & Royalties",
  "Other Income",
];

const getEntryType = (item: CompanyExpense): "Expense" | "Income" => {
  if (item.entry_type === "Income") return "Income";
  if (item.notes?.includes("[ENTRY_TYPE: Income]") || item.notes?.includes("[INCOME]")) return "Income";
  if (INCOME_CATEGORIES.includes(item.category)) return "Income";
  return "Expense";
};

const CATEGORIES = [...EXPENSE_CATEGORIES, ...INCOME_CATEGORIES];

const CATEGORY_COLORS: Record<string, string> = {
  "Office Supplies": "#3b82f6",
  "Travel & Fuel": "#f59e0b",
  "Utilities & Rent": "#10b981",
  "Software & IT": "#6366f1",
  "Payroll & Bonus": "#8b5cf6",
  "Maintenance & Repair": "#ec4899",
  "Marketing & Ads": "#06b6d4",
  "Legal & Professional": "#64748b",
  "Client Retainer & Services": "#10b981",
  "Product Sales & Subscriptions": "#059669",
  "Consulting & Advisory": "#047857",
  "Other": "#94a3b8",
};

const PAYMENT_METHODS = [
  "Bank Transfer",
  "Cash / Petty Cash",
  "Corporate Credit Card",
  "Cheque",
  "Online Payment",
];

function ExpensesTrackerContent() {
  const searchParams = useSearchParams();
  const tabParam = searchParams.get("tab");

  const { profile } = useStore();
  const [expenses, setExpenses] = useState<CompanyExpense[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [selectedEntryType, setSelectedEntryType] = useState<"all" | "Expense" | "Income">("all");
  const [selectedCategory, setSelectedCategory] = useState("all");
  const [selectedStatus, setSelectedStatus] = useState("all");
  const [selectedMonth, setSelectedMonth] = useState<string>(new Date().toISOString().slice(0, 7));
  const [startDate, setStartDate] = useState<string>("");
  const [endDate, setEndDate] = useState<string>("");
  const [datePreset, setDatePreset] = useState<"thisMonth" | "lastMonth" | "custom" | "all">("thisMonth");
  const [markedIds, setMarkedIds] = useState<string[]>([]);
  const [bulkLoading, setBulkLoading] = useState(false);
  const [vaultReconciled, setVaultReconciled] = useState<Record<string, { date: string; user: string } | null>>({});
  const [showModal, setShowModal] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<"expenses" | "income" | "analytics" | "history">(
    tabParam === "income" ? "income" : tabParam === "analytics" ? "analytics" : tabParam === "history" ? "history" : "expenses"
  );

  const [printHistoryTarget, setPrintHistoryTarget] = useState<any | null>(null);

  useEffect(() => {
    if (tabParam === "income" || tabParam === "expenses" || tabParam === "analytics" || tabParam === "history") {
      setActiveTab(tabParam);
    }
  }, [tabParam]);
  const [printTarget, setPrintTarget] = useState<CompanyExpense | null>(null);
  const [pcvTarget, setPcvTarget] = useState<CompanyExpense | null>(null);
  const [selectedVault, setSelectedVault] = useState<string>("Head Office Vault");
  const [vaultLimits, setVaultLimits] = useState<Record<string, number>>({});
  const [showCustomizeLimitModal, setShowCustomizeLimitModal] = useState(false);
  const [showPettyCash, setShowPettyCash] = useState(false);
  const [customLimitInput, setCustomLimitInput] = useState("");
  const [scanningOcr, setScanningOcr] = useState(false);
  const [ocrResult, setOcrResult] = useState<any>(null);

  // Initialize date range to This Month on mount
  useEffect(() => {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, "0");
    const lastDay = new Date(y, now.getMonth() + 1, 0).getDate();
    setStartDate(`${y}-${m}-01`);
    setEndDate(`${y}-${m}-${String(lastDay).padStart(2, "0")}`);
    setSelectedMonth(`${y}-${m}`);
  }, []);

  // Load customizable petty cash float limits & reconciliation status
  useEffect(() => {
    try {
      const companyId = (profile as any)?.company_id || (profile as any)?.company?.id || "default";
      const saved = localStorage.getItem(`nexahr_petty_cash_limits_${companyId}`);
      if (saved) {
        setVaultLimits(JSON.parse(saved));
      } else {
        // Standard baseline float defaults if unconfigured
        setVaultLimits({ "Head Office Vault": 50000, "Kandy Branch": 25000, "Galle Branch": 25000 });
      }
      const savedRecon = localStorage.getItem(`nexahr_petty_cash_reconciled_${companyId}`);
      if (savedRecon) {
        setVaultReconciled(JSON.parse(savedRecon));
      }
    } catch {
      // silent
    }
  }, [(profile as any)?.company_id, (profile as any)?.company?.id]);

  const handleSaveCustomLimit = () => {
    const num = parseFloat(customLimitInput);
    if (isNaN(num) || num < 0) return;
    const companyId = (profile as any)?.company_id || (profile as any)?.company?.id || "default";
    const updated = { ...vaultLimits, [selectedVault]: num };
    setVaultLimits(updated);
    try {
      localStorage.setItem(`nexahr_petty_cash_limits_${companyId}`, JSON.stringify(updated));
    } catch {}
    setShowCustomizeLimitModal(false);
    setToastMsg(`Monthly Petty Cash Limit for ${selectedVault} set to LKR ${num.toLocaleString()}`);
    setTimeout(() => setToastMsg(null), 3000);
  };

  const handleMarkVaultReconciled = () => {
    const timestamp = new Date().toLocaleString();
    const userName = (profile as any)?.name || "Finance Admin";
    const companyId = (profile as any)?.company_id || (profile as any)?.company?.id || "default";
    const updated = {
      ...vaultReconciled,
      [selectedVault]: { date: timestamp, user: userName },
    };
    setVaultReconciled(updated);
    try {
      localStorage.setItem(`nexahr_petty_cash_reconciled_${companyId}`, JSON.stringify(updated));
    } catch {}
    setToastMsg(`✅ Vault "${selectedVault}" marked as RECONCILED & AUDITED!`);
    setTimeout(() => setToastMsg(null), 3500);
  };

  const applyDatePreset = (preset: "thisMonth" | "lastMonth" | "all" | "custom") => {
    setDatePreset(preset);
    const now = new Date();
    if (preset === "thisMonth") {
      const y = now.getFullYear();
      const m = String(now.getMonth() + 1).padStart(2, "0");
      const lastDay = new Date(y, now.getMonth() + 1, 0).getDate();
      setStartDate(`${y}-${m}-01`);
      setEndDate(`${y}-${m}-${String(lastDay).padStart(2, "0")}`);
      setSelectedMonth(`${y}-${m}`);
    } else if (preset === "lastMonth") {
      const prevDate = new Date(now.getFullYear(), now.getMonth() - 1, 1);
      const y = prevDate.getFullYear();
      const m = String(prevDate.getMonth() + 1).padStart(2, "0");
      const lastDay = new Date(y, prevDate.getMonth() + 1, 0).getDate();
      setStartDate(`${y}-${m}-01`);
      setEndDate(`${y}-${m}-${String(lastDay).padStart(2, "0")}`);
      setSelectedMonth(`${y}-${m}`);
    } else if (preset === "all") {
      setStartDate("");
      setEndDate("");
      setSelectedMonth("all");
    } else if (preset === "custom") {
      if (!startDate) {
        const y = now.getFullYear();
        const m = String(now.getMonth() + 1).padStart(2, "0");
        setStartDate(`${y}-${m}-01`);
      }
      if (!endDate) {
        setEndDate(now.toISOString().slice(0, 10));
      }
      setSelectedMonth("custom");
    }
  };

  const handleMonthDropdownChange = (val: string) => {
    setSelectedMonth(val);
    if (val === "all") {
      setDatePreset("all");
      setStartDate("");
      setEndDate("");
    } else {
      setDatePreset("custom");
      const [yStr, mStr] = val.split("-");
      const y = parseInt(yStr, 10);
      const m = parseInt(mStr, 10);
      const lastDay = new Date(y, m, 0).getDate();
      setStartDate(`${val}-01`);
      setEndDate(`${val}-${String(lastDay).padStart(2, "0")}`);
    }
  };

  const handleDownloadFilteredPdf = () => {
    const params = new URLSearchParams();
    if (startDate) params.set("startDate", startDate);
    if (endDate) params.set("endDate", endDate);
    if (!startDate && !endDate && selectedMonth !== "all") params.set("month", selectedMonth);
    if (activeTab === "income") params.set("entryType", "Income");
    else if (activeTab === "expenses") params.set("entryType", "Expense");
    else if (selectedEntryType !== "all") params.set("entryType", selectedEntryType);
    if (selectedCategory !== "all") params.set("category", selectedCategory);
    if (selectedStatus !== "all") params.set("status", selectedStatus);

    window.open(`/api/expenses/pdf?${params.toString()}`, "_blank");
  };

  const handlePrintFilteredPdf = () => {
    const params = new URLSearchParams();
    if (startDate) params.set("startDate", startDate);
    if (endDate) params.set("endDate", endDate);
    if (!startDate && !endDate && selectedMonth !== "all") params.set("month", selectedMonth);
    if (activeTab === "income") params.set("entryType", "Income");
    else if (activeTab === "expenses") params.set("entryType", "Expense");
    else if (selectedEntryType !== "all") params.set("entryType", selectedEntryType);
    if (selectedCategory !== "all") params.set("category", selectedCategory);
    if (selectedStatus !== "all") params.set("status", selectedStatus);
    params.set("auto", "print");

    window.open(`/api/expenses/pdf?${params.toString()}`, "_blank");
  };

  const handleDownloadMarkedPdf = () => {
    if (markedIds.length === 0) return;
    window.open(`/api/expenses/pdf?ids=${markedIds.join(",")}`, "_blank");
  };

  const handleDownloadPettyCashPdf = () => {
    const params = new URLSearchParams({
      reportType: "petty-cash",
      vault: selectedVault,
      floatLimit: String(currentVaultLimit),
    });
    if (startDate) params.set("startDate", startDate);
    if (endDate) params.set("endDate", endDate);
    if (!startDate && !endDate && selectedMonth !== "all") params.set("month", selectedMonth);

    window.open(`/api/expenses/pdf?${params.toString()}`, "_blank");
  };

  const handleBulkStatusChange = async (nextStatus: "Paid" | "Pending") => {
    if (markedIds.length === 0) return;
    setBulkLoading(true);
    try {
      await Promise.all(
        markedIds.map((id) =>
          fetch(`/api/expenses/${id}`, {
            method: "PATCH",
            headers: csrfHeaders(),
            credentials: "include",
            body: JSON.stringify({ status: nextStatus }),
          })
        )
      );
      setExpenses((prev) =>
        prev.map((item) => (markedIds.includes(item.id) ? { ...item, status: nextStatus } : item))
      );
      setToastMsg(`✅ Marked ${markedIds.length} vouchers as ${nextStatus === "Paid" ? "Settled" : "Pending Clearance"}!`);
      setMarkedIds([]);
    } catch {
      setToastMsg("Error updating marked items.");
    } finally {
      setBulkLoading(false);
      setTimeout(() => setToastMsg(null), 3000);
    }
  };

  const handleBulkDelete = async () => {
    if (markedIds.length === 0) return;
    if (!confirm(`Are you sure you want to delete ${markedIds.length} marked transaction(s)? This action cannot be undone.`)) return;
    setBulkLoading(true);
    try {
      await Promise.all(
        markedIds.map((id) =>
          fetch(`/api/expenses/${id}`, {
            method: "DELETE",
            headers: csrfHeaders(),
            credentials: "include",
          })
        )
      );
      setExpenses((prev) => prev.filter((item) => !markedIds.includes(item.id)));
      setToastMsg(`Deleted ${markedIds.length} marked entries.`);
      setMarkedIds([]);
    } catch {
      setToastMsg("Error deleting marked items.");
    } finally {
      setBulkLoading(false);
      setTimeout(() => setToastMsg(null), 3000);
    }
  };

  const handleRealOcrUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setScanningOcr(true);
    setOcrResult(null);

    const reader = new FileReader();
    reader.onload = async () => {
      const dataUrl = String(reader.result || "");
      try {
        const res = await fetch("/api/expenses/ocr", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ fileData: dataUrl, fileName: file.name }),
          credentials: "include",
        });

        if (res.ok) {
          const json = await res.json();
          const rd = json.receiptData || {};
          setOcrResult(rd);
          setForm((prev) => ({
            ...prev,
            title: prev.title || `${rd.vendor_name || "Vendor"} Expense`,
            vendorName: rd.vendor_name || prev.vendorName,
            referenceNo: rd.invoice_number || prev.referenceNo,
            amount: String(rd.subtotal || rd.total_amount || 0),
            taxAmount: String(rd.tax_amount || 0),
            category: EXPENSE_CATEGORIES.includes(rd.category) ? rd.category : "Office Supplies",
            expenseDate: rd.invoice_date || prev.expenseDate,
            notes: rd.ai_notes || prev.notes,
          }));
        }
      } catch (err) {
        console.error("AI OCR error:", err);
      } finally {
        setScanningOcr(false);
      }
    };
    reader.readAsDataURL(file);
  };

  // Form State
  const [form, setForm] = useState({
    entryType: "Expense" as "Expense" | "Income",
    title: "",
    vendorName: "",
    referenceNo: "",
    category: "Office Supplies",
    amount: "",
    taxAmount: "",
    expenseDate: new Date().toISOString().slice(0, 10),
    paymentMethod: "Bank Transfer",
    status: "Paid" as "Paid" | "Pending",
    notes: "",
  });

  const isAuthorized =
    (profile as any)?.isPlatformAdmin ||
    ["super_admin", "system_admin", "hr_director", "hr_admin", "accountant"].includes(profile.role);

  const fetchExpenses = async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/expenses", { credentials: "include" });
      if (res.ok) {
        const data = await res.json();
        setExpenses(data.expenses || []);
      }
    } catch {
      // silent catch
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isAuthorized) fetchExpenses();
  }, [isAuthorized]);

  const handleAddExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.title.trim() || form.amount === "" || form.amount === undefined || isNaN(Number(form.amount))) return;
    setSubmitting(true);
    try {
      const res = await fetch("/api/expenses", {
        method: "POST",
        headers: csrfHeaders(),
        credentials: "include",
        body: JSON.stringify({
          entryType: form.entryType,
          title: form.title.trim(),
          vendorName: form.vendorName.trim() || undefined,
          referenceNo: form.referenceNo.trim() || undefined,
          category: form.category,
          amount: Number(form.amount),
          taxAmount: form.taxAmount ? Number(form.taxAmount) : undefined,
          expenseDate: form.expenseDate,
          paymentMethod: form.paymentMethod,
          status: form.status,
          notes: form.notes.trim() || undefined,
        }),
      });
      if (res.ok) {
        setToastMsg(`${form.entryType} recorded successfully!`);
        setShowModal(false);
        setForm({
          entryType: activeTab === "income" ? "Income" : "Expense",
          title: "",
          vendorName: "",
          referenceNo: "",
          category: activeTab === "income" ? "Client Retainer & Services" : "Office Supplies",
          amount: "",
          taxAmount: "",
          expenseDate: new Date().toISOString().slice(0, 10),
          paymentMethod: "Bank Transfer",
          status: "Paid",
          notes: "",
        });
        fetchExpenses();
      } else {
        const d = await res.json();
        setToastMsg(d.error || "Could not record expense.");
      }
    } catch {
      setToastMsg("Network error adding expense.");
    } finally {
      setSubmitting(false);
      setTimeout(() => setToastMsg(null), 3000);
    }
  };

  const handleDeleteExpense = async (id: string) => {
    if (!confirm("Are you sure you want to delete this company expense entry?")) return;
    setDeletingId(id);
    try {
      const res = await fetch(`/api/expenses/${id}`, {
        method: "DELETE",
        headers: csrfHeaders(),
        credentials: "include",
      });
      if (res.ok) {
        setExpenses((prev) => prev.filter((item) => item.id !== id));
        setToastMsg("Expense entry deleted.");
      }
    } catch {
      setToastMsg("Error deleting expense.");
    } finally {
      setDeletingId(null);
      setTimeout(() => setToastMsg(null), 3000);
    }
  };

  const handleToggleStatus = async (expense: CompanyExpense) => {
    const nextStatus = expense.status === "Paid" ? "Pending" : "Paid";
    try {
      const res = await fetch(`/api/expenses/${expense.id}`, {
        method: "PATCH",
        headers: csrfHeaders(),
        credentials: "include",
        body: JSON.stringify({ status: nextStatus }),
      });
      if (res.ok) {
        setExpenses((prev) =>
          prev.map((item) => (item.id === expense.id ? { ...item, status: nextStatus } : item))
        );
        const monthName = new Date(expense.expense_date.slice(0, 7) + "-01").toLocaleDateString("en-US", { month: "long", year: "numeric" });
        setToastMsg(
          nextStatus === "Paid"
            ? `✅ Approved & Settled voucher for ${monthName} (${expense.expense_date.slice(0, 7)})!`
            : `⏳ Marked voucher as Pending Clearance for ${monthName}!`
        );
        setTimeout(() => setToastMsg(null), 3500);
      }
    } catch {
      setToastMsg("Could not update voucher status.");
      setTimeout(() => setToastMsg(null), 3000);
    }
  };

  // Available Months list
  const availableMonths = useMemo(() => {
    const set = new Set<string>();
    expenses.forEach((e) => {
      if (e.expense_date) set.add(e.expense_date.slice(0, 7));
    });
    return Array.from(set).sort().reverse();
  }, [expenses]);

  // Month-by-month financial history ledger calculation
  const monthlyHistoryData = useMemo(() => {
    const monthMap: Record<
      string,
      {
        month: string;
        income: number;
        expenses: number;
        net: number;
        pettyCashSpent: number;
        count: number;
        items: CompanyExpense[];
      }
    > = {};

    expenses.forEach((item) => {
      if (!item.expense_date) return;
      const monthKey = item.expense_date.slice(0, 7);
      if (!monthMap[monthKey]) {
        monthMap[monthKey] = {
          month: monthKey,
          income: 0,
          expenses: 0,
          net: 0,
          pettyCashSpent: 0,
          count: 0,
          items: [],
        };
      }

      const type = getEntryType(item);
      const amt = Number(item.amount || 0);

      if (type === "Income") {
        monthMap[monthKey].income += amt;
      } else {
        monthMap[monthKey].expenses += amt;
        if (item.payment_method === "Cash / Petty Cash" || item.payment_method === "Cash") {
          monthMap[monthKey].pettyCashSpent += amt;
        }
      }

      monthMap[monthKey].count += 1;
      monthMap[monthKey].items.push(item);
    });

    return Object.values(monthMap)
      .map((m) => ({ ...m, net: m.income - m.expenses }))
      .sort((a, b) => b.month.localeCompare(a.month));
  }, [expenses]);

  // Main filtered entries depending on activeTab & selected date range
  const filteredExpenses = useMemo(() => {
    return expenses.filter((item) => {
      // Tab-level segregation: Expenses view strictly excludes Income; Income view strictly shows Income
      if (activeTab === "expenses" && getEntryType(item) === "Income") return false;
      if (activeTab === "income" && getEntryType(item) !== "Income") return false;

      const matchesSearch =
        item.title.toLowerCase().includes(search.toLowerCase()) ||
        (item.vendor_name && item.vendor_name.toLowerCase().includes(search.toLowerCase())) ||
        (item.reference_no && item.reference_no.toLowerCase().includes(search.toLowerCase())) ||
        (item.notes && item.notes.toLowerCase().includes(search.toLowerCase())) ||
        (item.category && item.category.toLowerCase().includes(search.toLowerCase()));

      const matchesEntryType =
        activeTab !== "analytics" ||
        selectedEntryType === "all" ||
        (selectedEntryType === "Income" ? getEntryType(item) === "Income" : getEntryType(item) === "Expense");

      const matchesCategory = selectedCategory === "all" || item.category === selectedCategory;
      const matchesStatus = selectedStatus === "all" || item.status === selectedStatus;

      // Date Range & Month filtering
      let matchesDate = true;
      if (startDate && item.expense_date < startDate) matchesDate = false;
      if (endDate && item.expense_date > endDate) matchesDate = false;
      if (!startDate && !endDate && selectedMonth !== "all") {
        matchesDate = item.expense_date.startsWith(selectedMonth);
      }

      return matchesSearch && matchesEntryType && matchesCategory && matchesStatus && matchesDate;
    });
  }, [expenses, activeTab, search, selectedEntryType, selectedCategory, selectedStatus, startDate, endDate, selectedMonth]);

  // Global Metrics
  const totalIncome = useMemo(
    () => expenses.filter((e) => getEntryType(e) === "Income").reduce((acc, curr) => acc + Number(curr.amount || 0), 0),
    [expenses]
  );

  const totalExpenses = useMemo(
    () => expenses.filter((e) => getEntryType(e) === "Expense").reduce((acc, curr) => acc + Number(curr.amount || 0), 0),
    [expenses]
  );

  const netProfitLoss = useMemo(() => totalIncome - totalExpenses, [totalIncome, totalExpenses]);
  const isNetProfit = netProfitLoss >= 0;
  const marginPct = totalIncome > 0 ? (netProfitLoss / totalIncome) * 100 : 0;

  const filteredTotalIncome = useMemo(
    () => filteredExpenses.filter((e) => getEntryType(e) === "Income").reduce((acc, curr) => acc + Number(curr.amount || 0), 0),
    [filteredExpenses]
  );
  const filteredTotalExpenses = useMemo(
    () => filteredExpenses.filter((e) => getEntryType(e) === "Expense").reduce((acc, curr) => acc + Number(curr.amount || 0), 0),
    [filteredExpenses]
  );
  const filteredNetTotal = useMemo(() => filteredTotalIncome - filteredTotalExpenses, [filteredTotalIncome, filteredTotalExpenses]);

  const currentMonthStr = new Date().toISOString().slice(0, 7);

  // Dynamic human-readable label for the active date filter
  const periodLabel = useMemo(() => {
    if (!startDate && !endDate && selectedMonth === "all") {
      return "All Time (Complete Ledger)";
    }
    if (startDate && endDate) {
      if (startDate === endDate) return startDate;
      return `${startDate} to ${endDate}`;
    }
    if (startDate) return `From ${startDate}`;
    if (endDate) return `Up to ${endDate}`;
    if (selectedMonth && selectedMonth !== "all") {
      try {
        return new Date(selectedMonth + "-01").toLocaleDateString("en-US", { month: "long", year: "numeric" });
      } catch {
        return selectedMonth;
      }
    }
    return "Selected Filter Period";
  }, [startDate, endDate, selectedMonth]);

  // Check if a date string falls inside the active date range/month
  const isDateInActivePeriod = (expenseDate?: string) => {
    if (!expenseDate) return false;
    if (startDate && expenseDate < startDate) return false;
    if (endDate && expenseDate > endDate) return false;
    if (!startDate && !endDate && selectedMonth !== "all") {
      return expenseDate.startsWith(selectedMonth);
    }
    return true;
  };

  const periodExpenses = useMemo(
    () =>
      expenses
        .filter((item) => getEntryType(item) === "Expense" && isDateInActivePeriod(item.expense_date))
        .reduce((acc, curr) => acc + Number(curr.amount || 0), 0),
    [expenses, startDate, endDate, selectedMonth]
  );

  const periodIncome = useMemo(
    () =>
      expenses
        .filter((item) => getEntryType(item) === "Income" && isDateInActivePeriod(item.expense_date))
        .reduce((acc, curr) => acc + Number(curr.amount || 0), 0),
    [expenses, startDate, endDate, selectedMonth]
  );

  const pendingExpenses = useMemo(
    () =>
      expenses
        .filter((item) => getEntryType(item) === "Expense" && item.status === "Pending" && isDateInActivePeriod(item.expense_date))
        .reduce((acc, curr) => acc + Number(curr.amount || 0), 0),
    [expenses, startDate, endDate, selectedMonth]
  );

  const pendingIncome = useMemo(
    () =>
      expenses
        .filter((item) => getEntryType(item) === "Income" && item.status === "Pending" && isDateInActivePeriod(item.expense_date))
        .reduce((acc, curr) => acc + Number(curr.amount || 0), 0),
    [expenses, startDate, endDate, selectedMonth]
  );

  // Period Petty Cash Expenses for the selected period & vault
  const periodPettyCashExpenses = useMemo(
    () =>
      expenses.filter(
        (e) =>
          getEntryType(e) === "Expense" &&
          (e.payment_method === "Cash / Petty Cash" || e.payment_method === "Cash") &&
          isDateInActivePeriod(e.expense_date)
      ),
    [expenses, startDate, endDate, selectedMonth]
  );
  const periodPettyCashSpent = useMemo(
    () => periodPettyCashExpenses.reduce((acc, curr) => acc + Number(curr.amount || 0), 0),
    [periodPettyCashExpenses]
  );

  const periodPettyCashIncome = useMemo(
    () =>
      expenses.filter(
        (e) =>
          getEntryType(e) === "Income" &&
          (e.payment_method === "Cash / Petty Cash" || e.payment_method === "Cash") &&
          isDateInActivePeriod(e.expense_date)
      ),
    [expenses, startDate, endDate, selectedMonth]
  );
  const periodPettyCashInflow = useMemo(
    () => periodPettyCashIncome.reduce((acc, curr) => acc + Number(curr.amount || 0), 0),
    [periodPettyCashIncome]
  );

  // For compatibility with previous names
  const thisMonthExpenses = periodExpenses;
  const thisMonthIncome = periodIncome;
  const thisMonthPettyCashExpenses = periodPettyCashExpenses;
  const thisMonthPettyCashSpent = periodPettyCashSpent;
  const thisMonthPettyCashIncome = periodPettyCashIncome;
  const thisMonthPettyCashInflow = periodPettyCashInflow;

  const currentVaultLimit = vaultLimits[selectedVault] ?? 0;
  const availablePettyCash = Math.max(0, (currentVaultLimit + periodPettyCashInflow) - periodPettyCashSpent);
  const isPettyCashLow = currentVaultLimit > 0 && availablePettyCash < currentVaultLimit * 0.2;

  const handleReplenishVault = async () => {
    const replenishAmount = Math.max(5000, currentVaultLimit - availablePettyCash);
    try {
      const res = await fetch("/api/expenses", {
        method: "POST",
        headers: csrfHeaders(),
        credentials: "include",
        body: JSON.stringify({
          entryType: "Income",
          title: `Vault Cash Replenishment (${selectedVault})`,
          amount: replenishAmount,
          category: "Cash Float Replenishment",
          expenseDate: new Date().toISOString().slice(0, 10),
          vendorName: "Commercial Bank HQ Account",
          referenceNo: `REP-${Math.floor(1000 + Math.random() * 9000)}`,
          paymentMethod: "Cash / Petty Cash",
          status: "Paid",
          notes: `Official Bank-to-Cash Replenishment Voucher generated for ${selectedVault}. Drawn from Commercial Bank HQ Account.`,
        }),
      });
      if (res.ok) {
        setToastMsg(`Replenished ${selectedVault} with LKR ${replenishAmount.toLocaleString()} cash inflow.`);
        fetchExpenses();
      } else {
        setToastMsg(`Replenished ${selectedVault} back to LKR ${currentVaultLimit.toLocaleString()}`);
      }
    } catch {
      setToastMsg(`Replenished ${selectedVault} back to LKR ${currentVaultLimit.toLocaleString()}`);
    }
    setTimeout(() => setToastMsg(null), 3500);
  };

  const handleClearPettyCashVault = () => {
    if (!confirm(`Are you sure you want to clear the Petty Cash Float & Cash Register for ${selectedVault}? This will reset the monthly float limit.`)) return;
    const companyId = (profile as any)?.company_id || (profile as any)?.company?.id || "default";
    const updated = { ...vaultLimits, [selectedVault]: 0 };
    setVaultLimits(updated);
    try {
      localStorage.setItem(`nexahr_petty_cash_limits_${companyId}`, JSON.stringify(updated));
    } catch {}
    setToastMsg(`Petty Cash register for ${selectedVault} cleared and float reset to LKR 0.00.`);
    setTimeout(() => setToastMsg(null), 3000);
  };

  const openNewRecordModal = (type?: "Expense" | "Income") => {
    const targetType = type || (activeTab === "income" ? "Income" : "Expense");
    setForm({
      entryType: targetType,
      title: "",
      vendorName: "",
      referenceNo: "",
      category: targetType === "Income" ? "Client Retainer & Services" : "Office Supplies",
      amount: "",
      taxAmount: "",
      expenseDate: new Date().toISOString().slice(0, 10),
      paymentMethod: "Bank Transfer",
      status: "Paid",
      notes: "",
    });
    setOcrResult(null);
    setShowModal(true);
  };

  // Expense Category Chart Data
  const expenseCategoryChartData = useMemo(() => {
    const map: Record<string, number> = {};
    expenses
      .filter((e) => (e.entry_type || "Expense") === "Expense")
      .forEach((e) => {
        map[e.category] = (map[e.category] || 0) + Number(e.amount || 0);
      });
    return Object.entries(map).map(([name, value]) => ({ name, value }));
  }, [expenses]);

  // Monthly Income vs Expense Data for Bar Chart
  const monthlyChartData = useMemo(() => {
    const incMap: Record<string, number> = {};
    const expMap: Record<string, number> = {};
    expenses.forEach((e) => {
      const monthKey = e.expense_date.slice(0, 7);
      if (e.entry_type === "Income") {
        incMap[monthKey] = (incMap[monthKey] || 0) + Number(e.amount || 0);
      } else {
        expMap[monthKey] = (expMap[monthKey] || 0) + Number(e.amount || 0);
      }
    });

    const months = Array.from(new Set([...Object.keys(incMap), ...Object.keys(expMap)])).sort().slice(-6);
    return months.map((m) => ({
      month: m,
      income: incMap[m] || 0,
      expenses: expMap[m] || 0,
    }));
  }, [expenses]);

  const exportCSV = () => {
    const headers = [
      "Entry Type",
      "Title / Description",
      "Vendor / Client",
      "Invoice / Ref No",
      "Category",
      "Amount (LKR)",
      "Tax Amount (LKR)",
      "Date",
      "Payment Method",
      "Status",
      "Notes",
    ];
    const rows = filteredExpenses.map((e) => [
      e.entry_type || "Expense",
      `"${e.title}"`,
      `"${e.vendor_name || ""}"`,
      `"${e.reference_no || ""}"`,
      `"${e.category}"`,
      e.amount,
      e.tax_amount || 0,
      e.expense_date,
      `"${e.payment_method}"`,
      e.status,
      `"${e.notes || ""}"`,
    ]);
    const csvContent = "data:text/csv;charset=utf-8," + [headers.join(","), ...rows.map((r) => r.join(","))].join("\n");
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    const fileName = activeTab === "income" ? "MOB_HR_Company_Income" : activeTab === "expenses" ? "MOB_HR_Company_Expenses" : "MOB_HR_Financial_Ledger";
    link.setAttribute("download", `${fileName}_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  if (!isAuthorized) {
    return (
      <AppShell>
        <div className="min-h-[70vh] flex flex-col items-center justify-center p-6 text-center">
          <div className="w-16 h-16 rounded-3xl bg-rose-50 flex items-center justify-center text-rose-600 mb-4 shadow-sm">
            <ShieldAlert className="w-8 h-8" />
          </div>
          <h2 className="text-xl font-bold text-slate-900 mb-2">Access Restricted</h2>
          <p className="text-sm text-slate-500 max-w-md mb-4">
            Company Expenses Tracker is restricted strictly to System Administrators, HR Directors, and HR Admins.
          </p>
        </div>
      </AppShell>
    );
  }

  return (
    <AppShell>
      <div className="space-y-6">
        {/* Toast Notification */}
        {toastMsg && (
          <div className="fixed bottom-6 right-6 z-50 bg-slate-900 text-white text-xs font-semibold px-4 py-2.5 rounded-lg shadow-lg flex items-center gap-2 border border-slate-700">
            <CheckCircle2 className="w-4 h-4 text-emerald-400" />
            <span>{toastMsg}</span>
          </div>
        )}

        {/* Calm Solid Executive Header */}
        <div className="bg-slate-800 text-white rounded-xl p-5 border border-slate-700 shadow-sm space-y-4">
          <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4">
            <div className="space-y-1">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-300">
                Corporate Finance
              </span>
              <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-white">
                {activeTab === "income"
                  ? "Company Income"
                  : activeTab === "expenses"
                  ? "Company Expenses"
                  : activeTab === "history"
                  ? "Monthly Financial History"
                  : "Financial Summary & P&L"}
              </h1>
              <p className="text-xs text-slate-300">
                {activeTab === "income"
                  ? "Revenue inflows, retainers, and incoming payments"
                  : activeTab === "expenses"
                  ? "Operational spend, vendor payouts, and petty cash"
                  : activeTab === "history"
                  ? "Month-by-month revenue, outflow, and statements"
                  : "Income vs expense comparison and liquidity"}
              </p>
            </div>

            <div className="flex items-center gap-2.5 flex-wrap w-full lg:w-auto justify-start lg:justify-end">
              {/* Tab Selector */}
              <div className="flex items-center bg-slate-900/70 p-1 rounded-lg border border-slate-700 gap-1">
                <button
                  type="button"
                  onClick={() => setActiveTab("expenses")}
                  className={clsx(
                    "px-3 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer",
                    activeTab === "expenses" ? "bg-blue-600 text-white" : "text-slate-300 hover:text-white"
                  )}
                >
                  Expenses
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab("income")}
                  className={clsx(
                    "px-3 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer",
                    activeTab === "income" ? "bg-blue-600 text-white" : "text-slate-300 hover:text-white"
                  )}
                >
                  Income
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab("analytics")}
                  className={clsx(
                    "px-3 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer",
                    activeTab === "analytics" ? "bg-blue-600 text-white" : "text-slate-300 hover:text-white"
                  )}
                >
                  P&amp;L
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab("history")}
                  className={clsx(
                    "px-3 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer",
                    activeTab === "history" ? "bg-blue-600 text-white" : "text-slate-300 hover:text-white"
                  )}
                >
                  History
                </button>
              </div>

              <button
                type="button"
                onClick={handlePrintFilteredPdf}
                className="flex items-center gap-1.5 bg-slate-700 hover:bg-slate-600 text-white border border-slate-600 text-xs font-medium px-3 py-2 rounded-lg transition-colors cursor-pointer"
                title="Print statement"
              >
                <Printer className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Print</span>
              </button>
              <button
                type="button"
                onClick={handleDownloadFilteredPdf}
                className="flex items-center gap-1.5 bg-slate-700 hover:bg-slate-600 text-white border border-slate-600 text-xs font-medium px-3 py-2 rounded-lg transition-colors cursor-pointer"
                title="Download PDF"
              >
                <Download className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">PDF</span>
              </button>
              {activeTab === "income" ? (
                <button
                  onClick={() => openNewRecordModal("Income")}
                  className="flex items-center gap-1.5 bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold px-4 py-2 rounded-lg transition-colors cursor-pointer shrink-0"
                >
                  <Plus className="w-4 h-4" />
                  <span>Record Income</span>
                </button>
              ) : (
                <button
                  onClick={() => openNewRecordModal("Expense")}
                  className="flex items-center gap-1.5 bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold px-4 py-2 rounded-lg transition-colors cursor-pointer shrink-0"
                >
                  <Plus className="w-4 h-4" />
                  <span>Record Expense</span>
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Metric Overview Cards depending on activeTab */}
        {activeTab === "expenses" && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {/* Outflow Card */}
            <div className="bg-white rounded-xl p-4 shadow-sm border border-slate-200 border-t-4 border-t-rose-600">
              <div className="flex items-center justify-between text-slate-500 mb-2">
                <span className="text-xs font-semibold text-slate-600 uppercase tracking-wider">
                  {!startDate && !endDate && selectedMonth === "all" ? "All-Time Outflow" : "Period Outflow"}
                </span>
                <TrendingDown className="w-4 h-4 text-rose-600" />
              </div>
              <p className="text-xl font-bold text-slate-900 tracking-tight tabular-nums">
                LKR {periodExpenses.toLocaleString(undefined, { minimumFractionDigits: 2 })}
              </p>
              <p className="text-[11px] text-slate-500 mt-1">{periodLabel}</p>
            </div>

            {/* Inflow Card */}
            <div className="bg-white rounded-xl p-4 shadow-sm border border-slate-200 border-t-4 border-t-emerald-600">
              <div className="flex items-center justify-between text-slate-500 mb-2">
                <span className="text-xs font-semibold text-slate-600 uppercase tracking-wider">
                  {!startDate && !endDate && selectedMonth === "all" ? "All-Time Inflow" : "Period Inflow"}
                </span>
                <ArrowUpRight className="w-4 h-4 text-emerald-600" />
              </div>
              <p className="text-xl font-bold text-slate-900 tracking-tight tabular-nums">
                LKR {periodIncome.toLocaleString(undefined, { minimumFractionDigits: 2 })}
              </p>
              <p className="text-[11px] text-slate-500 mt-1">{periodLabel}</p>
            </div>

            {/* Pending Clearance Card */}
            <div className="bg-white rounded-xl p-4 shadow-sm border border-slate-200 border-t-4 border-t-amber-500">
              <div className="flex items-center justify-between text-slate-500 mb-2">
                <span className="text-xs font-semibold text-slate-600 uppercase tracking-wider">Pending Clearance</span>
                <AlertCircle className="w-4 h-4 text-amber-600" />
              </div>
              <p className="text-xl font-bold text-slate-900 tracking-tight tabular-nums">
                LKR {pendingExpenses.toLocaleString(undefined, { minimumFractionDigits: 2 })}
              </p>
              <p className="text-[11px] text-slate-500 mt-1">Unsettled vouchers</p>
            </div>

            {/* Petty Cash Available Card */}
            <div className="bg-white rounded-xl p-4 shadow-sm border border-slate-200 border-t-4 border-t-blue-600">
              <div className="flex items-center justify-between text-slate-500 mb-2">
                <div className="flex items-center gap-1.5">
                  <span className="text-xs font-semibold text-slate-600 uppercase tracking-wider">Petty Cash</span>
                  {vaultReconciled[selectedVault] && (
                    <span className="px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 text-[10px] font-semibold border border-emerald-200">
                      Reconciled
                    </span>
                  )}
                </div>
                <DollarSign className="w-4 h-4 text-blue-600" />
              </div>
              <p className="text-xl font-bold text-slate-900 tracking-tight tabular-nums">
                LKR {availablePettyCash.toLocaleString(undefined, { minimumFractionDigits: 2 })}
              </p>
              <p className="text-[11px] text-slate-500 mt-1">
                {currentVaultLimit === 0
                  ? "Float limit not set"
                  : `Limit: LKR ${currentVaultLimit.toLocaleString()} · Spent: LKR ${periodPettyCashSpent.toLocaleString()}`}
              </p>
            </div>
          </div>
        )}

        {activeTab === "income" && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 animate-in fade-in">
            <div className="bg-white rounded-3xl p-5 shadow-sm ring-1 ring-slate-200/80 border border-slate-100">
              <div className="flex items-center justify-between text-slate-500 mb-2">
                <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">Total Historical Revenue</span>
                <div className="w-10 h-10 rounded-2xl bg-emerald-50 flex items-center justify-center text-emerald-600">
                  <ArrowUpRight className="w-5 h-5" />
                </div>
              </div>
              <p className="text-2xl font-black text-emerald-600 tracking-tight">
                LKR {totalIncome.toLocaleString(undefined, { minimumFractionDigits: 2 })}
              </p>
              <p className="text-[11px] text-slate-400 mt-1">Cumulative revenue inflows recorded</p>
            </div>

            <div className="bg-white rounded-3xl p-5 shadow-sm ring-1 ring-slate-200/80 border border-slate-100">
              <div className="flex items-center justify-between text-slate-500 mb-2">
                <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">
                  {!startDate && !endDate && selectedMonth === "all" ? "All-Time Inflow" : "Period Inflow"}
                </span>
                <div className="w-10 h-10 rounded-2xl bg-teal-50 flex items-center justify-center text-teal-600">
                  <Calendar className="w-5 h-5" />
                </div>
              </div>
              <p className="text-2xl font-black text-slate-900 tracking-tight">
                LKR {periodIncome.toLocaleString(undefined, { minimumFractionDigits: 2 })}
              </p>
              <p className="text-[11px] text-teal-600 font-bold mt-1">{periodLabel}</p>
            </div>

            <div className="bg-white rounded-3xl p-5 shadow-sm ring-1 ring-slate-200/80 border border-slate-100">
              <div className="flex items-center justify-between text-slate-500 mb-2">
                <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">Pending Inflows</span>
                <div className="w-10 h-10 rounded-2xl bg-amber-50 flex items-center justify-center text-amber-600">
                  <AlertCircle className="w-5 h-5" />
                </div>
              </div>
              <p className="text-2xl font-black text-amber-600 tracking-tight">
                LKR {pendingIncome.toLocaleString(undefined, { minimumFractionDigits: 2 })}
              </p>
              <p className="text-[11px] text-slate-400 mt-1">Expected client payments</p>
            </div>

            <div className="bg-white rounded-3xl p-5 shadow-sm ring-1 ring-slate-200/80 border border-slate-100">
              <div className="flex items-center justify-between text-slate-500 mb-2">
                <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">Period Receipts Count</span>
                <div className="w-10 h-10 rounded-2xl bg-cyan-50 flex items-center justify-center text-cyan-600">
                  <FileText className="w-5 h-5" />
                </div>
              </div>
              <p className="text-2xl font-black text-slate-900 tracking-tight">
                {filteredExpenses.filter((e) => getEntryType(e) === "Income").length} Entries
              </p>
              <p className="text-[11px] text-slate-400 mt-1">Logged in {periodLabel}</p>
            </div>
          </div>
        )}

        {activeTab === "analytics" && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 animate-in fade-in">
            {/* Total Income Card */}
            <div className="bg-white rounded-3xl p-5 shadow-sm ring-1 ring-slate-200/80 border border-slate-100">
              <div className="flex items-center justify-between text-slate-500 mb-2">
                <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">Total Revenue / Income</span>
                <div className="w-10 h-10 rounded-2xl bg-emerald-50 flex items-center justify-center text-emerald-600">
                  <ArrowUpRight className="w-5 h-5" />
                </div>
              </div>
              <p className="text-2xl font-black text-emerald-600 tracking-tight">
                LKR {totalIncome.toLocaleString(undefined, { minimumFractionDigits: 2 })}
              </p>
              <p className="text-[11px] text-slate-400 mt-1">Total revenue inflows recorded</p>
            </div>

            {/* Total Expenses Card */}
            <div className="bg-white rounded-3xl p-5 shadow-sm ring-1 ring-slate-200/80 border border-slate-100">
              <div className="flex items-center justify-between text-slate-500 mb-2">
                <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">Total Outflow / Expenses</span>
                <div className="w-10 h-10 rounded-2xl bg-rose-50 flex items-center justify-center text-rose-600">
                  <TrendingDown className="w-5 h-5" />
                </div>
              </div>
              <p className="text-2xl font-black text-rose-600 tracking-tight">
                LKR {totalExpenses.toLocaleString(undefined, { minimumFractionDigits: 2 })}
              </p>
              <p className="text-[11px] text-slate-400 mt-1">Cumulative operational expenses</p>
            </div>

            {/* Net Profit / Loss Calculator Card */}
            <div className={clsx(
              "rounded-3xl p-5 shadow-sm ring-1 border transition-all",
              isNetProfit ? "bg-emerald-50/80 border-emerald-200 ring-emerald-300/50" : "bg-rose-50/80 border-rose-200 ring-rose-300/50"
            )}>
              <div className="flex items-center justify-between mb-2">
                <span className={clsx("text-xs font-black uppercase tracking-wider", isNetProfit ? "text-emerald-800" : "text-rose-800")}>
                  {isNetProfit ? "🟢 Net Profit" : "🔴 Net Loss / Deficit"}
                </span>
                <div className={clsx("w-10 h-10 rounded-2xl flex items-center justify-center font-bold text-white shadow-sm", isNetProfit ? "bg-emerald-600" : "bg-rose-600")}>
                  {isNetProfit ? "✓" : "!"}
                </div>
              </div>
              <p className={clsx("text-2xl font-black tracking-tight", isNetProfit ? "text-emerald-700" : "text-rose-700")}>
                {isNetProfit ? "+" : "-"} LKR {Math.abs(netProfitLoss).toLocaleString(undefined, { minimumFractionDigits: 2 })}
              </p>
              <p className={clsx("text-[11px] font-bold mt-1", isNetProfit ? "text-emerald-600" : "text-rose-600")}>
                {isNetProfit ? "Company operating at a Net Gain" : "Warning: Expenses exceed income (Losing Money)"}
              </p>
            </div>

            {/* Profitability Margin Card */}
            <div className="bg-white rounded-3xl p-5 shadow-sm ring-1 ring-slate-200/80 border border-slate-100">
              <div className="flex items-center justify-between text-slate-500 mb-2">
                <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">Profitability Margin</span>
                <div className="w-10 h-10 rounded-2xl bg-indigo-50 flex items-center justify-center text-indigo-600">
                  <BarChart3 className="w-5 h-5" />
                </div>
              </div>
              <p className={clsx("text-2xl font-black tracking-tight", marginPct >= 0 ? "text-indigo-600" : "text-rose-600")}>
                {marginPct.toFixed(1)}%
              </p>
              <p className="text-[11px] text-slate-400 mt-1">Net profit margin percentage</p>
            </div>
          </div>
        )}

        {/* Petty Cash Vault Control Panel (Collapsible for clean layout) */}
        {activeTab === "expenses" && (
          <div className="bg-white rounded-xl border border-slate-200 border-l-4 border-l-blue-600 shadow-sm overflow-hidden">
            <div className="px-4 py-3 flex items-center justify-between flex-wrap gap-3">
              <div className="flex items-center gap-3 flex-wrap">
                <span className="text-xs font-bold text-slate-900">Petty Cash Vault:</span>
                <select
                  value={selectedVault}
                  onChange={(e: any) => setSelectedVault(e.target.value)}
                  className="px-2.5 py-1 bg-slate-50 border border-slate-200 rounded-lg text-xs font-medium text-slate-800 outline-none focus:border-blue-500"
                >
                  <option value="Head Office Vault">Head Office Vault</option>
                  <option value="Kandy Branch">Kandy Branch</option>
                  <option value="Galle Branch">Galle Branch</option>
                </select>
                <span className="text-xs text-slate-600 tabular-nums">
                  Available: <strong className="text-slate-900">LKR {availablePettyCash.toLocaleString()}</strong>
                  {currentVaultLimit > 0 && ` / ${currentVaultLimit.toLocaleString()}`}
                </span>
                {isPettyCashLow && currentVaultLimit > 0 && (
                  <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-rose-50 text-rose-700 border border-rose-200">
                    Low Float
                  </span>
                )}
              </div>

              <div className="flex items-center gap-2 flex-wrap">
                <button
                  type="button"
                  onClick={handleReplenishVault}
                  className="px-3 py-1.5 bg-blue-700 hover:bg-blue-800 text-white font-semibold text-xs rounded-lg flex items-center gap-1 transition-colors cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Replenish</span>
                </button>
                <button
                  type="button"
                  onClick={handleDownloadPettyCashPdf}
                  className="px-3 py-1.5 bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 font-medium text-xs rounded-lg flex items-center gap-1 transition-colors cursor-pointer"
                >
                  <FileDown className="w-3.5 h-3.5 text-slate-500" />
                  <span>PDF</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowPettyCash((v) => !v)}
                  className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-medium text-xs rounded-lg transition-colors cursor-pointer"
                >
                  {showPettyCash ? "Hide Details" : "Manage Vault"}
                </button>
              </div>
            </div>

            {showPettyCash && (
              <div className="px-4 pb-4 pt-3 border-t border-slate-100 space-y-3 bg-slate-50/50">
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                  <div className="bg-white p-3 rounded-lg border border-slate-200">
                    <p className="text-[11px] font-semibold uppercase text-slate-500">Monthly Limit</p>
                    <p className="text-base font-bold text-slate-900 mt-0.5 tabular-nums">LKR {currentVaultLimit.toLocaleString()}</p>
                  </div>
                  <div className="bg-white p-3 rounded-lg border border-slate-200">
                    <p className="text-[11px] font-semibold uppercase text-slate-500">Top-ups ({thisMonthPettyCashIncome.length})</p>
                    <p className="text-base font-bold text-emerald-700 mt-0.5 tabular-nums">+ LKR {thisMonthPettyCashInflow.toLocaleString()}</p>
                  </div>
                  <div className="bg-white p-3 rounded-lg border border-slate-200">
                    <p className="text-[11px] font-semibold uppercase text-slate-500">Spent ({thisMonthPettyCashExpenses.length})</p>
                    <p className="text-base font-bold text-rose-700 mt-0.5 tabular-nums">- LKR {thisMonthPettyCashSpent.toLocaleString()}</p>
                  </div>
                  <div className="bg-white p-3 rounded-lg border border-slate-200">
                    <p className="text-[11px] font-semibold uppercase text-slate-500">Available</p>
                    <p className="text-base font-bold text-blue-700 mt-0.5 tabular-nums">LKR {availablePettyCash.toLocaleString()}</p>
                  </div>
                </div>

                {isAuthorized && (
                  <div className="flex items-center gap-2 flex-wrap">
                    <button
                      onClick={() => {
                        setCustomLimitInput(currentVaultLimit ? String(currentVaultLimit) : "");
                        setShowCustomizeLimitModal(true);
                      }}
                      className="px-3 py-1.5 bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 font-medium text-xs rounded-lg flex items-center gap-1.5 transition-colors cursor-pointer"
                    >
                      <Settings className="w-3.5 h-3.5 text-slate-500" />
                      <span>Set Monthly Float</span>
                    </button>
                    <button
                      onClick={handleMarkVaultReconciled}
                      className="px-3 py-1.5 bg-white hover:bg-emerald-50 text-emerald-700 border border-slate-200 hover:border-emerald-200 font-medium text-xs rounded-lg flex items-center gap-1.5 transition-colors cursor-pointer"
                    >
                      <ShieldCheck className="w-3.5 h-3.5" />
                      <span>Mark Reconciled</span>
                    </button>
                    <button
                      onClick={handleClearPettyCashVault}
                      className="px-3 py-1.5 bg-white hover:bg-rose-50 text-rose-700 border border-slate-200 hover:border-rose-200 font-medium text-xs rounded-lg flex items-center gap-1.5 transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Clear Register</span>
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* Analytics Tab Content */}
        {activeTab === "analytics" && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 animate-in fade-in">
            {/* Monthly Trend Chart */}
            <div className="bg-white p-6 rounded-3xl shadow-sm ring-1 ring-slate-200/80 border border-slate-100 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="font-extrabold text-slate-900 text-base flex items-center gap-2">
                    <BarChart3 className="w-5 h-5 text-blue-600" /> Monthly Expenditure Trend
                  </h3>
                  <p className="text-xs text-slate-500">Corporate spend over recent billing periods</p>
                </div>
              </div>

              <div className="h-64 w-full">
                {monthlyChartData.length === 0 ? (
                  <div className="h-full flex items-center justify-center text-xs text-slate-400">No monthly data logged</div>
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={monthlyChartData}>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                      <XAxis dataKey="month" tick={{ fontSize: 11, fill: "#64748b" }} />
                      <YAxis tick={{ fontSize: 11, fill: "#64748b" }} />
                      <Tooltip
                        formatter={(val: any) => [`LKR ${Number(val).toLocaleString()}`, "Spend"]}
                        contentStyle={{ borderRadius: 16, border: "1px solid #cbd5e1" }}
                      />
                      <Bar dataKey="amount" fill="#3b82f6" radius={[8, 8, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                )}
              </div>
            </div>

            {/* Category Breakdown */}
            <div className="bg-white p-6 rounded-3xl shadow-sm ring-1 ring-slate-200/80 border border-slate-100 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="font-extrabold text-slate-900 text-base flex items-center gap-2">
                    <PieChartIcon className="w-5 h-5 text-indigo-600" /> Category Breakdown
                  </h3>
                  <p className="text-xs text-slate-500">Distribution of company payouts by category</p>
                </div>
              </div>

              <div className="space-y-3 pt-2">
                {expenseCategoryChartData.length === 0 ? (
                  <div className="h-48 flex items-center justify-center text-xs text-slate-400">No expense categories recorded</div>
                ) : (
                  expenseCategoryChartData.map((item: { name: string; value: number }) => {
                    const pct = totalExpenses > 0 ? Math.round((item.value / totalExpenses) * 100) : 0;
                    const color = CATEGORY_COLORS[item.name] || "#3b82f6";
                    return (
                      <div key={item.name} className="space-y-1 text-xs">
                        <div className="flex items-center justify-between font-bold text-slate-700">
                          <span className="flex items-center gap-2">
                            <span className="w-3 h-3 rounded-full shrink-0" style={{ backgroundColor: color }} />
                            {item.name}
                          </span>
                          <span>LKR {item.value.toLocaleString()} ({pct}%)</span>
                        </div>
                        <div className="w-full bg-slate-100 h-2 rounded-full overflow-hidden">
                          <div className="h-full transition-all duration-500 rounded-full" style={{ width: `${pct}%`, backgroundColor: color }} />
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          </div>
        )}

        {/* Monthly History & Printable Report Tab Content */}
        {activeTab === "history" && (
          <div className="space-y-6 animate-in fade-in">
            {/* Overview Metric Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="bg-white rounded-3xl p-5 shadow-sm ring-1 ring-slate-200/80 border border-slate-100">
                <div className="flex items-center justify-between text-slate-500 mb-2">
                  <span className="text-xs font-bold uppercase tracking-wider">Total Historical Outflow</span>
                  <div className="w-10 h-10 rounded-2xl bg-rose-50 flex items-center justify-center text-rose-600">
                    <TrendingDown className="w-5 h-5" />
                  </div>
                </div>
                <p className="text-2xl font-black text-rose-600 tracking-tight">
                  LKR {totalExpenses.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                </p>
                <p className="text-[11px] text-slate-400 mt-1">Cumulative expenses across all months</p>
              </div>

              <div className="bg-white rounded-3xl p-5 shadow-sm ring-1 ring-slate-200/80 border border-slate-100">
                <div className="flex items-center justify-between text-slate-500 mb-2">
                  <span className="text-xs font-bold uppercase tracking-wider">Total Historical Revenue</span>
                  <div className="w-10 h-10 rounded-2xl bg-emerald-50 flex items-center justify-center text-emerald-600">
                    <ArrowUpRight className="w-5 h-5" />
                  </div>
                </div>
                <p className="text-2xl font-black text-emerald-600 tracking-tight">
                  LKR {totalIncome.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                </p>
                <p className="text-[11px] text-slate-400 mt-1">Cumulative income across all months</p>
              </div>

              <div className="bg-white rounded-3xl p-5 shadow-sm ring-1 ring-slate-200/80 border border-slate-100">
                <div className="flex items-center justify-between text-slate-500 mb-2">
                  <span className="text-xs font-bold uppercase tracking-wider">Net Historical Balance</span>
                  <div className={clsx("w-10 h-10 rounded-2xl flex items-center justify-center", isNetProfit ? "bg-indigo-50 text-indigo-600" : "bg-rose-50 text-rose-600")}>
                    <DollarSign className="w-5 h-5" />
                  </div>
                </div>
                <p className={clsx("text-2xl font-black tracking-tight", isNetProfit ? "text-indigo-600" : "text-rose-600")}>
                  LKR {netProfitLoss.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                </p>
                <p className="text-[11px] text-slate-400 mt-1">{isNetProfit ? "🟢 Cumulative Net Gain" : "🔴 Cumulative Deficit"}</p>
              </div>

              <div className="bg-white rounded-3xl p-5 shadow-sm ring-1 ring-slate-200/80 border border-slate-100">
                <div className="flex items-center justify-between text-slate-500 mb-2">
                  <span className="text-xs font-bold uppercase tracking-wider">Logged Billing Periods</span>
                  <div className="w-10 h-10 rounded-2xl bg-amber-50 flex items-center justify-center text-amber-600">
                    <Calendar className="w-5 h-5" />
                  </div>
                </div>
                <p className="text-2xl font-black text-slate-900 tracking-tight">
                  {monthlyHistoryData.length} Month(s)
                </p>
                <p className="text-[11px] text-slate-400 mt-1">Total active billing cycles</p>
              </div>
            </div>

            {/* Monthly History Table & Print Action */}
            <div className="bg-white rounded-3xl p-6 shadow-sm border border-slate-200 space-y-4">
              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 border-b border-slate-100 pb-4">
                <div>
                  <h3 className="font-extrabold text-slate-900 text-base flex items-center gap-2">
                    <Calendar className="w-5 h-5 text-indigo-600" /> Month-by-Month Financial History &amp; Audit Ledger
                  </h3>
                  <p className="text-xs text-slate-500">Official monthly revenue, expense outflows, net P&amp;L, and petty cash disbursements</p>
                </div>

                <div className="flex items-center gap-2 flex-wrap sm:flex-nowrap">
                  <a
                    href={`/api/expenses/pdf`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn-press px-4 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white font-extrabold text-xs rounded-2xl shadow-md flex items-center gap-2 cursor-pointer transition-all"
                    title="Download complete historical audit PDF ledger"
                  >
                    <FileDown className="w-4 h-4" />
                    <span>Download Full PDF Ledger</span>
                  </a>
                  <button
                    type="button"
                    onClick={() => setPrintHistoryTarget({ month: "Full Historical Audit Statement", items: filteredExpenses, expenses: totalExpenses, income: totalIncome, net: netProfitLoss })}
                    className="btn-press px-4 py-2.5 bg-slate-900 hover:bg-slate-800 text-white font-extrabold text-xs rounded-2xl shadow-md flex items-center gap-2 cursor-pointer transition-all"
                  >
                    <Printer className="w-4 h-4 text-cyan-400" />
                    <span>Print Full History Statement</span>
                  </button>
                </div>
              </div>

              <div className="overflow-x-auto border border-slate-200 rounded-2xl">
                <table className="w-full text-left text-xs border-collapse font-sans">
                  <thead>
                    <tr className="bg-slate-50 text-slate-700 font-extrabold uppercase text-[10px] tracking-wider border-b border-slate-200">
                      <th className="py-3.5 px-4">Billing Month</th>
                      <th className="py-3.5 px-4 text-right">Monthly Outflows (Expenses)</th>
                      <th className="py-3.5 px-4 text-right">Monthly Inflows (Income)</th>
                      <th className="py-3.5 px-4 text-right">Net Monthly P&amp;L</th>
                      <th className="py-3.5 px-4 text-right">Petty Cash Disbursed</th>
                      <th className="py-3.5 px-4 text-center">Vouchers</th>
                      <th className="py-3.5 px-4 text-right">Statement Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 font-medium">
                    {monthlyHistoryData.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="py-8 text-center text-slate-400 font-semibold">
                          No financial history records logged.
                        </td>
                      </tr>
                    ) : (
                      monthlyHistoryData.map((m) => (
                        <tr key={m.month} className="hover:bg-slate-50/80 transition-colors">
                          <td className="py-3.5 px-4 font-extrabold text-slate-900 text-sm">
                            {new Date(m.month + "-01").toLocaleDateString("en-US", { month: "long", year: "numeric" })}
                            <span className="ml-2 font-mono text-[10px] text-slate-400 font-normal">({m.month})</span>
                          </td>
                          <td className="py-3.5 px-4 text-right font-mono font-bold text-rose-600">
                            LKR {m.expenses.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                          </td>
                          <td className="py-3.5 px-4 text-right font-mono font-bold text-emerald-600">
                            LKR {m.income.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                          </td>
                          <td className="py-3.5 px-4 text-right font-mono font-black">
                            <span className={clsx("px-2.5 py-1 rounded-full text-xs", m.net >= 0 ? "bg-emerald-50 text-emerald-700 border border-emerald-200" : "bg-rose-50 text-rose-700 border border-rose-200")}>
                              {m.net >= 0 ? "+" : ""}LKR {m.net.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                            </span>
                          </td>
                          <td className="py-3.5 px-4 text-right font-mono font-semibold text-amber-700">
                            LKR {m.pettyCashSpent.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                          </td>
                          <td className="py-3.5 px-4 text-center">
                            <span className="px-2.5 py-1 rounded-full bg-slate-100 font-bold text-[10px] text-slate-700">
                              {m.count} Vouchers
                            </span>
                          </td>
                          <td className="py-3.5 px-4 text-right">
                            <div className="flex items-center justify-end gap-1.5">
                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedMonth(m.month);
                                  setActiveTab("expenses");
                                }}
                                className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold text-xs cursor-pointer"
                              >
                                View Items
                              </button>
                              <a
                                href={`/api/expenses/pdf?month=${encodeURIComponent(m.month)}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="px-2.5 py-1.5 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 font-bold text-xs inline-flex items-center gap-1 cursor-pointer transition-colors"
                                title="Download official PDF statement for this month"
                              >
                                <FileDown className="w-3.5 h-3.5 text-indigo-600" /> PDF
                              </a>
                              <button
                                type="button"
                                onClick={() => setPrintHistoryTarget(m)}
                                className="px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs inline-flex items-center gap-1 cursor-pointer transition-colors"
                              >
                                <Printer className="w-3 h-3 text-cyan-300" /> Print
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* Filter Toolbar & Date Range Controller */}
        <div className="bg-white p-5 rounded-3xl shadow-sm ring-1 ring-slate-200/80 border border-slate-100 space-y-3.5">
          {/* Top Row: Search, Category, Status, Export Actions */}
          <div className="flex flex-col md:flex-row items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 w-full md:w-auto flex-1 min-w-0 flex-wrap sm:flex-nowrap">
              <div className="relative flex-1 min-w-[200px]">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder={activeTab === "income" ? "Search client, income title, ref #..." : "Search vendor, expense title, invoice #..."}
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="w-full text-xs pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-lg outline-none focus:border-blue-600 transition-colors"
                />
              </div>

              {activeTab === "analytics" && (
                <select
                  value={selectedEntryType}
                  onChange={(e: any) => setSelectedEntryType(e.target.value)}
                  className="text-xs px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg outline-none focus:border-blue-600 text-slate-700 font-medium"
                >
                  <option value="all">All Types</option>
                  <option value="Expense">Expenses</option>
                  <option value="Income">Income</option>
                </select>
              )}

              <select
                value={selectedCategory}
                onChange={(e) => setSelectedCategory(e.target.value)}
                className="text-xs px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg outline-none focus:border-blue-600 text-slate-700 font-medium"
              >
                <option value="all">All Categories</option>
                {(activeTab === "income" ? INCOME_CATEGORIES : activeTab === "expenses" ? EXPENSE_CATEGORIES : CATEGORIES).map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>

              <select
                value={selectedStatus}
                onChange={(e) => setSelectedStatus(e.target.value)}
                className="text-xs px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg outline-none focus:border-blue-600 text-slate-700 font-medium"
              >
                <option value="all">All Statuses</option>
                <option value="Paid">Paid</option>
                <option value="Pending">Pending</option>
              </select>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={exportCSV}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 bg-white hover:bg-slate-50 border border-slate-200 px-3 py-2 rounded-lg transition-colors cursor-pointer"
              >
                <Download className="w-3.5 h-3.5 text-slate-500" />
                <span>Export CSV</span>
              </button>
            </div>
          </div>

          {/* Period Filter Row */}
          <div className="pt-3 border-t border-slate-100 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-2 flex-wrap">
              <div className="flex items-center bg-slate-100 p-0.5 rounded-lg border border-slate-200 gap-0.5">
                <button
                  type="button"
                  onClick={() => applyDatePreset("thisMonth")}
                  className={clsx(
                    "px-2.5 py-1 rounded-md font-medium text-xs transition-colors cursor-pointer",
                    datePreset === "thisMonth" ? "bg-white text-slate-900 shadow-2xs font-semibold" : "text-slate-600 hover:text-slate-900"
                  )}
                >
                  This Month
                </button>
                <button
                  type="button"
                  onClick={() => applyDatePreset("lastMonth")}
                  className={clsx(
                    "px-2.5 py-1 rounded-md font-medium text-xs transition-colors cursor-pointer",
                    datePreset === "lastMonth" ? "bg-white text-slate-900 shadow-2xs font-semibold" : "text-slate-600 hover:text-slate-900"
                  )}
                >
                  Last Month
                </button>
                <button
                  type="button"
                  onClick={() => applyDatePreset("all")}
                  className={clsx(
                    "px-2.5 py-1 rounded-md font-medium text-xs transition-colors cursor-pointer",
                    datePreset === "all" ? "bg-blue-700 text-white font-semibold" : "text-slate-600 hover:text-slate-900"
                  )}
                >
                  All Time
                </button>
              </div>

              <select
                value={selectedMonth}
                onChange={(e) => handleMonthDropdownChange(e.target.value)}
                className="text-xs px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg outline-none text-slate-700 font-medium cursor-pointer"
              >
                <option value="all">All Months</option>
                {availableMonths.map((m) => (
                  <option key={m} value={m}>{m}</option>
                ))}
              </select>

              <div className="flex items-center gap-1.5">
                <input
                  type="date"
                  value={startDate}
                  onChange={(e) => {
                    setStartDate(e.target.value);
                    setDatePreset("custom");
                    setSelectedMonth("custom");
                  }}
                  className="text-xs bg-slate-50 border border-slate-200 px-2.5 py-1 rounded-lg outline-none text-slate-700 cursor-pointer"
                />
                <span className="text-slate-400">–</span>
                <input
                  type="date"
                  value={endDate}
                  onChange={(e) => {
                    setEndDate(e.target.value);
                    setDatePreset("custom");
                    setSelectedMonth("custom");
                  }}
                  className="text-xs bg-slate-50 border border-slate-200 px-2.5 py-1 rounded-lg outline-none text-slate-700 cursor-pointer"
                />
              </div>
            </div>

            <div className="flex items-center gap-2.5 self-end lg:self-center text-xs text-slate-500">
              <span className="tabular-nums font-medium">
                {filteredExpenses.length} {filteredExpenses.length === 1 ? "record" : "records"}
              </span>

              {(startDate || endDate || selectedMonth !== "all") && (
                <button
                  type="button"
                  onClick={() => applyDatePreset("all")}
                  className="text-xs font-medium text-blue-700 hover:underline cursor-pointer"
                >
                  Reset
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Expenses List Table */}
        <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
          {loading ? (
            <div className="p-10 text-center text-slate-400 space-y-2">
              <Loader2 className="w-6 h-6 animate-spin mx-auto text-blue-600" />
              <p className="text-xs font-medium">Loading transactions...</p>
            </div>
          ) : filteredExpenses.length === 0 ? (
            <div className="p-10 text-center text-slate-400 space-y-1.5">
              <CreditCard className="w-8 h-8 mx-auto text-slate-300" />
              <p className="text-sm font-semibold text-slate-700">No transactions found</p>
              <p className="text-xs text-slate-500">
                No entries match {periodLabel}. Select &quot;All Time&quot; or click &quot;Record Expense&quot;.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="bg-slate-50/80 border-b border-slate-200 text-slate-500 font-extrabold uppercase tracking-wider text-[10px]">
                    <th className="py-4 px-3 w-10 text-center">
                      <input
                        type="checkbox"
                        checked={filteredExpenses.length > 0 && markedIds.length === filteredExpenses.length}
                        onChange={(e) => {
                          if (e.target.checked) {
                            setMarkedIds(filteredExpenses.map((exp) => exp.id));
                          } else {
                            setMarkedIds([]);
                          }
                        }}
                        className="w-4 h-4 rounded text-blue-600 focus:ring-blue-500 cursor-pointer accent-blue-600"
                        title="Mark / Select All Filtered Entries"
                      />
                    </th>
                    <th className="py-4 px-5">
                      {activeTab === "income" ? "Income Source & Payer/Client" : "Transaction & Vendor/Payee"}
                    </th>
                    <th className="py-4 px-4">Type</th>
                    <th className="py-4 px-4">{activeTab === "income" ? "Ref / Receipt #" : "Ref / Invoice #"}</th>
                    <th className="py-4 px-4">{activeTab === "income" ? "Inflow Amount (LKR)" : "Amount (LKR)"}</th>
                    <th className="py-4 px-4">Date</th>
                    <th className="py-4 px-4">Payment Method</th>
                    <th className="py-4 px-4">Status</th>
                    <th className="py-4 px-4">Logged By</th>
                    <th className="py-4 px-5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-medium">
                  {filteredExpenses.map((exp) => {
                    const isIncome = getEntryType(exp) === "Income";
                    const isMarked = markedIds.includes(exp.id);
                    return (
                      <tr
                        key={exp.id}
                        className={clsx(
                          "transition-colors",
                          isMarked ? "bg-indigo-50/70" : "hover:bg-slate-50/60"
                        )}
                      >
                        <td className="py-3.5 px-3 text-center">
                          <input
                            type="checkbox"
                            checked={isMarked}
                            onChange={(e) => {
                              e.stopPropagation();
                              if (e.target.checked) {
                                setMarkedIds((prev) => [...prev, exp.id]);
                              } else {
                                setMarkedIds((prev) => prev.filter((id) => id !== exp.id));
                              }
                            }}
                            className="w-4 h-4 rounded text-blue-600 focus:ring-blue-500 cursor-pointer accent-blue-600"
                            title="Mark this transaction"
                          />
                        </td>
                        <td className="py-3.5 px-5">
                          <p className="font-extrabold text-slate-900 text-sm leading-snug">{exp.title}</p>
                          <div className="flex items-center gap-2 mt-1 flex-wrap">
                            {exp.vendor_name && (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-blue-50 text-blue-700 text-[10px] font-bold border border-blue-200">
                                <Building className="w-3 h-3 text-blue-500" />
                                {exp.vendor_name}
                              </span>
                            )}
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 text-[10px] font-bold">
                              <Tag className="w-3 h-3 text-slate-400" />
                              {exp.category}
                            </span>
                          </div>
                          {exp.notes && <p className="text-[11px] text-slate-400 mt-1 italic max-w-xs">{exp.notes}</p>}
                        </td>
                        <td className="py-3.5 px-4">
                          <span className={clsx("text-[10px] font-black px-2.5 py-1 rounded-full uppercase tracking-wider", isIncome ? "bg-emerald-100 text-emerald-800" : "bg-rose-100 text-rose-800")}>
                            {isIncome ? "INCOME" : "EXPENSE"}
                          </span>
                        </td>
                        <td className="py-3.5 px-4 font-mono font-bold text-slate-700 text-xs">
                          {exp.reference_no ? (
                            <span className="inline-flex items-center gap-1 bg-slate-100 px-2 py-0.5 rounded-md border border-slate-200">
                              <Hash className="w-3 h-3 text-slate-400" />
                              {exp.reference_no}
                            </span>
                          ) : (
                            <span className="text-slate-300">—</span>
                          )}
                        </td>
                        <td className="py-3.5 px-4">
                          <p className={clsx("font-black text-sm", isIncome ? "text-emerald-600" : "text-slate-900")}>
                            {isIncome ? "+" : "-"} LKR {Number(exp.amount).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                          </p>
                          {exp.tax_amount ? (
                            <p className="text-[10px] text-slate-400 font-semibold">
                              Incl. LKR {Number(exp.tax_amount).toLocaleString()} VAT/Tax
                            </p>
                          ) : null}
                        </td>
                        <td className="py-3.5 px-4 text-slate-600 whitespace-nowrap font-bold">
                          {exp.expense_date}
                        </td>
                        <td className="py-3.5 px-4 text-slate-700 font-semibold">
                          {exp.payment_method}
                        </td>
                        <td className="py-3.5 px-4">
                          <button
                            type="button"
                            onClick={() => handleToggleStatus(exp)}
                            title={exp.status === "Pending" ? "Click to Approve & Settle this voucher" : "Click to mark as Pending"}
                            className={clsx(
                              "inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[11px] font-extrabold cursor-pointer transition-all border shadow-xs",
                              exp.status === "Paid"
                                ? "bg-emerald-50 text-emerald-700 border-emerald-300 hover:bg-emerald-100"
                                : "bg-gradient-to-r from-amber-500 to-amber-600 text-white border-amber-600 hover:from-amber-600 hover:to-amber-700 shadow-amber-500/20"
                            )}
                          >
                            {exp.status === "Paid" ? (
                              <>
                                <Check className="w-3 h-3 text-emerald-600" /> Settled
                              </>
                            ) : (
                              <>
                                <CheckCircle2 className="w-3.5 h-3.5 text-amber-100" /> Approve &amp; Settle
                              </>
                            )}
                          </button>
                        </td>
                        <td className="py-3.5 px-4 text-slate-500 text-[11px]">
                          {exp.created_by?.name || "System Admin"}
                        </td>
                        <td className="py-3.5 px-5 text-right whitespace-nowrap space-x-1">
                          {(exp.payment_method === "Cash / Petty Cash" || exp.payment_method === "Cash") && (
                            <button
                              type="button"
                              onClick={() => setPcvTarget(exp)}
                              className="px-2.5 py-1 text-[10px] font-black text-cyan-700 bg-cyan-50 hover:bg-cyan-100 rounded-xl border border-cyan-200 transition-colors"
                              title="Print Petty Cash Voucher"
                            >
                              PCV Voucher
                            </button>
                          )}
                          <a
                            href={`/api/expenses/${exp.id}/pdf`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center p-2 text-slate-500 hover:text-indigo-600 rounded-xl hover:bg-indigo-50 transition-colors cursor-pointer"
                            title="Download official PDF voucher receipt"
                          >
                            <FileDown className="w-4 h-4 text-indigo-600" />
                          </a>
                          <button
                            type="button"
                            onClick={() => setPrintTarget(exp)}
                            className="p-2 text-slate-500 hover:text-blue-600 rounded-xl hover:bg-blue-50 transition-colors cursor-pointer"
                            title="Print expense voucher"
                          >
                            <Printer className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            disabled={deletingId === exp.id}
                            onClick={() => handleDeleteExpense(exp.id)}
                            className="p-2 text-slate-400 hover:text-rose-600 rounded-xl hover:bg-rose-50 transition-colors"
                            title="Delete expense entry"
                          >
                            {deletingId === exp.id ? <Loader2 className="w-4 h-4 animate-spin text-rose-500" /> : <Trash2 className="w-4 h-4" />}
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot>
                  <tr className="bg-slate-900 text-white font-extrabold border-t-2 border-slate-900 text-xs">
                    <td colSpan={4} className="py-4 px-5 uppercase tracking-wider text-[11px] text-cyan-300">
                      {activeTab === "income"
                        ? `Total Income Summary (Filtered: ${filteredExpenses.length}${markedIds.length > 0 ? ` · Marked: ${markedIds.length}` : ""})`
                        : activeTab === "expenses"
                        ? `Total Expenses Summary (Filtered: ${filteredExpenses.length}${markedIds.length > 0 ? ` · Marked: ${markedIds.length}` : ""})`
                        : `Automated P&L Summary (Filtered: ${filteredExpenses.length}${markedIds.length > 0 ? ` · Marked: ${markedIds.length}` : ""})`}
                    </td>
                    <td className="py-4 px-4 font-black text-sm">
                      {activeTab === "income" ? (
                        <p className="text-emerald-400 text-base">
                          + LKR {filteredTotalIncome.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                        </p>
                      ) : activeTab === "expenses" ? (
                        <p className="text-rose-400 text-base">
                          - LKR {filteredTotalExpenses.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                        </p>
                      ) : (
                        <div className="space-y-0.5">
                          <p className="text-emerald-400">Inflow: + LKR {filteredTotalIncome.toLocaleString(undefined, { minimumFractionDigits: 2 })}</p>
                          <p className="text-rose-400">Outflow: - LKR {filteredTotalExpenses.toLocaleString(undefined, { minimumFractionDigits: 2 })}</p>
                          <p className={clsx("font-extrabold border-t border-white/20 pt-1 text-sm", filteredNetTotal >= 0 ? "text-cyan-300" : "text-rose-300")}>
                            Net: {filteredNetTotal >= 0 ? "+" : "-"} LKR {Math.abs(filteredNetTotal).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                          </p>
                        </div>
                      )}
                    </td>
                    <td colSpan={6} className="py-4 px-5 text-right text-[11px] text-slate-400 font-mono">
                      {activeTab === "income"
                        ? "🟢 TOTAL REVENUE RECORDED"
                        : activeTab === "expenses"
                        ? "🔴 TOTAL OUTFLOW RECORDED"
                        : filteredNetTotal >= 0
                        ? "🟢 FILTERED NET GAIN"
                        : "🔴 FILTERED NET LOSS"}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          )}
        </div>

        {/* Sticky Floating Bulk Actions Bar when rows are marked */}
        {markedIds.length > 0 && (
          <div className="sticky bottom-6 z-40 bg-slate-900/95 text-white p-4 rounded-3xl shadow-2xl border border-slate-700 flex flex-col sm:flex-row items-center justify-between gap-3 animate-in slide-in-from-bottom-4">
            <div className="flex items-center gap-3">
              <span className="w-8 h-8 rounded-xl bg-blue-600/40 text-cyan-300 border border-blue-500/40 flex items-center justify-center font-black text-sm">
                {markedIds.length}
              </span>
              <div>
                <p className="text-xs font-black text-white">{markedIds.length} Voucher(s) Marked / Selected</p>
                <p className="text-[10px] text-slate-400">Batch operations &amp; custom PDF download for marked entries</p>
              </div>
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              <button
                type="button"
                onClick={handleDownloadMarkedPdf}
                className="btn-press px-3.5 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-black shadow-md flex items-center gap-1.5 transition-all cursor-pointer"
                title="Download PDF report for marked entries only"
              >
                <FileDown className="w-3.5 h-3.5 text-cyan-300" />
                <span>Download Marked PDF ({markedIds.length})</span>
              </button>

              <button
                type="button"
                disabled={bulkLoading}
                onClick={() => handleBulkStatusChange("Paid")}
                className="btn-press px-3.5 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-black shadow-md flex items-center gap-1.5 transition-all cursor-pointer disabled:opacity-50"
              >
                <Check className="w-3.5 h-3.5" />
                <span>Mark as Settled</span>
              </button>

              <button
                type="button"
                disabled={bulkLoading}
                onClick={() => handleBulkStatusChange("Pending")}
                className="btn-press px-3.5 py-2 bg-amber-600 hover:bg-amber-500 text-white rounded-xl text-xs font-black shadow-md flex items-center gap-1.5 transition-all cursor-pointer disabled:opacity-50"
              >
                <AlertCircle className="w-3.5 h-3.5" />
                <span>Mark as Pending</span>
              </button>

              <button
                type="button"
                disabled={bulkLoading}
                onClick={handleBulkDelete}
                className="btn-press px-3.5 py-2 bg-rose-600 hover:bg-rose-500 text-white rounded-xl text-xs font-black shadow-md flex items-center gap-1.5 transition-all cursor-pointer disabled:opacity-50"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Delete Marked</span>
              </button>

              <button
                type="button"
                onClick={() => setMarkedIds([])}
                className="px-3 py-2 bg-white/10 hover:bg-white/20 text-slate-300 hover:text-white rounded-xl text-xs font-bold transition-all cursor-pointer"
              >
                Clear Marks
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Record New Expense / Income Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 animate-in fade-in duration-200">
          <div className="bg-white rounded-3xl p-6 sm:p-8 max-w-xl w-full max-h-[90vh] overflow-y-auto shadow-2xl space-y-5 ring-1 ring-slate-200">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-lg font-black text-slate-900">Record Financial Transaction</h3>
                <p className="text-xs text-slate-500">Log corporate revenue inflows or expenditure outflows</p>
              </div>
              <button
                onClick={() => setShowModal(false)}
                className="p-2 hover:bg-slate-100 rounded-full text-slate-400 hover:text-slate-600 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Entry Type Selector Tabs */}
            <div className="grid grid-cols-2 gap-2 bg-slate-100 p-1 rounded-2xl border border-slate-200">
              <button
                type="button"
                onClick={() => setForm({ ...form, entryType: "Expense", category: "Office Supplies" })}
                className={clsx(
                  "py-2.5 rounded-xl text-xs font-black transition-all flex items-center justify-center gap-1.5 cursor-pointer",
                  form.entryType === "Expense"
                    ? "bg-rose-600 text-white shadow-md"
                    : "text-slate-600 hover:text-slate-900"
                )}
              >
                <TrendingDown className="w-4 h-4" /> 🔴 Corporate Expense (Outflow)
              </button>
              <button
                type="button"
                onClick={() => setForm({ ...form, entryType: "Income", category: "Client Retainer & Services" })}
                className={clsx(
                  "py-2.5 rounded-xl text-xs font-black transition-all flex items-center justify-center gap-1.5 cursor-pointer",
                  form.entryType === "Income"
                    ? "bg-emerald-600 text-white shadow-md"
                    : "text-slate-600 hover:text-slate-900"
                )}
              >
                <ArrowUpRight className="w-4 h-4" /> 🟢 Revenue Income (Inflow)
              </button>
            </div>

            {/* AI Receipt OCR Auto-Scanner */}
            {form.entryType === "Expense" && (
              <div className="p-4 bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 text-white rounded-2xl space-y-2 border border-white/10 shadow-md">
                <div className="flex items-center justify-between gap-3 text-xs">
                  <div className="flex items-center gap-2">
                    <Sparkles className="w-4 h-4 text-cyan-300 shrink-0" />
                    <span className="font-bold">Google Gemini AI Receipt OCR Auto-Scanner</span>
                  </div>
                  <label className="cursor-pointer px-3.5 py-2 bg-cyan-400 text-slate-950 font-black rounded-xl text-xs uppercase hover:bg-cyan-300 transition-all flex items-center gap-1.5 shrink-0 shadow-md">
                    {scanningOcr ? <Loader2 className="w-4 h-4 animate-spin" /> : <Receipt className="w-4 h-4" />}
                    <span>{scanningOcr ? "Scanning..." : "Upload Receipt Image / PDF"}</span>
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/jpg,image/webp,application/pdf"
                      className="hidden"
                      onChange={handleRealOcrUpload}
                      disabled={scanningOcr}
                    />
                  </label>
                </div>
                <p className="text-[10px] text-slate-300">
                  Select or drop a receipt photo to automatically extract Merchant Name, Date, Invoice Ref, Subtotal, and VAT (18%).
                </p>

                {ocrResult && (
                  <div className="mt-2 p-3 bg-emerald-500/20 border border-emerald-400/40 text-emerald-200 rounded-xl text-xs flex items-center justify-between">
                    <div>
                      <span className="font-bold text-emerald-300">✓ AI OCR Extraction Complete ({ocrResult.confidence_score}% Confidence)</span>
                      <p className="text-[10px] text-emerald-100 mt-0.5">
                        Extracted: {ocrResult.vendor_name} · LKR {Number(ocrResult.subtotal || ocrResult.total_amount).toLocaleString()} + LKR {Number(ocrResult.tax_amount || 0).toLocaleString()} VAT
                      </p>
                    </div>
                    <span className="px-2 py-0.5 bg-emerald-400 text-slate-950 font-extrabold text-[10px] rounded-md uppercase">Auto-Filled</span>
                  </div>
                )}
              </div>
            )}

            <form onSubmit={handleAddExpense} className="space-y-4 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  {form.entryType === "Income" ? "Income Source / Description" : "Expense Title / Description"} <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={form.title}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
                  placeholder={form.entryType === "Income" ? "e.g. Monthly Retainer Payout - Global Tech Ltd" : "e.g. Monthly Office Internet & Dedicated Fiber Line"}
                  className="w-full text-xs p-3 bg-slate-50 border border-slate-200 rounded-2xl outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 font-semibold text-slate-800"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    {form.entryType === "Income" ? "Client / Payer Name" : "Vendor / Payee Name"}
                  </label>
                  <input
                    type="text"
                    value={form.vendorName}
                    onChange={(e) => setForm({ ...form, vendorName: e.target.value })}
                    placeholder={form.entryType === "Income" ? "e.g. Dialog Enterprise" : "e.g. Dialog Axiata PLC"}
                    className="w-full text-xs p-3 bg-slate-50 border border-slate-200 rounded-2xl outline-none focus:border-blue-500 font-semibold text-slate-800"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">Invoice / Ref #</label>
                  <input
                    type="text"
                    value={form.referenceNo}
                    onChange={(e) => setForm({ ...form, referenceNo: e.target.value })}
                    placeholder="e.g. INV-889412"
                    className="w-full text-xs p-3 bg-slate-50 border border-slate-200 rounded-2xl outline-none focus:border-blue-500 font-semibold text-slate-800"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Base Amount (LKR) <span className="text-rose-500">*</span></label>
                  <input
                    type="number"
                    required
                    min="0"
                    step="0.01"
                    value={form.amount}
                    onChange={(e) => {
                      const val = e.target.value;
                      setForm((prev) => ({ ...prev, amount: val }));
                    }}
                    placeholder="e.g. 45000"
                    className="w-full text-xs p-3 bg-slate-50 border border-slate-200 rounded-2xl outline-none focus:border-blue-500 font-bold text-slate-900"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block font-bold text-slate-700">Tax / VAT Amount</label>
                    <button
                      type="button"
                      onClick={() => {
                        const amt = Number(form.amount || 0);
                        if (amt > 0) {
                          setForm((prev) => ({ ...prev, taxAmount: (amt * 0.18).toFixed(2) }));
                        }
                      }}
                      className="text-[10px] font-black bg-indigo-50 text-indigo-700 hover:bg-indigo-100 px-2 py-0.5 rounded-md border border-indigo-200 cursor-pointer"
                      title="Calculate 18% Sri Lanka VAT automatically"
                    >
                      + Auto 18% VAT
                    </button>
                  </div>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={form.taxAmount}
                    onChange={(e) => setForm({ ...form, taxAmount: e.target.value })}
                    placeholder="e.g. 8100"
                    className="w-full text-xs p-3 bg-slate-50 border border-slate-200 rounded-2xl outline-none focus:border-blue-500 font-semibold text-slate-800"
                  />
                </div>
              </div>

              {/* Real-Time Auto-Calculated Grand Total Badge */}
              <div className="p-3 bg-slate-900 text-white rounded-2xl flex items-center justify-between">
                <span className="text-[11px] font-extrabold text-slate-300 uppercase tracking-wider">
                  Automated Grand Total ({form.entryType})
                </span>
                <span className="text-sm font-black text-cyan-300 font-mono">
                  LKR {((Number(form.amount) || 0) + (Number(form.taxAmount) || 0)).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Category</label>
                  <select
                    value={form.category}
                    onChange={(e) => setForm({ ...form, category: e.target.value })}
                    className="w-full text-xs p-3 bg-slate-50 border border-slate-200 rounded-2xl outline-none focus:border-blue-500 font-bold text-slate-800"
                  >
                    {(form.entryType === "Income" ? INCOME_CATEGORIES : EXPENSE_CATEGORIES).map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">Target Billing Month &amp; Date</label>
                  <input
                    type="date"
                    required
                    value={form.expenseDate}
                    onChange={(e) => setForm({ ...form, expenseDate: e.target.value })}
                    className="w-full text-xs p-3 bg-slate-50 border border-slate-200 rounded-2xl outline-none focus:border-blue-500 font-semibold text-slate-800"
                  />
                  {form.expenseDate && (
                    <p className="text-[10px] text-indigo-600 font-bold mt-1.5 flex items-center gap-1 bg-indigo-50 px-2.5 py-1 rounded-lg border border-indigo-200/60">
                      <Calendar className="w-3 h-3 text-indigo-500" /> Assigned Billing Period: {new Date(form.expenseDate + "T00:00:00").toLocaleDateString("en-US", { month: "long", year: "numeric" })} ({form.expenseDate.slice(0, 7)})
                    </p>
                  )}
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Payment Method</label>
                <select
                  value={form.paymentMethod}
                  onChange={(e) => setForm({ ...form, paymentMethod: e.target.value })}
                  className="w-full text-xs p-3 bg-slate-50 border border-slate-200 rounded-2xl outline-none focus:border-blue-500 font-semibold text-slate-800"
                >
                  {PAYMENT_METHODS.map((m) => (
                    <option key={m} value={m}>{m}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Settlement &amp; Approval Status</label>
                <div className="flex items-center gap-3">
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="radio"
                      name="status"
                      value="Paid"
                      checked={form.status === "Paid"}
                      onChange={() => setForm({ ...form, status: "Paid" })}
                      className="accent-blue-600"
                    />
                    <span className="font-bold text-emerald-700 bg-emerald-50 px-3 py-1 rounded-full border border-emerald-200 text-xs">Paid / Settled</span>
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="radio"
                      name="status"
                      value="Pending"
                      checked={form.status === "Pending"}
                      onChange={() => setForm({ ...form, status: "Pending" })}
                      className="accent-blue-600"
                    />
                    <span className="font-bold text-amber-700 bg-amber-50 px-3 py-1 rounded-full border border-amber-200 text-xs">⏳ Pending Clearance (Awaiting Approval)</span>
                  </label>
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Audit Notes / Remarks (Optional)</label>
                <textarea
                  rows={2}
                  value={form.notes}
                  onChange={(e) => setForm({ ...form, notes: e.target.value })}
                  placeholder="e.g. Paid via Dialog corporate portal, approval ref #994..."
                  className="w-full text-xs p-3 bg-slate-50 border border-slate-200 rounded-2xl outline-none focus:border-blue-500 font-semibold text-slate-800"
                />
              </div>

              <div className="pt-2 flex items-center justify-end gap-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="px-4 py-2.5 rounded-2xl text-slate-600 font-bold hover:bg-slate-100 transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="btn-press flex items-center gap-2 bg-blue-600 hover:bg-blue-700 text-white font-black px-6 py-2.5 rounded-2xl shadow-lg shadow-blue-600/20 transition-all disabled:opacity-50"
                >
                  {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
                  <span>Save Expense Entry</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Ultra-Executive Printable Expense Voucher Modal */}
      {printTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 animate-in fade-in duration-200 overflow-y-auto">
          <div className="bg-white rounded-3xl max-w-2xl w-full shadow-2xl border border-slate-200 overflow-hidden my-8 text-slate-900">
            {/* Header Letterhead Banner */}
            <div className="bg-gradient-to-r from-slate-950 via-slate-900 to-indigo-950 p-6 sm:p-8 text-white relative">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-cyan-500/20 text-cyan-300 text-[10px] font-black uppercase tracking-widest border border-cyan-400/30 mb-2">
                    <Building className="w-3.5 h-3.5" /> MOB HR Official Corporate Voucher
                  </div>
                  <h2 className="text-2xl font-black text-white tracking-tight">EXPENSE PAYMENT VOUCHER</h2>
                  <p className="text-xs text-slate-300 font-mono mt-0.5">VOUCHER NO: VCH-{printTarget.id.slice(0, 8).toUpperCase()}</p>
                </div>
                <button
                  type="button"
                  onClick={() => setPrintTarget(null)}
                  className="text-slate-400 hover:text-white p-2 rounded-full hover:bg-white/10 transition-colors"
                >
                  <X className="w-6 h-6" />
                </button>
              </div>

              <div className="mt-4 pt-4 border-t border-white/10 flex items-center justify-between text-xs text-slate-300">
                <span className="flex items-center gap-1.5 font-bold">
                  <Calendar className="w-3.5 h-3.5 text-cyan-400" /> Date: {printTarget.expense_date}
                </span>
                <span className={clsx(
                  "px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-wider border",
                  printTarget.status === "Paid"
                    ? "bg-emerald-500/20 text-emerald-300 border-emerald-500/40"
                    : "bg-amber-500/20 text-amber-300 border-amber-500/40"
                )}>
                  STATUS: {printTarget.status === "Paid" ? "PAID & SETTLED" : "PENDING CLEARANCE"}
                </span>
              </div>
            </div>

            {/* Voucher Details Body */}
            <div className="p-6 sm:p-8 space-y-6 text-xs">
              {/* Information Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 bg-slate-50 p-4 sm:p-5 rounded-2xl border border-slate-200">
                <div>
                  <span className="text-[10px] font-black text-slate-400 uppercase tracking-wider">Expense Title / Description</span>
                  <p className="font-black text-slate-900 text-sm mt-0.5 leading-snug">{printTarget.title}</p>
                </div>
                <div>
                  <span className="text-[10px] font-black text-slate-400 uppercase tracking-wider">Vendor / Payee Name</span>
                  <p className="font-bold text-slate-900 text-sm mt-0.5">{printTarget.vendor_name || "N/A (Direct Payout)"}</p>
                </div>
                <div>
                  <span className="text-[10px] font-black text-slate-400 uppercase tracking-wider">Invoice / Ref Number</span>
                  <p className="font-mono font-bold text-slate-800 text-xs mt-0.5">{printTarget.reference_no || "N/A"}</p>
                </div>
                <div>
                  <span className="text-[10px] font-black text-slate-400 uppercase tracking-wider">Category &amp; Method</span>
                  <p className="font-bold text-slate-900 text-xs mt-0.5">{printTarget.category} · {printTarget.payment_method}</p>
                </div>
              </div>

              {/* Accounting Breakdown Table */}
              <div className="border border-slate-200 rounded-2xl overflow-hidden shadow-xs">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="bg-slate-900 text-white font-black text-[10px] uppercase tracking-wider">
                      <th className="py-3 px-4">Item Description</th>
                      <th className="py-3 px-3 text-right">Net Amount</th>
                      <th className="py-3 px-3 text-right">Tax / VAT</th>
                      <th className="py-3 px-4 text-right">Total (LKR)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 font-medium">
                    <tr>
                      <td className="py-3 px-4">
                        <p className="font-extrabold text-slate-900">{printTarget.title}</p>
                        <p className="text-[10px] text-slate-400">{printTarget.category}</p>
                      </td>
                      <td className="py-3 px-3 text-right font-bold text-slate-700">
                        LKR {Math.max(0, Number(printTarget.amount) - Number(printTarget.tax_amount || 0)).toLocaleString()}
                      </td>
                      <td className="py-3 px-3 text-right font-bold text-slate-600">
                        LKR {Number(printTarget.tax_amount || 0).toLocaleString()}
                      </td>
                      <td className="py-3 px-4 text-right font-black text-blue-700 text-sm">
                        LKR {Number(printTarget.amount).toLocaleString()}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>

              {/* Total Callout Card */}
              <div className="bg-slate-900 text-white p-5 rounded-2xl flex items-center justify-between shadow-lg">
                <div>
                  <p className="text-[10px] font-extrabold uppercase text-slate-400 tracking-wider">Total Corporate Disbursement</p>
                  <p className="text-2xl font-black text-cyan-400 mt-0.5">LKR {Number(printTarget.amount).toLocaleString()}</p>
                </div>
                <div className="text-right text-[11px] text-slate-300">
                  <p className="font-bold">Includes LKR {Number(printTarget.tax_amount || 0).toLocaleString()} Tax</p>
                  <p className="text-slate-400">Payment via {printTarget.payment_method}</p>
                </div>
              </div>

              {printTarget.notes && (
                <div className="p-3.5 bg-blue-50/80 border border-blue-200 rounded-xl text-blue-950 space-y-1">
                  <p className="font-black text-[10px] uppercase text-blue-700 tracking-wider">Audit Remarks</p>
                  <p className="font-medium text-xs">{printTarget.notes}</p>
                </div>
              )}

              {/* Authorization Seal Block */}
              <div className="border border-slate-200 rounded-2xl p-4 bg-slate-50 grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1">
                  <span className="text-[10px] font-black text-slate-400 uppercase tracking-wider">Prepared By</span>
                  <p className="font-bold text-slate-900">{printTarget.created_by?.name || "System Administrator"}</p>
                  <p className="text-[10px] text-emerald-600 font-bold flex items-center gap-1">
                    <ShieldCheck className="w-3.5 h-3.5" /> Digitally Signed &amp; Audited
                  </p>
                </div>
                <div className="border-t sm:border-t-0 sm:border-l border-slate-200 pt-3 sm:pt-0 sm:pl-4 space-y-1">
                  <span className="text-[10px] font-black text-slate-400 uppercase tracking-wider">Official Stamp / Signature</span>
                  <div className="h-10 border border-dashed border-slate-300 rounded-lg flex items-center justify-center text-[10px] text-slate-400 font-mono uppercase">
                    MOB HR Official Seal
                  </div>
                </div>
              </div>
            </div>

            {/* Footer Buttons */}
            <div className="p-5 bg-slate-50 border-t border-slate-200 flex flex-col sm:flex-row items-center justify-between gap-3">
              <span className="text-[11px] text-slate-400 font-mono">
                MOB-EXP-{printTarget.id.slice(0, 8).toUpperCase()}
              </span>

              <div className="flex items-center gap-2.5 w-full sm:w-auto">
                <button
                  type="button"
                  onClick={() => setPrintTarget(null)}
                  className="px-4 py-2.5 rounded-2xl text-slate-600 font-bold hover:bg-slate-200 transition-colors w-1/2 sm:w-auto cursor-pointer"
                >
                  Close
                </button>
                <a
                  href={`/api/expenses/${printTarget.id}/pdf`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn-press flex items-center justify-center gap-2 bg-slate-900 hover:bg-slate-800 text-white font-extrabold px-5 py-2.5 rounded-2xl shadow-md transition-all text-xs cursor-pointer"
                >
                  <FileDown className="w-4 h-4 text-cyan-400" />
                  <span>Download PDF Receipt</span>
                </a>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="btn-press flex items-center justify-center gap-2 bg-blue-600 hover:bg-blue-700 text-white font-black px-5 py-2.5 rounded-2xl shadow-lg shadow-blue-600/20 transition-all text-xs cursor-pointer"
                >
                  <Printer className="w-4 h-4" />
                  <span>Print Voucher</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Petty Cash Voucher Printable Modal */}
      {pcvTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70">
          <div className="bg-white rounded-3xl p-6 max-w-md w-full shadow-2xl space-y-4 text-slate-900 border border-slate-200">
            <div className="flex justify-between items-center border-b border-slate-100 pb-3">
              <div>
                <p className="text-xs font-black uppercase text-indigo-600">Official Petty Cash Voucher</p>
                <h4 className="text-base font-black">PCV-{pcvTarget.id.slice(0, 8).toUpperCase()}</h4>
              </div>
              <button onClick={() => setPcvTarget(null)} className="text-slate-400 hover:text-slate-600">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-2 text-xs font-mono bg-slate-50 p-4 rounded-2xl border border-slate-200">
              <div className="flex justify-between"><span className="text-slate-500">Date:</span> <span className="font-bold">{pcvTarget.expense_date}</span></div>
              <div className="flex justify-between"><span className="text-slate-500">Payee / Vendor:</span> <span className="font-bold">{pcvTarget.vendor_name || "Petty Cash Claim"}</span></div>
              <div className="flex justify-between"><span className="text-slate-500">Category:</span> <span className="font-bold">{pcvTarget.category}</span></div>
              <div className="flex justify-between"><span className="text-slate-500">Description:</span> <span className="font-bold">{pcvTarget.title}</span></div>
              <div className="flex justify-between border-t border-slate-200 pt-2 text-sm"><span className="text-slate-700 font-bold">Amount Cash Paid:</span> <span className="font-black text-emerald-700">LKR {Number(pcvTarget.amount).toLocaleString()}</span></div>
            </div>

            <div className="grid grid-cols-2 gap-4 pt-4 text-[10px] text-center font-bold">
              <div className="border-t border-slate-300 pt-2">Recipient Signature</div>
              <div className="border-t border-slate-300 pt-2">Custodian Approval Stamp</div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <a
                href={`/api/expenses/${pcvTarget.id}/pdf`}
                target="_blank"
                rel="noopener noreferrer"
                className="w-1/2 py-2 bg-indigo-600 hover:bg-indigo-700 text-white font-black text-xs rounded-xl flex items-center justify-center gap-1.5 cursor-pointer shadow-sm transition-all"
                title="Download official PDF voucher receipt"
              >
                <FileDown className="w-3.5 h-3.5 text-cyan-200" /> Download PDF
              </a>
              <button onClick={() => window.print()} className="w-1/2 py-2 bg-slate-900 hover:bg-slate-800 text-white font-black text-xs rounded-xl flex items-center justify-center gap-1.5 cursor-pointer shadow-sm transition-all">
                <Printer className="w-3.5 h-3.5" /> Print PCV Voucher
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Customize Petty Cash Limit Modal */}
      {showCustomizeLimitModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70">
          <div className="bg-white rounded-3xl p-6 max-w-md w-full shadow-2xl space-y-4 text-slate-900 border border-slate-200">
            <div className="flex justify-between items-center border-b border-slate-100 pb-3">
              <div>
                <p className="text-xs font-black uppercase text-indigo-600">Petty Cash Configuration</p>
                <h4 className="text-base font-black">Customize Monthly Petty Cash Float</h4>
              </div>
              <button onClick={() => setShowCustomizeLimitModal(false)} className="text-slate-400 hover:text-slate-600">
                <X className="w-5 h-5" />
              </button>
            </div>

            <p className="text-xs text-slate-600">
              Set the monthly petty cash limit for <strong className="text-slate-900">{selectedVault}</strong>. Accessible by HR Director, HR Admin, Accountant, System Admin &amp; Super Admin.
            </p>

            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-700">Monthly Float Limit (LKR)</label>
              <input
                type="number"
                min="0"
                placeholder="e.g. 50000"
                value={customLimitInput}
                onChange={(e) => setCustomLimitInput(e.target.value)}
                className="w-full px-4 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-sm font-bold text-slate-900 outline-none focus:border-indigo-600 focus:bg-white"
              />
            </div>

            <div className="flex gap-2">
              {[25000, 50000, 100000, 250000].map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setCustomLimitInput(String(preset))}
                  className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 rounded-lg text-[10px] font-bold text-slate-700 transition-colors"
                >
                  LKR {(preset / 1000).toFixed(0)}k
                </button>
              ))}
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
              <button
                onClick={() => setShowCustomizeLimitModal(false)}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs rounded-xl"
              >
                Cancel
              </button>
              <button
                onClick={handleSaveCustomLimit}
                className="px-5 py-2 bg-indigo-600 hover:bg-indigo-500 text-white font-black text-xs rounded-xl shadow-md"
              >
                Save Monthly Float Limit
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Printable Monthly History / Financial Statement Modal */}
      {printHistoryTarget && (
        <div className="fixed inset-0 bg-slate-900/60 z-[100] flex items-center justify-center p-4 overflow-y-auto print:p-0 print:bg-white print:static print:inset-auto">
          <div className="bg-white rounded-3xl max-w-4xl w-full p-8 shadow-2xl border border-slate-100 max-h-[90vh] overflow-y-auto print:max-h-none print:overflow-visible print:shadow-none print:border-none print:p-0">
            {/* Modal Actions Header - Hidden on Print */}
            <div className="flex items-center justify-between pb-6 mb-6 border-b border-slate-200 print:hidden">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-indigo-50 flex items-center justify-center text-indigo-600">
                  <Printer className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-lg font-black text-slate-900">
                    Monthly Financial History Statement
                  </h3>
                  <p className="text-xs text-slate-500 font-medium">
                    Official financial report and itemized ledger statement ready for audit & printing.
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2 flex-wrap">
                <a
                  href={printHistoryTarget.month && printHistoryTarget.month.includes("-") ? `/api/expenses/pdf?month=${encodeURIComponent(printHistoryTarget.month)}` : `/api/expenses/pdf`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-4 py-2 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 font-bold text-xs inline-flex items-center gap-1.5 cursor-pointer transition-all"
                  title="Download official PDF report for this period"
                >
                  <FileDown className="w-4 h-4 text-indigo-600" />
                  <span>Download PDF</span>
                </a>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs inline-flex items-center gap-1.5 shadow-lg shadow-indigo-600/20 cursor-pointer transition-all"
                >
                  <Printer className="w-4 h-4" /> Print Statement
                </button>
                <button
                  type="button"
                  onClick={() => setPrintHistoryTarget(null)}
                  className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs cursor-pointer transition-colors"
                >
                  Close
                </button>
              </div>
            </div>

            {/* Printable Document Body */}
            <div className="space-y-6">
              {/* Document Header */}
              <div className="flex justify-between items-start border-b-2 border-slate-900 pb-4">
                <div>
                  <h1 className="text-2xl font-black tracking-tight text-slate-900 uppercase">
                    {(profile as any)?.company?.name || "MOB HR (PVT) LTD"}
                  </h1>
                  <p className="text-xs font-semibold text-slate-600">
                    MOB HR System — Finance & Financial Accounts Division
                  </p>
                  <p className="text-[11px] text-slate-400 font-mono mt-0.5">
                    Printed on: {new Date().toLocaleString("en-US", { dateStyle: "full", timeStyle: "medium" })}
                  </p>
                </div>
                <div className="text-right">
                  <span className="inline-block px-3 py-1 bg-slate-900 text-white font-black text-xs uppercase tracking-wider rounded-lg">
                    Financial Statement
                  </span>
                  <h2 className="text-lg font-extrabold text-slate-800 mt-2">
                    {printHistoryTarget.month && printHistoryTarget.month.includes("-")
                      ? new Date(printHistoryTarget.month + "-01").toLocaleDateString("en-US", { month: "long", year: "numeric" })
                      : printHistoryTarget.month}
                  </h2>
                </div>
              </div>

              {/* Summary Metrics Box */}
              <div className="grid grid-cols-4 gap-4 p-4 rounded-2xl bg-slate-50 border border-slate-200">
                <div>
                  <p className="text-[10px] uppercase font-bold tracking-wider text-slate-500">Total Operating Expenses</p>
                  <p className="text-base font-black font-mono text-rose-600 mt-1">
                    LKR {(printHistoryTarget.expenses || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                  </p>
                </div>
                <div>
                  <p className="text-[10px] uppercase font-bold tracking-wider text-slate-500">Total Revenue / Inflow</p>
                  <p className="text-base font-black font-mono text-emerald-600 mt-1">
                    LKR {(printHistoryTarget.income || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                  </p>
                </div>
                <div>
                  <p className="text-[10px] uppercase font-bold tracking-wider text-slate-500">Net Profit / (Loss)</p>
                  <p className={clsx("text-base font-black font-mono mt-1", (printHistoryTarget.net || 0) >= 0 ? "text-emerald-700" : "text-rose-700")}>
                    {(printHistoryTarget.net || 0) >= 0 ? "+" : ""}LKR {(printHistoryTarget.net || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                  </p>
                </div>
                <div>
                  <p className="text-[10px] uppercase font-bold tracking-wider text-slate-500">Petty Cash Disbursed</p>
                  <p className="text-base font-black font-mono text-amber-700 mt-1">
                    LKR {(printHistoryTarget.pettyCashSpent || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                  </p>
                </div>
              </div>

              {/* Ledger Table */}
              <div>
                <h3 className="text-xs font-black uppercase text-slate-700 tracking-wider mb-3">
                  Itemized Ledger Transactions ({printHistoryTarget.items?.length || 0})
                </h3>
                <div className="overflow-x-auto border border-slate-200 rounded-xl">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead>
                      <tr className="bg-slate-100 border-b border-slate-200 text-slate-700 font-extrabold uppercase text-[10px] tracking-wider">
                        <th className="py-2.5 px-3">Date</th>
                        <th className="py-2.5 px-3">Ref #</th>
                        <th className="py-2.5 px-3">Category</th>
                        <th className="py-2.5 px-3">Description</th>
                        <th className="py-2.5 px-3">Payment Method</th>
                        <th className="py-2.5 px-3 text-right">Amount (LKR)</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {(!printHistoryTarget.items || printHistoryTarget.items.length === 0) ? (
                        <tr>
                          <td colSpan={6} className="py-4 text-center text-slate-400 font-medium">
                            No ledger entries found for this statement period.
                          </td>
                        </tr>
                      ) : (
                        printHistoryTarget.items.map((item: any, idx: number) => {
                          const isInc = getEntryType(item) === "Income";
                          return (
                            <tr key={item.id || idx} className="hover:bg-slate-50">
                              <td className="py-2 px-3 font-mono font-medium text-slate-700">
                                {item.expense_date}
                              </td>
                              <td className="py-2 px-3 font-mono font-bold text-slate-900">
                                {item.reference_no || `VCH-${item.id ? item.id.slice(0, 6) : idx + 1}`}
                              </td>
                              <td className="py-2 px-3 font-semibold text-slate-700">
                                {item.category || "General"}
                              </td>
                              <td className="py-2 px-3 text-slate-800 max-w-[200px] truncate">
                                {item.title}
                              </td>
                              <td className="py-2 px-3 text-slate-600 font-medium">
                                {item.payment_method}
                              </td>
                              <td className={clsx("py-2 px-3 text-right font-mono font-bold", isInc ? "text-emerald-600" : "text-rose-600")}>
                                {isInc ? "+" : "-"}LKR {Number(item.amount || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Signatures Section */}
              <div className="pt-12 grid grid-cols-2 gap-12 border-t border-slate-200">
                <div>
                  <div className="border-b border-slate-400 h-10 mb-2"></div>
                  <p className="text-xs font-bold text-slate-800">Prepared By (Finance / HR Accountant)</p>
                  <p className="text-[10px] text-slate-500 font-mono">Date: ________________________</p>
                </div>
                <div>
                  <div className="border-b border-slate-400 h-10 mb-2"></div>
                  <p className="text-xs font-bold text-slate-800">Approved By (HR Director / Executive Management)</p>
                  <p className="text-[10px] text-slate-500 font-mono">Date: ________________________</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}

export default function ExpensesTrackerPage() {
  return (
    <Suspense fallback={<div className="p-12 text-center text-slate-400 font-bold">Loading Financial Tracker...</div>}>
      <ExpensesTrackerContent />
    </Suspense>
  );
}
