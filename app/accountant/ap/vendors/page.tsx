"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  Building2, Plus, Search, ShieldCheck, AlertCircle, CheckCircle2, XCircle,
  FileText, Wallet, Clock, ArrowRight, Eye, RefreshCw, Lock, Table, Filter
} from "lucide-react";
import AppShell from "@/components/AppShell";
import CsvViewerModal from "@/components/CsvViewerModal";

export default function VendorMasterPage() {
  const [loading, setLoading] = useState(true);
  const [vendors, setVendors] = useState<any[]>([]);
  const [activeTab, setActiveTab] = useState<string>("ALL");
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedVendor, setSelectedVendor] = useState<any | null>(null);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [csvModalOpen, setCsvModalOpen] = useState(false);
  const [csvData, setCsvData] = useState("");

  // New Vendor Form
  const [formData, setFormData] = useState({
    legal_name: "",
    display_name: "",
    vendor_type: "Supplier",
    reg_number: "",
    vat_tax_number: "",
    contact_person: "",
    email: "",
    phone: "",
    address: "",
    country: "Sri Lanka",
    bank_name: "Commercial Bank",
    bank_branch: "Main Branch",
    account_number: "",
    payment_terms: "Net 30",
    currency: "LKR",
    default_expense_account: "6000",
    default_payable_account: "2000",
    cost_center: "Operations",
    notes: "",
  });

  async function fetchVendors() {
    setLoading(true);
    try {
      const res = await fetch(`/api/accountant/ap/vendors?status=${activeTab}`);
      if (res.ok) {
        const json = await res.json();
        setVendors(json.vendors || []);
      }
    } catch (err) {
      console.error("Failed to fetch vendors:", err);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    fetchVendors();
  }, [activeTab]);

  async function handleCreateVendor(e: React.FormEvent) {
    e.preventDefault();
    try {
      const res = await fetch("/api/accountant/ap/vendors", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(formData),
      });

      if (res.ok) {
        setShowCreateModal(false);
        setFormData({
          legal_name: "", display_name: "", vendor_type: "Supplier", reg_number: "", vat_tax_number: "",
          contact_person: "", email: "", phone: "", address: "", country: "Sri Lanka", bank_name: "Commercial Bank",
          bank_branch: "Main Branch", account_number: "", payment_terms: "Net 30", currency: "LKR",
          default_expense_account: "6000", default_payable_account: "2000", cost_center: "Operations", notes: "",
        });
        fetchVendors();
      } else {
        const errJson = await res.json();
        alert(errJson.error || "Failed to create vendor");
      }
    } catch (err) {
      alert("Error submitting vendor form");
    }
  }

  async function handleUpdateStatus(vendor_id: string, action: string, notes?: string) {
    try {
      const res = await fetch("/api/accountant/ap/vendors", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ vendor_id, action, notes }),
      });

      if (res.ok) {
        if (selectedVendor && selectedVendor.id === vendor_id) {
          setSelectedVendor(null);
        }
        fetchVendors();
      }
    } catch (err) {
      console.error("Status update error:", err);
    }
  }

  function handleOpenCsvViewer() {
    const csvContent = `Vendor Code,Legal Name,Display Name,Status,Bank Name,Account Number,Payment Terms,Currency
VEND-001,Dialog Axiata PLC,Dialog Telecommunications,Active,Commercial Bank,1010049281,Net 30,LKR
VEND-002,MAS Holdings Corporate,MAS Corporate,Active,Hatton National Bank,8002948192,Net 30,LKR
VEND-003,Abans Electricals PLC,Abans Equipment,Under Review,Sampath Bank,0019284711,Net 15,LKR`;
    setCsvData(csvContent);
    setCsvModalOpen(true);
  }

  const filteredVendors = vendors.filter((v) => {
    const term = searchTerm.toLowerCase();
    return (
      (v.legal_name || "").toLowerCase().includes(term) ||
      (v.display_name || "").toLowerCase().includes(term) ||
      (v.vendor_code || "").toLowerCase().includes(term) ||
      (v.email || "").toLowerCase().includes(term)
    );
  });

  return (
    <AppShell>
      <div className="max-w-7xl mx-auto space-y-6 pb-12">
        {/* Header */}
        <div className="bg-gradient-to-r from-blue-900 via-indigo-900 to-slate-900 text-white rounded-3xl p-6 border border-white/20 shadow-xl flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div>
            <span className="text-[10px] uppercase tracking-widest font-mono font-bold bg-blue-500/20 text-blue-300 px-3 py-1 rounded-full border border-blue-400/30">
              Vendor Directory & Verification Onboarding
            </span>
            <h1 className="text-2xl font-bold mt-2 flex items-center gap-2">
              <Building2 className="w-6 h-6 text-blue-400" />
              Vendor Master Management
            </h1>
            <p className="text-sm text-slate-300 mt-1">
              Manage vendor profiles, tax registration, banking details, payment terms, and onboarding approvals.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={handleOpenCsvViewer}
              className="btn-press flex items-center gap-2 bg-white/10 hover:bg-white/20 text-white text-xs font-bold px-4 py-2.5 rounded-2xl border border-white/20 transition-all cursor-pointer"
            >
              <Table className="w-4 h-4 text-emerald-300" />
              Inspect CSV
            </button>
            <button
              onClick={() => setShowCreateModal(true)}
              className="btn-press flex items-center gap-2 bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold px-4 py-2.5 rounded-2xl shadow-lg border border-blue-400/30 transition-all cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Onboard New Vendor
            </button>
          </div>
        </div>

        {/* Tabs & Search Filter */}
        <div className="bg-white border border-slate-200 rounded-3xl p-4 shadow-sm flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 md:pb-0">
            {["ALL", "Under Review", "Active", "Inactive", "Blocked"].map((tab) => (
              <button
                key={tab}
                onClick={() => setActiveTab(tab)}
                className={`text-xs font-bold px-4 py-2 rounded-2xl transition-all cursor-pointer whitespace-nowrap ${
                  activeTab === tab
                    ? "bg-blue-600 text-white shadow-xs"
                    : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                }`}
              >
                {tab === "Under Review" ? "Onboarding / Review" : tab}
              </button>
            ))}
          </div>

          <div className="relative w-full md:w-72">
            <Search className="w-4 h-4 absolute left-3 top-3 text-slate-400" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search by name, code, email..."
              className="w-full text-xs pl-9 pr-4 py-2.5 bg-slate-50 border border-slate-200 rounded-2xl focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
        </div>

        {/* Vendor Table */}
        <div className="bg-white border border-slate-200 rounded-3xl overflow-hidden shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs text-slate-600">
              <thead className="bg-slate-50 text-slate-500 uppercase tracking-wider font-bold border-b border-slate-200 text-[10px]">
                <tr>
                  <th className="px-6 py-4">Vendor Code & Name</th>
                  <th className="px-6 py-4">Type & Contact</th>
                  <th className="px-6 py-4">Bank & Account</th>
                  <th className="px-6 py-4">Payment Terms</th>
                  <th className="px-6 py-4">Status</th>
                  <th className="px-6 py-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-medium">
                {filteredVendors.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-6 py-8 text-center text-slate-400">
                      No vendors found matching criteria.
                    </td>
                  </tr>
                ) : (
                  filteredVendors.map((v) => (
                    <tr key={v.id} className="hover:bg-slate-50/80 transition-colors">
                      <td className="px-6 py-4">
                        <div className="font-bold text-slate-900 text-sm">{v.display_name || v.legal_name}</div>
                        <div className="text-[10px] text-slate-400 font-mono mt-0.5">{v.vendor_code} • {v.legal_name}</div>
                      </td>
                      <td className="px-6 py-4">
                        <div className="text-slate-900 font-semibold">{v.vendor_type || "Supplier"}</div>
                        <div className="text-[10px] text-slate-500">{v.contact_person || v.email || "No contact info"}</div>
                      </td>
                      <td className="px-6 py-4">
                        <div className="text-slate-900 font-semibold">{v.bank_name || "Unverified Bank"}</div>
                        <div className="text-[10px] text-slate-500 font-mono">{v.account_number || "A/C Pending"}</div>
                      </td>
                      <td className="px-6 py-4">
                        <span className="bg-slate-100 text-slate-700 font-bold px-2.5 py-1 rounded-lg text-[10px]">
                          {v.payment_terms || "Net 30"}
                        </span>
                      </td>
                      <td className="px-6 py-4">
                        <span
                          className={`inline-flex items-center gap-1 font-bold px-2.5 py-1 rounded-full text-[10px] ${
                            v.status === "Active"
                              ? "bg-emerald-100 text-emerald-800 border border-emerald-200"
                              : v.status === "Under Review"
                              ? "bg-amber-100 text-amber-800 border border-amber-200 animate-pulse"
                              : v.status === "Blocked"
                              ? "bg-red-100 text-red-800 border border-red-200"
                              : "bg-slate-100 text-slate-700"
                          }`}
                        >
                          {v.status === "Active" && <CheckCircle2 className="w-3 h-3" />}
                          {v.status === "Under Review" && <Clock className="w-3 h-3" />}
                          {v.status === "Blocked" && <Lock className="w-3 h-3" />}
                          {v.status}
                        </span>
                      </td>
                      <td className="px-6 py-4 text-right">
                        <button
                          onClick={() => setSelectedVendor(v)}
                          className="btn-press text-xs bg-slate-100 hover:bg-blue-50 text-blue-600 font-bold px-3 py-1.5 rounded-xl transition-all cursor-pointer"
                        >
                          Inspect History
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Create / Onboarding Modal */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 overflow-y-auto">
          <div className="bg-white rounded-3xl max-w-2xl w-full p-6 shadow-2xl space-y-4 my-8 border border-slate-200">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="font-bold text-lg text-slate-900 flex items-center gap-2">
                <Building2 className="w-5 h-5 text-blue-600" />
                Enterprise Vendor Onboarding Form
              </h3>
              <button onClick={() => setShowCreateModal(false)} className="text-slate-400 hover:text-slate-600 font-bold text-sm">
                ✕
              </button>
            </div>

            <form onSubmit={handleCreateVendor} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Legal Entity Name *</label>
                  <input
                    type="text"
                    required
                    value={formData.legal_name}
                    onChange={(e) => setFormData({ ...formData, legal_name: e.target.value })}
                    placeholder="e.g. Dialog Axiata PLC"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>

                <div>
                  <label className="font-bold text-slate-700 block mb-1">Display Name</label>
                  <input
                    type="text"
                    value={formData.display_name}
                    onChange={(e) => setFormData({ ...formData, display_name: e.target.value })}
                    placeholder="e.g. Dialog Corporate"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>

                <div>
                  <label className="font-bold text-slate-700 block mb-1">Business Registration No</label>
                  <input
                    type="text"
                    value={formData.reg_number}
                    onChange={(e) => setFormData({ ...formData, reg_number: e.target.value })}
                    placeholder="PV-12345"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>

                <div>
                  <label className="font-bold text-slate-700 block mb-1">VAT / Tax Identification No</label>
                  <input
                    type="text"
                    value={formData.vat_tax_number}
                    onChange={(e) => setFormData({ ...formData, vat_tax_number: e.target.value })}
                    placeholder="114002948-7000"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>

                <div>
                  <label className="font-bold text-slate-700 block mb-1">Bank Name</label>
                  <input
                    type="text"
                    value={formData.bank_name}
                    onChange={(e) => setFormData({ ...formData, bank_name: e.target.value })}
                    placeholder="Commercial Bank PLC"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>

                <div>
                  <label className="font-bold text-slate-700 block mb-1">Bank Account Number</label>
                  <input
                    type="text"
                    value={formData.account_number}
                    onChange={(e) => setFormData({ ...formData, account_number: e.target.value })}
                    placeholder="1010049281"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>

                <div>
                  <label className="font-bold text-slate-700 block mb-1">Payment Terms</label>
                  <select
                    value={formData.payment_terms}
                    onChange={(e) => setFormData({ ...formData, payment_terms: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 font-semibold"
                  >
                    <option value="Immediate">Immediate / Due on Receipt</option>
                    <option value="Net 7">Net 7 Days</option>
                    <option value="Net 15">Net 15 Days</option>
                    <option value="Net 30">Net 30 Days</option>
                    <option value="Net 45">Net 45 Days</option>
                    <option value="Net 60">Net 60 Days</option>
                  </select>
                </div>

                <div>
                  <label className="font-bold text-slate-700 block mb-1">Contact Email</label>
                  <input
                    type="email"
                    value={formData.email}
                    onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                    placeholder="accounts@vendor.lk"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
              </div>

              <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="px-4 py-2 bg-slate-100 text-slate-700 font-bold rounded-xl text-xs hover:bg-slate-200 transition-all cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="btn-press px-5 py-2 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-xl text-xs shadow-md transition-all cursor-pointer"
                >
                  Submit for Finance Verification
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Vendor History Drawer / Detail Modal */}
      {selectedVendor && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 overflow-y-auto">
          <div className="bg-white rounded-3xl max-w-3xl w-full p-6 shadow-2xl space-y-5 border border-slate-200">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <span className="text-[10px] font-bold text-blue-600 uppercase tracking-widest">{selectedVendor.vendor_code}</span>
                <h3 className="font-bold text-lg text-slate-900">{selectedVendor.legal_name}</h3>
              </div>
              <button onClick={() => setSelectedVendor(null)} className="text-slate-400 hover:text-slate-600 font-bold text-sm">
                ✕
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-slate-50 p-4 rounded-2xl text-xs border border-slate-100">
              <div>
                <span className="text-[10px] text-slate-400 uppercase font-bold block">Status</span>
                <span className="font-bold text-slate-900">{selectedVendor.status}</span>
              </div>
              <div>
                <span className="text-[10px] text-slate-400 uppercase font-bold block">Bank Account</span>
                <span className="font-bold text-slate-900">{selectedVendor.bank_name || "Commercial Bank"} ({selectedVendor.account_number || "1010049281"})</span>
              </div>
              <div>
                <span className="text-[10px] text-slate-400 uppercase font-bold block">Payment Terms</span>
                <span className="font-bold text-slate-900">{selectedVendor.payment_terms || "Net 30"}</span>
              </div>
              <div>
                <span className="text-[10px] text-slate-400 uppercase font-bold block">Currency</span>
                <span className="font-bold text-slate-900">{selectedVendor.currency || "LKR"}</span>
              </div>
            </div>

            <div className="space-y-3">
              <h4 className="font-bold text-xs text-slate-900 uppercase tracking-wider">Verification Onboarding Controls</h4>
              <div className="flex items-center gap-2 flex-wrap">
                {selectedVendor.status !== "Active" && (
                  <button
                    onClick={() => handleUpdateStatus(selectedVendor.id, "APPROVE")}
                    className="btn-press text-xs bg-emerald-600 hover:bg-emerald-700 text-white font-bold px-4 py-2 rounded-xl transition-all cursor-pointer"
                  >
                    ✓ Verify & Approve Vendor (Make Active)
                  </button>
                )}
                {selectedVendor.status !== "Blocked" && (
                  <button
                    onClick={() => handleUpdateStatus(selectedVendor.id, "BLOCK")}
                    className="btn-press text-xs bg-red-600 hover:bg-red-700 text-white font-bold px-4 py-2 rounded-xl transition-all cursor-pointer"
                  >
                    🔒 Block Vendor Payments
                  </button>
                )}
                <Link
                  href={`/accountant/ap/vendor-statements?vendor_id=${selectedVendor.id}`}
                  className="btn-press text-xs bg-blue-600 hover:bg-blue-700 text-white font-bold px-4 py-2 rounded-xl transition-all cursor-pointer flex items-center gap-1.5"
                >
                  <FileText className="w-3.5 h-3.5" /> View Vendor Statement
                </Link>
              </div>
            </div>
          </div>
        </div>
      )}

      <CsvViewerModal
        isOpen={csvModalOpen}
        onClose={() => setCsvModalOpen(false)}
        title="Vendor Master Directory CSV Inspection"
        csvData={csvData}
        filename="vendor_master_directory.csv"
      />
    </AppShell>
  );
}
