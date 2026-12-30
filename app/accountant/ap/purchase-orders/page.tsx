"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  ScrollText, Plus, Search, CheckCircle2, AlertTriangle, FileText, ArrowRight, Eye, Edit3, ShieldAlert, Printer
} from "lucide-react";
import AppShell from "@/components/AppShell";
import OfficialPrintDocumentModal from "@/components/ap/OfficialPrintDocumentModal";

export default function PurchaseOrdersPage() {
  const [loading, setLoading] = useState(true);
  const [pos, setPos] = useState<any[]>([]);
  const [vendors, setVendors] = useState<any[]>([]);
  const [showModal, setShowModal] = useState(false);
  const [amendModalPo, setAmendModalPo] = useState<any | null>(null);
  const [printDoc, setPrintDoc] = useState<any | null>(null);

  // New PO State
  const [formData, setFormData] = useState({
    vendor_id: "",
    department: "IT & Infrastructure",
    cost_center: "IT-OPS",
    project: "Network Expansion",
    item_description: "Enterprise Fiber Optic Transceivers",
    quantity: 100,
    unit_price: 1000,
    payment_terms: "Net 30",
    delivery_location: "Level 14, MOB HR Tower, Colombo 03",
    notes: "",
  });

  // Amendment State
  const [amendData, setAmendData] = useState({
    new_total_amount: "",
    amendment_reason: "",
  });

  async function fetchData() {
    setLoading(true);
    try {
      const [poRes, vRes] = await Promise.all([
        fetch("/api/accountant/ap/purchase-orders"),
        fetch("/api/accountant/ap/vendors?status=Active"),
      ]);

      if (poRes.ok) {
        const json = await poRes.json();
        setPos(json.purchaseOrders || []);
      }
      if (vRes.ok) {
        const vJson = await vRes.json();
        setVendors(vJson.vendors || []);
      }
    } catch (err) {
      console.error("Fetch POs error:", err);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    fetchData();
  }, []);

  async function handleCreatePO(e: React.FormEvent) {
    e.preventDefault();
    try {
      const res = await fetch("/api/accountant/ap/purchase-orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          vendor_id: formData.vendor_id,
          department: formData.department,
          cost_center: formData.cost_center,
          project: formData.project,
          payment_terms: formData.payment_terms,
          delivery_location: formData.delivery_location,
          notes: formData.notes,
          items_detail: [
            {
              description: formData.item_description,
              quantity: Number(formData.quantity),
              unit_price: Number(formData.unit_price),
              total: Number(formData.quantity) * Number(formData.unit_price),
            },
          ],
        }),
      });

      if (res.ok) {
        setShowModal(false);
        fetchData();
      } else {
        const errJson = await res.json();
        alert(errJson.error || "Failed to create PO");
      }
    } catch (err) {
      alert("Error submitting PO");
    }
  }

  async function handleAmendPO(e: React.FormEvent) {
    e.preventDefault();
    if (!amendModalPo) return;

    try {
      const res = await fetch("/api/accountant/ap/purchase-orders", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          po_id: amendModalPo.id,
          action: "AMEND",
          new_total_amount: amendData.new_total_amount,
          amendment_reason: amendData.amendment_reason,
        }),
      });

      if (res.ok) {
        setAmendModalPo(null);
        setAmendData({ new_total_amount: "", amendment_reason: "" });
        fetchData();
      } else {
        const errJson = await res.json();
        alert(errJson.error || "Failed to amend PO");
      }
    } catch (err) {
      alert("Error executing PO Amendment");
    }
  }

  return (
    <AppShell>
      <div className="max-w-7xl mx-auto space-y-6 pb-12">
        {/* Header */}
        <div className="bg-gradient-to-r from-blue-900 via-indigo-900 to-slate-900 text-white rounded-3xl p-6 border border-white/20 shadow-xl flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div>
            <span className="text-[10px] uppercase tracking-widest font-mono font-bold bg-blue-500/20 text-blue-300 px-3 py-1 rounded-full border border-blue-400/30">
              Procurement Stage 2
            </span>
            <h1 className="text-2xl font-bold mt-2 flex items-center gap-2">
              <ScrollText className="w-6 h-6 text-indigo-400" />
              Purchase Orders Management
            </h1>
            <p className="text-sm text-slate-300 mt-1">
              Issue legally binding purchase orders, line-item specs, delivery terms, and execute audit-tracked amendments.
            </p>
          </div>

          <button
            onClick={() => setShowModal(true)}
            className="btn-press flex items-center gap-2 bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold px-4 py-2.5 rounded-2xl shadow-lg border border-blue-400/30 transition-all cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Issue Purchase Order
          </button>
        </div>

        {/* PO Table */}
        <div className="bg-white border border-slate-200 rounded-3xl overflow-hidden shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs text-slate-600">
              <thead className="bg-slate-50 text-slate-500 uppercase tracking-wider font-bold border-b border-slate-200 text-[10px]">
                <tr>
                  <th className="px-6 py-4">PO Number & Vendor</th>
                  <th className="px-6 py-4">Department & Cost Center</th>
                  <th className="px-6 py-4">Quantity & Pricing</th>
                  <th className="px-6 py-4">Total (incl. VAT)</th>
                  <th className="px-6 py-4">Status</th>
                  <th className="px-6 py-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-medium">
                {pos.map((p) => (
                  <tr key={p.id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="px-6 py-4">
                      <div className="font-bold text-slate-900 text-sm">{p.po_number}</div>
                      <div className="text-[10px] text-slate-400 font-mono mt-0.5">{p.vendor?.display_name || p.vendor?.legal_name || "Vendor"}</div>
                    </td>
                    <td className="px-6 py-4">
                      <div className="text-slate-900 font-semibold">{p.department}</div>
                      <div className="text-[10px] text-slate-500 font-mono">{p.cost_center} • {p.payment_terms}</div>
                    </td>
                    <td className="px-6 py-4">
                      <div className="text-slate-900 font-semibold">{p.quantity_total} Units</div>
                      <div className="text-[10px] text-slate-400">@ LKR {Number(p.unit_price).toLocaleString()} / unit</div>
                    </td>
                    <td className="px-6 py-4 font-bold text-slate-900">
                      LKR {Number(p.total_amount).toLocaleString()}
                    </td>
                    <td className="px-6 py-4">
                      <span
                        className={`font-bold px-2.5 py-1 rounded-full text-[10px] ${
                          p.status === "Fully Received"
                            ? "bg-emerald-100 text-emerald-800"
                            : p.status === "Partially Received"
                            ? "bg-blue-100 text-blue-800"
                            : p.status === "Approved"
                            ? "bg-indigo-100 text-indigo-800"
                            : "bg-slate-100 text-slate-700"
                        }`}
                      >
                        {p.status}
                      </span>
                    </td>
                    <td className="px-6 py-4 text-right space-x-1">
                      <button
                        onClick={() =>
                          setPrintDoc({
                            docNumber: p.po_number,
                            po_number: p.po_number,
                            date: p.delivery_date || new Date().toISOString().slice(0, 10),
                            vendorName: p.vendor?.display_name || p.vendor?.legal_name,
                            bankName: p.vendor?.bank_name,
                            accountNumber: p.vendor?.account_number,
                            paymentTerms: p.payment_terms,
                            subtotal: p.total_amount / 1.18,
                            taxAmount: p.total_amount - p.total_amount / 1.18,
                            totalAmount: p.total_amount,
                            items: p.items_detail || [
                              { description: "Enterprise Procurement Order Item", quantity: p.quantity_total || 1, unit_price: p.unit_price || p.total_amount, total: p.total_amount }
                            ],
                          })
                        }
                        className="btn-press text-xs bg-blue-600 hover:bg-blue-700 text-white font-bold px-3 py-1.5 rounded-xl transition-all cursor-pointer inline-flex items-center gap-1"
                      >
                        <Printer className="w-3.5 h-3.5" /> Print PO
                      </button>
                      <button
                        onClick={() => {
                          setAmendModalPo(p);
                          setAmendData({ new_total_amount: String(p.total_amount), amendment_reason: "" });
                        }}
                        className="btn-press text-xs bg-slate-100 hover:bg-amber-50 text-amber-700 font-bold px-3 py-1.5 rounded-xl transition-all cursor-pointer inline-flex items-center gap-1"
                      >
                        <Edit3 className="w-3.5 h-3.5" /> Amend
                      </button>
                      <Link
                        href={`/accountant/ap/goods-receipts?po_id=${p.id}`}
                        className="btn-press text-xs bg-emerald-600 hover:bg-emerald-700 text-white font-bold px-3 py-1.5 rounded-xl transition-all cursor-pointer inline-flex items-center gap-1"
                      >
                        Receive Goods $\rightarrow$
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* New PO Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 overflow-y-auto">
          <div className="bg-white rounded-3xl max-w-xl w-full p-6 shadow-2xl space-y-4 border border-slate-200">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="font-bold text-lg text-slate-900">Issue Purchase Order</h3>
              <button onClick={() => setShowModal(false)} className="text-slate-400 hover:text-slate-600 font-bold text-sm">✕</button>
            </div>

            <form onSubmit={handleCreatePO} className="space-y-3 text-xs">
              <div>
                <label className="font-bold text-slate-700 block mb-1">Select Vendor *</label>
                <select
                  required
                  value={formData.vendor_id}
                  onChange={(e) => setFormData({ ...formData, vendor_id: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-bold text-slate-900"
                >
                  <option value="">-- Choose Vendor --</option>
                  {vendors.map((v) => (
                    <option key={v.id} value={v.id}>{v.display_name || v.legal_name} ({v.vendor_code})</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="font-bold text-slate-700 block mb-1">Line Item Description *</label>
                <input
                  type="text"
                  required
                  value={formData.item_description}
                  onChange={(e) => setFormData({ ...formData, item_description: e.target.value })}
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
                  <label className="font-bold text-slate-700 block mb-1">Unit Price (LKR)</label>
                  <input
                    type="number"
                    value={formData.unit_price}
                    onChange={(e) => setFormData({ ...formData, unit_price: Number(e.target.value) })}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                  />
                </div>
              </div>

              <div className="p-3 bg-slate-50 rounded-2xl flex justify-between font-bold text-slate-800">
                <span>Calculated PO Total (incl. 18% VAT):</span>
                <span className="text-blue-600 font-extrabold">
                  LKR {(formData.quantity * formData.unit_price * 1.18).toLocaleString()}
                </span>
              </div>

              <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2">
                <button type="button" onClick={() => setShowModal(false)} className="px-4 py-2 bg-slate-100 text-slate-700 font-bold rounded-xl">Cancel</button>
                <button type="submit" className="px-5 py-2 bg-blue-600 text-white font-bold rounded-xl">Issue Purchase Order</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* PO Amendment Modal */}
      {amendModalPo && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 overflow-y-auto">
          <div className="bg-white rounded-3xl max-w-lg w-full p-6 shadow-2xl space-y-4 border border-slate-200">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="font-bold text-lg text-slate-900 flex items-center gap-2">
                <ShieldAlert className="w-5 h-5 text-amber-500" />
                Audit-Tracked PO Amendment ({amendModalPo.po_number})
              </h3>
              <button onClick={() => setAmendModalPo(null)} className="text-slate-400 font-bold text-sm">✕</button>
            </div>

            <form onSubmit={handleAmendPO} className="space-y-3 text-xs">
              <div className="p-3 bg-amber-50 text-amber-900 rounded-2xl text-[11px] font-medium border border-amber-200">
                ⚠ Modifying an approved Purchase Order requires a recorded business justification and will be permanently logged in the PO Amendment Audit Trail.
              </div>

              <div>
                <label className="font-bold text-slate-700 block mb-1">Previous Total Amount</label>
                <input
                  type="text"
                  disabled
                  value={`LKR ${Number(amendModalPo.total_amount).toLocaleString()}`}
                  className="w-full px-3 py-2 bg-slate-100 font-bold text-slate-600 rounded-xl"
                />
              </div>

              <div>
                <label className="font-bold text-slate-700 block mb-1">New Total Amount (LKR) *</label>
                <input
                  type="number"
                  required
                  value={amendData.new_total_amount}
                  onChange={(e) => setAmendData({ ...amendData, new_total_amount: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-bold text-slate-900"
                />
              </div>

              <div>
                <label className="font-bold text-slate-700 block mb-1">Amendment Reason (Audit Log) *</label>
                <textarea
                  required
                  value={amendData.amendment_reason}
                  onChange={(e) => setAmendData({ ...amendData, amendment_reason: e.target.value })}
                  placeholder="Price variation approved by Director due to foreign exchange fluctuation..."
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl h-20"
                />
              </div>

              <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2">
                <button type="button" onClick={() => setAmendModalPo(null)} className="px-4 py-2 bg-slate-100 font-bold rounded-xl">Cancel</button>
                <button type="submit" className="px-5 py-2 bg-amber-600 hover:bg-amber-700 text-white font-bold rounded-xl shadow-md">
                  Commit PO Amendment
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {printDoc && (
        <OfficialPrintDocumentModal
          isOpen={Boolean(printDoc)}
          onClose={() => setPrintDoc(null)}
          title="Official Purchase Order Document Print"
          documentType="PURCHASE_ORDER"
          documentData={printDoc}
        />
      )}
    </AppShell>
  );
}
