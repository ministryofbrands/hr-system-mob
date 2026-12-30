"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  Package, Boxes, Plus, Search, Filter, RefreshCw, FileText, CheckCircle2,
  AlertTriangle, Clock, ShieldCheck, Printer, Download, Sparkles, TrendingUp,
  Tag, Calendar, Layers, AlertCircle, ChevronRight, X, Loader2, ArrowUpRight,
  Eye, Truck, Check, Edit3, ShieldAlert, Trash2, Lock, EyeOff
} from "lucide-react";
import MetricCard from "@/components/MetricCard";
import GreetingLeaveBalanceCard from "@/components/dashboards/GreetingLeaveBalanceCard";
import { useStore } from "@/lib/store";
import clsx from "clsx";

export default function StockManagerDashboard() {
  const { profile } = useStore();

  const isAdmin = ["system_admin", "super_admin"].includes(profile?.role || "");
  const isStockManagerOnly = !isAdmin;

  const [grns, setGrns] = useState<any[]>([]);
  const [metrics, setMetrics] = useState<any>({
    totalGrns: 0,
    totalPieces: 0,
    totalValuation: 0,
    potentialRetailRevenue: 0,
    grossMarginLkr: 0,
    averageGrossMargin: 0,
    pendingInspectionCount: 0,
    damagedCount: 0,
    expiringSoonCount: 0,
  });

  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("All");
  const [selectedStatus, setSelectedStatus] = useState("All");
  const [activeTab, setActiveTab] = useState<"grn" | "qc" | "expiry" | "categories">("grn");

  // Attendance State
  const [checkedIn, setCheckedIn] = useState(false);
  const [clockLoading, setClockLoading] = useState(false);

  // Modal States
  const [showNewGrnModal, setShowNewGrnModal] = useState(false);
  const [showEditGrnModal, setShowEditGrnModal] = useState<any>(null);
  const [showVoucherModal, setShowVoucherModal] = useState<any>(null);
  const [submitting, setSubmitting] = useState(false);
  const [actionSuccessMsg, setActionSuccessMsg] = useState("");

  const [editFormData, setEditFormData] = useState<any>({
    id: "",
    supplier_name: "",
    order_number: "",
    invoice_number: "",
    product_id: "",
    product_name: "",
    category: "Skincare",
    boxes_count: 1,
    pieces_per_box: 1,
    box_purchase_cost: 0,
    retail_selling_price: 0,
    batch_number: "",
    expiry_date: "",
    status: "Accepted",
    condition_notes: "",
  });

  const handleOpenEditGrn = (item: any) => {
    setShowEditGrnModal(item);
    setEditFormData({
      id: item.id,
      supplier_name: item.supplier_name || "",
      order_number: item.order_number || "",
      invoice_number: item.invoice_number || "",
      product_id: item.product_id || "",
      product_name: item.product_name || "",
      category: item.category || "Skincare",
      boxes_count: item.boxes_count || 1,
      pieces_per_box: item.pieces_per_box || 1,
      box_purchase_cost: item.box_purchase_cost || 0,
      retail_selling_price: item.retail_selling_price || 0,
      batch_number: item.batch_number || "",
      expiry_date: item.expiry_date || "",
      status: item.status || "Accepted",
      condition_notes: item.condition_notes || "",
    });
  };

  const handleSaveEditGrn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdmin) return;
    setSubmitting(true);
    try {
      const res = await fetch("/api/cosmetics/grn", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify(editFormData),
      });

      if (res.ok) {
        setShowEditGrnModal(null);
        setActionSuccessMsg(`GRN record '${editFormData.id}' updated successfully by Super Admin!`);
        setTimeout(() => setActionSuccessMsg(""), 4000);
        fetchGrns();
      } else {
        const data = await res.json();
        alert(data.error || "Failed to update GRN record");
      }
    } catch (err) {
      console.error(err);
      alert("Error updating GRN record.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteGrn = async (id: string, grnNumber: string) => {
    if (!isAdmin) return;
    if (!confirm(`Are you sure you want to delete GRN record '${grnNumber}'? This action cannot be undone.`)) {
      return;
    }

    try {
      const res = await fetch(`/api/cosmetics/grn?id=${encodeURIComponent(id)}`, {
        method: "DELETE",
        credentials: "include",
      });

      if (res.ok) {
        setActionSuccessMsg(`GRN record '${grnNumber}' permanently deleted.`);
        setTimeout(() => setActionSuccessMsg(""), 4000);
        fetchGrns();
      } else {
        const data = await res.json();
        alert(data.error || "Failed to delete GRN record");
      }
    } catch (err) {
      console.error(err);
      alert("An error occurred while deleting GRN record.");
    }
  };

  const handleShiftClockIn = async () => {
    setClockLoading(true);
    try {
      const res = await fetch("/api/attendance/checkin", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ customTime: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) }),
      });
      if (res.ok) {
        setCheckedIn(true);
        setActionSuccessMsg("Shift attendance clocked in successfully!");
        setTimeout(() => setActionSuccessMsg(""), 4000);
      } else {
        const data = await res.json();
        alert(data.error || "Failed to mark attendance.");
      }
    } catch {
      alert("Error marking attendance.");
    } finally {
      setClockLoading(false);
    }
  };

  // New GRN Form State
  const [formData, setFormData] = useState({
    supplier_name: "",
    order_number: "",
    invoice_number: "",
    product_id: "",
    product_name: "",
    category: "Skincare",
    boxes_count: 0,
    pieces_per_box: 0,
    box_purchase_cost: 0,
    retail_selling_price: 0,
    batch_number: "",
    expiry_date: "",
    status: "Accepted",
    condition_notes: "",
  });

  const fetchGrns = async () => {
    setLoading(true);
    try {
      const res = await fetch(
        `/api/cosmetics/grn?search=${encodeURIComponent(searchTerm)}&category=${encodeURIComponent(
          selectedCategory
        )}&status=${encodeURIComponent(selectedStatus)}`,
        { credentials: "include" }
      );
      if (res.ok) {
        const data = await res.json();
        setGrns(data.grns || []);
        if (data.metrics) setMetrics(data.metrics);
      }
    } catch (err) {
      console.error("Failed to load cosmetic GRNs:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchGrns();
  }, [searchTerm, selectedCategory, selectedStatus]);

  const handleCreateGrn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.supplier_name || !formData.invoice_number || !formData.product_id || !formData.product_name) {
      alert("Please fill in required fields: Supplier Name, Invoice #, Product ID, Product Name");
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/cosmetics/grn", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify(formData),
      });

      if (res.ok) {
        setShowNewGrnModal(false);
        setActionSuccessMsg("New Goods Received Note (GRN) created & added to inventory!");
        setTimeout(() => setActionSuccessMsg(""), 4000);
        // Reset Form
        setFormData({
          supplier_name: "",
          order_number: "",
          invoice_number: "",
          product_id: "",
          product_name: "",
          category: "Skincare",
          boxes_count: 0,
          pieces_per_box: 0,
          box_purchase_cost: 0,
          retail_selling_price: 0,
          batch_number: "",
          expiry_date: "",
          status: "Accepted",
          condition_notes: "",
        });
        fetchGrns();
      } else {
        const data = await res.json();
        alert(data.error || "Failed to create GRN");
      }
    } catch (err) {
      console.error(err);
      alert("An error occurred while creating GRN.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleUpdateStatus = async (id: string, newStatus: string) => {
    if (!isAdmin) {
      alert("Permission Denied: Stock Manager can only add GRN entries. Only System Administrator can edit or update records.");
      return;
    }

    try {
      const res = await fetch("/api/cosmetics/grn", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          id,
          status: newStatus,
          condition_notes: `Status updated to ${newStatus} by System Admin inspection on ${new Date().toLocaleDateString()}`,
        }),
      });
      if (res.ok) {
        setActionSuccessMsg(`GRN status updated to '${newStatus}' successfully.`);
        setTimeout(() => setActionSuccessMsg(""), 4000);
        fetchGrns();
      } else {
        const data = await res.json();
        alert(data.error || "Failed to update record status");
      }
    } catch (err) {
      console.error(err);
    }
  };

  const exportGrnCsv = () => {
    const headers = [
      "GRN Number",
      "Supplier",
      "Invoice Number",
      "Product ID",
      "Product Name",
      "Category",
      "Boxes",
      "Pieces/Box",
      "Total Units",
      "Unit Cost (LKR)",
      "Retail Price (LKR)",
      "Total Valuation (LKR)",
      "Batch Number",
      "Expiry Date",
      "Status",
    ];

    const rows = grns.map((g) => [
      g.grn_number,
      `"${g.supplier_name}"`,
      g.invoice_number,
      g.product_id,
      `"${g.product_name}"`,
      g.category,
      g.boxes_count,
      g.pieces_per_box,
      g.total_pieces,
      g.unit_cost,
      g.retail_selling_price,
      g.total_amount,
      g.batch_number || "N/A",
      g.expiry_date || "N/A",
      g.status,
    ]);

    const csvContent = [headers.join(","), ...rows.map((r) => r.join(","))].join("\n");
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.setAttribute("download", `Cosmetic_GRN_Inventory_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // Calculations for live form modal
  const calcTotalPieces = formData.boxes_count * formData.pieces_per_box;
  const calcUnitCost = formData.pieces_per_box > 0 ? formData.box_purchase_cost / formData.pieces_per_box : 0;
  const calcTotalCost = formData.boxes_count * formData.box_purchase_cost;
  const calcMargin = calcUnitCost > 0 ? ((formData.retail_selling_price - calcUnitCost) / calcUnitCost) * 100 : 0;

  return (
    <div className="space-y-8 p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto pb-24 font-sans text-slate-900 selection:bg-emerald-600 selection:text-white">
      {/* Solid-Color Top Header & Quick Controls */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 bg-emerald-900 text-white p-5 rounded-xl border border-emerald-800 shadow-sm">
        <div className="space-y-1">
          <span className="text-xs font-semibold uppercase tracking-wider text-emerald-200">
            {isStockManagerOnly ? "Stock Manager (Entry Only)" : "Cosmetic Stock Portal · Admin"}
          </span>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-white">
            Inventory &amp; Goods Receipts
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            onClick={() => setShowNewGrnModal(true)}
            className="bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-xs px-3.5 py-2 rounded-lg flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>New GRN</span>
          </button>

          <button
            onClick={exportGrnCsv}
            className="bg-emerald-800 hover:bg-emerald-700 text-white border border-emerald-700 font-semibold text-xs px-3.5 py-2 rounded-lg flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <Download className="w-4 h-4" />
            <span>Export CSV</span>
          </button>

          <button
            onClick={fetchGrns}
            className="bg-emerald-800 hover:bg-emerald-700 text-white border border-emerald-700 text-xs p-2 rounded-lg transition-colors cursor-pointer"
            title="Refresh Live Data"
          >
            <RefreshCw className={clsx("w-4 h-4", loading && "animate-spin")} />
          </button>
        </div>
      </div>

      {/* Success Notification Alert */}
      {actionSuccessMsg && (
        <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold flex items-center justify-between shadow-sm animate-in fade-in">
          <div className="flex items-center gap-2.5">
            <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
            <span>{actionSuccessMsg}</span>
          </div>
          <button onClick={() => setActionSuccessMsg("")} className="text-emerald-600 hover:text-emerald-800 p-1">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Employee Self-Service Section: Shift Attendance & Sri Lankan Leave Requests */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* Shift Attendance Card */}
        <div className="lg:col-span-1 bg-gradient-to-br from-slate-900 via-emerald-950 to-slate-900 rounded-3xl p-6 text-white shadow-xl border border-emerald-900/40 space-y-4 flex flex-col justify-between">
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-2xl bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 flex items-center justify-center">
                  <Clock className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-extrabold text-sm text-white">Daily Shift Attendance</h3>
                  <p className="text-[11px] text-emerald-300 font-medium">Clock In / Clock Out</p>
                </div>
              </div>
              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                Active
              </span>
            </div>

            <div className="p-3 bg-slate-950/80 rounded-2xl border border-emerald-900/50 text-center space-y-1">
              <div className="text-2xl font-black font-mono tracking-widest text-emerald-400">
                {new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
              </div>
              <div className="text-[11px] text-slate-400 font-medium">
                {new Date().toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" })}
              </div>
            </div>
          </div>

          <div className="pt-2">
            <button
              onClick={handleShiftClockIn}
              disabled={clockLoading}
              className="w-full btn-press bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white font-extrabold text-xs py-3 rounded-2xl shadow-lg shadow-emerald-900/40 flex items-center justify-center gap-2 cursor-pointer transition-all"
            >
              {clockLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Clock className="w-4 h-4" />}
              <span>{checkedIn ? "Clocked In ✓ (Click to Re-Sync)" : "Mark Shift Clock-In"}</span>
            </button>
          </div>
        </div>

        {/* Leave Requests & Sri Lankan Entitlement Card */}
        <div className="lg:col-span-2">
          <GreetingLeaveBalanceCard />
        </div>
      </div>

      {/* Superb Glassmorphism Metric Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {isStockManagerOnly ? (
          <>
            {/* Card 1: Total Stock Received */}
            <div className="bg-gradient-to-br from-emerald-500/10 via-teal-500/5 to-slate-900/5 rounded-3xl p-5 border border-emerald-500/20 shadow-xl space-y-3 hover:-translate-y-1 transition-all duration-300 transform-gpu">
              <div className="flex items-center justify-between">
                <div className="w-11 h-11 rounded-2xl bg-emerald-500/20 text-emerald-600 border border-emerald-500/30 flex items-center justify-center shadow-xs">
                  <Package className="w-5 h-5" />
                </div>
                <span className="px-2.5 py-1 rounded-full text-[10px] font-black bg-emerald-100 text-emerald-800 border border-emerald-200">
                  Physical Inventory
                </span>
              </div>
              <div>
                <div className="text-2xl font-black text-slate-900 tracking-tight">
                  {(metrics.totalPieces || 0).toLocaleString()} Pcs
                </div>
                <div className="text-xs font-bold text-slate-500 mt-0.5">Total Physical Stock Units</div>
              </div>
            </div>

            {/* Card 2: GRNs Logged */}
            <div className="bg-gradient-to-br from-indigo-500/10 via-cyan-500/5 to-slate-900/5 rounded-3xl p-5 border border-indigo-500/20 shadow-xl space-y-3 hover:-translate-y-1 transition-all duration-300 transform-gpu">
              <div className="flex items-center justify-between">
                <div className="w-11 h-11 rounded-2xl bg-indigo-500/20 text-indigo-600 border border-indigo-500/30 flex items-center justify-center shadow-xs">
                  <FileText className="w-5 h-5" />
                </div>
                <span className="px-2.5 py-1 rounded-full text-[10px] font-black bg-indigo-100 text-indigo-800 border border-indigo-200">
                  Receipt Log
                </span>
              </div>
              <div>
                <div className="text-2xl font-black text-slate-900 tracking-tight">
                  {metrics.totalGrns || 0} Receipts
                </div>
                <div className="text-xs font-bold text-slate-500 mt-0.5">Goods Received Notes Logged</div>
              </div>
            </div>

            {/* Card 3: Pending QC */}
            <div className="bg-gradient-to-br from-amber-500/10 via-orange-500/5 to-slate-900/5 rounded-3xl p-5 border border-amber-500/20 shadow-xl space-y-3 hover:-translate-y-1 transition-all duration-300 transform-gpu">
              <div className="flex items-center justify-between">
                <div className="w-11 h-11 rounded-2xl bg-amber-500/20 text-amber-600 border border-amber-500/30 flex items-center justify-center shadow-xs">
                  <Clock className="w-5 h-5" />
                </div>
                <span
                  className={clsx(
                    "px-2.5 py-1 rounded-full text-[10px] font-black border",
                    metrics.pendingInspectionCount > 0 ? "bg-amber-100 text-amber-800 border-amber-200" : "bg-emerald-100 text-emerald-800 border-emerald-200"
                  )}
                >
                  {metrics.pendingInspectionCount > 0 ? "QC Pending" : "All QC Cleared"}
                </span>
              </div>
              <div>
                <div className="text-2xl font-black text-slate-900 tracking-tight">
                  {metrics.pendingInspectionCount || 0} GRNs
                </div>
                <div className="text-xs font-bold text-slate-500 mt-0.5">Awaiting Quality Sign-off</div>
              </div>
            </div>

            {/* Card 4: Expiry Watch */}
            <div className="bg-gradient-to-br from-rose-500/10 via-pink-500/5 to-slate-900/5 rounded-3xl p-5 border border-rose-500/20 shadow-xl space-y-3 hover:-translate-y-1 transition-all duration-300 transform-gpu">
              <div className="flex items-center justify-between">
                <div className="w-11 h-11 rounded-2xl bg-rose-500/20 text-rose-600 border border-rose-500/30 flex items-center justify-center shadow-xs">
                  <AlertTriangle className="w-5 h-5" />
                </div>
                <span
                  className={clsx(
                    "px-2.5 py-1 rounded-full text-[10px] font-black border",
                    metrics.expiringSoonCount > 0 ? "bg-rose-100 text-rose-800 border-rose-200" : "bg-emerald-100 text-emerald-800 border-emerald-200"
                  )}
                >
                  {metrics.expiringSoonCount > 0 ? "High Priority" : "Zero Alerts"}
                </span>
              </div>
              <div>
                <div className="text-2xl font-black text-slate-900 tracking-tight">
                  {metrics.expiringSoonCount || 0} Batches
                </div>
                <div className="text-xs font-bold text-slate-500 mt-0.5">Expiring Soon (&lt; 90 Days)</div>
              </div>
            </div>
          </>
        ) : (
          /* System Admin View (With financial valuation and margin metrics) */
          <>
            <div className="bg-gradient-to-br from-emerald-500/10 via-teal-500/5 to-slate-900/5 rounded-3xl p-5 border border-emerald-500/20 shadow-xl space-y-3 hover:-translate-y-1 transition-all duration-300 transform-gpu">
              <div className="flex items-center justify-between">
                <div className="w-11 h-11 rounded-2xl bg-emerald-500/20 text-emerald-600 border border-emerald-500/30 flex items-center justify-center shadow-xs">
                  <Boxes className="w-5 h-5" />
                </div>
                <span className="px-2.5 py-1 rounded-full text-[10px] font-black bg-emerald-100 text-emerald-800 border border-emerald-200">
                  +{metrics.averageGrossMargin}% Margin
                </span>
              </div>
              <div>
                <div className="text-2xl font-black text-slate-900 tracking-tight">
                  LKR {(metrics.totalValuation || 0).toLocaleString()}
                </div>
                <div className="text-xs font-bold text-slate-500 mt-0.5">
                  Stock Valuation (Retail: LKR {(metrics.potentialRetailRevenue || 0).toLocaleString()})
                </div>
              </div>
            </div>

            <div className="bg-gradient-to-br from-indigo-500/10 via-cyan-500/5 to-slate-900/5 rounded-3xl p-5 border border-indigo-500/20 shadow-xl space-y-3 hover:-translate-y-1 transition-all duration-300 transform-gpu">
              <div className="flex items-center justify-between">
                <div className="w-11 h-11 rounded-2xl bg-indigo-500/20 text-indigo-600 border border-indigo-500/30 flex items-center justify-center shadow-xs">
                  <Package className="w-5 h-5" />
                </div>
                <span className="px-2.5 py-1 rounded-full text-[10px] font-black bg-indigo-100 text-indigo-800 border border-indigo-200">
                  Warehouse Total
                </span>
              </div>
              <div>
                <div className="text-2xl font-black text-slate-900 tracking-tight">
                  {(metrics.totalPieces || 0).toLocaleString()} Pcs
                </div>
                <div className="text-xs font-bold text-slate-500 mt-0.5">Across {metrics.totalGrns || 0} Goods Receipts</div>
              </div>
            </div>

            <div className="bg-gradient-to-br from-amber-500/10 via-orange-500/5 to-slate-900/5 rounded-3xl p-5 border border-amber-500/20 shadow-xl space-y-3 hover:-translate-y-1 transition-all duration-300 transform-gpu">
              <div className="flex items-center justify-between">
                <div className="w-11 h-11 rounded-2xl bg-amber-500/20 text-amber-600 border border-amber-500/30 flex items-center justify-center shadow-xs">
                  <Clock className="w-5 h-5" />
                </div>
                <span className="px-2.5 py-1 rounded-full text-[10px] font-black bg-amber-100 text-amber-800 border border-amber-200">
                  Action Required
                </span>
              </div>
              <div>
                <div className="text-2xl font-black text-slate-900 tracking-tight">
                  {metrics.pendingInspectionCount || 0} GRNs
                </div>
                <div className="text-xs font-bold text-slate-500 mt-0.5">Requires QC Sign-off</div>
              </div>
            </div>

            <div className="bg-gradient-to-br from-rose-500/10 via-pink-500/5 to-slate-900/5 rounded-3xl p-5 border border-rose-500/20 shadow-xl space-y-3 hover:-translate-y-1 transition-all duration-300 transform-gpu">
              <div className="flex items-center justify-between">
                <div className="w-11 h-11 rounded-2xl bg-rose-500/20 text-rose-600 border border-rose-500/30 flex items-center justify-center shadow-xs">
                  <AlertTriangle className="w-5 h-5" />
                </div>
                <span className="px-2.5 py-1 rounded-full text-[10px] font-black bg-rose-100 text-rose-800 border border-rose-200">
                  Expiry Alert
                </span>
              </div>
              <div>
                <div className="text-2xl font-black text-slate-900 tracking-tight">
                  {metrics.expiringSoonCount || 0} Batches
                </div>
                <div className="text-xs font-bold text-slate-500 mt-0.5">Expiring Soon (&lt; 90 Days)</div>
              </div>
            </div>
          </>
        )}
      </div>

      {/* Main Content Area with Navigation Tabs */}
      <div className="bg-white rounded-3xl border border-slate-200/90 shadow-xl overflow-hidden">
        {/* Navigation Bar */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between border-b border-slate-100 p-4 sm:px-6 bg-slate-50/70 gap-4">
          {/* Tabs */}
          <div className="flex items-center gap-1 overflow-x-auto pb-2 sm:pb-0 scrollbar-none">
            <button
              onClick={() => setActiveTab("grn")}
              className={clsx(
                "px-4 py-2.5 rounded-2xl font-extrabold text-xs transition-all whitespace-nowrap flex items-center gap-2 cursor-pointer",
                activeTab === "grn"
                  ? "bg-emerald-600 text-white shadow-md shadow-emerald-600/20"
                  : "text-slate-600 hover:bg-slate-200/70 hover:text-slate-900"
              )}
            >
              <FileText className="w-4 h-4" />
              <span>All Goods Receipts ({grns.length})</span>
            </button>

            <button
              onClick={() => setActiveTab("qc")}
              className={clsx(
                "px-4 py-2.5 rounded-2xl font-extrabold text-xs transition-all whitespace-nowrap flex items-center gap-2 cursor-pointer",
                activeTab === "qc"
                  ? "bg-amber-600 text-white shadow-md shadow-amber-600/20"
                  : "text-slate-600 hover:bg-slate-200/70 hover:text-slate-900"
              )}
            >
              <Clock className="w-4 h-4" />
              <span>QC Inspection ({metrics.pendingInspectionCount})</span>
            </button>

            <button
              onClick={() => setActiveTab("expiry")}
              className={clsx(
                "px-4 py-2.5 rounded-2xl font-extrabold text-xs transition-all whitespace-nowrap flex items-center gap-2 cursor-pointer",
                activeTab === "expiry"
                  ? "bg-rose-600 text-white shadow-md shadow-rose-600/20"
                  : "text-slate-600 hover:bg-slate-200/70 hover:text-slate-900"
              )}
            >
              <Calendar className="w-4 h-4" />
              <span>Batch Expiry Alert ({metrics.expiringSoonCount})</span>
            </button>

            <button
              onClick={() => setActiveTab("categories")}
              className={clsx(
                "px-4 py-2.5 rounded-2xl font-extrabold text-xs transition-all whitespace-nowrap flex items-center gap-2 cursor-pointer",
                activeTab === "categories"
                  ? "bg-teal-600 text-white shadow-md shadow-teal-600/20"
                  : "text-slate-600 hover:bg-slate-200/70 hover:text-slate-900"
              )}
            >
              <Layers className="w-4 h-4" />
              <span>Category Breakdown</span>
            </button>
          </div>

          {/* Search Bar */}
          <div className="relative w-full sm:w-64">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search product, GRN, supplier..."
              className="w-full text-xs pl-9 pr-4 py-2 bg-white border border-slate-200 rounded-xl outline-none focus:border-emerald-600 text-slate-900 font-medium transition-all"
            />
          </div>
        </div>

        {/* Filters Header (Category & Status Dropdowns) */}
        <div className="p-4 sm:px-6 bg-slate-50/40 border-b border-slate-100 flex flex-wrap items-center gap-3 text-xs font-semibold text-slate-600">
          <div className="flex items-center gap-2">
            <Filter className="w-3.5 h-3.5 text-slate-500" />
            <span>Filter Category:</span>
            <select
              value={selectedCategory}
              onChange={(e) => setSelectedCategory(e.target.value)}
              className="bg-white border border-slate-200 text-slate-800 text-xs rounded-xl px-3 py-1.5 outline-none focus:border-emerald-600 font-bold cursor-pointer"
            >
              <option value="All">All Categories</option>
              <option value="Skincare">Skincare</option>
              <option value="Perfumes & Fragrances">Perfumes & Fragrances</option>
              <option value="Makeup">Makeup</option>
              <option value="Haircare">Haircare</option>
              <option value="Cosmetics">Cosmetics</option>
            </select>
          </div>

          <div className="flex items-center gap-2 ml-auto">
            <span>Filter Status:</span>
            <select
              value={selectedStatus}
              onChange={(e) => setSelectedStatus(e.target.value)}
              className="bg-white border border-slate-200 text-slate-800 text-xs rounded-xl px-3 py-1.5 outline-none focus:border-emerald-600 font-bold cursor-pointer"
            >
              <option value="All">All Statuses</option>
              <option value="Accepted">Accepted</option>
              <option value="Pending Inspection">Pending Inspection</option>
              <option value="Damaged / Return">Damaged / Return</option>
              <option value="Rejected">Rejected</option>
            </select>
          </div>
        </div>

        {/* Tab Content Display */}
        <div className="p-4 sm:p-6">
          {loading ? (
            <div className="py-16 text-center space-y-3">
              <Loader2 className="w-8 h-8 text-emerald-600 animate-spin mx-auto" />
              <p className="text-xs text-slate-500 font-semibold">Loading stock inventory & GRNs...</p>
            </div>
          ) : isStockManagerOnly ? (
            <div className="py-14 text-center space-y-4 bg-gradient-to-br from-slate-900 via-slate-950 to-emerald-950 text-white rounded-3xl p-8 border border-emerald-800/40 shadow-2xl relative overflow-hidden">
              <div className="w-16 h-16 rounded-3xl bg-amber-500/20 text-amber-400 border border-amber-500/30 flex items-center justify-center mx-auto shadow-inner">
                <Lock className="w-8 h-8" />
              </div>
              <div className="space-y-2 max-w-lg mx-auto">
                <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-black bg-amber-500/20 text-amber-300 border border-amber-500/40 uppercase tracking-widest">
                  <ShieldAlert className="w-3.5 h-3.5 text-amber-400" /> Security Notice: Stock Manager Access Scoped
                </div>
                <h3 className="text-xl font-black tracking-tight text-white">
                  GRN Records & Inventory Hidden
                </h3>
                <p className="text-xs text-slate-300/90 font-medium leading-relaxed">
                  Stock Managers can log new Goods Received Notes (GRN). Once submitted, all GRN records, stock valuations, edit capabilities, deletions, and PDF voucher exports are securely managed exclusively by the <strong>Super Administrator</strong>.
                </p>
              </div>
              <div className="pt-3 flex justify-center gap-3">
                <button
                  onClick={() => setShowNewGrnModal(true)}
                  className="btn-press bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white font-extrabold text-xs px-6 py-3 rounded-2xl shadow-lg shadow-emerald-900/40 flex items-center gap-2 cursor-pointer transition-all"
                >
                  <Plus className="w-4 h-4" />
                  <span>+ Log New GRN Entry</span>
                </button>
              </div>
            </div>
          ) : grns.length === 0 ? (
            <div className="py-16 text-center space-y-3 bg-slate-50/50 rounded-2xl border border-dashed border-slate-200">
              <Package className="w-12 h-12 text-slate-300 mx-auto" />
              <h3 className="text-sm font-black text-slate-700">No Goods Received Notes Found</h3>
              <p className="text-xs text-slate-500 max-w-sm mx-auto">
                No cosmetic stock records match your filter criteria. Click below to add a new GRN entry.
              </p>
              <button
                onClick={() => setShowNewGrnModal(true)}
                className="mt-2 btn-press bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-xs px-4 py-2 rounded-xl"
              >
                + Add GRN Record
              </button>
            </div>
          ) : activeTab === "grn" || activeTab === "qc" || activeTab === "expiry" ? (
            /* GRN Table View */
            <div className="overflow-x-auto border border-slate-100 rounded-2xl">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="bg-slate-100/70 border-b border-slate-200 text-slate-700 font-extrabold uppercase tracking-wider">
                    <th className="p-3.5">GRN & Invoice #</th>
                    <th className="p-3.5">Product & Category</th>
                    <th className="p-3.5">Supplier</th>
                    <th className="p-3.5 text-center">Boxes × Pcs</th>
                    <th className="p-3.5 text-center">Total Units</th>
                    {!isStockManagerOnly && <th className="p-3.5 text-right">Total Valuation</th>}
                    {!isStockManagerOnly && <th className="p-3.5 text-right">Retail Unit Price</th>}
                    <th className="p-3.5">Batch & Expiry</th>
                    <th className="p-3.5 text-center">Status</th>
                    <th className="p-3.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {grns
                    .filter((g) => {
                      if (activeTab === "qc") return g.status === "Pending Inspection" || g.status === "Damaged / Return";
                      if (activeTab === "expiry") {
                        if (!g.expiry_date) return false;
                        const exp = new Date(g.expiry_date);
                        const diff = exp.getTime() - Date.now();
                        return diff > 0 && diff <= 90 * 24 * 60 * 60 * 1000;
                      }
                      return true;
                    })
                    .map((item) => {
                      const unitCost = Number(item.unit_cost) || 0;
                      const retailPrice = Number(item.retail_selling_price) || 0;
                      const marginPct = unitCost > 0 ? (((retailPrice - unitCost) / unitCost) * 100).toFixed(0) : "0";

                      return (
                        <tr key={item.id} className="hover:bg-emerald-50/40 transition-colors group">
                          {/* GRN & Invoice */}
                          <td className="p-3.5 align-top">
                            <div className="font-extrabold text-slate-900 group-hover:text-emerald-600 transition-colors">
                              {item.grn_number}
                            </div>
                            <div className="text-[11px] text-slate-500 font-medium">Inv: {item.invoice_number}</div>
                            {item.order_number && (
                              <div className="text-[10px] text-slate-400 font-medium">PO: {item.order_number}</div>
                            )}
                          </td>

                          {/* Product */}
                          <td className="p-3.5 align-top max-w-xs">
                            <div className="font-extrabold text-slate-900 line-clamp-1">{item.product_name}</div>
                            <div className="text-[11px] font-bold text-slate-500 flex items-center gap-1.5 mt-0.5">
                              <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 border border-slate-200">
                                {item.category}
                              </span>
                              <span className="text-slate-400 font-mono text-[10px]">{item.product_id}</span>
                            </div>
                          </td>

                          {/* Supplier */}
                          <td className="p-3.5 align-top">
                            <div className="font-bold text-slate-800">{item.supplier_name}</div>
                            <div className="text-[11px] text-slate-400">
                              {new Date(item.created_at).toLocaleDateString()}
                            </div>
                          </td>

                          {/* Quantities */}
                          <td className="p-3.5 align-top text-center">
                            <div className="font-black text-slate-900">
                              {item.boxes_count} boxes <span className="text-slate-400 font-normal">× {item.pieces_per_box}</span>
                            </div>
                          </td>

                          {/* Total Units */}
                          <td className="p-3.5 align-top text-center">
                            <div className="text-xs font-black text-emerald-600 bg-emerald-50 border border-emerald-200 py-1 px-2 rounded-xl inline-block">
                              {item.total_pieces} Pcs
                            </div>
                          </td>

                          {/* Financial Valuation (Admin Only) */}
                          {!isStockManagerOnly && (
                            <td className="p-3.5 align-top text-right">
                              <div className="font-black text-slate-900">
                                LKR {(Number(item.total_amount) || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                              </div>
                              <div className="text-[11px] text-slate-500 font-medium">
                                Unit Cost: LKR {unitCost.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                              </div>
                            </td>
                          )}

                          {/* Retail Price (Admin Only) */}
                          {!isStockManagerOnly && (
                            <td className="p-3.5 align-top text-right">
                              <div className="font-black text-slate-900">
                                LKR {retailPrice.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                              </div>
                              <div className="text-[11px] font-bold text-emerald-600 flex items-center justify-end gap-0.5">
                                <TrendingUp className="w-3 h-3" /> +{marginPct}% Margin
                              </div>
                            </td>
                          )}

                          {/* Batch & Expiry */}
                          <td className="p-3.5 align-top">
                            <div className="font-extrabold font-mono text-slate-800 text-[11px]">
                              {item.batch_number || "No Batch #"}
                            </div>
                            {item.expiry_date ? (
                              <div
                                className={clsx(
                                  "text-[11px] font-bold flex items-center gap-1 mt-0.5",
                                  new Date(item.expiry_date).getTime() - Date.now() < 90 * 24 * 60 * 60 * 1000
                                    ? "text-rose-600"
                                    : "text-slate-500"
                                )}
                              >
                                <Calendar className="w-3 h-3" /> Exp: {item.expiry_date}
                              </div>
                            ) : (
                              <div className="text-[11px] text-slate-400">No Expiry Date</div>
                            )}
                          </td>

                          {/* Status Badge */}
                          <td className="p-3.5 align-top text-center">
                            <span
                              className={clsx(
                                "inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-extrabold border shadow-xs",
                                item.status === "Accepted" && "bg-emerald-50 text-emerald-700 border-emerald-200",
                                item.status === "Pending Inspection" && "bg-amber-50 text-amber-700 border-amber-200",
                                item.status === "Damaged / Return" && "bg-rose-50 text-rose-700 border-rose-200",
                                item.status === "Rejected" && "bg-slate-100 text-slate-700 border-slate-300"
                              )}
                            >
                              {item.status === "Accepted" && <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />}
                              {item.status === "Pending Inspection" && <Clock className="w-3.5 h-3.5 text-amber-600" />}
                              {item.status === "Damaged / Return" && <AlertTriangle className="w-3.5 h-3.5 text-rose-600" />}
                              <span>{item.status}</span>
                            </span>
                          </td>

                          {/* Quick Actions (Super Admin Edit, Delete, Export PDF) */}
                          <td className="p-3.5 align-top text-right">
                            <div className="flex items-center justify-end gap-1.5">
                              <button
                                onClick={() => setShowVoucherModal(item)}
                                className="p-1.5 rounded-xl bg-slate-100 hover:bg-emerald-100 text-slate-700 hover:text-emerald-700 transition-colors cursor-pointer"
                                title="Export PDF / Print GRN Voucher"
                              >
                                <Printer className="w-4 h-4" />
                              </button>

                              {isAdmin && (
                                <button
                                  onClick={() => handleOpenEditGrn(item)}
                                  className="p-1.5 rounded-xl bg-blue-50 hover:bg-blue-100 text-blue-700 transition-colors cursor-pointer"
                                  title="Super Admin Edit GRN Details"
                                >
                                  <Edit3 className="w-4 h-4" />
                                </button>
                              )}

                              {isAdmin && (
                                <button
                                  onClick={() => handleDeleteGrn(item.id, item.grn_number)}
                                  className="p-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 transition-colors cursor-pointer"
                                  title="Super Admin Delete GRN Record"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              )}

                              {item.status === "Pending Inspection" && isAdmin && (
                                <button
                                  onClick={() => handleUpdateStatus(item.id, "Accepted")}
                                  className="px-2.5 py-1 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-[11px] shadow-xs cursor-pointer flex items-center gap-1 transition-all"
                                >
                                  <Check className="w-3.5 h-3.5" /> QC Pass
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                </tbody>
              </table>
            </div>
          ) : (
            /* Category Breakdown View */
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {["Skincare", "Perfumes & Fragrances", "Makeup", "Haircare", "Cosmetics"].map((catName) => {
                const catItems = grns.filter((g) => g.category === catName);
                const catValuation = catItems.reduce((acc, g) => acc + (Number(g.total_amount) || 0), 0);
                const catPieces = catItems.reduce((acc, g) => acc + (Number(g.total_pieces) || 0), 0);

                return (
                  <div
                    key={catName}
                    className="p-5 rounded-2xl bg-slate-50/80 border border-slate-200/90 space-y-3 hover:border-blue-300 transition-all shadow-xs"
                  >
                    <div className="flex items-center justify-between border-b border-slate-200 pb-2.5">
                      <h4 className="font-black text-slate-900 text-sm flex items-center gap-2">
                        <Tag className="w-4 h-4 text-blue-600" /> {catName}
                      </h4>
                      <span className="px-2.5 py-0.5 rounded-full text-[11px] font-extrabold bg-blue-100 text-blue-700">
                        {catItems.length} GRNs
                      </span>
                    </div>

                    <div className="space-y-1.5 text-xs">
                      <div className="flex justify-between text-slate-600 font-medium">
                        <span>Total Units Stocked:</span>
                        <strong className="text-slate-900">{catPieces.toLocaleString()} Pcs</strong>
                      </div>
                      <div className="flex justify-between text-slate-600 font-medium">
                        <span>Purchase Valuation:</span>
                        <strong className="text-slate-900">LKR {catValuation.toLocaleString()}</strong>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* NEW GRN CREATION MODAL */}
      {showNewGrnModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-slate-950/80 animate-in fade-in">
          <div className="bg-white rounded-3xl max-w-xl w-full shadow-2xl border border-slate-200/90 flex flex-col max-h-[85vh] overflow-hidden transform-gpu animate-in zoom-in-95">
            {/* Pinned Header */}
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100 bg-slate-50/60 shrink-0">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-2xl bg-blue-50 text-blue-600 border border-blue-200 flex items-center justify-center font-bold shadow-xs">
                  <Package className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-black text-slate-900 text-base tracking-tight">Goods Received Note (GRN) Entry</h3>
                  <p className="text-[11px] text-slate-500 font-medium">Receive luxury cosmetic stock into inventory</p>
                </div>
              </div>
              <button
                onClick={() => setShowNewGrnModal(false)}
                className="text-slate-400 hover:text-slate-600 p-1.5 rounded-full hover:bg-slate-200/70 transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Scrollable Form Body */}
            <form onSubmit={handleCreateGrn} className="flex flex-col overflow-hidden flex-1">
              <div className="p-5 space-y-3.5 text-xs overflow-y-auto flex-1 scrollbar-thin">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {/* Supplier Name */}
                  <div className="space-y-1">
                    <label className="font-bold text-slate-700 block text-[11px]">Supplier Name *</label>
                    <input
                      type="text"
                      required
                      value={formData.supplier_name}
                      onChange={(e) => setFormData({ ...formData, supplier_name: e.target.value })}
                      placeholder="e.g. L'Oréal Luxury Sri Lanka"
                      className="w-full text-xs p-2.5 bg-slate-50 border border-slate-200 rounded-xl outline-none focus:border-blue-600 focus:bg-white text-slate-900 font-medium transition-all"
                    />
                  </div>

                  {/* Vendor Invoice Number */}
                  <div className="space-y-1">
                    <label className="font-bold text-slate-700 block text-[11px]">Vendor Invoice # *</label>
                    <input
                      type="text"
                      required
                      value={formData.invoice_number}
                      onChange={(e) => setFormData({ ...formData, invoice_number: e.target.value })}
                      placeholder="e.g. INV-LOR-9921"
                      className="w-full text-xs p-2.5 bg-slate-50 border border-slate-200 rounded-xl outline-none focus:border-blue-600 focus:bg-white text-slate-900 font-medium transition-all"
                    />
                  </div>

                  {/* Product ID */}
                  <div className="space-y-1">
                    <label className="font-bold text-slate-700 block text-[11px]">Product ID / SKU *</label>
                    <input
                      type="text"
                      required
                      value={formData.product_id}
                      onChange={(e) => setFormData({ ...formData, product_id: e.target.value.toUpperCase() })}
                      placeholder="e.g. COS-DIOR-01"
                      className="w-full text-xs p-2.5 bg-slate-50 border border-slate-200 rounded-xl outline-none focus:border-blue-600 focus:bg-white text-slate-900 font-bold font-mono transition-all"
                    />
                  </div>

                  {/* Category */}
                  <div className="space-y-1">
                    <label className="font-bold text-slate-700 block text-[11px]">Category *</label>
                    <select
                      value={formData.category}
                      onChange={(e) => setFormData({ ...formData, category: e.target.value })}
                      className="w-full text-xs p-2.5 bg-slate-50 border border-slate-200 rounded-xl outline-none focus:border-blue-600 focus:bg-white text-slate-900 font-bold cursor-pointer transition-all"
                    >
                      <option value="Skincare">Skincare</option>
                      <option value="Perfumes & Fragrances">Perfumes & Fragrances</option>
                      <option value="Makeup">Makeup</option>
                      <option value="Haircare">Haircare</option>
                      <option value="Cosmetics">Cosmetics</option>
                    </select>
                  </div>
                </div>

                {/* Product Name */}
                <div className="space-y-1">
                  <label className="font-bold text-slate-700 block text-[11px]">Product Full Name *</label>
                  <input
                    type="text"
                    required
                    value={formData.product_name}
                    onChange={(e) => setFormData({ ...formData, product_name: e.target.value })}
                    placeholder="e.g. Dior Sauvage Elixir Eau de Parfum (60ml)"
                    className="w-full text-xs p-2.5 bg-slate-50 border border-slate-200 rounded-xl outline-none focus:border-blue-600 focus:bg-white text-slate-900 font-medium transition-all"
                  />
                </div>

                {/* Quantities & Pricing Row */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 bg-blue-50/60 p-3.5 rounded-2xl border border-blue-100">
                  <div className="space-y-1">
                    <label className="font-bold text-slate-700 block text-[10px]">Boxes Count</label>
                    <input
                      type="number"
                      min="1"
                      value={formData.boxes_count}
                      onChange={(e) => setFormData({ ...formData, boxes_count: parseInt(e.target.value) || 1 })}
                      className="w-full text-xs p-2 bg-white border border-slate-200 rounded-xl outline-none text-slate-900 font-bold"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="font-bold text-slate-700 block text-[10px]">Pcs / Box</label>
                    <input
                      type="number"
                      min="1"
                      value={formData.pieces_per_box}
                      onChange={(e) => setFormData({ ...formData, pieces_per_box: parseInt(e.target.value) || 1 })}
                      className="w-full text-xs p-2 bg-white border border-slate-200 rounded-xl outline-none text-slate-900 font-bold"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="font-bold text-slate-700 block text-[10px]">Box Cost (LKR)</label>
                    <input
                      type="number"
                      min="0"
                      value={formData.box_purchase_cost}
                      onChange={(e) => setFormData({ ...formData, box_purchase_cost: parseFloat(e.target.value) || 0 })}
                      className="w-full text-xs p-2 bg-white border border-slate-200 rounded-xl outline-none text-slate-900 font-bold"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="font-bold text-slate-700 block text-[10px]">Retail Price (LKR)</label>
                    <input
                      type="number"
                      min="0"
                      value={formData.retail_selling_price}
                      onChange={(e) =>
                        setFormData({ ...formData, retail_selling_price: parseFloat(e.target.value) || 0 })
                      }
                      className="w-full text-xs p-2 bg-white border border-slate-200 rounded-xl outline-none text-slate-900 font-bold"
                    />
                  </div>
                </div>

                {/* Calculated Summary Bar */}
                <div className="p-2.5 bg-slate-950 text-white rounded-xl flex items-center justify-between text-[10px] font-bold shadow-xs">
                  <div>
                    Units: <span className="text-cyan-400">{calcTotalPieces} Pcs</span>
                  </div>
                  <div>
                    Unit Cost: <span className="text-cyan-400">LKR {calcUnitCost.toFixed(2)}</span>
                  </div>
                  <div>
                    Valuation: <span className="text-emerald-400">LKR {calcTotalCost.toLocaleString()}</span>
                  </div>
                  <div>
                    Margin: <span className="text-amber-300">+{calcMargin.toFixed(0)}%</span>
                  </div>
                </div>

                {/* Batch, Expiry & QC Status */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <div className="space-y-1">
                    <label className="font-bold text-slate-700 block text-[11px]">Batch Number</label>
                    <input
                      type="text"
                      value={formData.batch_number}
                      onChange={(e) => setFormData({ ...formData, batch_number: e.target.value })}
                      placeholder="BT-COS-101"
                      className="w-full text-xs p-2 bg-slate-50 border border-slate-200 rounded-xl outline-none text-slate-900 font-mono"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="font-bold text-slate-700 block text-[11px]">Expiry Date</label>
                    <input
                      type="date"
                      value={formData.expiry_date}
                      onChange={(e) => setFormData({ ...formData, expiry_date: e.target.value })}
                      className="w-full text-xs p-2 bg-slate-50 border border-slate-200 rounded-xl outline-none text-slate-900 font-medium"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="font-bold text-slate-700 block text-[11px]">Initial QC Status</label>
                    <select
                      value={formData.status}
                      onChange={(e) => setFormData({ ...formData, status: e.target.value })}
                      className="w-full text-xs p-2 bg-slate-50 border border-slate-200 rounded-xl outline-none font-bold cursor-pointer"
                    >
                      <option value="Accepted">Accepted</option>
                      <option value="Pending Inspection">Pending Inspection</option>
                      <option value="Damaged / Return">Damaged / Return</option>
                    </select>
                  </div>
                </div>

                {/* Notes */}
                <div className="space-y-1">
                  <label className="font-bold text-slate-700 block text-[11px]">Condition Notes / Remarks</label>
                  <textarea
                    rows={2}
                    value={formData.condition_notes}
                    onChange={(e) => setFormData({ ...formData, condition_notes: e.target.value })}
                    placeholder="e.g. Verified factory safety seal."
                    className="w-full text-xs p-2 bg-slate-50 border border-slate-200 rounded-xl outline-none text-slate-900 font-medium"
                  />
                </div>
              </div>

              {/* Pinned Footer */}
              <div className="px-5 py-3 border-t border-slate-100 bg-slate-50/60 shrink-0 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowNewGrnModal(false)}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-slate-600 font-bold hover:bg-slate-100 transition-colors text-xs cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="btn-press bg-blue-600 hover:bg-blue-700 text-white font-extrabold text-xs px-5 py-2 rounded-xl shadow-md disabled:opacity-50 transition-all cursor-pointer flex items-center gap-2"
                >
                  {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>Save GRN to Stock</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {/* SUPER ADMIN EDIT GRN MODAL */}
      {showEditGrnModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-slate-950/80 animate-in fade-in">
          <div className="bg-white rounded-3xl max-w-xl w-full shadow-2xl border border-slate-200/90 flex flex-col max-h-[85vh] overflow-hidden transform-gpu animate-in zoom-in-95">
            {/* Pinned Header */}
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100 bg-slate-50/60 shrink-0">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-2xl bg-amber-50 text-amber-600 border border-amber-200 flex items-center justify-center font-bold shadow-xs">
                  <Edit3 className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-black text-slate-900 text-base tracking-tight">Edit GRN Record (Super Admin)</h3>
                  <p className="text-[11px] text-slate-500 font-mono">Modifying Ref: {editFormData.grn_number || editFormData.id}</p>
                </div>
              </div>
              <button
                onClick={() => setShowEditGrnModal(null)}
                className="text-slate-400 hover:text-slate-600 p-1.5 rounded-full hover:bg-slate-200/70 transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Scrollable Edit Form Body */}
            <form onSubmit={handleSaveEditGrn} className="flex flex-col overflow-hidden flex-1">
              <div className="p-5 space-y-3.5 text-xs overflow-y-auto flex-1 scrollbar-thin">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {/* Supplier Name */}
                  <div className="space-y-1">
                    <label className="font-bold text-slate-700 block text-[11px]">Supplier Name *</label>
                    <input
                      type="text"
                      required
                      value={editFormData.supplier_name}
                      onChange={(e) => setEditFormData({ ...editFormData, supplier_name: e.target.value })}
                      className="w-full text-xs p-2.5 bg-slate-50 border border-slate-200 rounded-xl outline-none focus:border-amber-600 focus:bg-white text-slate-900 font-medium transition-all"
                    />
                  </div>

                  {/* Vendor Invoice Number */}
                  <div className="space-y-1">
                    <label className="font-bold text-slate-700 block text-[11px]">Vendor Invoice # *</label>
                    <input
                      type="text"
                      required
                      value={editFormData.invoice_number}
                      onChange={(e) => setEditFormData({ ...editFormData, invoice_number: e.target.value })}
                      className="w-full text-xs p-2.5 bg-slate-50 border border-slate-200 rounded-xl outline-none focus:border-amber-600 focus:bg-white text-slate-900 font-medium transition-all"
                    />
                  </div>

                  {/* Product ID */}
                  <div className="space-y-1">
                    <label className="font-bold text-slate-700 block text-[11px]">Product ID / SKU *</label>
                    <input
                      type="text"
                      required
                      value={editFormData.product_id}
                      onChange={(e) => setEditFormData({ ...editFormData, product_id: e.target.value.toUpperCase() })}
                      className="w-full text-xs p-2.5 bg-slate-50 border border-slate-200 rounded-xl outline-none focus:border-amber-600 focus:bg-white text-slate-900 font-bold font-mono transition-all"
                    />
                  </div>

                  {/* Category */}
                  <div className="space-y-1">
                    <label className="font-bold text-slate-700 block text-[11px]">Category *</label>
                    <select
                      value={editFormData.category}
                      onChange={(e) => setEditFormData({ ...editFormData, category: e.target.value })}
                      className="w-full text-xs p-2.5 bg-slate-50 border border-slate-200 rounded-xl outline-none focus:border-amber-600 focus:bg-white text-slate-900 font-bold cursor-pointer transition-all"
                    >
                      <option value="Skincare">Skincare</option>
                      <option value="Perfumes & Fragrances">Perfumes & Fragrances</option>
                      <option value="Makeup">Makeup</option>
                      <option value="Haircare">Haircare</option>
                      <option value="Cosmetics">Cosmetics</option>
                    </select>
                  </div>
                </div>

                {/* Product Name */}
                <div className="space-y-1">
                  <label className="font-bold text-slate-700 block text-[11px]">Product Full Name *</label>
                  <input
                    type="text"
                    required
                    value={editFormData.product_name}
                    onChange={(e) => setEditFormData({ ...editFormData, product_name: e.target.value })}
                    className="w-full text-xs p-2.5 bg-slate-50 border border-slate-200 rounded-xl outline-none focus:border-amber-600 focus:bg-white text-slate-900 font-medium transition-all"
                  />
                </div>

                {/* Quantities & Pricing Row */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 bg-amber-50/60 p-3.5 rounded-2xl border border-amber-100">
                  <div className="space-y-1">
                    <label className="font-bold text-slate-700 block text-[10px]">Boxes Count</label>
                    <input
                      type="number"
                      min="1"
                      value={editFormData.boxes_count}
                      onChange={(e) => setEditFormData({ ...editFormData, boxes_count: parseInt(e.target.value) || 1 })}
                      className="w-full text-xs p-2 bg-white border border-slate-200 rounded-xl outline-none text-slate-900 font-bold"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="font-bold text-slate-700 block text-[10px]">Pcs / Box</label>
                    <input
                      type="number"
                      min="1"
                      value={editFormData.pieces_per_box}
                      onChange={(e) => setEditFormData({ ...editFormData, pieces_per_box: parseInt(e.target.value) || 1 })}
                      className="w-full text-xs p-2 bg-white border border-slate-200 rounded-xl outline-none text-slate-900 font-bold"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="font-bold text-slate-700 block text-[10px]">Box Cost (LKR)</label>
                    <input
                      type="number"
                      min="0"
                      value={editFormData.box_purchase_cost}
                      onChange={(e) => setEditFormData({ ...editFormData, box_purchase_cost: parseFloat(e.target.value) || 0 })}
                      className="w-full text-xs p-2 bg-white border border-slate-200 rounded-xl outline-none text-slate-900 font-bold"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="font-bold text-slate-700 block text-[10px]">Retail Price (LKR)</label>
                    <input
                      type="number"
                      min="0"
                      value={editFormData.retail_selling_price}
                      onChange={(e) =>
                        setEditFormData({ ...editFormData, retail_selling_price: parseFloat(e.target.value) || 0 })
                      }
                      className="w-full text-xs p-2 bg-white border border-slate-200 rounded-xl outline-none text-slate-900 font-bold"
                    />
                  </div>
                </div>

                {/* Batch, Expiry & Status */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <div className="space-y-1">
                    <label className="font-bold text-slate-700 block text-[11px]">Batch Number</label>
                    <input
                      type="text"
                      value={editFormData.batch_number}
                      onChange={(e) => setEditFormData({ ...editFormData, batch_number: e.target.value })}
                      className="w-full text-xs p-2 bg-slate-50 border border-slate-200 rounded-xl outline-none text-slate-900 font-mono"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="font-bold text-slate-700 block text-[11px]">Expiry Date</label>
                    <input
                      type="date"
                      value={editFormData.expiry_date}
                      onChange={(e) => setEditFormData({ ...editFormData, expiry_date: e.target.value })}
                      className="w-full text-xs p-2 bg-slate-50 border border-slate-200 rounded-xl outline-none text-slate-900 font-medium"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="font-bold text-slate-700 block text-[11px]">QC / Inventory Status</label>
                    <select
                      value={editFormData.status}
                      onChange={(e) => setEditFormData({ ...editFormData, status: e.target.value })}
                      className="w-full text-xs p-2 bg-slate-50 border border-slate-200 rounded-xl outline-none font-bold cursor-pointer"
                    >
                      <option value="Accepted">Accepted</option>
                      <option value="Pending Inspection">Pending Inspection</option>
                      <option value="Damaged / Return">Damaged / Return</option>
                      <option value="Rejected">Rejected</option>
                    </select>
                  </div>
                </div>

                {/* Notes */}
                <div className="space-y-1">
                  <label className="font-bold text-slate-700 block text-[11px]">Condition Notes / Remarks</label>
                  <textarea
                    rows={2}
                    value={editFormData.condition_notes}
                    onChange={(e) => setEditFormData({ ...editFormData, condition_notes: e.target.value })}
                    className="w-full text-xs p-2 bg-slate-50 border border-slate-200 rounded-xl outline-none text-slate-900 font-medium"
                  />
                </div>
              </div>

              {/* Pinned Footer */}
              <div className="px-5 py-3 border-t border-slate-100 bg-slate-50/60 shrink-0 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowEditGrnModal(null)}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-slate-600 font-bold hover:bg-slate-100 transition-colors text-xs cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="btn-press bg-amber-600 hover:bg-amber-700 text-white font-extrabold text-xs px-5 py-2 rounded-xl shadow-md disabled:opacity-50 transition-all cursor-pointer flex items-center gap-2"
                >
                  {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>Save Changes (Super Admin)</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* PRINTABLE VOUCHER MODAL */}
      {showVoucherModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-slate-950/80 animate-in fade-in">
          <div className="bg-white rounded-3xl max-w-lg w-full shadow-2xl border border-slate-200/90 flex flex-col max-h-[85vh] overflow-hidden transform-gpu animate-in zoom-in-95">
            {/* Pinned Header */}
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100 bg-slate-50/60 shrink-0">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-blue-600 text-white font-black flex items-center justify-center text-sm shadow-xs">
                  MOB
                </div>
                <div>
                  <h2 className="font-black text-slate-900 text-base">GOODS RECEIVED NOTE VOUCHER</h2>
                  <p className="text-[11px] text-slate-500 font-mono">3-Way Match Ref: {showVoucherModal.grn_number}</p>
                </div>
              </div>
              <button
                onClick={() => setShowVoucherModal(null)}
                className="text-slate-400 hover:text-slate-600 p-1.5 rounded-full hover:bg-slate-200/70 transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Voucher Details Body */}
            <div className="p-5 space-y-3.5 text-xs overflow-y-auto flex-1 scrollbar-thin">
              <div className="grid grid-cols-2 gap-3 bg-slate-50 p-3.5 rounded-2xl border border-slate-100">
                <div>
                  <span className="text-slate-500 block text-[10px] font-medium">Supplier Name:</span>
                  <strong className="text-slate-900 text-xs">{showVoucherModal.supplier_name}</strong>
                </div>
                <div>
                  <span className="text-slate-500 block text-[10px] font-medium">Invoice Number:</span>
                  <strong className="text-slate-900 font-mono text-xs">{showVoucherModal.invoice_number}</strong>
                </div>
                <div>
                  <span className="text-slate-500 block text-[10px] font-medium">Purchase Order #:</span>
                  <strong className="text-slate-800 font-mono text-xs">{showVoucherModal.order_number || "N/A"}</strong>
                </div>
                <div>
                  <span className="text-slate-500 block text-[10px] font-medium">Receipt Date:</span>
                  <strong className="text-slate-800 text-xs">
                    {new Date(showVoucherModal.created_at).toLocaleDateString()}
                  </strong>
                </div>
              </div>

              {/* Product Spec Table */}
              <div className="border border-slate-200 rounded-2xl p-3.5 space-y-1.5">
                <div className="font-black text-slate-900 text-xs">{showVoucherModal.product_name}</div>
                <div className="flex items-center gap-2 text-slate-600 font-medium text-[11px]">
                  <span>SKU: {showVoucherModal.product_id}</span>
                  <span>•</span>
                  <span>Category: {showVoucherModal.category}</span>
                </div>
                <div className="grid grid-cols-3 gap-2 pt-2 border-t border-slate-100 text-slate-800 font-bold text-[11px]">
                  <div>Boxes: {showVoucherModal.boxes_count}</div>
                  <div>Pcs/Box: {showVoucherModal.pieces_per_box}</div>
                  <div>Total: {showVoucherModal.total_pieces} Pcs</div>
                </div>
              </div>

              {/* Financial Breakdown */}
              <div className="bg-slate-950 text-white p-3.5 rounded-2xl space-y-1">
                <div className="flex justify-between text-xs">
                  <span>Total Purchase Cost:</span>
                  <strong className="text-cyan-400">
                    LKR {(Number(showVoucherModal.total_amount) || 0).toLocaleString()}
                  </strong>
                </div>
                <div className="flex justify-between text-slate-400 text-[11px]">
                  <span>Calculated Unit Cost:</span>
                  <span>LKR {(Number(showVoucherModal.unit_cost) || 0).toFixed(2)}</span>
                </div>
                <div className="flex justify-between text-slate-400 text-[11px]">
                  <span>Retail Selling Price:</span>
                  <span>LKR {(Number(showVoucherModal.retail_selling_price) || 0).toFixed(2)}</span>
                </div>
              </div>
            </div>

            {/* Pinned Footer */}
            <div className="px-5 py-3 border-t border-slate-100 bg-slate-50/60 shrink-0 flex items-center justify-between">
              <div className="text-[10px] text-slate-500 italic">
                Received by: {showVoucherModal.received_by_name || "Stock Manager"}
              </div>
              <button
                onClick={() => window.print()}
                className="btn-press bg-blue-600 text-white font-extrabold text-xs px-4 py-2 rounded-xl flex items-center gap-1.5 cursor-pointer shadow-md"
              >
                <Printer className="w-3.5 h-3.5" /> Print Voucher
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
