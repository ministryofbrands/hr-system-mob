"use client";

import { useEffect, useState } from "react";
import { Landmark, Plus, Calculator, Building, FileText, CheckCircle2, Loader2, X, RefreshCw } from "lucide-react";
import AppShell from "@/components/AppShell";
import { csrfHeaders } from "@/lib/csrf-client";
import clsx from "clsx";

type Asset = {
  id: string;
  asset_code: string;
  name: string;
  category: string;
  purchase_date: string;
  cost_price: number;
  salvage_value: number;
  useful_life_years: number;
  depreciation_method: string;
  accumulated_depreciation: number;
  net_book_value: number;
};

export default function FixedAssetsPage() {
  const [assets, setAssets] = useState<Asset[]>([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const [form, setForm] = useState({
    assetCode: `AST-${Math.floor(1000 + Math.random() * 9000)}`,
    name: "",
    category: "IT Hardware",
    purchaseDate: new Date().toISOString().slice(0, 10),
    costPrice: "",
    salvageValue: "0",
    usefulLifeYears: "5",
    method: "Straight-Line",
  });

  const fetchAssets = async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/accountant/fixed-assets", { credentials: "include" });
      if (res.ok) {
        const d = await res.json();
        setAssets(d.assets || []);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAssets();
  }, []);

  const handleAddAsset = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name || !form.costPrice) return;
    setSubmitting(true);
    try {
      const res = await fetch("/api/accountant/fixed-assets", {
        method: "POST",
        headers: csrfHeaders(),
        credentials: "include",
        body: JSON.stringify(form),
      });
      if (res.ok) {
        setShowModal(false);
        setForm({
          assetCode: `AST-${Math.floor(1000 + Math.random() * 9000)}`,
          name: "",
          category: "IT Hardware",
          purchaseDate: new Date().toISOString().slice(0, 10),
          costPrice: "",
          salvageValue: "0",
          usefulLifeYears: "5",
          method: "Straight-Line",
        });
        fetchAssets();
      }
    } finally {
      setSubmitting(false);
    }
  };

  const totalCost = assets.reduce((acc, a) => acc + Number(a.cost_price || 0), 0);
  const totalDep = assets.reduce((acc, a) => acc + Number(a.accumulated_depreciation || 0), 0);
  const totalNBV = assets.reduce((acc, a) => acc + Number(a.net_book_value || 0), 0);

  return (
    <AppShell>
      <div className="space-y-6">
        <div className="bg-gradient-to-r from-slate-900 via-slate-800 to-indigo-950 text-white rounded-3xl p-6 sm:p-8 shadow-2xl border border-indigo-900/40 flex items-center justify-between gap-4 flex-wrap">
          <div>
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-cyan-500/20 text-cyan-300 text-[10px] font-black uppercase tracking-widest border border-cyan-400/30 mb-2">
              <Landmark className="w-3.5 h-3.5" /> IAS 16 / LKAS 16 Fixed Asset Register
            </div>
            <h1 className="text-2xl sm:text-3xl font-black text-white tracking-tight">Fixed Assets & Depreciation Schedule</h1>
            <p className="text-xs text-slate-300 mt-1">Manage corporate capital assets, Straight-Line & Diminishing Balance depreciation schedules</p>
          </div>
          <button
            onClick={() => setShowModal(true)}
            className="btn-press bg-cyan-600 hover:bg-cyan-700 text-white text-xs font-bold px-5 py-2.5 rounded-2xl shadow-lg flex items-center gap-1.5"
          >
            <Plus className="w-4 h-4" /> Capital Asset Entry
          </button>
        </div>

        {/* Summary Metric Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="bg-white rounded-3xl p-5 shadow-lg border border-slate-200">
            <p className="text-xs font-bold text-slate-500 uppercase tracking-wider">Total Historical Cost</p>
            <p className="text-2xl font-black text-slate-900 mt-1">LKR {totalCost.toLocaleString(undefined, { minimumFractionDigits: 2 })}</p>
          </div>
          <div className="bg-white rounded-3xl p-5 shadow-lg border border-slate-200">
            <p className="text-xs font-bold text-slate-500 uppercase tracking-wider">Accumulated Depreciation</p>
            <p className="text-2xl font-black text-rose-600 mt-1">LKR {totalDep.toLocaleString(undefined, { minimumFractionDigits: 2 })}</p>
          </div>
          <div className="bg-white rounded-3xl p-5 shadow-lg border border-slate-200">
            <p className="text-xs font-bold text-slate-500 uppercase tracking-wider">Net Book Value (NBV)</p>
            <p className="text-2xl font-black text-emerald-600 mt-1">LKR {totalNBV.toLocaleString(undefined, { minimumFractionDigits: 2 })}</p>
          </div>
        </div>

        {/* Assets Table */}
        <div className="bg-white rounded-3xl p-6 shadow-xl border border-slate-200 space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <h2 className="text-lg font-black text-slate-900 flex items-center gap-2">
              <Calculator className="w-5 h-5 text-indigo-600" /> Capital Assets Ledger
            </h2>
            <span className="text-xs font-bold text-slate-600 bg-slate-100 px-3 py-1 rounded-full border border-slate-200">
              Total Assets: {assets.length}
            </span>
          </div>

          {loading ? (
            <div className="py-8 text-center text-xs text-slate-400 flex items-center justify-center gap-2">
              <Loader2 className="w-4 h-4 animate-spin text-indigo-600" /> Loading asset register...
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="bg-slate-50 text-slate-600 border-b border-slate-200 font-bold uppercase tracking-wider">
                    <th className="p-3">Asset Code</th>
                    <th className="p-3">Asset Description</th>
                    <th className="p-3">Category</th>
                    <th className="p-3">Cost (LKR)</th>
                    <th className="p-3">Method / Life</th>
                    <th className="p-3">Acc. Dep (LKR)</th>
                    <th className="p-3">Net Book Value</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-medium text-slate-800">
                  {assets.map((a) => (
                    <tr key={a.id} className="hover:bg-slate-50/80 transition-colors">
                      <td className="p-3 font-mono font-bold text-indigo-600">{a.asset_code}</td>
                      <td className="p-3 font-bold text-slate-900">{a.name}</td>
                      <td className="p-3">{a.category}</td>
                      <td className="p-3 font-bold">LKR {Number(a.cost_price).toLocaleString()}</td>
                      <td className="p-3">{a.depreciation_method} ({a.useful_life_years} yrs)</td>
                      <td className="p-3 text-rose-600">LKR {Number(a.accumulated_depreciation).toLocaleString()}</td>
                      <td className="p-3 font-bold text-emerald-600">LKR {Number(a.net_book_value).toLocaleString()}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Capital Asset Entry Modal */}
        {showModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70">
            <div className="bg-white rounded-3xl p-6 max-w-md w-full shadow-2xl space-y-4">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <h3 className="text-base font-black text-slate-900">Capital Asset Entry</h3>
                <button onClick={() => setShowModal(false)}><X className="w-5 h-5 text-slate-400" /></button>
              </div>
              <form onSubmit={handleAddAsset} className="space-y-3 text-xs font-semibold">
                <div>
                  <label className="block text-slate-700 mb-1">Asset Description *</label>
                  <input
                    required
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    placeholder="e.g. MacBook Pro M3 Max 16-inch"
                    className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl outline-none focus:border-cyan-500"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-slate-700 mb-1">Cost Price (LKR) *</label>
                    <input
                      required
                      type="number"
                      value={form.costPrice}
                      onChange={(e) => setForm({ ...form, costPrice: e.target.value })}
                      placeholder="850000"
                      className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl outline-none focus:border-cyan-500"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-700 mb-1">Useful Life (Years)</label>
                    <input
                      type="number"
                      value={form.usefulLifeYears}
                      onChange={(e) => setForm({ ...form, usefulLifeYears: e.target.value })}
                      className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl outline-none focus:border-cyan-500"
                    />
                  </div>
                </div>
                <div className="pt-2 flex justify-end gap-2">
                  <button type="button" onClick={() => setShowModal(false)} className="px-4 py-2 text-slate-600 font-bold">Cancel</button>
                  <button type="submit" disabled={submitting} className="px-5 py-2 bg-cyan-600 text-white font-bold rounded-xl shadow-md">
                    {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : "Save Asset"}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>
    </AppShell>
  );
}
