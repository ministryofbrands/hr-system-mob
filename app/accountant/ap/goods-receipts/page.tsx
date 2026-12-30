"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Laptop, Plus, CheckCircle2, ScrollText, ArrowRight } from "lucide-react";
import AppShell from "@/components/AppShell";

export default function GoodsReceiptsPage() {
  const [loading, setLoading] = useState(true);
  const [receipts, setReceipts] = useState<any[]>([]);
  const [pos, setPos] = useState<any[]>([]);
  const [showModal, setShowModal] = useState(false);

  const [formData, setFormData] = useState({
    po_id: "",
    quantity_received: 10,
    receipt_type: "Physical Goods",
    condition_notes: "Confirmed in good condition.",
  });

  async function fetchData() {
    setLoading(true);
    try {
      const [rRes, pRes] = await Promise.all([
        fetch("/api/accountant/ap/goods-receipts"),
        fetch("/api/accountant/ap/purchase-orders"),
      ]);

      if (rRes.ok) {
        const json = await rRes.json();
        setReceipts(json.goodsReceipts || []);
      }
      if (pRes.ok) {
        const pJson = await pRes.json();
        setPos(pJson.purchaseOrders || []);
      }
    } catch (err) {
      console.error("Fetch receipts error:", err);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    fetchData();
  }, []);

  async function handleCreateReceipt(e: React.FormEvent) {
    e.preventDefault();
    try {
      const res = await fetch("/api/accountant/ap/goods-receipts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(formData),
      });

      if (res.ok) {
        setShowModal(false);
        fetchData();
      } else {
        const errJson = await res.json();
        alert(errJson.error || "Failed to log receipt");
      }
    } catch (err) {
      alert("Error submitting receipt");
    }
  }

  return (
    <AppShell>
      <div className="max-w-7xl mx-auto space-y-6 pb-12">
        {/* Header */}
        <div className="bg-gradient-to-r from-blue-900 via-indigo-900 to-slate-900 text-white rounded-3xl p-6 border border-white/20 shadow-xl flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div>
            <span className="text-[10px] uppercase tracking-widest font-mono font-bold bg-blue-500/20 text-blue-300 px-3 py-1 rounded-full border border-blue-400/30">
              Procurement Stage 3
            </span>
            <h1 className="text-2xl font-bold mt-2 flex items-center gap-2">
              <Laptop className="w-6 h-6 text-emerald-400" />
              Goods & Service Receipts (GRN)
            </h1>
            <p className="text-sm text-slate-300 mt-1">
              Record physical item deliveries and service completion notes to feed the automated 3-Way Matching engine.
            </p>
          </div>

          <button
            onClick={() => setShowModal(true)}
            className="btn-press flex items-center gap-2 bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold px-4 py-2.5 rounded-2xl shadow-lg border border-emerald-400/30 transition-all cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Log Goods / Service Receipt
          </button>
        </div>

        {/* Receipts Table */}
        <div className="bg-white border border-slate-200 rounded-3xl overflow-hidden shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs text-slate-600">
              <thead className="bg-slate-50 text-slate-500 uppercase tracking-wider font-bold border-b border-slate-200 text-[10px]">
                <tr>
                  <th className="px-6 py-4">Receipt No & Date</th>
                  <th className="px-6 py-4">Purchase Order & Vendor</th>
                  <th className="px-6 py-4">Receipt Type</th>
                  <th className="px-6 py-4">Qty Received</th>
                  <th className="px-6 py-4">Qty Remaining</th>
                  <th className="px-6 py-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-medium">
                {receipts.map((r) => (
                  <tr key={r.id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="px-6 py-4">
                      <div className="font-bold text-slate-900 text-sm">{r.receipt_no}</div>
                      <div className="text-[10px] text-slate-400 font-mono mt-0.5">{r.receipt_date}</div>
                    </td>
                    <td className="px-6 py-4">
                      <div className="text-slate-900 font-semibold">{r.purchase_order?.po_number || "PO"}</div>
                      <div className="text-[10px] text-slate-500 font-mono">{r.vendor?.display_name || r.vendor?.legal_name || "Vendor"}</div>
                    </td>
                    <td className="px-6 py-4 font-bold text-slate-700">
                      {r.receipt_type}
                    </td>
                    <td className="px-6 py-4 font-extrabold text-emerald-600">
                      {r.quantity_received} Units
                    </td>
                    <td className="px-6 py-4 font-bold text-slate-900">
                      {r.quantity_remaining} Units
                    </td>
                    <td className="px-6 py-4 text-right">
                      <Link
                        href={`/accountant/ap/invoices?receipt_id=${r.id}`}
                        className="btn-press text-xs bg-blue-600 hover:bg-blue-700 text-white font-bold px-3 py-1.5 rounded-xl transition-all cursor-pointer inline-flex items-center gap-1"
                      >
                        Register Invoice $\rightarrow$
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* New Receipt Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 overflow-y-auto">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl space-y-4 border border-slate-200">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="font-bold text-lg text-slate-900">Log Goods / Service Receipt</h3>
              <button onClick={() => setShowModal(false)} className="text-slate-400 font-bold text-sm">✕</button>
            </div>

            <form onSubmit={handleCreateReceipt} className="space-y-3 text-xs">
              <div>
                <label className="font-bold text-slate-700 block mb-1">Select Purchase Order *</label>
                <select
                  required
                  value={formData.po_id}
                  onChange={(e) => setFormData({ ...formData, po_id: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-bold text-slate-900"
                >
                  <option value="">-- Choose Purchase Order --</option>
                  {pos.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.po_number} - {p.vendor?.display_name || p.vendor?.legal_name} ({p.quantity_total} units total)
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="font-bold text-slate-700 block mb-1">Receipt Type</label>
                <select
                  value={formData.receipt_type}
                  onChange={(e) => setFormData({ ...formData, receipt_type: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-bold text-slate-900"
                >
                  <option value="Physical Goods">Physical Goods Delivery</option>
                  <option value="Service Confirmation">Service Completion Sign-off</option>
                </select>
              </div>

              <div>
                <label className="font-bold text-slate-700 block mb-1">Quantity Received / Confirmed *</label>
                <input
                  type="number"
                  required
                  value={formData.quantity_received}
                  onChange={(e) => setFormData({ ...formData, quantity_received: Number(e.target.value) })}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-bold text-slate-900"
                />
              </div>

              <div>
                <label className="font-bold text-slate-700 block mb-1">Condition Notes</label>
                <textarea
                  value={formData.condition_notes}
                  onChange={(e) => setFormData({ ...formData, condition_notes: e.target.value })}
                  placeholder="Inspected and received in good condition..."
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl h-20"
                />
              </div>

              <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2">
                <button type="button" onClick={() => setShowModal(false)} className="px-4 py-2 bg-slate-100 font-bold rounded-xl">Cancel</button>
                <button type="submit" className="px-5 py-2 bg-emerald-600 text-white font-bold rounded-xl shadow-md">
                  Confirm Receipt & Update PO
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </AppShell>
  );
}
