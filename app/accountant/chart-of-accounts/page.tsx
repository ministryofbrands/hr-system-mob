"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Landmark, Plus, Search, Filter, RefreshCw, CheckCircle2, XCircle, ArrowLeft, Loader2, Sparkles, Building2 } from "lucide-react";
import AppShell from "@/components/AppShell";
import { csrfHeaders } from "@/lib/csrf-client";
import clsx from "clsx";

export default function ChartOfAccountsPage() {
  const [accounts, setAccounts] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState("all");

  const [showModal, setShowModal] = useState(false);
  const [form, setForm] = useState({
    account_code: "",
    account_name: "",
    account_type: "Operating Expense",
    category: "General & Admin",
    description: "",
  });
  const [saving, setSaving] = useState(false);

  const fetchAccounts = async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/accountant/chart-of-accounts", { credentials: "include" });
      if (res.ok) {
        const d = await res.json();
        setAccounts(d.accounts || []);
      }
    } catch {
      // silent
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAccounts();
  }, []);

  const handleCreateAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch("/api/accountant/chart-of-accounts", {
        method: "POST",
        headers: csrfHeaders(),
        credentials: "include",
        body: JSON.stringify(form),
      });

      if (res.ok) {
        setShowModal(false);
        setForm({ account_code: "", account_name: "", account_type: "Operating Expense", category: "General & Admin", description: "" });
        fetchAccounts();
      } else {
        const err = await res.json();
        alert(err.error || "Could not add account");
      }
    } catch {
      alert("Error adding account");
    } finally {
      setSaving(false);
    }
  };

  const filtered = accounts.filter((acc) => {
    const matchesSearch =
      acc.account_code.toLowerCase().includes(search.toLowerCase()) ||
      acc.account_name.toLowerCase().includes(search.toLowerCase()) ||
      (acc.category || "").toLowerCase().includes(search.toLowerCase());
    const matchesType = typeFilter === "all" || acc.account_type === typeFilter;
    return matchesSearch && matchesType;
  });

  return (
    <AppShell>
      <div className="space-y-6 pb-12">
        {/* Header */}
        <div className="rounded-3xl p-6 text-white shadow-xl bg-gradient-to-r from-blue-700 via-indigo-800 to-slate-900 border border-white/20 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <Link href="/accountant" className="inline-flex items-center gap-1.5 text-xs text-cyan-200 hover:underline font-semibold mb-1">
              <ArrowLeft className="w-3.5 h-3.5" /> Back to Accountant Portal
            </Link>
            <h1 className="text-2xl font-bold tracking-tight text-white flex items-center gap-2">
              <Landmark className="w-7 h-7 text-cyan-300" /> Chart of Accounts Studio
            </h1>
            <p className="text-xs text-blue-100 font-normal">Enterprise general ledger account structure &amp; financial categorization</p>
          </div>

          <button
            onClick={() => setShowModal(true)}
            className="px-4 py-2.5 bg-white hover:bg-slate-100 text-blue-900 font-bold text-xs rounded-2xl shadow-md flex items-center gap-2 transition-all cursor-pointer shrink-0"
          >
            <Plus className="w-4 h-4 text-blue-600" /> Add New Account
          </button>
        </div>

        {/* Filters Bar */}
        <div className="bg-white p-4 rounded-3xl shadow-sm border border-slate-200 flex flex-col sm:flex-row items-center justify-between gap-3">
          <div className="relative w-full sm:w-80">
            <Search className="w-4 h-4 absolute left-3.5 top-3 text-slate-400" />
            <input
              type="text"
              placeholder="Search code, account name, category..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full text-xs pl-10 pr-4 py-2.5 bg-slate-50 border border-slate-200 rounded-2xl outline-none focus:border-indigo-500 font-medium"
            />
          </div>

          <div className="flex items-center gap-2 w-full sm:w-auto">
            <span className="text-xs font-bold text-slate-500">Account Type:</span>
            <select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value)}
              className="text-xs font-bold px-3 py-2 bg-slate-50 border border-slate-200 rounded-2xl outline-none focus:border-indigo-500 text-slate-700"
            >
              <option value="all">All Types ({accounts.length})</option>
              <option value="Asset">Asset</option>
              <option value="Liability">Liability</option>
              <option value="Equity">Equity</option>
              <option value="Revenue">Revenue</option>
              <option value="Cost of Sales">Cost of Sales</option>
              <option value="Operating Expense">Operating Expense</option>
              <option value="Payroll Expense">Payroll Expense</option>
              <option value="Tax Liability">Tax Liability</option>
              <option value="Bank Account">Bank Account</option>
              <option value="Cash Account">Cash Account</option>
              <option value="Petty Cash">Petty Cash</option>
            </select>
          </div>
        </div>

        {/* Accounts Table */}
        <div className="bg-white border border-slate-200 rounded-3xl overflow-hidden shadow-sm">
          {loading ? (
            <div className="p-12 text-center text-xs text-slate-400 space-y-2">
              <Loader2 className="w-6 h-6 animate-spin mx-auto text-indigo-600" />
              <p className="font-bold">Loading Chart of Accounts...</p>
            </div>
          ) : filtered.length === 0 ? (
            <div className="p-12 text-center text-xs text-slate-400 space-y-1">
              <p className="font-bold text-slate-700 text-sm">No accounts found</p>
              <p>Add a new accounting account to get started.</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="bg-slate-950 text-white uppercase text-[10px] font-extrabold tracking-wider border-b border-slate-800">
                    <th className="py-4 px-5">Code</th>
                    <th className="py-4 px-5">Account Name</th>
                    <th className="py-4 px-5">Type</th>
                    <th className="py-4 px-5">Category</th>
                    <th className="py-4 px-5 text-right">Current Balance</th>
                    <th className="py-4 px-5 text-center">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-medium text-slate-800">
                  {filtered.map((acc) => (
                    <tr key={acc.id} className="hover:bg-slate-50 transition-colors">
                      <td className="py-3.5 px-5 font-mono font-black text-indigo-600">{acc.account_code}</td>
                      <td className="py-3.5 px-5 font-bold text-slate-900">{acc.account_name}</td>
                      <td className="py-3.5 px-5">
                        <span className="px-2.5 py-1 rounded-full text-[10px] font-extrabold bg-slate-100 text-slate-700 border border-slate-200">
                          {acc.account_type}
                        </span>
                      </td>
                      <td className="py-3.5 px-5 text-slate-500 font-semibold">{acc.category || "General"}</td>
                      <td className="py-3.5 px-5 text-right font-mono font-black text-slate-900">
                        LKR {Number(acc.current_balance || 0).toLocaleString()}
                      </td>
                      <td className="py-3.5 px-5 text-center">
                        {acc.is_active ? (
                          <span className="inline-flex items-center gap-1 text-[10px] font-black text-emerald-700 bg-emerald-50 px-2.5 py-0.5 rounded-full border border-emerald-200">
                            <CheckCircle2 className="w-3 h-3 text-emerald-600" /> Active
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-[10px] font-black text-slate-500 bg-slate-100 px-2.5 py-0.5 rounded-full border border-slate-200">
                            Inactive
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Create Account Modal */}
        {showModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 animate-in fade-in duration-200">
            <div className="bg-white rounded-3xl p-6 sm:p-8 max-w-md w-full shadow-2xl space-y-5 border border-slate-200">
              <div className="border-b border-slate-100 pb-3 flex justify-between items-center">
                <h3 className="text-base font-black text-slate-900">Add New Accounting Account</h3>
                <button onClick={() => setShowModal(false)} className="text-slate-400 hover:text-slate-600">✕</button>
              </div>

              <form onSubmit={handleCreateAccount} className="space-y-4 text-xs">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Account Code (e.g. 6050)</label>
                  <input
                    type="text"
                    required
                    value={form.account_code}
                    onChange={(e) => setForm({ ...form, account_code: e.target.value })}
                    className="w-full p-3 bg-slate-50 border border-slate-200 rounded-2xl outline-none focus:border-indigo-500 font-mono font-bold"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">Account Name</label>
                  <input
                    type="text"
                    required
                    value={form.account_name}
                    onChange={(e) => setForm({ ...form, account_name: e.target.value })}
                    className="w-full p-3 bg-slate-50 border border-slate-200 rounded-2xl outline-none focus:border-indigo-500 font-semibold"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">Account Type</label>
                  <select
                    value={form.account_type}
                    onChange={(e) => setForm({ ...form, account_type: e.target.value })}
                    className="w-full p-3 bg-slate-50 border border-slate-200 rounded-2xl outline-none focus:border-indigo-500 font-semibold"
                  >
                    <option value="Asset">Asset</option>
                    <option value="Liability">Liability</option>
                    <option value="Equity">Equity</option>
                    <option value="Revenue">Revenue</option>
                    <option value="Cost of Sales">Cost of Sales</option>
                    <option value="Operating Expense">Operating Expense</option>
                    <option value="Payroll Expense">Payroll Expense</option>
                    <option value="Tax Liability">Tax Liability</option>
                    <option value="Bank Account">Bank Account</option>
                    <option value="Cash Account">Cash Account</option>
                    <option value="Petty Cash">Petty Cash</option>
                  </select>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">Category / Grouping</label>
                  <input
                    type="text"
                    value={form.category}
                    onChange={(e) => setForm({ ...form, category: e.target.value })}
                    className="w-full p-3 bg-slate-50 border border-slate-200 rounded-2xl outline-none focus:border-indigo-500 font-semibold"
                  />
                </div>

                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setShowModal(false)}
                    className="px-4 py-2.5 rounded-2xl text-slate-600 font-bold hover:bg-slate-100"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={saving}
                    className="px-5 py-2.5 bg-slate-900 hover:bg-slate-800 text-white font-black rounded-2xl shadow-md flex items-center gap-1.5 cursor-pointer"
                  >
                    {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : "Save Account"}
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
