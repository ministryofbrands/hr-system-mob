"use client";

import { useEffect, useState } from "react";
import { useRouter, usePathname } from "next/navigation";
import Link from "next/link";
import { Loader2, Construction, LayoutDashboard, Clock, MapPin, CalendarOff, Wallet, Menu } from "lucide-react";
import Sidebar from "./Sidebar";
import Header from "./Header";
import StrictLocationPermissionGate from "./StrictLocationPermissionGate";
import EmployeeActivityTracker from "./tracking/EmployeeActivityTracker";
import WfhMouseActivityTracker from "./tracking/WfhMouseActivityTracker";
import OfferLetterModal from "./OfferLetterModal";
import { useStore } from "@/lib/store";
import { getBrandPalette, parseBrandColor, getPaletteVars } from "@/lib/theme";
import { acquireDeviceLocation } from "@/lib/browserLocation";
import { csrfHeaders } from "@/lib/csrf-client";
import clsx from "clsx";

type Maintenance = { enabled: boolean; message: string };

/** Full-page blocker shown to non-super-admin roles while maintenance mode
 *  is on. Checked once per mount — cheap enough, and the Developer Console
 *  itself lets a super_admin flip this back off immediately if needed. */
function useMaintenanceGate(role: string | undefined) {
  const [maintenance, setMaintenance] = useState<Maintenance | null>(null);

  useEffect(() => {
    if (!role) return;
    fetch("/api/developer/maintenance", { credentials: "include" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => d && setMaintenance(d.maintenance))
      .catch(() => {});
  }, [role]);

  const blocked = !!maintenance?.enabled && role !== "super_admin";
  return { blocked, message: maintenance?.message };
}

export default function AppShell({ children }: { children: React.ReactNode }) {
  const { authLoading, authenticated, profile } = useStore();
  const router = useRouter();
  const pathname = usePathname();
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [showGpsGate, setShowGpsGate] = useState(false);
  const [showOfferModal, setShowOfferModal] = useState(false);
  const { blocked, message } = useMaintenanceGate(authenticated ? profile.role : undefined);

  useEffect(() => {
    if (!authLoading && !authenticated) {
      router.replace(`/login?next=${encodeURIComponent(pathname)}`);
    }
  }, [authLoading, authenticated, router, pathname]);

  // Automatic First Login Offer Letter Modal Trigger
  useEffect(() => {
    if (authenticated && profile?.id) {
      if ((profile.isFirstLogin || !profile.offerLetterAcknowledged) && profile.role !== "super_admin" && profile.role !== "system_admin") {
        const seen = sessionStorage.getItem(`mobhr_offer_seen_${profile.id}`);
        if (!seen) {
          setShowOfferModal(true);
        }
      }
    }
  }, [authenticated, profile?.id, profile?.isFirstLogin, profile?.offerLetterAcknowledged, profile?.role]);

  // Automatic Location Permission Prompt on Login (Mobile & Desktop)
  useEffect(() => {
    if (!authenticated || !profile?.id) return;

    const prompted = sessionStorage.getItem("mobhr_gps_prompted");
    if (!prompted) {
      // Check if location is already granted or needs prompt
      if (typeof navigator !== "undefined" && navigator.geolocation) {
        setShowGpsGate(true);
        sessionStorage.setItem("mobhr_gps_prompted", "true");
      }
    }
  }, [authenticated, profile?.id]);

  // Non-blocking background sync of live employee physical GPS.
  useEffect(() => {
    if (!authenticated || !profile?.id) return;
    let cancelled = false;

    async function syncLocation() {
      try {
        const loc = await acquireDeviceLocation();
        if (cancelled || !loc.lat || !loc.lng) return;
        await fetch("/api/attendance/ping-location", {
          method: "POST",
          headers: csrfHeaders(),
          credentials: "include",
          body: JSON.stringify({
            lat: loc.lat,
            lng: loc.lng,
            accuracy: loc.accuracyMeters || 15,
            locationName: loc.name || "Live Physical GPS",
          }),
        });

        fetch("/api/attendance/auto-checkout", { method: "POST", headers: csrfHeaders() }).catch(() => {});
      } catch {
        // silent background sync
      }
    }

    syncLocation();
    const interval = setInterval(syncLocation, 5 * 60 * 1000);
    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, [authenticated, profile?.id]);

  if (authLoading || !authenticated) {
    return (
      <div className="h-[100dvh] min-h-screen flex items-center justify-center">
        <Loader2 className="w-6 h-6 text-slate-500 animate-spin" />
      </div>
    );
  }

  if (blocked) {
    return (
      <div className="h-[100dvh] min-h-screen flex items-center justify-center p-6">
        <div className="max-w-sm text-center">
          <div className="w-14 h-14 rounded-2xl bg-amber-50 flex items-center justify-center mx-auto mb-4">
            <Construction className="w-6 h-6 text-amber-600" />
          </div>
          <p className="text-lg font-bold text-slate-900 mb-2">Under maintenance</p>
          <p className="text-sm text-slate-500">{message}</p>
        </div>
      </div>
    );
  }

  const brandColor = profile?.company?.brandColor || "#2563EB";
  const fullPalette = parseBrandColor(brandColor);
  const legacyPalette = getBrandPalette(fullPalette.primary);
  const paletteVars = getPaletteVars(fullPalette);

  const mobileNavTabs = [
    { label: "Home", href: "/", icon: LayoutDashboard },
    { label: "Attendance", href: "/attendance", icon: Clock },
    { label: "Live Map", href: "/attendance/map", icon: MapPin },
    { label: "Leave", href: "/leave", icon: CalendarOff },
    { label: "Payroll", href: "/payroll", icon: Wallet },
  ];

  return (
    <div
      className="h-[100dvh] w-screen max-w-full overflow-hidden flex relative bg-[#F8FAFC] text-slate-900"
      style={{
        ...paletteVars,
        background: "#F8FAFC",
      }}
    >
      <style>{`
        :root {
          --color-primary: ${fullPalette.primary};
          --color-primary-dark: ${legacyPalette.dark};
          --color-primary-deep: ${legacyPalette.deepDark};
          --color-primary-light: ${legacyPalette.light};
          --color-primary-border: ${legacyPalette.border};
          --color-sidebar: ${fullPalette.sidebar};
          --color-accent: ${fullPalette.accent};
          --color-background: ${fullPalette.background};
          --color-surface: ${fullPalette.surface};
          --color-text: ${fullPalette.text};
        }
        .bg-brand-primary {
          background-color: ${fullPalette.primary} !important;
        }
        .text-brand-primary {
          color: ${fullPalette.primary} !important;
        }
        .border-brand-primary {
          border-color: ${fullPalette.primary} !important;
        }
      `}</style>

      {/* Soft Daylight Ambient Lighting */}
      <div className="absolute inset-0 pointer-events-none overflow-hidden">
        <div className="absolute -top-32 -left-32 w-[600px] h-[600px] bg-blue-400/10 rounded-full blur-3xl" />
        <div className="absolute -bottom-32 -right-32 w-[600px] h-[600px] bg-indigo-400/10 rounded-full blur-3xl" />
      </div>

      {/* Stationary Full-Height Sidebar for Desktop (lg+) */}
      <div className="hidden lg:flex shrink-0 h-full min-h-0 flex-col">
        <Sidebar mobileOpen={mobileNavOpen} onMobileClose={() => setMobileNavOpen(false)} />
      </div>

      {/* Off-Canvas Mobile Drawer Sidebar (< lg) */}
      <div className="lg:hidden">
        <Sidebar mobileOpen={mobileNavOpen} onMobileClose={() => setMobileNavOpen(false)} />
      </div>

      {/* Right Column: Full-Width Top Header + Daylight Workspace */}
      <div className="flex-1 min-w-0 h-full min-h-0 flex flex-col overflow-hidden relative z-10">
        <Header onMenuClick={() => setMobileNavOpen(true)} />
        <main className="flex-1 min-w-0 min-h-0 overflow-y-auto px-4 sm:px-6 lg:px-8 py-5 pb-24 sm:pb-12 space-y-5 touch-scroll">
          {children}
        </main>
      </div>

      {/* Native Mobile Bottom Navigation Bar (Android & iOS) */}
      <div className="no-print print:hidden lg:hidden fixed bottom-0 inset-x-0 z-40 bg-slate-950/90 border-t border-white/10 px-2 py-2 pb-[calc(0.5rem+env(safe-area-inset-bottom))] shadow-2xl flex items-center justify-around">
        {mobileNavTabs.map((tab) => {
          const Icon = tab.icon;
          const isActive = pathname === tab.href;
          return (
            <Link
              key={tab.href}
              href={tab.href}
              className={clsx(
                "flex flex-col items-center gap-1 px-2 py-1 rounded-xl transition-all duration-150 active:scale-95",
                isActive ? "text-cyan-400 font-extrabold" : "text-slate-400 hover:text-slate-200"
              )}
            >
              <Icon className={clsx("w-5 h-5 transition-transform", isActive && "scale-110 text-cyan-400")} />
              <span className="text-[10px] tracking-tight">{tab.label}</span>
            </Link>
          );
        })}

        <button
          type="button"
          onClick={() => setMobileNavOpen(true)}
          className="flex flex-col items-center gap-1 px-2 py-1 rounded-xl text-slate-400 hover:text-slate-200 transition-all active:scale-95 cursor-pointer"
        >
          <Menu className="w-5 h-5 text-slate-300" />
          <span className="text-[10px] tracking-tight">More</span>
        </button>
      </div>

      {/* Automatic Mobile & Desktop Location Permission Prompt Modal */}
      {showGpsGate && (
        <StrictLocationPermissionGate
          userId={profile.id}
          userName={profile.name}
          onClose={() => setShowGpsGate(false)}
        />
      )}

      {/* Enterprise Real-Time Activity & Location Tracking Engine */}
      {authenticated && <EmployeeActivityTracker />}

      {/* Dedicated WFH Mouse & Activity Tracking Engine */}
      {authenticated && <WfhMouseActivityTracker />}


      {/* Automatic First Login Employment Offer Letter Modal */}
      {showOfferModal && (
        <OfferLetterModal
          isOpen={showOfferModal}
          isFirstLoginModal={true}
          onClose={() => {
            setShowOfferModal(false);
            if (profile?.id) sessionStorage.setItem(`mobhr_offer_seen_${profile.id}`, "true");
          }}
          onAcknowledged={() => {
            setShowOfferModal(false);
            if (profile?.id) sessionStorage.setItem(`mobhr_offer_seen_${profile.id}`, "true");
          }}
        />
      )}
    </div>
  );
}
