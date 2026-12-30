"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ShieldCheck, AlertTriangle, FileText, Building2, ArrowRight } from "lucide-react";
import AppShell from "@/components/AppShell";

export default function ApExceptionCenterPage() {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  async function fetchExceptions() {
    setLoading(true);
    try {
      const res = await fetch("/api/accountant/ap/exceptions");
      if (res.ok) setData(await res.json());
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    fetchExceptions();
  }, []);

  const ex = data?.exceptions || {};
  const duplicates = ex.duplicates || [];
  const mismatches = ex.mismatched3Way || [];
  const overdue = ex.overdueInvoices || [];
  const unapprovedVendors = ex.unapprovedVendors || [];

  return (
    <AppShell>
      <div className="max-w-7xl mx-auto space-y-6 pb-12">
        {/* Header */}
        <div className="bg-gradient-to-r from-blue-900 via-indigo-900 to-slate-900 text-white rounded-3xl p-6 border border-white/20 shadow-xl flex items-center justify-between">
          <div>
            <span className="text-[10px] uppercase tracking-widest font-mono font-bold bg-amber-500/20 text-amber-300 px-3 py-1 rounded-full border border-amber-400/30">
              Accountant Priority Task Hub
            </span>
            <h1 className="text-2xl font-bold mt-2 flex items-center gap-2">
              <ShieldCheck className="w-6 h-6 text-amber-400" />
              AP Exception Center
            </h1>
            <p className="text-sm text-slate-300 mt-1">
              Single consolidated workbench showing all payables items requiring human attention and sign-off.
            </p>
          </div>

          <div className="bg-amber-500/20 border border-amber-400/30 rounded-2xl px-4 py-2 text-center text-amber-300 font-bold">
            <span className="text-2xl font-extrabold block">{ex.totalExceptionCount || 0}</span>
            <span className="text-[10px] uppercase tracking-wider">Total Action Items</span>
          </div>
        </div>

        {/* Exception Section 1: Duplicate Invoices */}
        <div className="bg-white border border-slate-200 rounded-3xl p-6 shadow-sm space-y-3">
          <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-purple-600" />
            1. Suspected Duplicate Invoices ({duplicates.length})
          </h2>
          <div className="space-y-2">
            {duplicates.map((d: any) => (
              <div key={d.id} className="p-3 bg-purple-50 border border-purple-200 rounded-2xl flex items-center justify-between text-xs">
                <div>
                  <span className="font-bold text-slate-900">Invoice #{d.invoice_number}</span>
                  <span className="text-slate-500 ml-2">({d.vendor?.display_name || d.vendor?.legal_name})</span>
                </div>
                <div className="flex items-center gap-3">
                  <span className="font-bold text-purple-700">LKR {Number(d.total_amount).toLocaleString()}</span>
                  <Link href="/accountant/ap/invoices" className="btn-press bg-purple-600 text-white font-bold text-[10px] px-3 py-1 rounded-xl">
                    Review Duplicate
                  </Link>
                </div>
              </div>
            ))}
            {duplicates.length === 0 && <p className="text-xs text-slate-400">No duplicate invoice alerts.</p>}
          </div>
        </div>

        {/* Exception Section 2: 3-Way Match Variances */}
        <div className="bg-white border border-slate-200 rounded-3xl p-6 shadow-sm space-y-3">
          <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-600" />
            2. 3-Way Match Quantity / Price Variances ({mismatches.length})
          </h2>
          <div className="space-y-2">
            {mismatches.map((m: any) => (
              <div key={m.id} className="p-3 bg-amber-50 border border-amber-200 rounded-2xl flex items-center justify-between text-xs">
                <div>
                  <span className="font-bold text-slate-900">Invoice #{m.invoice_number}</span>
                  <span className="text-slate-600 italic ml-2">- {m.matching_reason}</span>
                </div>
                <Link href="/accountant/ap/invoices" className="btn-press bg-amber-600 text-white font-bold text-[10px] px-3 py-1 rounded-xl">
                  Resolve Variance
                </Link>
              </div>
            ))}
            {mismatches.length === 0 && <p className="text-xs text-slate-400">All invoices match POs and Goods Receipts perfectly.</p>}
          </div>
        </div>

        {/* Exception Section 3: Vendor Onboarding Reviews */}
        <div className="bg-white border border-slate-200 rounded-3xl p-6 shadow-sm space-y-3">
          <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
            <Building2 className="w-4 h-4 text-blue-600" />
            3. Vendor Onboarding Verification Pending ({unapprovedVendors.length})
          </h2>
          <div className="space-y-2">
            {unapprovedVendors.map((v: any) => (
              <div key={v.id} className="p-3 bg-blue-50 border border-blue-200 rounded-2xl flex items-center justify-between text-xs">
                <div>
                  <span className="font-bold text-slate-900">{v.display_name || v.legal_name}</span>
                  <span className="text-slate-500 font-mono ml-2">({v.vendor_code})</span>
                </div>
                <Link href="/accountant/ap/vendors" className="btn-press bg-blue-600 text-white font-bold text-[10px] px-3 py-1 rounded-xl">
                  Verify Vendor Info
                </Link>
              </div>
            ))}
            {unapprovedVendors.length === 0 && <p className="text-xs text-slate-400">No vendors currently under onboarding review.</p>}
          </div>
        </div>
      </div>
    </AppShell>
  );
}
