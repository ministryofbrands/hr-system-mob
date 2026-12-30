"use client";

import { useState, useRef, useEffect } from "react";
import { Search, Bell, BellOff, Menu } from "lucide-react";
import { useStore } from "@/lib/store";
import { parseBrandColor, getBrandPalette } from "@/lib/theme";
import CommandPalette from "@/components/CommandPalette";
import NexaLogo from "@/components/NexaLogo";
import clsx from "clsx";

export default function Header({ onMenuClick }: { onMenuClick?: () => void }) {
  const { profile, notifications, unreadCount, markNotificationRead, markAllNotificationsRead } = useStore();

  const [paletteOpen, setPaletteOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const notifRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function onClick(e: MouseEvent) {
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) setNotifOpen(false);
    }
    document.addEventListener("mousedown", onClick);
    return () => document.removeEventListener("mousedown", onClick);
  }, []);

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPaletteOpen((o) => !o);
      }
    }
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, []);

  const initials = profile.name
    .split(" ")
    .map((p) => p[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();

  const palette = parseBrandColor(profile.company?.brandColor);
  const legacy = getBrandPalette(palette.primary);

  return (
    <header className="shrink-0 h-14 sm:h-16 px-4 sm:px-6 flex items-center justify-between gap-2.5 sm:gap-4 bg-white border-b border-slate-200 transition-all duration-200 z-40 relative">

      <div className="flex items-center gap-2.5 sm:gap-3.5 min-w-0 relative z-10">
        {/* Mobile/tablet menu toggle */}
        <button
          onClick={onMenuClick}
          aria-label="Open menu"
          className="lg:hidden w-9 h-9 shrink-0 rounded-lg bg-slate-100 hover:bg-slate-200 border border-slate-200 flex items-center justify-center transition-colors duration-150"
        >
          <Menu className="w-5 h-5 text-slate-700" />
        </button>

        {/* Mobile logo & company name (shown only when sidebar is in drawer mode) */}
        <div className="flex lg:hidden items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-slate-100 border border-slate-200 flex items-center justify-center shrink-0 overflow-hidden">
            {profile.company?.logoUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={profile.company.logoUrl} alt={profile.company.name || "MOB HR"} className="w-full h-full object-cover" />
            ) : (
              <NexaLogo size={32} />
            )}
          </div>
          <div className="min-w-0">
            <p className="font-bold text-slate-900 text-sm leading-tight truncate tracking-tight">
              {profile.company?.name || "Developer Super Admin"}
            </p>
          </div>
        </div>

        {/* Desktop Global Search Bar */}
        <button
          onClick={() => setPaletteOpen(true)}
          className="hidden lg:flex items-center gap-3 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-1.5 w-72 xl:w-96 text-left hover:bg-slate-100 transition-colors duration-150 cursor-pointer"
        >
          <Search className="w-4 h-4 text-slate-400 shrink-0" />
          <span className="text-xs font-medium text-slate-500 flex-1 truncate">Search leaves, payroll, employees...</span>
          <kbd className="text-[10px] font-semibold text-slate-500 bg-white border border-slate-200 rounded px-1.5 py-0.5 shrink-0">
            ⌘K
          </kbd>
        </button>
      </div>

      {/* Tablet Search Bar */}
      <button
        onClick={() => setPaletteOpen(true)}
        className="hidden sm:flex lg:hidden items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 flex-1 max-w-[280px] text-left hover:bg-slate-100 transition-colors duration-150 relative z-10 cursor-pointer"
      >
        <Search className="w-3.5 h-3.5 text-slate-400 shrink-0" />
        <span className="text-xs font-medium text-slate-500 flex-1 truncate">Search...</span>
        <kbd className="text-[9px] font-semibold text-slate-500 bg-white border border-slate-200 rounded px-1.5 py-0.2 shrink-0">
          ⌘K
        </kbd>
      </button>

      {/* Mobile Search Icon Button */}
      <button
        onClick={() => setPaletteOpen(true)}
        aria-label="Search"
        className="sm:hidden w-9 h-9 shrink-0 rounded-lg bg-slate-100 hover:bg-slate-200 border border-slate-200 flex items-center justify-center transition-colors duration-150 relative z-10"
      >
        <Search className="w-4 h-4 text-slate-700" />
      </button>

      <div className="flex items-center gap-2 sm:gap-3 shrink-0 relative z-20">

        <div ref={notifRef} className="relative">
          <button
            onClick={() => setNotifOpen((o) => !o)}
            aria-label="Notifications"
            className={clsx(
              "w-9 h-9 rounded-lg flex items-center justify-center relative transition-colors duration-150 border cursor-pointer",
              notifOpen
                ? "bg-slate-900 text-white border-slate-900"
                : "bg-slate-100 hover:bg-slate-200 text-slate-700 border-slate-200"
            )}
          >
            <Bell className={clsx("w-4 h-4", notifOpen ? "text-white" : "text-slate-700")} />
            {unreadCount > 0 && (
              <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-blue-600 text-white text-[10px] font-bold flex items-center justify-center ring-2 ring-white">
                {unreadCount > 9 ? "9+" : unreadCount}
              </span>
            )}
          </button>

          {notifOpen && (
            <div className="absolute top-[calc(100%+8px)] right-0 w-[min(24rem,calc(100vw-1.5rem))] bg-white rounded-xl border border-slate-200 shadow-lg overflow-hidden z-50">
              {/* Popover Header */}
              <div className="flex items-center justify-between px-4 py-3 bg-slate-50 border-b border-slate-200">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-semibold text-slate-900">Notifications</span>
                  {unreadCount > 0 && (
                    <span className="text-[11px] font-medium bg-slate-200/80 text-slate-700 px-2 py-0.5 rounded-md">
                      {unreadCount} unread
                    </span>
                  )}
                </div>
                {unreadCount > 0 && (
                  <button
                    onClick={markAllNotificationsRead}
                    className="text-xs font-medium text-slate-600 hover:text-slate-900 transition-colors cursor-pointer"
                  >
                    Mark all read
                  </button>
                )}
              </div>

              {/* Notifications List */}
              <div className="max-h-80 overflow-y-auto divide-y divide-slate-100">
                {notifications.length === 0 ? (
                  <div className="text-center py-8 px-4">
                    <div className="w-10 h-10 rounded-lg bg-slate-100 flex items-center justify-center mx-auto mb-2.5 text-slate-400">
                      <BellOff className="w-4 h-4" strokeWidth={1.75} />
                    </div>
                    <p className="text-xs font-semibold text-slate-800">No notifications</p>
                    <p className="text-[11px] text-slate-500 mt-0.5">You are all caught up.</p>
                  </div>
                ) : (
                  notifications.map((n) => (
                    <button
                      key={n.id}
                      onClick={() => {
                        markNotificationRead(n.id);
                        setNotifOpen(false);
                        const target = (n as any).link || ((n as any).type?.startsWith("wfh") ? "/wfh" : null);
                        if (target) window.location.href = target;
                      }}
                      className={clsx(
                        "w-full text-left px-4 py-3 hover:bg-slate-50 transition-colors flex items-start gap-3 cursor-pointer",
                        !n.read && "bg-blue-50/35"
                      )}
                    >
                      <span
                        className={clsx(
                          "w-2 h-2 rounded-full mt-1.5 shrink-0",
                          n.read ? "bg-slate-300" : "bg-blue-600"
                        )}
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <p className={clsx("text-xs truncate", n.read ? "font-medium text-slate-700" : "font-semibold text-slate-900")}>
                            {n.title.replace(/^⚠️\s*/u, "")}
                          </p>
                          <span className="text-[10px] text-slate-400 shrink-0">{n.time}</span>
                        </div>
                        <p className="text-xs text-slate-500 mt-0.5 line-clamp-2 leading-relaxed">
                          {n.body}
                        </p>
                      </div>
                    </button>
                  ))
                )}
              </div>

              {/* Popover Footer */}
              <div className="p-2 bg-slate-50 border-t border-slate-200">
                <a
                  href="/notifications"
                  onClick={() => setNotifOpen(false)}
                  className="block text-center text-xs font-medium text-slate-700 hover:text-slate-900 py-1.5 rounded-lg hover:bg-slate-200/60 transition-colors"
                >
                  View all notifications
                </a>
              </div>
            </div>
          )}
        </div>

        <a href="/profile" className="flex items-center gap-2.5 pl-1 group">
          <div className="w-9 h-9 rounded-lg bg-slate-900 flex items-center justify-center text-white text-xs font-semibold shrink-0 overflow-hidden">
            {profile.avatarUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={profile.avatarUrl} alt={profile.name} className="w-full h-full object-cover" />
            ) : (
              initials
            )}
          </div>
          <div className="hidden sm:block">
            <p className="text-xs font-semibold text-slate-900 leading-none group-hover:text-blue-700 transition-colors duration-150">
              {profile.name.split(" ")[0]}
            </p>
            <p className="text-[11px] text-slate-500 mt-1">{profile.title}</p>
          </div>
        </a>
      </div>

      <CommandPalette open={paletteOpen} onClose={() => setPaletteOpen(false)} />
    </header>
  );
}
