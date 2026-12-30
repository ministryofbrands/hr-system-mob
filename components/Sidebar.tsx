"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ChevronLeft, ChevronRight, LogOut, Megaphone, X, ChevronDown } from "lucide-react";
import { useEffect, useState } from "react";
import { NAV_ITEMS, navForRole, PORTAL_LABEL, type NavItem } from "@/lib/nav";
import { useStore } from "@/lib/store";
import { getBrandPalette } from "@/lib/theme";
import NexaLogo from "@/components/NexaLogo";
import AnimatedLogoutGoodbye from "@/components/AnimatedLogoutGoodbye";
import clsx from "clsx";

type Announcement = { id: string; title: string; body: string; created_at: string; author?: { name: string } | null };

const DISMISSED_KEY = "nexahr_dismissed_announcements";

export default function Sidebar({ mobileOpen = false, onMobileClose }: { mobileOpen?: boolean; onMobileClose?: () => void }) {
  const pathname = usePathname();
  const [collapsed, setCollapsed] = useState(false);
  const [showGoodbye, setShowGoodbye] = useState(false);
  const { profile, logout } = useStore();
  const [openMenu, setOpenMenu] = useState<string | null>(null);

  const toggleMenu = (label: string) => {
    setOpenMenu((prev) => (prev === label ? null : label));
  };

  const handleLogoutClick = () => {
    setShowGoodbye(true);
  };
  const brandColor = profile.company?.brandColor || "#2563EB";
  const palette = getBrandPalette(brandColor);
  const isPlatformAdmin = !profile.company;
  const portalLabelText = isPlatformAdmin ? "Developer Super Admin" : (profile.role ? PORTAL_LABEL[profile.role] : "Admin");

  const items = isPlatformAdmin
    ? NAV_ITEMS.filter((n) => ["/developer-super-admin", "/employee-monitoring", "/wfh-monitoring", "/analytics", "/audit-log", "/developer"].includes(n.href))
    : navForRole(profile.role, profile.company?.activeModules ?? undefined);

  const activeLabel = NAV_ITEMS.find((n) => n.href === pathname)?.label ?? "Dashboard";

  // Close the mobile drawer and sync active accordion dropdown on navigation
  useEffect(() => {
    onMobileClose?.();
    const activeParent = items.find(
      (item) => item.children && item.children.length > 0 && (item.children.some((c) => pathname === c.href) || pathname === item.href)
    );
    if (activeParent) {
      setOpenMenu(activeParent.label);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname]);

  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [dismissed, setDismissed] = useState<string[]>([]);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(DISMISSED_KEY);
      if (raw) setDismissed(JSON.parse(raw));
    } catch {
      // ignore
    }
    fetch("/api/announcements", { credentials: "include" })
      .then((r) => (r.ok ? r.json() : { announcements: [] }))
      .then((d) => setAnnouncements(d.announcements || []))
      .catch(() => {});
  }, []);

  const dismiss = (id: string) => {
    const next = [...dismissed, id];
    setDismissed(next);
    try {
      localStorage.setItem(DISMISSED_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
  };

  const activeAnnouncement = announcements.find((a) => !dismissed.includes(a.id));

  return (
    <>
      {mobileOpen && (
        <div
          onClick={onMobileClose}
          aria-hidden="true"
          className="fixed inset-0 bg-slate-900/50 z-40 lg:hidden"
        />
      )}
      <aside
        className={clsx(
          "transition-all duration-300 ease-out",
          "fixed inset-y-0 left-0 z-50 w-[86vw] max-w-[290px] overflow-y-auto",
          mobileOpen ? "translate-x-0" : "-translate-x-full",
          "lg:static lg:translate-x-0 lg:z-auto lg:p-0 lg:shrink-0 lg:h-full lg:max-h-full lg:flex lg:flex-col lg:overflow-hidden",
          collapsed ? "lg:w-[76px]" : "lg:w-[260px]"
        )}
      >
        <div className="bg-white border-r border-slate-200 flex flex-col h-full max-h-full overflow-hidden transition-all duration-300">
          {/* Top Brand Header */}
          <div className="shrink-0 px-3.5 py-3.5 border-b border-slate-200">
            <div className="flex items-center justify-between gap-2.5">
              {!collapsed ? (
                <div className="flex items-center gap-2.5 min-w-0">
                  {profile.company?.logoUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={profile.company.logoUrl}
                      alt={profile.company.name || "Company Logo"}
                      className="w-9 h-9 rounded-lg object-cover border border-slate-200 shrink-0 bg-white"
                    />
                  ) : (
                    <NexaLogo size={36} className="rounded-lg shrink-0" />
                  )}
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-slate-900 truncate tracking-tight leading-tight">
                      {profile.company?.name || "MOB HR"}
                    </p>
                    <p className="text-[10px] font-semibold text-slate-500 uppercase tracking-wider truncate mt-0.5">
                      {portalLabelText}
                    </p>
                  </div>
                </div>
              ) : (
                <div className="mx-auto py-0.5">
                  {profile.company?.logoUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={profile.company.logoUrl}
                      alt=""
                      className="w-8 h-8 rounded-lg object-cover border border-slate-200 bg-white"
                    />
                  ) : (
                    <NexaLogo size={32} className="rounded-lg" />
                  )}
                </div>
              )}

              <button
                onClick={() => setCollapsed((c) => !c)}
                aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
                className="hidden lg:flex w-7 h-7 rounded-lg bg-slate-100 hover:bg-slate-200 items-center justify-center transition-colors duration-150 text-slate-600 hover:text-slate-900 shrink-0"
              >
                {collapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
              </button>

              <button
                onClick={onMobileClose}
                aria-label="Close menu"
                className="lg:hidden w-7 h-7 rounded-lg bg-slate-100 hover:bg-slate-200 flex items-center justify-center transition-colors duration-150 text-slate-600 hover:text-slate-900 shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {!collapsed && !isPlatformAdmin && activeAnnouncement && (
            <div className="shrink-0 mx-3 mt-3 bg-slate-50 rounded-lg p-3 border border-slate-200 relative">
              <button
                onClick={() => dismiss(activeAnnouncement.id)}
                aria-label="Dismiss announcement"
                className="absolute top-2.5 right-2.5 w-5 h-5 rounded-md bg-slate-200/70 hover:bg-slate-300 flex items-center justify-center text-slate-600 transition-colors duration-150"
              >
                <X className="w-3 h-3" />
              </button>
              <div className="flex items-center gap-1.5 mb-1 pr-5">
                <Megaphone className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                <p className="text-xs font-semibold text-slate-900 truncate">{activeAnnouncement.title}</p>
              </div>
              <p className="text-[11px] text-slate-600 leading-relaxed line-clamp-2">{activeAnnouncement.body}</p>
            </div>
          )}

          {/* Navigation Menu Links */}
          <nav className="flex-1 min-h-0 px-2.5 py-3 space-y-0.5 overflow-y-auto overflow-x-hidden overscroll-contain [&::-webkit-scrollbar]:w-1 [&::-webkit-scrollbar-track]:bg-transparent [&::-webkit-scrollbar-thumb]:bg-slate-300 [&::-webkit-scrollbar-thumb]:rounded-full">
            {items.map((item) => {
              const { label, href, icon: Icon, children } = item;
              const hasChildren = children && children.length > 0;
              const isChildActive = hasChildren && children.some((c) => pathname === c.href);
              const isActive = pathname === href || isChildActive;
              const isOpen = openMenu === label;

              return (
                <div key={href} className="space-y-0.5">
                  <div className="flex items-center gap-1 min-w-0">
                    <Link
                      href={href}
                      onClick={() => {
                        onMobileClose?.();
                        if (href === "/analytics" && pathname !== "/analytics") {
                          window.location.href = "/analytics";
                        }
                      }}
                      title={collapsed ? label : undefined}
                      className={clsx(
                        "group relative flex-1 min-w-0 flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm transition-colors duration-150",
                        isActive
                          ? "bg-blue-50 text-blue-700 font-bold"
                          : "text-slate-700 font-semibold hover:bg-slate-100 hover:text-slate-900"
                      )}
                    >
                      <Icon
                        className={clsx(
                          "w-[17px] h-[17px] shrink-0 transition-colors",
                          isActive ? "text-blue-600" : "text-slate-400 group-hover:text-slate-700"
                        )}
                        strokeWidth={1.9}
                      />
                      {!collapsed && <span className="truncate">{label}</span>}
                    </Link>

                    {hasChildren && !collapsed && (
                      <button
                        onClick={() => toggleMenu(label)}
                        className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-400 hover:text-slate-700 transition-colors shrink-0 cursor-pointer"
                        title={`Toggle ${label}`}
                      >
                        <ChevronDown
                          className={clsx("w-3.5 h-3.5 transition-transform duration-200", isOpen ? "rotate-180 text-slate-700" : "rotate-0")}
                        />
                      </button>
                    )}
                  </div>

                  {/* Children sub-menu */}
                  {hasChildren && isOpen && !collapsed && (
                    <div className="ml-4 pl-3 border-l border-slate-200 space-y-0.5 my-1">
                      {children.map((child) => {
                        const isSubActive = pathname === child.href;
                        const ChildIcon = child.icon;
                        return (
                          <Link
                            key={child.href}
                            href={child.href}
                            onClick={() => onMobileClose?.()}
                            className={clsx(
                              "group flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-[13px] transition-colors duration-150",
                              isSubActive
                                ? "bg-blue-50 text-blue-700 font-bold"
                                : "text-slate-600 font-medium hover:bg-slate-100 hover:text-slate-900"
                            )}
                          >
                            <ChildIcon className={clsx("w-3.5 h-3.5 shrink-0", isSubActive ? "text-blue-600" : "text-slate-400 group-hover:text-slate-700")} />
                            <span className="truncate">{child.label}</span>
                          </Link>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </nav>

          {/* Integrated User Profile & Session Footer — Pinned at Bottom */}
          <div className="shrink-0 p-3 border-t border-slate-200 bg-slate-50/70 mt-auto">
            {!collapsed ? (
              <div className="flex items-center justify-between gap-2.5">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-8 h-8 rounded-lg bg-slate-900 text-white font-semibold text-xs flex items-center justify-center shrink-0">
                    {profile.name
                      ? profile.name
                          .split(" ")
                          .map((p) => p[0])
                          .slice(0, 2)
                          .join("")
                          .toUpperCase()
                      : "ME"}
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-slate-900 truncate leading-tight">
                      {profile.name || "Logged In"}
                    </p>
                    <p className="text-[11px] text-slate-500 truncate mt-0.5">
                      {profile.department || profile.role || "Staff"}
                    </p>
                  </div>
                </div>

                <button
                  onClick={handleLogoutClick}
                  title="Sign out"
                  className="p-2 rounded-lg text-slate-500 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer shrink-0"
                >
                  <LogOut className="w-4 h-4" strokeWidth={1.9} />
                </button>
              </div>
            ) : (
              <div className="flex flex-col items-center gap-2">
                <div
                  className="w-8 h-8 rounded-lg bg-slate-900 text-white font-semibold text-xs flex items-center justify-center"
                  title={profile.name}
                >
                  {profile.name
                    ? profile.name
                        .split(" ")
                        .map((p) => p[0])
                        .slice(0, 2)
                        .join("")
                        .toUpperCase()
                    : "ME"}
                </div>
                <button
                  onClick={handleLogoutClick}
                  title="Sign out"
                  className="p-2 rounded-lg text-slate-500 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                >
                  <LogOut className="w-4 h-4" strokeWidth={1.9} />
                </button>
              </div>
            )}

            {showGoodbye && (
              <AnimatedLogoutGoodbye
                userName={profile?.name?.split(" ")[0] || "User"}
                onComplete={() => {
                  setShowGoodbye(false);
                  logout();
                }}
              />
            )}
          </div>
        </div>
      </aside>
    </>
  );
}
