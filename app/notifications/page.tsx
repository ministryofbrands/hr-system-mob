"use client";

import { useMemo, useState } from "react";
import { BellOff, CheckCheck } from "lucide-react";
import AppShell from "@/components/AppShell";
import EmptyState from "@/components/ui/EmptyState";
import { useStore } from "@/lib/store";
import clsx from "clsx";

type Filter = "all" | "unread";

export default function NotificationsPage() {
  const { notifications, unreadCount, markNotificationRead, markAllNotificationsRead } = useStore();
  const [filter, setFilter] = useState<Filter>("all");

  const visible = useMemo(
    () => (filter === "unread" ? notifications.filter((n) => !n.read) : notifications),
    [notifications, filter]
  );

  return (
    <AppShell>
      <div className="space-y-5 w-full pb-6">
        {/* Clean Header */}
        <div className="flex items-center justify-between flex-wrap gap-3">
          <div>
            <h1 className="text-xl font-semibold text-slate-900 tracking-tight">Notifications</h1>
            <p className="text-xs text-slate-500 mt-0.5">
              {unreadCount > 0
                ? `${unreadCount} unread notification${unreadCount === 1 ? "" : "s"}`
                : "All caught up"}
            </p>
          </div>
          {unreadCount > 0 && (
            <button
              onClick={markAllNotificationsRead}
              className="inline-flex items-center gap-1.5 text-xs font-medium px-3.5 py-2 rounded-lg bg-slate-800 text-white hover:bg-slate-700 transition-colors cursor-pointer"
            >
              <CheckCheck className="w-3.5 h-3.5" /> Mark all read
            </button>
          )}
        </div>

        {/* Notifications List */}
        <div className="bg-white rounded-xl border border-slate-200/90 overflow-hidden shadow-[0_2px_12px_-3px_rgba(15,23,42,0.08),0_1px_4px_-1px_rgba(15,23,42,0.04)]">
          <div className="px-5 py-3 border-b border-slate-200 flex items-center gap-2 bg-slate-50/70">
            {(["all", "unread"] as Filter[]).map((f) => (
              <button
                key={f}
                onClick={() => setFilter(f)}
                className={clsx(
                  "text-xs font-medium px-3 py-1.5 rounded-lg transition-colors cursor-pointer",
                  filter === f
                    ? "bg-slate-800 text-white"
                    : "text-slate-600 hover:bg-slate-200/60 hover:text-slate-900"
                )}
              >
                {f === "all" ? `All (${notifications.length})` : `Unread (${unreadCount})`}
              </button>
            ))}
          </div>

          {visible.length === 0 ? (
            <div className="p-8">
              <EmptyState
                icon={BellOff}
                title={filter === "unread" ? "No unread notifications" : "No notifications"}
                description={
                  filter === "unread"
                    ? "Updates on leave, WFH, payroll, and approvals will appear here."
                    : "Updates on WFH requests, leave, and payroll will appear here."
                }
              />
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {visible.map((n) => {
                const target = (n as any).link || ((n as any).type?.startsWith("wfh") ? "/wfh" : null);
                return (
                  <button
                    key={n.id}
                    onClick={() => {
                      if (!n.read) markNotificationRead(n.id);
                      if (target) window.location.href = target;
                    }}
                    className={clsx(
                      "w-full text-left flex items-start gap-3.5 px-5 py-4 transition-colors cursor-pointer",
                      n.read ? "bg-white hover:bg-slate-50" : "bg-blue-50/40 hover:bg-blue-50/70"
                    )}
                  >
                    <span
                      className={clsx(
                        "w-2 h-2 rounded-full mt-1.5 shrink-0",
                        n.read ? "bg-slate-300" : "bg-blue-600"
                      )}
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-3">
                        <p className={clsx("text-sm", n.read ? "font-medium text-slate-800" : "font-semibold text-slate-900")}>
                          {n.title}
                        </p>
                        <span className="text-[11px] text-slate-400 shrink-0">{n.time}</span>
                      </div>
                      <p className="text-xs text-slate-600 mt-1 leading-relaxed">{n.body}</p>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </AppShell>
  );
}
