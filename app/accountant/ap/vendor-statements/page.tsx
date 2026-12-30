"use client";

import { useEffect, useState } from "react";
import { FileText, Printer, Search, Building2, Download } from "lucide-react";
import AppShell from "@/components/AppShell";
import OfficialPrintDocumentModal from "@/components/ap/OfficialPrintDocumentModal";

export default function VendorStatementsPage() {
  const [vendors, setVendors] = useState<any[]>([]);
  const [selectedVendorId, setSelectedVendorId] = useState("");
  const [statementData, setStatementData] = useState<any | null>(null);
  const [showPrintModal, setShowPrintModal] = useState(false);

  useEffect(() => {
    async function getVendors() {
      const res = await fetch("/api/accountant/ap/vendors?status=Active");
      if (res.ok) {
        const json = await res.json();
        setVendors(json.vendors || []);
        if (json.vendors?.length > 0) {
          setSelectedVendorId(json.vendors[0].id);
        }
      }
    }
    getVendors();
  }, []);

  useEffect(() => {
    if (!selectedVendorId) return;
    async function fetchStatement() {
      const res = await fetch(`/api/accountant/ap/vendor-statements?vendor_id=${selectedVendorId}`);
      if (res.ok) {
        setStatementData(await res.json());
      }
    }
    fetchStatement();
  }, [selectedVendorId]);

  const s = statementData?.summary || {};
  const lines = statementData?.statementLines || [];
  const vendor = statementData?.vendor || {};

  return (
    <AppShell>
      <div className="max-w-7xl mx-auto space-y-6 pb-12">
        {/* Top Command Banner */}
        <div className="bg-gradient-to-r from-blue-900 via-indigo-900 to-slate-900 text-white rounded-3xl p-6 border border-white/20 shadow-xl flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div>
            <span className="text-[10px] uppercase tracking-widest font-mono font-bold bg-blue-500/20 text-blue-300 px-3 py-1 rounded-full border border-blue-400/30">
              Subledger Vendor Account Audit
            </span>
            <h1 className="text-2xl font-bold mt-2 flex items-center gap-2">
              <FileText className="w-6 h-6 text-blue-400" />
              Vendor Statement of Account
            </h1>
            <p className="text-sm text-slate-300 mt-1">Chronological vendor subledger history: Opening Balance, Invoices, Payments, Credit Notes &amp; Closing Balance.</p>
          </div>

          {/* Action Buttons */}
          <div className="flex items-center gap-2">
            <button
              onClick={() => setShowPrintModal(true)}
              className="btn-press flex items-center gap-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold px-4 py-2.5 rounded-2xl border border-emerald-400/30 shadow-md transition-all cursor-pointer"
            >
              <Download className="w-4 h-4 text-emerald-200" /> Export as PDF
            </button>

            <button
              onClick={() => setShowPrintModal(true)}
              className="btn-press flex items-center gap-2 bg-white/10 hover:bg-white/20 text-white text-xs font-bold px-4 py-2.5 rounded-2xl border border-white/20 transition-all cursor-pointer"
            >
              <Printer className="w-4 h-4" /> Print Official Statement
            </button>
          </div>
        </div>

        {/* Vendor Subledger Selection Control Panel */}
        <div className="bg-white border border-slate-200 rounded-3xl p-5 shadow-sm flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-indigo-50 text-indigo-600 flex items-center justify-center font-bold">
              <Building2 className="w-5 h-5" />
            </div>
            <div>
              <p className="text-xs font-bold text-slate-900">Select Vendor Subledger</p>
              <p className="text-[10px] text-slate-500">Choose vendor account directory to view full transaction ledger</p>
            </div>
          </div>

          <div className="w-full sm:w-auto">
            <select
              value={selectedVendorId}
              onChange={(e) => setSelectedVendorId(e.target.value)}
              className="w-full sm:w-80 bg-slate-50 border border-slate-200 text-slate-900 font-bold text-xs px-4 py-2.5 rounded-2xl outline-none focus:border-indigo-500 font-mono shadow-xs"
            >
              {vendors.length === 0 ? (
                <option value="">No Active Vendors Found</option>
              ) : (
                vendors.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.display_name || v.legal_name} ({v.vendor_code})
                  </option>
                ))
              )}
            </select>
          </div>
        </div>

        {/* Summary Card */}
        <div className="bg-white border border-slate-200 rounded-3xl p-6 shadow-sm grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs">
          <div>
            <span className="text-slate-400 font-bold uppercase text-[10px] block">Opening Balance</span>
            <span className="text-base font-extrabold text-slate-900">LKR {Number(s.openingBalance || 0).toLocaleString()}</span>
          </div>
          <div>
            <span className="text-slate-400 font-bold uppercase text-[10px] block">Total Invoiced</span>
            <span className="text-base font-extrabold text-slate-900">LKR {Number(s.totalInvoiced || 0).toLocaleString()}</span>
          </div>
          <div>
            <span className="text-slate-400 font-bold uppercase text-[10px] block">Total Payments</span>
            <span className="text-base font-extrabold text-emerald-600">LKR {Number(s.totalPaid || 0).toLocaleString()}</span>
          </div>
          <div>
            <span className="text-slate-400 font-bold uppercase text-[10px] block">Closing Net Payable</span>
            <span className="text-base font-extrabold text-indigo-600">LKR {Number(s.closingBalance || 0).toLocaleString()}</span>
          </div>
        </div>

        {/* Chronological Ledger Table */}
        <div className="bg-white border border-slate-200 rounded-3xl p-6 shadow-sm space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-bold text-slate-900 text-sm">
              Statement of Account: <span className="text-blue-600">{vendor.display_name || vendor.legal_name || "Vendor"}</span> ({vendor.vendor_code || "VND"})
            </h3>
            <span className="text-[10px] font-mono bg-slate-100 text-slate-600 font-bold px-2.5 py-1 rounded-full">
              Period: All Transactions
            </span>
          </div>

          <div className="border border-slate-200 rounded-2xl overflow-hidden font-mono text-xs">
            <table className="w-full text-left">
              <thead>
                <tr className="bg-slate-50 text-slate-600 uppercase text-[10px] font-bold border-b border-slate-200">
                  <th className="py-3 px-4">Date</th>
                  <th className="py-3 px-4">Type</th>
                  <th className="py-3 px-4">Ref #</th>
                  <th className="py-3 px-4 text-right">Billed (Debit)</th>
                  <th className="py-3 px-4 text-right">Paid (Credit)</th>
                  <th className="py-3 px-4 text-right">Running Balance</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {lines.map((line: any, idx: number) => (
                  <tr key={idx} className="hover:bg-slate-50">
                    <td className="py-3 px-4 font-sans">{line.date}</td>
                    <td className="py-3 px-4 font-sans">
                      <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                        line.type === "Invoice" ? "bg-amber-100 text-amber-800" :
                        line.type === "Payment" ? "bg-emerald-100 text-emerald-800" : "bg-purple-100 text-purple-800"
                      }`}>
                        {line.type}
                      </span>
                    </td>
                    <td className="py-3 px-4 font-sans font-bold text-slate-900">{line.reference}</td>
                    <td className="py-3 px-4 text-right text-slate-800">{line.debit > 0 ? `LKR ${line.debit.toLocaleString()}` : "—"}</td>
                    <td className="py-3 px-4 text-right text-emerald-700 font-bold">{line.credit > 0 ? `LKR ${line.credit.toLocaleString()}` : "—"}</td>
                    <td className="py-3 px-4 text-right text-slate-900 font-extrabold">LKR {line.runningBalance.toLocaleString()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {showPrintModal && (
        <OfficialPrintDocumentModal
          isOpen={showPrintModal}
          documentType="STATEMENT"
          title={`Vendor Statement of Account — ${vendor.display_name || vendor.legal_name || "Vendor"}`}
          documentData={{ ...statementData, vendor }}
          onClose={() => setShowPrintModal(false)}
        />
      )}
    </AppShell>
  );
}
