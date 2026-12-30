"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Landmark, Plus, Search, Filter, RefreshCw, CheckCircle2, ArrowLeft, Loader2, Copy, Check, AlertCircle, FileText } from "lucide-react";
import AppShell from "@/components/AppShell";
import { csrfHeaders } from "@/lib/csrf-client";
import clsx from "clsx";

export default function JournalEntriesPage() {
  const [entries, setEntries] = useState<any[]>([]);
  const [accounts, setAccounts] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const [showModal, setShowModal] = useState(false);
  const [reference, setReference] = useState("");
  const [description, setDescription] = useState("");
  const [entryDate, setEntryDate] = useState(new Date().toISOString().slice(0, 10));

  const [lines, setLines] = useState<Array<{ account_id: string; debit: number; credit: number; description: string }>>([
    { account_id: "", debit: 0, credit: 0, description: "" },
    { account_id: "", debit: 0, credit: 0, description: "" },
  ]);

  const [saving, setSaving] = useState(false);

  const fetchEntries = async () => {
    setLoading(true);
    try {
      const [eRes, aRes] = await Promise.all([
        fetch("/api/accountant/journal-entries", { credentials: "include" }),
        fetch("/api/accountant/chart-of-accounts", { credentials: "include" }),
      ]);

      if (eRes.ok) {
        const d = await eRes.json();
        setEntries(d.entries || []);
      }
      if (aRes.ok) {
        const d = await aRes.json();
        setAccounts(d.accounts || []);
      }
    } catch {
      // silent
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchEntries();
  }, []);

  const totalDebit = lines.reduce((acc, l) => acc + (Number(l.debit) || 0), 0);
  const totalCredit = lines.reduce((acc, l) => acc + (Number(l.credit) || 0), 0);
  const isBalanced = Math.abs(totalDebit - totalCredit) < 0.01 && totalDebit > 0;

  const handleAddLine = () => {
    setLines([...lines, { account_id: "", debit: 0, credit: 0, description: "" }]);
  };

  const handleRemoveLine = (idx: number) => {
    if (lines.length <= 2) return;
    setLines(lines.filter((_, i) => i !== idx));
  };

  const handleSaveJournal = async (action: "create_draft" | "post") => {
    if (action === "post" && !isBalanced) {
      alert(`Cannot post unbalanced entry! Total Debit (LKR ${totalDebit.toLocaleString()}) must equal Total Credit (LKR ${totalCredit.toLocaleString()}).`);
      return;
    }

    setSaving(true);
    try {
      const res = await fetch("/api/accountant/journal-entries", {
        method: "POST",
        headers: csrfHeaders(),
        credentials: "include",
        body: JSON.stringify({
          reference,
          description,
          entry_date: entryDate,
          lines,
          action,
        }),
      });

      if (res.ok) {
        setShowModal(false);
        setReference("");
        setDescription("");
        setLines([
          { account_id: "", debit: 0, credit: 0, description: "" },
          { account_id: "", debit: 0, credit: 0, description: "" },
        ]);
        fetchEntries();
      } else {
        const err = await res.json();
        alert(err.error || "Could not save journal entry");
      }
    } catch {
      alert("Error saving journal entry");
    } finally {
      setSaving(false);
    }
  };

  const handleReverseEntry = async (entryId: string) => {
    if (!confirm("Are you sure you want to create a Reversing Double-Entry GL Journal for this voucher?")) return;
    try {
      const res = await fetch("/api/accountant/journal-entries", {
        method: "POST",
        headers: csrfHeaders(),
        credentials: "include",
        body: JSON.stringify({
          action: "reverse",
          entry_id: entryId,
        }),
      });

      if (res.ok) {
        alert("Reversal Journal Entry created successfully!");
        fetchEntries();
      } else {
        const err = await res.json();
        alert(err.error || "Could not reverse entry");
      }
    } catch {
      alert("Error reversing entry");
    }
  };

  return (
    <AppShell>
      <div className="space-y-6 pb-12 font-sans">
        {/* Header matching system UI */}
        <div className="rounded-3xl p-6 text-white shadow-xl bg-gradient-to-r from-blue-700 via-indigo-800 to-slate-900 border border-white/20 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <Link href="/accountant" className="inline-flex items-center gap-1.5 text-xs text-cyan-200 hover:underline font-semibold mb-1">
              <ArrowLeft className="w-3.5 h-3.5" /> Back to Accountant Portal
            </Link>
            <h1 className="text-2xl font-bold tracking-tight text-white flex items-center gap-2">
              <Landmark className="w-7 h-7 text-cyan-300" /> Double-Entry General Ledger Journal Studio
            </h1>
            <p className="text-xs text-blue-100 font-normal">Create, draft, post, and reverse double-entry accounting journal vouchers</p>
          </div>

          <button
            onClick={() => setShowModal(true)}
            className="px-4 py-2.5 bg-white hover:bg-slate-100 text-blue-900 font-bold text-xs rounded-2xl shadow-md flex items-center gap-2 transition-all cursor-pointer shrink-0"
          >
            <Plus className="w-4 h-4 text-blue-600" /> Create Journal Entry
          </button>
        </div>

        {/* Entries List - Light Card Theme */}
        <div className="bg-white text-slate-900 border border-slate-200 rounded-3xl p-6 shadow-sm space-y-4">
          <div className="flex justify-between items-center border-b border-slate-100 pb-3">
            <h3 className="text-sm font-bold text-slate-900 uppercase tracking-wider">Posted &amp; Draft Journal Vouchers</h3>
            <button onClick={fetchEntries} className="p-2 hover:bg-slate-100 rounded-xl text-slate-400 hover:text-slate-600 transition-colors">
              <RefreshCw className={clsx("w-4 h-4", loading && "animate-spin")} />
            </button>
          </div>

          {loading ? (
            <div className="p-12 text-center text-xs text-slate-400 space-y-2">
              <Loader2 className="w-6 h-6 animate-spin mx-auto text-blue-600" />
              <p className="font-semibold">Fetching double-entry journal vouchers...</p>
            </div>
          ) : entries.length === 0 ? (
            <div className="p-12 text-center text-xs text-slate-400 space-y-1">
              <p className="font-bold text-slate-700 text-sm">No journal vouchers created yet</p>
              <p>Create your first double-entry journal voucher above.</p>
            </div>
          ) : (
            <div className="space-y-4">
              {entries.map((entry) => (
                <div key={entry.id} className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-3 font-mono text-xs">
                  <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2 border-b border-slate-200 pb-2">
                    <div>
                      <span className="font-bold text-indigo-700 text-sm mr-2">{entry.entry_number}</span>
                      <span className="text-slate-500 font-sans text-xs">Date: {entry.entry_date}</span>
                      {entry.reference && <span className="ml-3 text-slate-500 font-sans text-xs">Ref: {entry.reference}</span>}
                    </div>
                    <div className="flex items-center gap-2">
                      <span className={clsx(
                        "px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase border",
                        entry.status === "Posted" ? "bg-emerald-50 text-emerald-700 border-emerald-300" :
                        entry.status === "Reversed" ? "bg-rose-50 text-rose-700 border-rose-300" :
                        "bg-amber-50 text-amber-700 border-amber-300"
                      )}>
                        {entry.status}
                      </span>
                      {entry.status === "Posted" && (
                        <button
                          onClick={() => handleReverseEntry(entry.id)}
                          className="px-2.5 py-1 bg-rose-50 hover:bg-rose-100 text-rose-700 text-[10px] font-semibold rounded-xl border border-rose-200 transition-colors cursor-pointer"
                        >
                          Reverse Entry
                        </button>
                      )}
                    </div>
                  </div>

                  <p className="text-slate-700 text-[11px] font-sans font-medium">{entry.description}</p>

                  <div className="overflow-x-auto border border-slate-200 rounded-xl bg-white shadow-xs">
                    <table className="w-full text-left text-[11px]">
                      <thead>
                        <tr className="bg-slate-100 text-slate-600 border-b border-slate-200 font-bold uppercase text-[10px]">
                          <th className="py-2.5 px-3">Account Code &amp; Name</th>
                          <th className="py-2.5 px-3">Line Memo</th>
                          <th className="py-2.5 px-3 text-right">Debit (LKR)</th>
                          <th className="py-2.5 px-3 text-right">Credit (LKR)</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 font-medium">
                        {(entry.lines || []).map((line: any, idx: number) => (
                          <tr key={idx} className="hover:bg-slate-50/80">
                            <td className="py-2.5 px-3 font-bold text-slate-900">
                              {line.account?.account_code} - {line.account?.account_name}
                            </td>
                            <td className="py-2.5 px-3 text-slate-500 font-sans">{line.description || "—"}</td>
                            <td className="py-2.5 px-3 text-right text-emerald-700 font-bold">{Number(line.debit) > 0 ? Number(line.debit).toLocaleString() : "—"}</td>
                            <td className="py-2.5 px-3 text-right text-indigo-700 font-bold">{Number(line.credit) > 0 ? Number(line.credit).toLocaleString() : "—"}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Create Journal Entry Modal - Light Card Theme */}
        {showModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 animate-in fade-in duration-200">
            <div className="bg-white text-slate-900 rounded-3xl p-6 sm:p-8 max-w-3xl w-full shadow-2xl space-y-5 border border-slate-200 max-h-[90vh] overflow-y-auto font-sans">
              <div className="border-b border-slate-100 pb-3 flex justify-between items-center">
                <div>
                  <h3 className="text-base font-bold text-slate-900">Create Double-Entry Journal Voucher</h3>
                  <p className="text-xs text-slate-500">Strictly requires Total Debit = Total Credit before posting</p>
                </div>
                <button onClick={() => setShowModal(false)} className="text-slate-400 hover:text-slate-600 text-lg font-bold">✕</button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Voucher Reference</label>
                  <input
                    type="text"
                    placeholder="e.g. INV-9042 / Month-End Adjustment"
                    value={reference}
                    onChange={(e) => setReference(e.target.value)}
                    className="w-full p-3 bg-slate-50 border border-slate-200 rounded-2xl outline-none focus:border-blue-500 font-medium"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Voucher Date</label>
                  <input
                    type="date"
                    value={entryDate}
                    onChange={(e) => setEntryDate(e.target.value)}
                    className="w-full p-3 bg-slate-50 border border-slate-200 rounded-2xl outline-none focus:border-blue-500 font-medium"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 text-xs mb-1">General Description</label>
                <input
                  type="text"
                  placeholder="Reason for double-entry GL journal"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="w-full p-3 bg-slate-50 border border-slate-200 rounded-2xl text-xs outline-none focus:border-blue-500 font-medium"
                />
              </div>

              {/* Lines Table */}
              <div className="space-y-3">
                <div className="flex justify-between items-center">
                  <h4 className="text-xs font-bold uppercase text-slate-600">Journal Lines</h4>
                  <button onClick={handleAddLine} className="px-3.5 py-1.5 bg-blue-50 text-blue-700 border border-blue-200 hover:bg-blue-100 rounded-xl text-xs font-semibold cursor-pointer">
                    + Add Line
                  </button>
                </div>

                <div className="space-y-2">
                  {lines.map((l, idx) => (
                    <div key={idx} className="grid grid-cols-12 gap-2 items-center text-xs bg-slate-50 p-3 rounded-2xl border border-slate-200">
                      <div className="col-span-5">
                        <select
                          value={l.account_id}
                          onChange={(e) => {
                            const newLines = [...lines];
                            newLines[idx].account_id = e.target.value;
                            setLines(newLines);
                          }}
                          className="w-full p-2.5 bg-white border border-slate-200 rounded-xl outline-none text-xs font-mono font-bold text-slate-800 focus:border-blue-500"
                        >
                          <option value="">Select Account...</option>
                          {accounts.map((acc) => (
                            <option key={acc.id} value={acc.id}>
                              {acc.account_code} - {acc.account_name} ({acc.account_type})
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="col-span-3">
                        <input
                          type="number"
                          placeholder="Debit LKR"
                          value={l.debit || ""}
                          onChange={(e) => {
                            const newLines = [...lines];
                            newLines[idx].debit = Number(e.target.value);
                            setLines(newLines);
                          }}
                          className="w-full p-2.5 bg-white border border-slate-200 rounded-xl outline-none font-mono text-emerald-700 font-bold text-xs focus:border-blue-500"
                        />
                      </div>
                      <div className="col-span-3">
                        <input
                          type="number"
                          placeholder="Credit LKR"
                          value={l.credit || ""}
                          onChange={(e) => {
                            const newLines = [...lines];
                            newLines[idx].credit = Number(e.target.value);
                            setLines(newLines);
                          }}
                          className="w-full p-2.5 bg-white border border-slate-200 rounded-xl outline-none font-mono text-indigo-700 font-bold text-xs focus:border-blue-500"
                        />
                      </div>
                      <div className="col-span-1 text-center">
                        <button onClick={() => handleRemoveLine(idx)} className="text-slate-400 hover:text-rose-600 font-bold text-sm">✕</button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Balance Summary Box */}
              <div className={clsx(
                "p-4 rounded-2xl flex items-center justify-between text-xs font-mono border",
                isBalanced ? "bg-emerald-50 border-emerald-200 text-emerald-900" : "bg-rose-50 border-rose-200 text-rose-900"
              )}>
                <div>
                  <p className="font-bold">Total Debit: LKR {totalDebit.toLocaleString()} | Total Credit: LKR {totalCredit.toLocaleString()}</p>
                  <p className="text-[10px] font-sans font-medium opacity-90 mt-0.5">
                    {isBalanced ? "✓ Entry is balanced (Debit = Credit)" : "⚠️ Entry is UNBALANCED! Debit must equal Credit to post."}
                  </p>
                </div>
                <span className={clsx("px-3 py-1 rounded-full text-[10px] font-bold uppercase border", isBalanced ? "bg-emerald-100 text-emerald-800 border-emerald-300" : "bg-rose-100 text-rose-800 border-rose-300")}>
                  {isBalanced ? "Balanced" : "Unbalanced"}
                </span>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="px-4 py-2.5 rounded-2xl text-slate-600 hover:bg-slate-100 font-semibold text-xs"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => handleSaveJournal("create_draft")}
                  className="px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-800 font-semibold rounded-2xl text-xs border border-slate-200"
                >
                  Save as Draft
                </button>
                <button
                  type="button"
                  disabled={saving || !isBalanced}
                  onClick={() => handleSaveJournal("post")}
                  className="px-5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-2xl shadow-md flex items-center gap-1.5 cursor-pointer disabled:opacity-50 text-xs"
                >
                  {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : "Post GL Entry"}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </AppShell>
  );
}
