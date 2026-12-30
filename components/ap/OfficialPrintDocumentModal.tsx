"use client";

import { Printer, X, ShieldCheck } from "lucide-react";

interface Props {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  documentType: "INVOICE" | "PURCHASE_ORDER" | "STATEMENT" | "AGING";
  documentData: any;
}

export default function OfficialPrintDocumentModal({ isOpen, onClose, title, documentType, documentData }: Props) {
  if (!isOpen || !documentData) return null;

  const todayStr = new Date().toISOString().slice(0, 10);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 overflow-y-auto no-print">
      <div className="bg-white rounded-3xl max-w-4xl w-full p-8 shadow-2xl space-y-6 my-8 border border-slate-200">
        {/* Action Bar (Hidden when printing) */}
        <div className="flex items-center justify-between border-b border-slate-200 pb-4 no-print">
          <div className="flex items-center gap-2">
            <span className="text-[10px] uppercase tracking-widest font-mono font-bold bg-blue-100 text-blue-800 px-3 py-1 rounded-full border border-blue-200">
              Executive Print Material Studio
            </span>
            <h3 className="font-bold text-base text-slate-900">{title}</h3>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => window.print()}
              className="btn-press flex items-center gap-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold px-4 py-2.5 rounded-xl shadow-md transition-all cursor-pointer"
            >
              <Printer className="w-4 h-4" />
              Print Official Material
            </button>
            <button onClick={onClose} className="p-2 text-slate-400 hover:text-slate-600 font-bold">
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Printable Executive Document Area */}
        <div className="printable-document bg-white p-6 border border-slate-200 rounded-2xl space-y-6 text-slate-900">
          {/* Executive Company Banner Header */}
          <div className="flex items-start justify-between border-b-2 border-slate-900 pb-4">
            <div>
              <h1 className="text-2xl font-black uppercase tracking-tight text-slate-900">MOB HR ENTERPRISE FINANCE</h1>
              <p className="text-xs font-semibold text-slate-600">Corporate Finance & Accounts Payable Control Division</p>
              <p className="text-[11px] text-slate-500 mt-0.5">Level 14, MOB HR Tower, Colombo 03, Sri Lanka • Tax Reg: 114009281-7000</p>
            </div>
            <div className="text-right">
              <span className="text-lg font-black text-blue-900 uppercase block tracking-wider">
                {documentType === "INVOICE"
                  ? "VENDOR INVOICE VOUCHER"
                  : documentType === "PURCHASE_ORDER"
                  ? "OFFICIAL PURCHASE ORDER"
                  : documentType === "STATEMENT"
                  ? "STATEMENT OF ACCOUNT"
                  : "AP AGING REPORT"}
              </span>
              <span className="text-xs font-bold text-slate-700 font-mono block mt-1">
                REF: {documentData.docNumber || documentData.invoice_number || documentData.po_number || "FIN-2026-DOC"}
              </span>
              <span className="text-[10px] text-slate-500 block">Issued Date: {documentData.date || todayStr}</span>
            </div>
          </div>

          {/* Party Metadata Box */}
          <div className="grid grid-cols-2 gap-6 bg-slate-50 p-4 rounded-xl border border-slate-200 text-xs">
            <div>
              <span className="text-[10px] uppercase font-bold text-slate-500 tracking-wider block mb-1">Company / Entity:</span>
              <div className="font-extrabold text-slate-900 text-sm">MOB HR Solutions (Pvt) Ltd</div>
              <div className="text-slate-600">Level 14, MOB HR Tower, Colombo 03</div>
              <div className="text-slate-600">Finance Dept Email: finance@mobhr.lk</div>
            </div>

            <div>
              <span className="text-[10px] uppercase font-bold text-slate-500 tracking-wider block mb-1">Vendor / Payee Details:</span>
              <div className="font-extrabold text-slate-900 text-sm">{documentData.vendorName || "Vendor Entity"}</div>
              <div className="text-slate-600">Bank: {documentData.bankName || "Commercial Bank PLC"}</div>
              <div className="text-slate-600 font-mono">Account No: {documentData.accountNumber || "1010049281"}</div>
              <div className="text-slate-600 font-medium">Terms: {documentData.paymentTerms || "Net 30"}</div>
            </div>
          </div>

          {/* Items / Line Breakdown Table */}
          <div>
            <table className="w-full text-left text-xs border border-slate-300">
              <thead className="bg-slate-100 text-slate-900 font-bold uppercase border-b border-slate-300 text-[10px]">
                <tr>
                  <th className="p-2.5">Item Description</th>
                  <th className="p-2.5 text-center">Qty</th>
                  <th className="p-2.5 text-right">Unit Rate (LKR)</th>
                  <th className="p-2.5 text-right">Total (LKR)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 font-medium text-slate-800">
                {documentData.items && documentData.items.length > 0 ? (
                  documentData.items.map((it: any, i: number) => (
                    <tr key={i}>
                      <td className="p-2.5 font-semibold text-slate-900">{it.description}</td>
                      <td className="p-2.5 text-center">{it.quantity}</td>
                      <td className="p-2.5 text-right">LKR {Number(it.unit_price || 0).toLocaleString()}</td>
                      <td className="p-2.5 text-right font-bold">LKR {Number(it.total || 0).toLocaleString()}</td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td className="p-2.5 font-semibold text-slate-900">{documentData.description || "Corporate Financial Settlement / Invoice Provision"}</td>
                    <td className="p-2.5 text-center">1</td>
                    <td className="p-2.5 text-right">LKR {Number(documentData.subtotal || documentData.totalAmount || 0).toLocaleString()}</td>
                    <td className="p-2.5 text-right font-bold">LKR {Number(documentData.subtotal || documentData.totalAmount || 0).toLocaleString()}</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          {/* Financial Calculation Summary Block */}
          <div className="flex justify-end">
            <div className="w-72 bg-slate-50 border border-slate-200 rounded-xl p-3 space-y-1.5 text-xs">
              <div className="flex justify-between font-semibold text-slate-700">
                <span>Subtotal:</span>
                <span>LKR {Number(documentData.subtotal || documentData.totalAmount || 0).toLocaleString()}</span>
              </div>
              <div className="flex justify-between font-semibold text-slate-700">
                <span>VAT / Tax (18%):</span>
                <span>LKR {Number(documentData.taxAmount || 0).toLocaleString()}</span>
              </div>
              <div className="flex justify-between font-black text-slate-900 text-sm border-t border-slate-300 pt-1.5 mt-1">
                <span>Total Amount Due:</span>
                <span className="text-blue-900">LKR {Number(documentData.totalAmount || 0).toLocaleString()}</span>
              </div>
            </div>
          </div>

          {/* Executive Sign-off Block */}
          <div className="print-signature-block pt-8 border-t border-slate-300 flex justify-between text-slate-800 text-xs font-bold">
            <div className="print-signature-box text-center border-t border-slate-900 pt-2 w-48">
              <div>Prepared By</div>
              <div className="text-[10px] text-slate-500 font-normal mt-0.5">Senior AP Accountant</div>
            </div>
            <div className="print-signature-box text-center border-t border-slate-900 pt-2 w-48">
              <div>Verified By</div>
              <div className="text-[10px] text-slate-500 font-normal mt-0.5">Finance Controller</div>
            </div>
            <div className="print-signature-box text-center border-t border-slate-900 pt-2 w-48">
              <div>Approved Signatory</div>
              <div className="text-[10px] text-slate-500 font-normal mt-0.5">Chief Financial Officer (CFO)</div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
