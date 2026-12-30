"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  ClipboardList, Plus, Search, CheckCircle2, XCircle, RefreshCw, FileText, ArrowRight
} from "lucide-react";
import AppShell from "@/components/AppShell";

export default function PurchaseRequestsPage() {
  const [loading, setLoading] = useState(true);
  const [requests, setRequests] = useState<any[]>([]);
  const [showModal, setShowModal] = useState(false);
  const [formData, setFormData] = useState({
    department: "IT & Infrastructure",
    cost_center: "IT-OPS",
    project: "Cloud Server Expansion",
    item_description: "",
    quantity: 1,
    estimated_amount: "",
    currency: "LKR",
    reason: "",
  });

  async function fetchPRs() {
    setLoading(true);
    try {
      const res = await fetch("/api/accountant/ap/purchase-requests");
      if (res.ok) {
        const json = await res.json();
        setRequests(json.requests || []);
      }
    } catch (err) {
      console.error("Failed to fetch PRs:", err);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    fetchPRs();
  }, []);

  async function handleCreatePR(e: React.FormEvent) {
    e.preventDefault();
    try {
      const res = await fetch("/api/accountant/ap/purchase-requests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(formData),
      });

      if (res.ok) {
        setShowModal(false);
        setFormData({
          department: "IT & Infrastructure", cost_center: "IT-OPS", project: "Cloud Server Expansion",
          item_description: "", quantity: 1, estimated_amount: "", currency: "LKR", reason: "",
        });
        fetchPRs();
      }
    } catch (err) {
      alert("Error submitting Purchase Request");
    }
  }

  async function handleAction(id: string, action: string) {
    try {
      const res = await fetch("/api/accountant/ap/purchase-requests", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, action }),
      });
      if (res.ok) fetchPRs();
    } catch (err) {
      console.error("Action error:", err);
    }
  }

  return (
    <AppShell>
      <div className="max-w-7xl mx-auto space-y-6 pb-12">
        {/* Header */}
        <div className="bg-gradient-to-r from-blue-900 via-indigo-900 to-slate-900 text-white rounded-3xl p-6 border border-white/20 shadow-xl flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div>
            <span className="text-[10px] uppercase tracking-widest font-mono font-bold bg-blue-500/20 text-blue-300 px-3 py-1 rounded-full border border-blue-400/30">
              Procurement Stage 1
            </span>
            <h1 className="text-2xl font-bold mt-2 flex items-center gap-2">
              <ClipboardList className="w-6 h-6 text-blue-400" />
              Purchase Requests
            </h1>
            <p className="text-sm text-slate-300 mt-1">
              Internal departmental requisitions, cost center allocations, estimated budgets, and approval workflow.
            </p>
          </div>

          <button
            onClick={() => setShowModal(true)}
            className="btn-press flex items-center gap-2 bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold px-4 py-2.5 rounded-2xl shadow-lg border border-blue-400/30 transition-all cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            New Purchase Request
          </button>
        </div>

        {/* PR List Table */}
        <div className="bg-white border border-slate-200 rounded-3xl overflow-hidden shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs text-slate-600">
              <thead className="bg-slate-50 text-slate-500 uppercase tracking-wider font-bold border-b border-slate-200 text-[10px]">
                <tr>
                  <th className="px-6 py-4">Request No & Requester</th>
                  <th className="px-6 py-4">Department / Cost Center</th>
                  <th className="px-6 py-4">Item & Reason</th>
                  <th className="px-6 py-4">Est. Amount</th>
                  <th className="px-6 py-4">Status</th>
                  <th className="px-6 py-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-medium">
                {requests.map((r) => (
                  <tr key={r.id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="px-6 py-4">
                      <div className="font-bold text-slate-900 text-sm">{r.request_no}</div>
                      <div className="text-[10px] text-slate-400 font-mono mt-0.5">{r.requester?.name || "Employee"}</div>
                    </td>
                    <td className="px-6 py-4">
                      <div className="text-slate-900 font-semibold">{r.department}</div>
                      <div className="text-[10px] text-slate-500 font-mono">{r.cost_center} • {r.project}</div>
                    </td>
                    <td className="px-6 py-4">
                      <div className="text-slate-900 font-semibold max-w-xs truncate">{r.item_description}</div>
                      <div className="text-[10px] text-slate-400 max-w-xs truncate">{r.reason}</div>
                    </td>
                    <td className="px-6 py-4 font-bold text-slate-900">
                      LKR {Number(r.estimated_amount).toLocaleString()}
                    </td>
                    <td className="px-6 py-4">
                      <span
                        className={`font-bold px-2.5 py-1 rounded-full text-[10px] ${
                          r.status === "Approved"
                            ? "bg-emerald-100 text-emerald-800"
                            : r.status === "Submitted"
                            ? "bg-amber-100 text-amber-800"
                            : "bg-slate-100 text-slate-700"
                        }`}
                      >
                        {r.status}
                      </span>
                    </td>
                    <td className="px-6 py-4 text-right space-x-1">
                      {r.status === "Submitted" && (
                        <>
                          <button
                            onClick={() => handleAction(r.id, "APPROVE")}
                            className="btn-press text-xs bg-emerald-600 text-white font-bold px-2.5 py-1 rounded-xl transition-all cursor-pointer"
                          >
                            Approve
                          </button>
                          <button
                            onClick={() => handleAction(r.id, "REJECT")}
                            className="btn-press text-xs bg-red-600 text-white font-bold px-2.5 py-1 rounded-xl transition-all cursor-pointer"
                          >
                            Reject
                          </button>
                        </>
                      )}
                      {r.status === "Approved" && (
                        <Link
                          href={`/accountant/ap/purchase-orders?pr_id=${r.id}`}
                          className="btn-press text-xs bg-blue-600 hover:bg-blue-700 text-white font-bold px-3 py-1.5 rounded-xl transition-all cursor-pointer inline-flex items-center gap-1"
                        >
                          Generate PO <ArrowRight className="w-3 h-3" />
                        </Link>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* New PR Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 overflow-y-auto">
          <div className="bg-white rounded-3xl max-w-lg w-full p-6 shadow-2xl space-y-4 border border-slate-200">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="font-bold text-lg text-slate-900">New Purchase Request</h3>
              <button onClick={() => setShowModal(false)} className="text-slate-400 hover:text-slate-600 font-bold text-sm">✕</button>
            </div>

            <form onSubmit={handleCreatePR} className="space-y-3 text-xs">
              <div>
                <label className="font-bold text-slate-700 block mb-1">Item / Service Description *</label>
                <input
                  type="text"
                  required
                  value={formData.item_description}
                  onChange={(e) => setFormData({ ...formData, item_description: e.target.value })}
                  placeholder="e.g. Enterprise Server Switches"
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Quantity</label>
                  <input
                    type="number"
                    value={formData.quantity}
                    onChange={(e) => setFormData({ ...formData, quantity: Number(e.target.value) })}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Estimated Total Amount (LKR) *</label>
                  <input
                    type="number"
                    required
                    value={formData.estimated_amount}
                    onChange={(e) => setFormData({ ...formData, estimated_amount: e.target.value })}
                    placeholder="1250000"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                  />
                </div>
              </div>

              <div>
                <label className="font-bold text-slate-700 block mb-1">Reason / Business Justification</label>
                <textarea
                  value={formData.reason}
                  onChange={(e) => setFormData({ ...formData, reason: e.target.value })}
                  placeholder="Capacity expansion for production database..."
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl h-20"
                />
              </div>

              <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2">
                <button type="button" onClick={() => setShowModal(false)} className="px-4 py-2 bg-slate-100 text-slate-700 font-bold rounded-xl">Cancel</button>
                <button type="submit" className="px-5 py-2 bg-blue-600 text-white font-bold rounded-xl">Submit Request</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </AppShell>
  );
}
