"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  Wallet, Download, CheckCircle2, ShieldCheck, DollarSign, ArrowRight, Table, Landmark
} from "lucide-react";
import AppShell from "@/components/AppShell";

export default function PaymentProposalsPage() {
  const [loading, setLoading] = useState(true);
  const [proposals, setProposals] = useState<any[]>([]);
  const [selectedInvoices, setSelectedInvoices] = useState<string[]>([]);
  const [selectedPaymentModal, setSelectedPaymentModal] = useState<any | null>(null);

  // Payment Form
  const [payAmount, setPayAmount] = useState("");
  const [paymentMethod, setPaymentMethod] = useState("Bank Transfer");

  async function fetchProposals() {
    setLoading(true);
    try {
      const res = await fetch("/api/accountant/ap/payments");
      if (res.ok) {
        const json = await res.json();
        setProposals(json.proposalInvoices || []);
      }
    } catch (err) {
      console.error("Fetch proposals error:", err);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    fetchProposals();
  }, []);

  function handleSelectAll() {
    if (selectedInvoices.length === proposals.length) {
      setSelectedInvoices([]);
    } else {
      setSelectedInvoices(proposals.map((p) => p.id));
    }
  }

  function handleToggleInvoice(id: string) {
    if (selectedInvoices.includes(id)) {
      setSelectedInvoices(selectedInvoices.filter((i) => i !== id));
    } else {
      setSelectedInvoices([...selectedInvoices, id]);
    }
  }

  const selectedTotal = proposals
    .filter((p) => selectedInvoices.includes(p.id))
    .reduce((acc, p) => acc + (Number(p.total_amount) - Number(p.paid_amount || 0)), 0);

  async function handleExecutePayment(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedPaymentModal) return;

    try {
      const res = await fetch("/api/accountant/ap/payments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          invoice_id: selectedPaymentModal.id,
          payment_amount: payAmount,
          payment_method: paymentMethod,
        }),
      });

      if (res.ok) {
        const json = await res.json();
        setSelectedPaymentModal(null);
        setPayAmount("");
        fetchProposals();
        alert(json.message);
      } else {
        const errJson = await res.json();
        alert(errJson.error || "Payment execution failed");
      }
    } catch (err) {
      alert("Error processing payment");
    }
  }

  function handleExportBankBulk() {
    window.open("/api/accountant/ap/payments?export_bank=commercial_bank", "_blank");
  }

  return (
    <AppShell>
      <div className="max-w-7xl mx-auto space-y-6 pb-12">
        {/* Header */}
        <div className="bg-gradient-to-r from-blue-900 via-indigo-900 to-slate-900 text-white rounded-3xl p-6 border border-white/20 shadow-xl flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div>
            <span className="text-[10px] uppercase tracking-widest font-mono font-bold bg-blue-500/20 text-blue-300 px-3 py-1 rounded-full border border-blue-400/30">
              Payment Proposal & Bank Batch Studio
            </span>
            <h1 className="text-2xl font-bold mt-2 flex items-center gap-2">
              <Wallet className="w-6 h-6 text-emerald-400" />
              AP Payment Proposal Engine
            </h1>
            <p className="text-sm text-slate-300 mt-1">
              Select approved & due invoices, evaluate multi-tier approval limits, and export Commercial Bank Direct Bulk Pay files.
            </p>
          </div>

          <button
            onClick={handleExportBankBulk}
            className="btn-press flex items-center gap-2 bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold px-4 py-2.5 rounded-2xl shadow-lg border border-emerald-400/30 transition-all cursor-pointer"
          >
            <Landmark className="w-4 h-4" />
            Export Commercial Bank Bulk CSV
          </button>
        </div>

        {/* Selected Payment Summary Bar */}
        <div className="bg-white border border-slate-200 rounded-3xl p-5 shadow-sm flex flex-col sm:flex-row items-center justify-between gap-4">
          <div>
            <span className="text-[10px] uppercase tracking-wider font-bold text-slate-400">Total Selected Payment Proposal</span>
            <h2 className="text-xl font-extrabold text-emerald-600 mt-0.5">
              LKR {selectedTotal.toLocaleString()} ({selectedInvoices.length} Invoices)
            </h2>
          </div>
          <button
            disabled={selectedInvoices.length === 0}
            className="btn-press bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white font-bold text-xs px-5 py-3 rounded-2xl transition-all cursor-pointer shadow-md"
          >
            Generate Payment Batch Proposal
          </button>
        </div>

        {/* Proposal Table */}
        <div className="bg-white border border-slate-200 rounded-3xl overflow-hidden shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs text-slate-600">
              <thead className="bg-slate-50 text-slate-500 uppercase tracking-wider font-bold border-b border-slate-200 text-[10px]">
                <tr>
                  <th className="px-6 py-4">
                    <input type="checkbox" onChange={handleSelectAll} checked={selectedInvoices.length === proposals.length && proposals.length > 0} />
                  </th>
                  <th className="px-6 py-4">Invoice & Vendor</th>
                  <th className="px-6 py-4">Due Date</th>
                  <th className="px-6 py-4">Bank Account</th>
                  <th className="px-6 py-4">Outstanding Balance</th>
                  <th className="px-6 py-4">Approval Level</th>
                  <th className="px-6 py-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-medium">
                {proposals.map((inv) => {
                  const rem = Number(inv.total_amount) - Number(inv.paid_amount || 0);
                  const isHighVal = rem > 1000000;
                  return (
                    <tr key={inv.id} className="hover:bg-slate-50/80 transition-colors">
                      <td className="px-6 py-4">
                        <input
                          type="checkbox"
                          checked={selectedInvoices.includes(inv.id)}
                          onChange={() => handleToggleInvoice(inv.id)}
                        />
                      </td>
                      <td className="px-6 py-4">
                        <div className="font-bold text-slate-900 text-sm">{inv.invoice_number}</div>
                        <div className="text-[10px] text-slate-400 font-mono mt-0.5">{inv.vendor?.display_name || inv.vendor?.legal_name}</div>
                      </td>
                      <td className="px-6 py-4 font-semibold text-slate-900">{inv.due_date}</td>
                      <td className="px-6 py-4">
                        <div className="text-slate-900 font-semibold">{inv.vendor?.bank_name || "Commercial Bank"}</div>
                        <div className="text-[10px] text-slate-500 font-mono">{inv.vendor?.account_number || "1010049281"}</div>
                      </td>
                      <td className="px-6 py-4 font-bold text-slate-900">
                        LKR {rem.toLocaleString()}
                      </td>
                      <td className="px-6 py-4">
                        <span className={`font-bold px-2.5 py-1 rounded-full text-[10px] ${isHighVal ? "bg-purple-100 text-purple-800" : "bg-blue-100 text-blue-800"}`}>
                          {isHighVal ? "CFO Dual Sign-off" : "Standard Accountant"}
                        </span>
                      </td>
                      <td className="px-6 py-4 text-right">
                        <button
                          onClick={() => {
                            setSelectedPaymentModal(inv);
                            setPayAmount(String(rem));
                          }}
                          className="btn-press text-xs bg-emerald-600 hover:bg-emerald-700 text-white font-bold px-3 py-1.5 rounded-xl transition-all cursor-pointer"
                        >
                          Execute Settlement
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Payment Settlement Modal */}
      {selectedPaymentModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 overflow-y-auto">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl space-y-4 border border-slate-200">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="font-bold text-lg text-slate-900">Execute Payment Settlement</h3>
              <button onClick={() => setSelectedPaymentModal(null)} className="text-slate-400 font-bold text-sm">✕</button>
            </div>

            <form onSubmit={handleExecutePayment} className="space-y-3 text-xs">
              <div className="p-3 bg-slate-50 rounded-2xl">
                <span className="text-[10px] font-bold text-slate-400 uppercase">Vendor & Invoice</span>
                <div className="font-bold text-slate-900 text-sm mt-0.5">
                  {selectedPaymentModal.vendor?.display_name || selectedPaymentModal.vendor?.legal_name} (Inv #{selectedPaymentModal.invoice_number})
                </div>
              </div>

              <div>
                <label className="font-bold text-slate-700 block mb-1">Payment Method</label>
                <select
                  value={paymentMethod}
                  onChange={(e) => setPaymentMethod(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-bold text-slate-900"
                >
                  <option value="Bank Transfer">Commercial Bank Direct Transfer</option>
                  <option value="Cheque">Corporate Cheque</option>
                  <option value="Cash">Cash Vault Outflow</option>
                </select>
              </div>

              <div>
                <label className="font-bold text-slate-700 block mb-1">Payment Amount (LKR) *</label>
                <input
                  type="number"
                  required
                  value={payAmount}
                  onChange={(e) => setPayAmount(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-bold text-slate-900 text-sm"
                />
              </div>

              <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2">
                <button type="button" onClick={() => setSelectedPaymentModal(null)} className="px-4 py-2 bg-slate-100 font-bold rounded-xl">Cancel</button>
                <button type="submit" className="px-5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl shadow-md">
                  Confirm Payment & Post GL
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </AppShell>
  );
}
