"use client";

import { useEffect, useState } from "react";
import { BadgePercent, Plus, FileText } from "lucide-react";
import AppShell from "@/components/AppShell";

export default function CreditDebitNotesPage() {
  const [notes, setNotes] = useState<any[]>([]);
  const [vendors, setVendors] = useState<any[]>([]);
  const [showModal, setShowModal] = useState(false);
  const [formData, setFormData] = useState({
    note_type: "CREDIT_NOTE",
    vendor_id: "",
    reason: "Damaged goods return / Discount adjustment",
    amount: "",
    tax_amount: "0",
  });

  async function fetchData() {
    try {
      const [nRes, vRes] = await Promise.all([
        fetch("/api/accountant/ap/credit-debit-notes"),
        fetch("/api/accountant/ap/vendors?status=Active"),
      ]);
      if (nRes.ok) setNotes((await nRes.json()).creditDebitNotes || []);
      if (vRes.ok) setVendors((await vRes.json()).vendors || []);
    } catch (err) {
      console.error(err);
    }
  }

  useEffect(() => {
    fetchData();
  }, []);

  async function handleCreateNote(e: React.FormEvent) {
    e.preventDefault();
    try {
      const res = await fetch("/api/accountant/ap/credit-debit-notes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(formData),
      });
      if (res.ok) {
        setShowModal(false);
        fetchData();
      }
    } catch (err) {
      alert("Failed to issue note");
    }
  }

  return (
    <AppShell>
      <div className="max-w-7xl mx-auto space-y-6 pb-12">
        <div className="bg-gradient-to-r from-blue-900 via-indigo-900 to-slate-900 text-white rounded-3xl p-6 border border-white/20 shadow-xl flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold flex items-center gap-2">
              <BadgePercent className="w-6 h-6 text-amber-400" />
              Vendor Credit & Debit Notes
            </h1>
            <p className="text-sm text-slate-300 mt-1">Issue official credit notes and debit notes with direct subledger balance & GL impact.</p>
          </div>
          <button
            onClick={() => setShowModal(true)}
            className="btn-press bg-amber-500 hover:bg-amber-400 text-slate-900 text-xs font-bold px-4 py-2.5 rounded-2xl shadow-lg transition-all"
          >
            <Plus className="w-4 h-4" /> Issue Credit / Debit Note
          </button>
        </div>

        <div className="bg-white border border-slate-200 rounded-3xl overflow-hidden shadow-sm">
          <table className="w-full text-left text-xs text-slate-600">
            <thead className="bg-slate-50 text-slate-500 uppercase tracking-wider font-bold border-b border-slate-200 text-[10px]">
              <tr>
                <th className="px-6 py-4">Note Number & Type</th>
                <th className="px-6 py-4">Vendor</th>
                <th className="px-6 py-4">Reason</th>
                <th className="px-6 py-4">Amount</th>
                <th className="px-6 py-4">Date</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-medium">
              {notes.map((n) => (
                <tr key={n.id} className="hover:bg-slate-50/80">
                  <td className="px-6 py-4">
                    <span className="font-bold text-slate-900 text-sm">{n.note_no}</span>
                    <div className="text-[10px] font-bold mt-0.5">
                      <span className={n.note_type === "CREDIT_NOTE" ? "text-emerald-600" : "text-purple-600"}>
                        {n.note_type}
                      </span>
                    </div>
                  </td>
                  <td className="px-6 py-4 font-semibold text-slate-900">{n.vendor?.display_name || n.vendor?.legal_name}</td>
                  <td className="px-6 py-4">{n.reason}</td>
                  <td className="px-6 py-4 font-bold text-slate-900">LKR {Number(n.amount).toLocaleString()}</td>
                  <td className="px-6 py-4 text-slate-500">{n.created_at?.slice(0, 10)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl space-y-4 border border-slate-200">
            <h3 className="font-bold text-lg text-slate-900">Issue Credit / Debit Note</h3>
            <form onSubmit={handleCreateNote} className="space-y-3 text-xs">
              <div>
                <label className="font-bold text-slate-700 block mb-1">Note Type</label>
                <select
                  value={formData.note_type}
                  onChange={(e) => setFormData({ ...formData, note_type: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-bold"
                >
                  <option value="CREDIT_NOTE">CREDIT NOTE (Reduces Vendor Balance)</option>
                  <option value="DEBIT_NOTE">DEBIT NOTE (Increases Vendor Balance)</option>
                </select>
              </div>

              <div>
                <label className="font-bold text-slate-700 block mb-1">Vendor *</label>
                <select
                  required
                  value={formData.vendor_id}
                  onChange={(e) => setFormData({ ...formData, vendor_id: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-bold"
                >
                  <option value="">-- Select Vendor --</option>
                  {vendors.map((v) => (
                    <option key={v.id} value={v.id}>{v.display_name || v.legal_name}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="font-bold text-slate-700 block mb-1">Amount (LKR) *</label>
                <input
                  type="number"
                  required
                  value={formData.amount}
                  onChange={(e) => setFormData({ ...formData, amount: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-bold"
                />
              </div>

              <div>
                <label className="font-bold text-slate-700 block mb-1">Reason / Justification *</label>
                <textarea
                  required
                  value={formData.reason}
                  onChange={(e) => setFormData({ ...formData, reason: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl h-20"
                />
              </div>

              <div className="pt-3 flex items-center justify-end gap-2">
                <button type="button" onClick={() => setShowModal(false)} className="px-4 py-2 bg-slate-100 font-bold rounded-xl">Cancel</button>
                <button type="submit" className="px-5 py-2 bg-amber-500 font-bold text-slate-900 rounded-xl">Issue Note</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </AppShell>
  );
}
