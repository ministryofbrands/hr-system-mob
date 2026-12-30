"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  FileText, Plus, Sparkles, AlertTriangle, CheckCircle2, XCircle, Search, ShieldAlert,
  Loader2, ArrowRight, Table, Eye, RefreshCw, UploadCloud, DollarSign, Printer
} from "lucide-react";
import AppShell from "@/components/AppShell";
import CsvViewerModal from "@/components/CsvViewerModal";
import OfficialPrintDocumentModal from "@/components/ap/OfficialPrintDocumentModal";

export default function VendorInvoicesPage() {
  const [loading, setLoading] = useState(true);
  const [invoices, setInvoices] = useState<any[]>([]);
  const [vendors, setVendors] = useState<any[]>([]);
  const [pos, setPos] = useState<any[]>([]);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [ocrLoading, setOcrLoading] = useState(false);
  const [rawOcrText, setRawOcrText] = useState("");
  const [selectedInvoice, setSelectedInvoice] = useState<any | null>(null);
  const [printDoc, setPrintDoc] = useState<any | null>(null);

  // Form State
  const [formData, setFormData] = useState({
    vendor_id: "",
    invoice_number: "",
    invoice_date: new Date().toISOString().slice(0, 10),
    due_date: "",
    payment_terms: "Net 30",
    subtotal: "",
    tax_amount: "",
    total_amount: "",
    po_id: "",
    items_quantity: 100,
    ocr_confidence: 97.5,
  });

  async function fetchData() {
    setLoading(true);
    try {
      const [iRes, vRes, pRes] = await Promise.all([
        fetch("/api/accountant/ap/invoices"),
        fetch("/api/accountant/ap/vendors?status=Active"),
        fetch("/api/accountant/ap/purchase-orders"),
      ]);

      if (iRes.ok) {
        const json = await iRes.json();
        setInvoices(json.invoices || []);
      }
      if (vRes.ok) {
        const vJson = await vRes.json();
        setVendors(vJson.vendors || []);
      }
      if (pRes.ok) {
        const pJson = await pRes.json();
        setPos(pJson.purchaseOrders || []);
      }
    } catch (err) {
      console.error("Fetch invoices error:", err);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    fetchData();
  }, []);

  async function handleOcrScan() {
    if (!rawOcrText.trim()) return;
    setOcrLoading(true);
    try {
      const res = await fetch("/api/accountant/ap/ocr", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rawText: rawOcrText }),
      });

      if (res.ok) {
        const { extracted } = await res.json();
        // Match vendor if possible
        const matchedV = vendors.find((v) =>
          (v.legal_name || "").toLowerCase().includes(extracted.vendor_name.toLowerCase())
        );

        setFormData((prev) => ({
          ...prev,
          vendor_id: matchedV?.id || prev.vendor_id,
          invoice_number: extracted.invoice_number,
          invoice_date: extracted.invoice_date,
          due_date: extracted.due_date,
          subtotal: String(extracted.subtotal),
          tax_amount: String(extracted.tax_amount),
          total_amount: String(extracted.total_amount),
          ocr_confidence: extracted.confidence || 96.5,
        }));
      }
    } catch (err) {
      console.error("OCR scan error:", err);
    } finally {
      setOcrLoading(false);
    }
  }

  async function handleCreateInvoice(e: React.FormEvent) {
    e.preventDefault();
    try {
      const res = await fetch("/api/accountant/ap/invoices", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(formData),
      });

      if (res.ok) {
        const json = await res.json();
        setShowCreateModal(false);
        fetchData();
        if (json.duplicateWarning?.isDuplicate) {
          alert(`⚠ POSSIBLE DUPLICATE: ${json.duplicateWarning.reason}`);
        }
      } else {
        const errJson = await res.json();
        alert(errJson.error || "Failed to register invoice");
      }
    } catch (err) {
      alert("Error submitting invoice");
    }
  }

  async function handleAction(invoice_id: string, action: string, notes?: string) {
    try {
      const res = await fetch("/api/accountant/ap/invoices", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ invoice_id, action, notes }),
      });

      if (res.ok) {
        setSelectedInvoice(null);
        fetchData();
      }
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
              Procurement Stage 4 • 3-Way Match & OCR
            </span>
            <h1 className="text-2xl font-bold mt-2 flex items-center gap-2">
              <FileText className="w-6 h-6 text-purple-400" />
              Vendor Invoice Management
            </h1>
            <p className="text-sm text-slate-300 mt-1">
              AI OCR Invoice Data Extraction, Duplicate Alerts, Automated 3-Way Matching, and GL Posting Controls.
            </p>
          </div>

          <button
            onClick={() => setShowCreateModal(true)}
            className="btn-press flex items-center gap-2 bg-purple-600 hover:bg-purple-500 text-white text-xs font-bold px-4 py-2.5 rounded-2xl shadow-lg border border-purple-400/30 transition-all cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Register Invoice (AI OCR)
          </button>
        </div>

        {/* Invoice Table */}
        <div className="bg-white border border-slate-200 rounded-3xl overflow-hidden shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs text-slate-600">
              <thead className="bg-slate-50 text-slate-500 uppercase tracking-wider font-bold border-b border-slate-200 text-[10px]">
                <tr>
                  <th className="px-6 py-4">Invoice No & Vendor</th>
                  <th className="px-6 py-4">Invoice & Due Date</th>
                  <th className="px-6 py-4">Total Amount</th>
                  <th className="px-6 py-4">3-Way Match</th>
                  <th className="px-6 py-4">Duplicate Check</th>
                  <th className="px-6 py-4">Status</th>
                  <th className="px-6 py-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-medium">
                {invoices.map((inv) => (
                  <tr key={inv.id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="px-6 py-4">
                      <div className="font-bold text-slate-900 text-sm flex items-center gap-1.5">
                        {inv.invoice_number}
                        {inv.ocr_confidence && (
                          <span className="text-[9px] bg-blue-100 text-blue-700 px-1.5 py-0.5 rounded-full font-bold">
                            OCR {inv.ocr_confidence}%
                          </span>
                        )}
                      </div>
                      <div className="text-[10px] text-slate-400 font-mono mt-0.5">{inv.vendor?.display_name || inv.vendor?.legal_name || "Vendor"}</div>
                    </td>
                    <td className="px-6 py-4">
                      <div className="text-slate-900 font-semibold">{inv.invoice_date}</div>
                      <div className="text-[10px] text-slate-500 font-mono">Due: {inv.due_date}</div>
                    </td>
                    <td className="px-6 py-4 font-bold text-slate-900">
                      LKR {Number(inv.total_amount).toLocaleString()}
                      {Number(inv.paid_amount) > 0 && (
                        <div className="text-[10px] text-emerald-600 font-bold">Paid: LKR {Number(inv.paid_amount).toLocaleString()}</div>
                      )}
                    </td>
                    <td className="px-6 py-4">
                      <span
                        className={`font-bold px-2.5 py-1 rounded-full text-[10px] ${
                          inv.matching_status === "MATCH_PASSED"
                            ? "bg-emerald-100 text-emerald-800"
                            : "bg-red-100 text-red-800 animate-pulse"
                        }`}
                      >
                        {inv.matching_status === "MATCH_PASSED" ? "✓ MATCH PASSED" : "⚠ MATCH FAILED"}
                      </span>
                    </td>
                    <td className="px-6 py-4">
                      {inv.duplicate_flag ? (
                        <span className="font-bold bg-purple-100 text-purple-800 px-2.5 py-1 rounded-full text-[10px] animate-pulse">
                          ⚠ POSSIBLE DUPLICATE
                        </span>
                      ) : (
                        <span className="text-slate-400 font-medium text-[10px]">Passed</span>
                      )}
                    </td>
                    <td className="px-6 py-4">
                      <span
                        className={`font-bold px-2.5 py-1 rounded-full text-[10px] ${
                          inv.status === "Paid"
                            ? "bg-emerald-100 text-emerald-800"
                            : inv.status === "Approved"
                            ? "bg-blue-100 text-blue-800"
                            : inv.status === "Partially Paid"
                            ? "bg-amber-100 text-amber-800"
                            : inv.status === "Overdue"
                            ? "bg-red-100 text-red-800"
                            : "bg-slate-100 text-slate-700"
                        }`}
                      >
                        {inv.status}
                      </span>
                    </td>
                    <td className="px-6 py-4 text-right space-x-1">
                      <button
                        onClick={() => setSelectedInvoice(inv)}
                        className="btn-press text-xs bg-slate-100 hover:bg-blue-50 text-blue-600 font-bold px-3 py-1.5 rounded-xl transition-all cursor-pointer"
                      >
                        Review
                      </button>
                      <button
                        onClick={() =>
                          setPrintDoc({
                            docNumber: inv.invoice_number,
                            invoice_number: inv.invoice_number,
                            date: inv.invoice_date,
                            vendorName: inv.vendor?.display_name || inv.vendor?.legal_name,
                            bankName: inv.vendor?.bank_name,
                            accountNumber: inv.vendor?.account_number,
                            paymentTerms: inv.payment_terms,
                            subtotal: inv.subtotal,
                            taxAmount: inv.tax_amount,
                            totalAmount: inv.total_amount,
                            description: inv.matching_reason || "Corporate Procurement Settlement",
                          })
                        }
                        className="btn-press text-xs bg-blue-600 hover:bg-blue-700 text-white font-bold px-3 py-1.5 rounded-xl transition-all cursor-pointer inline-flex items-center gap-1"
                      >
                        <Printer className="w-3.5 h-3.5" /> Print Voucher
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* AI OCR Registration Modal */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 overflow-y-auto">
          <div className="bg-white rounded-3xl max-w-2xl w-full p-6 shadow-2xl space-y-4 my-8 border border-slate-200">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="font-bold text-lg text-slate-900 flex items-center gap-2">
                <Sparkles className="w-5 h-5 text-purple-600" />
                Register Invoice with AI OCR Auto-Extraction
              </h3>
              <button onClick={() => setShowCreateModal(false)} className="text-slate-400 font-bold text-sm">✕</button>
            </div>

            {/* AI OCR Dropzone / Raw Text Box */}
            <div className="bg-purple-50 border border-purple-200 rounded-2xl p-4 space-y-2">
              <span className="text-xs font-bold text-purple-900 flex items-center gap-1.5">
                <UploadCloud className="w-4 h-4 text-purple-600" />
                Paste Invoice Text or OCR Raw Document Payload:
              </span>
              <textarea
                value={rawOcrText}
                onChange={(e) => setRawOcrText(e.target.value)}
                placeholder="Paste raw text extracted from uploaded invoice PDF/image e.g. INVOICE Dialog Axiata PLC Total 295000 LKR..."
                className="w-full text-xs p-2.5 bg-white border border-purple-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-purple-500 h-20"
              />
              <button
                type="button"
                onClick={handleOcrScan}
                disabled={ocrLoading || !rawOcrText.trim()}
                className="btn-press text-xs bg-purple-600 hover:bg-purple-700 disabled:opacity-50 text-white font-bold px-4 py-2 rounded-xl transition-all cursor-pointer flex items-center gap-2"
              >
                {ocrLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
                Run Gemini AI OCR Extraction
              </button>
            </div>

            <form onSubmit={handleCreateInvoice} className="space-y-3 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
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
                      <option key={v.id} value={v.id}>{v.display_name || v.legal_name}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="font-bold text-slate-700 block mb-1">Invoice Number *</label>
                  <input
                    type="text"
                    required
                    value={formData.invoice_number}
                    onChange={(e) => setFormData({ ...formData, invoice_number: e.target.value })}
                    placeholder="e.g. INV-DLG-9402"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-bold text-slate-900"
                  />
                </div>

                <div>
                  <label className="font-bold text-slate-700 block mb-1">Subtotal (LKR)</label>
                  <input
                    type="number"
                    value={formData.subtotal}
                    onChange={(e) => setFormData({ ...formData, subtotal: e.target.value })}
                    placeholder="250000"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                  />
                </div>

                <div>
                  <label className="font-bold text-slate-700 block mb-1">Total Invoice Amount (LKR) *</label>
                  <input
                    type="number"
                    required
                    value={formData.total_amount}
                    onChange={(e) => setFormData({ ...formData, total_amount: e.target.value })}
                    placeholder="295000"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-bold text-slate-900 text-sm"
                  />
                </div>

                <div>
                  <label className="font-bold text-slate-700 block mb-1">Link Reference Purchase Order</label>
                  <select
                    value={formData.po_id}
                    onChange={(e) => setFormData({ ...formData, po_id: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-semibold"
                  >
                    <option value="">-- No PO / Non-PO Invoice --</option>
                    {pos.map((p) => (
                      <option key={p.id} value={p.id}>{p.po_number} (LKR {Number(p.total_amount).toLocaleString()})</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="font-bold text-slate-700 block mb-1">Items Quantity (for 3-Way Match)</label>
                  <input
                    type="number"
                    value={formData.items_quantity}
                    onChange={(e) => setFormData({ ...formData, items_quantity: Number(e.target.value) })}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                  />
                </div>
              </div>

              <div className="p-3 bg-amber-50 text-amber-900 rounded-2xl text-[11px] font-medium border border-amber-200">
                ⚠ Human Verification Required: Review extracted fields before confirming GL posting.
              </div>

              <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2">
                <button type="button" onClick={() => setShowCreateModal(false)} className="px-4 py-2 bg-slate-100 font-bold rounded-xl">Cancel</button>
                <button type="submit" className="px-5 py-2 bg-purple-600 hover:bg-purple-700 text-white font-bold rounded-xl shadow-md">
                  Register Invoice & Post GL
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Invoice Detail / 3-Way Match Modal */}
      {selectedInvoice && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 overflow-y-auto">
          <div className="bg-white rounded-3xl max-w-2xl w-full p-6 shadow-2xl space-y-4 border border-slate-200">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <span className="text-[10px] font-bold text-purple-600 uppercase tracking-widest">3-Way Matching Verification</span>
                <h3 className="font-bold text-lg text-slate-900">Invoice #{selectedInvoice.invoice_number}</h3>
              </div>
              <button onClick={() => setSelectedInvoice(null)} className="text-slate-400 font-bold text-sm">✕</button>
            </div>

            <div className="bg-slate-50 p-4 rounded-2xl space-y-2 text-xs">
              <div className="flex justify-between border-b border-slate-200 pb-2">
                <span className="font-bold text-slate-600">Vendor</span>
                <span className="font-extrabold text-slate-900">{selectedInvoice.vendor?.display_name || selectedInvoice.vendor?.legal_name}</span>
              </div>
              <div className="flex justify-between border-b border-slate-200 pb-2">
                <span className="font-bold text-slate-600">3-Way Match Status</span>
                <span className={`font-bold ${selectedInvoice.matching_status === "MATCH_PASSED" ? "text-emerald-600" : "text-red-600"}`}>
                  {selectedInvoice.matching_status}
                </span>
              </div>
              {selectedInvoice.matching_reason && (
                <div className="text-[11px] text-slate-600 italic">
                  Reason: {selectedInvoice.matching_reason}
                </div>
              )}
            </div>

            <div className="pt-2 flex items-center justify-end gap-2">
              {selectedInvoice.matching_status !== "MATCH_PASSED" && (
                <button
                  onClick={() => handleAction(selectedInvoice.id, "RESOLVE_MATCH_VARIANCE", "Accepted minor variance by Finance Manager")}
                  className="btn-press text-xs bg-emerald-600 hover:bg-emerald-700 text-white font-bold px-4 py-2 rounded-xl transition-all cursor-pointer"
                >
                  ✓ Accept Variance & Approve Invoice
                </button>
              )}
              {selectedInvoice.duplicate_flag && (
                <button
                  onClick={() => handleAction(selectedInvoice.id, "MARK_VALID")}
                  className="btn-press text-xs bg-blue-600 hover:bg-blue-700 text-white font-bold px-4 py-2 rounded-xl transition-all cursor-pointer"
                >
                  Mark as Valid (Not Duplicate)
                </button>
              )}
              <button
                onClick={() => setSelectedInvoice(null)}
                className="px-4 py-2 bg-slate-100 font-bold rounded-xl text-xs"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
      {printDoc && (
        <OfficialPrintDocumentModal
          isOpen={Boolean(printDoc)}
          onClose={() => setPrintDoc(null)}
          title="Official Vendor Invoice Voucher Print"
          documentType="INVOICE"
          documentData={printDoc}
        />
      )}
    </AppShell>
  );
}
