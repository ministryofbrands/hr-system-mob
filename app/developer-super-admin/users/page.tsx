"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Users, Search, Lock, Unlock, Loader2, ArrowLeft, ShieldAlert } from "lucide-react";
import { csrfHeaders } from "@/lib/csrf-client";

type DirectoryUser = {
  id: string;
  name: string;
  email: string;
  role: string;
  account_status: string;
  locked: boolean;
  company: { id: string; name: string; plan: string } | null;
  created_at: string;
};

const STATUS_BADGE: Record<string, string> = {
  active: "bg-emerald-100 text-emerald-700",
  pending: "bg-amber-100 text-amber-700",
  rejected: "bg-red-100 text-red-700",
  offboarding: "bg-orange-100 text-orange-700",
  offboarded: "bg-slate-200 text-slate-600",
};

// Cross-tenant equivalent of the Settings > Permissions user list â€” that
// page 400s for a platform admin (no company_id to scope by), so this is
// the "manage everyone, everywhere" surface instead. Deliberately lives
// under /companies so proxy.ts's COMPANIES_ONLY_PAGES guard covers it
// without any middleware changes.
export default function PlatformUsersPage() {
  const [users, setUsers] = useState<DirectoryUser[] | null>(null);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [q, setQ] = useState("");
  const [error, setError] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);
  const pageSize = 25;

  async function load(nextPage = page, nextQ = q) {
    setError("");
    const params = new URLSearchParams({ page: String(nextPage) });
    if (nextQ) params.set("q", nextQ);
    const res = await fetch(`/api/companies/users?${params}`, { credentials: "include" });
    if (!res.ok) {
      setError(res.status === 403 ? "You don't have access to manage users." : "Could not load users.");
      setUsers([]);
      return;
    }
    const data = await res.json();
    setUsers(data.users);
    setTotal(data.total);
  }

  useEffect(() => {
    load(1, q);
    setPage(1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function handleSearch(e: React.FormEvent) {
    e.preventDefault();
    setPage(1);
    load(1, q);
  }

  function changePage(next: number) {
    setPage(next);
    load(next, q);
  }

  async function toggleLock(u: DirectoryUser) {
    setBusyId(u.id);
    try {
      const res = await fetch(`/api/companies/users/${u.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", ...csrfHeaders() },
        credentials: "include",
        body: JSON.stringify({ action: u.locked ? "unlock" : "lock" }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Could not update account");
        return;
      }
      load(page, q);
    } finally {
      setBusyId(null);
    }
  }

  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  return (
    <div className="min-h-screen bg-slate-50 p-8">
      <div className="max-w-5xl mx-auto">
        <Link href="/developer-super-admin" className="inline-flex items-center gap-1.5 text-xs text-slate-500 hover:text-slate-700 mb-4">
          <ArrowLeft className="w-3.5 h-3.5" /> Companies
        </Link>

        <div className="flex items-center gap-3 mb-8">
          <div className="w-10 h-10 rounded-xl bg-slate-900 flex items-center justify-center shrink-0">
            <Users className="w-4.5 h-4.5 text-white" />
          </div>
          <div>
            <h1 className="text-xl font-semibold text-slate-900">All Users</h1>
            <p className="text-sm text-slate-500">Search and manage accounts across every tenant</p>
          </div>
        </div>

        <form onSubmit={handleSearch} className="mb-6 flex gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-4 top-1/2 -translate-y-1/2" />
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search by name or email"
              className="w-full rounded-xl ring-1 ring-slate-200 pl-11 pr-4 py-2.5 text-sm bg-white"
            />
          </div>
          <button
            type="submit"
            className="bg-primary hover:bg-primary-hover text-white text-sm font-medium px-5 py-2.5 rounded-xl transition-colors duration-150"
          >
            Search
          </button>
        </form>

        {error && (
          <div className="mb-6 bg-red-50 ring-1 ring-red-200 text-red-700 text-sm rounded-xl px-4 py-3">{error}</div>
        )}

        <div className="bg-white rounded-3xl shadow-premium ring-1 ring-slate-200 overflow-hidden">
          {users === null ? (
            <div className="flex items-center justify-center py-16 text-slate-400">
              <Loader2 className="w-5 h-5 animate-spin" />
            </div>
          ) : users.length === 0 ? (
            <div className="text-center py-16 text-sm text-slate-400">No users found.</div>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs text-slate-400 border-b border-slate-100">
                  <th className="font-medium py-3 px-6">User</th>
                  <th className="font-medium py-3 px-6">Company</th>
                  <th className="font-medium py-3 px-6">Role</th>
                  <th className="font-medium py-3 px-6">Status</th>
                  <th className="font-medium py-3 px-6 text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {users.map((u) => (
                  <tr key={u.id} className="border-b border-slate-50 last:border-0 hover:bg-slate-50/60 transition-colors">
                    <td className="py-3 px-6">
                      <span className="font-medium text-slate-900">{u.name}</span>
                      <span className="block text-xs text-slate-400">{u.email}</span>
                    </td>
                    <td className="py-3 px-6 text-slate-500">
                      {u.company ? (
                        <Link href={`/companies/${u.company.id}`} className="hover:text-primary">
                          {u.company.name}
                        </Link>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-slate-400">
                          <ShieldAlert className="w-3.5 h-3.5" /> Platform
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-6 text-slate-500 capitalize">{u.role.replace("_", " ")}</td>
                    <td className="py-3 px-6">
                      <span className={`text-xs px-2 py-1 rounded-full capitalize ${STATUS_BADGE[u.account_status] || "bg-slate-100 text-slate-600"}`}>
                        {u.locked ? "Locked" : u.account_status}
                      </span>
                    </td>
                    <td className="py-3 px-6 text-right">
                      <button
                        onClick={() => toggleLock(u)}
                        disabled={busyId === u.id}
                        className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-900 disabled:opacity-50"
                      >
                        {busyId === u.id ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : u.locked ? (
                          <Unlock className="w-3.5 h-3.5" />
                        ) : (
                          <Lock className="w-3.5 h-3.5" />
                        )}
                        {u.locked ? "Unlock" : "Lock"}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        {total > pageSize && (
          <div className="flex items-center justify-between mt-4 text-xs text-slate-500">
            <span>
              Page {page} of {totalPages} &middot; {total} users
            </span>
            <div className="flex gap-2">
              <button
                disabled={page <= 1}
                onClick={() => changePage(page - 1)}
                className="px-3 py-1.5 rounded-lg ring-1 ring-slate-200 disabled:opacity-40"
              >
                Previous
              </button>
              <button
                disabled={page >= totalPages}
                onClick={() => changePage(page + 1)}
                className="px-3 py-1.5 rounded-lg ring-1 ring-slate-200 disabled:opacity-40"
              >
                Next
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

