"use client";

import { useEffect, useMemo, useState } from "react";
import {
  TrendingUp, Plus, Search, Filter, Trophy, DollarSign, Calendar, UserCheck,
  CheckCircle2, AlertCircle, Loader2, Sparkles, Award, ShieldCheck, Briefcase,
  Building, RefreshCw
} from "lucide-react";
import AppShell from "@/components/AppShell";
import MetricCard from "@/components/MetricCard";
import { useStore } from "@/lib/store";
import { csrfHeaders } from "@/lib/csrf-client";
import clsx from "clsx";

type SalesDeal = {
  id: string;
  sales_rep_id: string;
  sales_rep_name: string;
  sales_rep_email: string;
  client_name: string;
  deal_title: string;
  deal_value: number;
  commission_percentage: number;
  commission_amount: number;
  deal_date: string;
  status: string;
  notes?: string | null;
};

export default function SalesTrackerPage() {
  const { profile } = useStore();
  const [data, setData] = useState<any>(null);
  const [employees, setEmployees] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [showModal, setShowModal] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const [form, setForm] = useState({
    salesRepId: "",
    clientName: "",
    dealTitle: "",
    dealValue: "",
    commissionPercentage: "5",
    dealDate: new Date().toISOString().slice(0, 10),
    notes: "",
  });

  const isAuthorized =
    (profile as any)?.isPlatformAdmin ||
    ["super_admin", "system_admin", "hr_director", "hr_admin", "head_of_sales"].includes(profile.role);

  const fetchSalesData = async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/sales", { credentials: "include" });
      if (res.ok) {
        const d = await res.json();
        setData(d);
      }
    } catch {
      // silent
    } finally {
      setLoading(false);
    }
  };

  const fetchEmployees = async () => {
    try {
      const res = await fetch("/api/employees", { credentials: "include" });
      if (res.ok) {
        const d = await res.json();
        setEmployees(d.employees || []);
      }
    } catch {
      // silent
    }
  };

  useEffect(() => {
    fetchSalesData();
    if (isAuthorized) fetchEmployees();
  }, [isAuthorized]);

  const handleAddDeal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.salesRepId || !form.clientName.trim() || !form.dealTitle.trim() || !form.dealValue) return;

    setSubmitting(true);
    try {
      const res = await fetch("/api/sales", {
        method: "POST",
        headers: csrfHeaders(),
        credentials: "include",
        body: JSON.stringify(form),
      });

      if (res.ok) {
        setShowModal(false);
        setForm({
          salesRepId: "",
          clientName: "",
          dealTitle: "",
          dealValue: "",
          commissionPercentage: "5",
          dealDate: new Date().toISOString().slice(0, 10),
          notes: "",
        });
        fetchSalesData();
      } else {
        const d = await res.json();
        alert(d.error || "Could not log sales deal.");
      }
    } catch {
      alert("Error adding sales deal.");
    } finally {
      setSubmitting(false);
    }
  };

  const compModules = (profile as any)?.company?.activeModules || (profile as any)?.company?.active_modules || {};
  const [ruleConfig, setRuleConfig] = useState({
    targetThreshold: Number(compModules.sales_target_threshold) || 100000,
    targetBonus: Number(compModules.sales_target_bonus) || 5000,
    defaultRate: Number(compModules.sales_commission_rate) || 5,
  });
  const [showConfigModal, setShowConfigModal] = useState(false);
  const [savingConfig, setSavingConfig] = useState(false);

  useEffect(() => {
    if (compModules.sales_target_threshold || compModules.sales_target_bonus || compModules.sales_commission_rate) {
      setRuleConfig({
        targetThreshold: Number(compModules.sales_target_threshold) || 100000,
        targetBonus: Number(compModules.sales_target_bonus) || 5000,
        defaultRate: Number(compModules.sales_commission_rate) || 5,
      });
    }
  }, [compModules.sales_target_threshold, compModules.sales_target_bonus, compModules.sales_commission_rate]);

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingConfig(true);
    try {
      const updatedModules = {
        ...compModules,
        sales_target_threshold: Number(ruleConfig.targetThreshold),
        sales_target_bonus: Number(ruleConfig.targetBonus),
        sales_commission_rate: Number(ruleConfig.defaultRate),
      };
      const res = await fetch("/api/company-settings/profile", {
        method: "PUT",
        headers: csrfHeaders(),
        credentials: "include",
        body: JSON.stringify({ active_modules: updatedModules }),
      });
      if (res.ok) {
        setShowConfigModal(false);
        alert("Sales commission & target bonus rules updated successfully!");
        window.location.reload();
      } else {
        const d = await res.json();
        alert(d.error || "Failed to update commission rules.");
      }
    } catch {
      alert("Error saving commission rules.");
    } finally {
      setSavingConfig(false);
    }
  };

  const deals: SalesDeal[] = data?.deals || [];
  const leaderboard = data?.leaderboard || [];

  const filteredDeals = useMemo(() => {
    return deals.filter(
      (d) =>
        d.client_name.toLowerCase().includes(search.toLowerCase()) ||
        d.deal_title.toLowerCase().includes(search.toLowerCase()) ||
        d.sales_rep_name.toLowerCase().includes(search.toLowerCase())
    );
  }, [deals, search]);

  return (
    <AppShell>
      <div className="space-y-6">
        {/* Header Banner */}
        <div className="bg-gradient-to-r from-slate-900 via-purple-950 to-indigo-950 rounded-3xl p-6 text-white shadow-xl ring-1 ring-white/10 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-amber-400/20 text-amber-200 text-xs font-extrabold border border-amber-400/30 uppercase tracking-wider">
              <Trophy className="w-3.5 h-3.5" /> Sales Performance &amp; Commission Hub
            </div>
            <h1 className="text-2xl sm:text-3xl font-black tracking-tight">Sales &amp; Revenue Console</h1>
            <p className="text-xs text-slate-300">Log deals for any employee, track sales target bonuses, and automate monthly payroll routing</p>
          </div>

          {isAuthorized && (
            <div className="flex items-center gap-2.5">
              <button
                onClick={() => setShowConfigModal(true)}
                className="btn-press px-3.5 py-2.5 bg-white/10 hover:bg-white/20 text-white font-bold text-xs rounded-2xl border border-white/20 flex items-center gap-2 transition-all"
              >
                <span>⚙️</span> Rules Config
              </button>
              <button
                onClick={() => setShowModal(true)}
                className="btn-press px-4 py-2.5 bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-xs rounded-2xl shadow-lg flex items-center gap-2 transition-all"
              >
                <Plus className="w-4 h-4" /> Log Sales Deal
              </button>
            </div>
          )}
        </div>

        {/* Metrics Row */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <MetricCard
            label="Total Closed Deals Revenue"
            value={`LKR ${(data?.total_revenue || 0).toLocaleString()}`}
            sub={`${data?.total_deals || 0} Total Deals Approved`}
            delta="+12.5%"
            progress={85}
            gradient="bg-gradient-to-br from-emerald-500 to-teal-600"
            icon={TrendingUp}
          />
          <MetricCard
            label="Approved Sales Commissions"
            value={`LKR ${(data?.total_commissions || 0).toLocaleString()}`}
            sub="Automated routing to monthly payroll"
            delta="5%-8%"
            progress={70}
            gradient="bg-gradient-to-br from-purple-500 to-indigo-600"
            icon={DollarSign}
          />
          <MetricCard
            label="Top Performing Employee"
            value={leaderboard[0]?.name || "—"}
            sub={`LKR ${(leaderboard[0]?.totalRevenue || 0).toLocaleString()} Revenue`}
            delta="#1 Rank"
            progress={100}
            gradient="bg-gradient-to-br from-amber-500 to-orange-600"
            icon={Award}
          />
        </div>

        {/* Customizable Target & Commission Rules Banner */}
        <div className="p-5 rounded-3xl bg-gradient-to-r from-amber-500/10 via-purple-500/10 to-indigo-500/10 border border-amber-300/40 shadow-xs flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <span className="text-xl">🎯</span>
              <h3 className="text-sm font-black text-slate-900">Customizable Sales Target &amp; Commission Rules</h3>
              <span className="text-[10px] font-extrabold px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-900 border border-amber-300 uppercase tracking-wider">
                Automated Payroll Sync
              </span>
            </div>
            <p className="text-xs text-slate-600">
              When an employee reaches <strong className="text-slate-900">LKR {ruleConfig.targetThreshold.toLocaleString()}</strong> in sales, they automatically unlock a <strong className="text-emerald-700 font-extrabold">LKR {ruleConfig.targetBonus.toLocaleString()} Target Bonus</strong> on top of their <strong className="text-amber-700 font-bold">{ruleConfig.defaultRate}% base deal commission</strong>!
            </p>
          </div>

          {isAuthorized && (
            <button
              onClick={() => setShowConfigModal(true)}
              className="btn-press text-xs font-black px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-xl shadow-xs flex items-center gap-1.5 shrink-0"
            >
              <span>⚙️</span> Edit Rules
            </button>
          )}
        </div>

        {/* Sales Leaderboard & Target Progress Section */}
        <div className="bg-white rounded-3xl p-6 shadow-sm ring-1 ring-slate-200/80 border border-slate-100 space-y-4">
          <h3 className="text-base font-black text-slate-900 border-b border-slate-100 pb-3 flex items-center gap-2">
            <Trophy className="w-5 h-5 text-amber-500" /> Employee Sales &amp; Target Bonus Leaderboard
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {leaderboard.slice(0, 3).map((rep: any, idx: number) => {
              const isTargetMet = rep.totalRevenue >= ruleConfig.targetThreshold;
              const totalPayout = rep.totalCommissions + (isTargetMet ? ruleConfig.targetBonus : 0);
              const progressPct = Math.min(100, Math.round((rep.totalRevenue / ruleConfig.targetThreshold) * 100));

              return (
                <div key={idx} className="p-4.5 rounded-2xl bg-gradient-to-br from-slate-900 via-slate-900 to-indigo-950 text-white space-y-2.5 relative border border-white/10 shadow-md">
                  <span className="absolute top-3 right-3 text-xs font-black px-2.5 py-0.5 rounded-full bg-amber-400/20 text-amber-300 border border-amber-400/30">
                    #{idx + 1} Rank
                  </span>
                  <div>
                    <p className="font-black text-sm">{rep.name}</p>
                    <p className="text-[11px] text-slate-300">{rep.dealCount} Deals Closed</p>
                  </div>

                  {/* Target Progress Bar */}
                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-[10px] text-slate-300 font-medium">
                      <span>Sales Progress</span>
                      <span className="font-bold text-amber-300">{progressPct}% of LKR {ruleConfig.targetThreshold.toLocaleString()}</span>
                    </div>
                    <div className="w-full bg-slate-800 rounded-full h-2 overflow-hidden border border-white/10">
                      <div
                        className={clsx("h-full transition-all duration-500 rounded-full", isTargetMet ? "bg-gradient-to-r from-emerald-400 to-teal-300" : "bg-amber-400")}
                        style={{ width: `${progressPct}%` }}
                      />
                    </div>
                  </div>

                  {/* Target Bonus Status Badge */}
                  <div className="pt-0.5">
                    {isTargetMet ? (
                      <span className="inline-flex items-center gap-1 text-[10px] font-extrabold px-2.5 py-1 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/40">
                        <span>🎉</span> Target Bonus Unlocked (+LKR {ruleConfig.targetBonus.toLocaleString()})
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-slate-400">
                        <span>🎯</span> LKR {(ruleConfig.targetThreshold - rep.totalRevenue).toLocaleString()} away from LKR {ruleConfig.targetBonus.toLocaleString()} bonus
                      </span>
                    )}
                  </div>

                  <div className="pt-2 border-t border-white/10 flex justify-between text-xs font-mono font-bold">
                    <div>
                      <p className="text-[10px] text-slate-400 font-sans uppercase">Total Revenue</p>
                      <p className="text-emerald-400">LKR {rep.totalRevenue.toLocaleString()}</p>
                    </div>
                    <div className="text-right">
                      <p className="text-[10px] text-slate-400 font-sans uppercase">Payroll Payout</p>
                      <p className="text-amber-300">LKR {totalPayout.toLocaleString()}</p>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Deals Table */}
        <div className="bg-white rounded-3xl p-6 shadow-sm ring-1 ring-slate-200/80 border border-slate-100 space-y-4">
          <div className="flex flex-col sm:flex-row items-center justify-between gap-3">
            <input
              type="text"
              placeholder="Search deal, client name, sales rep..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full sm:w-72 text-xs px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl outline-none focus:border-amber-500 font-medium"
            />
          </div>

          <div className="border border-slate-200 rounded-2xl overflow-hidden shadow-xs">
            {loading ? (
              <div className="p-8 text-center text-xs text-slate-400 space-y-2">
                <Loader2 className="w-6 h-6 animate-spin mx-auto text-amber-500" />
                <p className="font-bold">Fetching sales deals...</p>
              </div>
            ) : filteredDeals.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-400">No sales deals logged.</div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="bg-slate-900 text-white font-extrabold text-[10px] uppercase tracking-wider">
                      <th className="py-3 px-4">Sales Representative</th>
                      <th className="py-3 px-4">Client &amp; Deal Title</th>
                      <th className="py-3 px-3 text-right">Deal Value</th>
                      <th className="py-3 px-3 text-right">Commission Rate</th>
                      <th className="py-3 px-4 text-right">Commission Amount</th>
                      <th className="py-3 px-3 text-center">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 font-medium">
                    {filteredDeals.map((d) => (
                      <tr key={d.id} className="hover:bg-slate-50">
                        <td className="py-3 px-4 font-bold text-slate-900">{d.sales_rep_name}</td>
                        <td className="py-3 px-4">
                          <p className="font-bold text-slate-900">{d.client_name}</p>
                          <p className="text-[10px] text-slate-400">{d.deal_title}</p>
                        </td>
                        <td className="py-3 px-3 text-right font-mono font-bold text-slate-900">
                          LKR {d.deal_value.toLocaleString()}
                        </td>
                        <td className="py-3 px-3 text-right font-mono text-amber-600 font-bold">
                          {d.commission_percentage}%
                        </td>
                        <td className="py-3 px-4 text-right font-mono font-black text-emerald-700">
                          LKR {d.commission_amount.toLocaleString()}
                        </td>
                        <td className="py-3 px-3 text-center">
                          <span className="px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-extrabold border border-emerald-300">
                            {d.status}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Log Sales Deal Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl p-6 max-w-md w-full shadow-2xl space-y-4">
            <h3 className="text-lg font-black text-slate-900 border-b border-slate-100 pb-2">Log New Sales Deal</h3>
            <form onSubmit={handleAddDeal} className="space-y-3 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Sales Representative</label>
                <select
                  value={form.salesRepId}
                  onChange={(e) => setForm({ ...form, salesRepId: e.target.value })}
                  className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl outline-none focus:border-amber-500 font-medium"
                  required
                >
                  <option value="">Select Sales Rep...</option>
                  {employees.map((emp: any) => (
                    <option key={emp.id} value={emp.id}>{emp.name} ({emp.department || "Staff"})</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Client Name</label>
                <input
                  type="text"
                  placeholder="e.g. Acme Corp PLC"
                  value={form.clientName}
                  onChange={(e) => setForm({ ...form, clientName: e.target.value })}
                  className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl outline-none focus:border-amber-500 font-medium"
                  required
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Deal Title</label>
                <input
                  type="text"
                  placeholder="e.g. Enterprise Software License Contract"
                  value={form.dealTitle}
                  onChange={(e) => setForm({ ...form, dealTitle: e.target.value })}
                  className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl outline-none focus:border-amber-500 font-medium"
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Deal Value (LKR)</label>
                  <input
                    type="number"
                    placeholder="1500000"
                    value={form.dealValue}
                    onChange={(e) => setForm({ ...form, dealValue: e.target.value })}
                    className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl outline-none focus:border-amber-500 font-medium"
                    required
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Commission %</label>
                  <input
                    type="number"
                    placeholder="5"
                    value={form.commissionPercentage}
                    onChange={(e) => setForm({ ...form, commissionPercentage: e.target.value })}
                    className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl outline-none focus:border-amber-500 font-medium"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                <button type="button" onClick={() => setShowModal(false)} className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-xl">
                  Cancel
                </button>
                <button type="submit" disabled={submitting} className="px-4 py-2 bg-amber-500 hover:bg-amber-400 text-slate-950 font-black rounded-xl">
                  {submitting ? "Saving..." : "Approve & Record Deal"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Rules Config Modal */}
      {showConfigModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl p-6 max-w-md w-full shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-black text-slate-900 flex items-center gap-2">
                <span>⚙️</span> Customize Sales Target &amp; Commission Rules
              </h3>
              <button onClick={() => setShowConfigModal(false)} className="text-slate-400 hover:text-slate-600 font-bold text-sm">✕</button>
            </div>
            <form onSubmit={handleSaveConfig} className="space-y-3.5 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Sales Target Threshold (LKR)</label>
                <input
                  type="number"
                  placeholder="e.g. 100000"
                  value={ruleConfig.targetThreshold}
                  onChange={(e) => setRuleConfig({ ...ruleConfig, targetThreshold: Number(e.target.value) })}
                  className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl outline-none focus:border-amber-500 font-mono font-bold"
                  required
                />
                <p className="text-[10px] text-slate-500 mt-1">Minimum monthly sales revenue required to unlock the target bonus (e.g. 100,000).</p>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Target Bonus Payout (LKR)</label>
                <input
                  type="number"
                  placeholder="e.g. 5000"
                  value={ruleConfig.targetBonus}
                  onChange={(e) => setRuleConfig({ ...ruleConfig, targetBonus: Number(e.target.value) })}
                  className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl outline-none focus:border-emerald-500 font-mono font-bold text-emerald-700"
                  required
                />
                <p className="text-[10px] text-slate-500 mt-1">Bonus amount added automatically to payroll when target threshold is reached (e.g. 5,000).</p>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Default Base Commission Rate (%)</label>
                <input
                  type="number"
                  step="0.1"
                  placeholder="e.g. 5"
                  value={ruleConfig.defaultRate}
                  onChange={(e) => setRuleConfig({ ...ruleConfig, defaultRate: Number(e.target.value) })}
                  className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl outline-none focus:border-amber-500 font-mono font-bold text-amber-600"
                  required
                />
                <p className="text-[10px] text-slate-500 mt-1">Default commission rate percentage applied to individual sales deals.</p>
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                <button type="button" onClick={() => setShowConfigModal(false)} className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-xl">
                  Cancel
                </button>
                <button type="submit" disabled={savingConfig} className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white font-black rounded-xl">
                  {savingConfig ? "Saving..." : "Save Rules & Sync"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </AppShell>
  );
}
