import { NextRequest, NextResponse } from "next/server";
import { getSessionFromRequest } from "@/lib/auth";
import { ensureCsrfCookie, verifyCsrf } from "@/lib/csrf";

const PUBLIC_PATHS = [
  "/login",
  "/register",
  "/forgot-password",
  "/reset-password",
  "/verify-email",
  "/api/auth/login",
  "/api/auth/register",
  "/api/auth/mfa/verify",
  "/api/auth/mfa/recovery",
  "/api/auth/forgot-password",
  "/api/auth/reset-password",
  "/api/auth/verify-email",
  "/api/health",
  "/api/biometric/hikvision",
];

// Pages (and their matching API routes) only HR/Admin may open. Every
// route-level handler ALSO enforces its own role/permission check
// (getSession() + requireRole()/hasPermission() — see e.g.
// app/api/employees/route.ts) so this is defense-in-depth, not the sole
// guard: a route that forgot its own check would previously have been
// silently exposed here, since "/employees" never matched "/api/employees".
const HR_ONLY_PAGES = [
  "/employees",
  "/fingerprint",
  "/audit-log",
  "/offboarding",
  "/approvals",
  "/api/employees",
  "/api/fingerprint",
  "/api/audit",
  "/api/offboarding",
];

// Company management is restricted to the platform-level Super Admin — a
// super_admin account with no company_id.
const COMPANIES_ONLY_PAGES = [
  "/developer-super-admin",
  "/api/companies",
  "/developer",
  "/audit-log",
  "/api/audit",
  "/api/developer/feature-flags",
  "/api/developer/settings",
  "/api/developer/api-keys",
  "/api/developer/logs",
  "/api/developer/versions",
  "/api/developer/backup",
];

function applySecurityHeaders(res: NextResponse): NextResponse {
  res.headers.set("X-Frame-Options", "DENY");
  res.headers.set("X-Content-Type-Options", "nosniff");
  res.headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  res.headers.set("X-XSS-Protection", "1; mode=block");
  res.headers.set("X-DNS-Prefetch-Control", "on");
  res.headers.set("Permissions-Policy", "camera=(), microphone=(), geolocation=(self), payment=()");
  res.headers.set(
    "Content-Security-Policy",
    "default-src 'self'; script-src 'self' 'unsafe-inline' 'unsafe-eval'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com data:; img-src 'self' data: https: blob: https://*.tile.openstreetmap.org https://unpkg.com; connect-src 'self' https://*.supabase.co wss://*.supabase.co https://nominatim.openstreetmap.org https://*.tile.openstreetmap.org https://ipwho.is https://ipapi.co; frame-ancestors 'none'; object-src 'none'; base-uri 'self'; form-action 'self';"
  );
  if (process.env.NODE_ENV === "production") {
    res.headers.set("Strict-Transport-Security", "max-age=63072000; includeSubDomains; preload");
  }
  return res;
}

export function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl;

  // ============================================================================
  // STEP 1: Skip static assets and internal Next.js routes
  // ============================================================================
  if (pathname.startsWith("/_next") || pathname.startsWith("/favicon")) {
    return NextResponse.next();
  }

  // ============================================================================
  // STEP 2: ALWAYS SET CSRF COOKIE (before any verification)
  // ============================================================================
  const res = NextResponse.next();
  ensureCsrfCookie(req, res);

  // ============================================================================
  // STEP 3: VERIFY CSRF TOKEN (only for state-changing requests)
  // ============================================================================
  if (!verifyCsrf(req)) {
    const errorRes = NextResponse.json(
      { error: "Invalid or missing CSRF token" },
      { status: 403 }
    );
    ensureCsrfCookie(req, errorRes);
    return applySecurityHeaders(errorRes);
  }

  // ============================================================================
  // STEP 4: ALLOW PUBLIC PATHS (no auth required)
  // These include: login, register, password reset, health check
  // ============================================================================
  if (PUBLIC_PATHS.some((p) => pathname === p)) {
    return applySecurityHeaders(res);
  }

  // ============================================================================
  // STEP 5: CHECK SESSION (for protected routes)
  // ============================================================================
  const session = getSessionFromRequest(req);

  // STEP 5A: API routes - return 401 JSON instead of redirecting
  if (pathname.startsWith("/api")) {
    if (!session) {
      return applySecurityHeaders(NextResponse.json({ error: "Not authenticated" }, { status: 401 }));
    }
    // STEP 6A: HR-only API routes - 403 JSON instead of a page redirect.
    // (Every one of these routes also re-checks role/permission itself —
    // see the comment on HR_ONLY_PAGES above — this is a second layer.)
    if (HR_ONLY_PAGES.some((p) => pathname.startsWith(p)) && session.role === "employee") {
      return applySecurityHeaders(NextResponse.json({ error: "Forbidden" }, { status: 403 }));
    }
    // STEP 6B: Companies-management API routes — company-level super_admin
    // does NOT qualify here, only session.isPlatformAdmin.
    if (COMPANIES_ONLY_PAGES.some((p) => pathname.startsWith(p)) && !session.isPlatformAdmin) {
      return applySecurityHeaders(NextResponse.json({ error: "Forbidden" }, { status: 403 }));
    }
    return applySecurityHeaders(res);
  }

  // STEP 5B: UI routes - redirect to login if not authenticated
  if (!session) {
    const url = req.nextUrl.clone();
    url.pathname = "/login";
    url.searchParams.set("next", pathname);
    return applySecurityHeaders(NextResponse.redirect(url));
  }

  // ============================================================================
  // STEP 6: CHECK AUTHORIZATION (role-based access)
  // ============================================================================
  if (HR_ONLY_PAGES.some((p) => pathname.startsWith(p)) && session.role === "employee") {
    const url = req.nextUrl.clone();
    url.pathname = "/";
    return applySecurityHeaders(NextResponse.redirect(url));
  }

  if (COMPANIES_ONLY_PAGES.some((p) => pathname.startsWith(p)) && !session.isPlatformAdmin) {
    const url = req.nextUrl.clone();
    url.pathname = "/";
    return applySecurityHeaders(NextResponse.redirect(url));
  }

  // A platform-level Super Admin has no company, so the normal
  // dashboard/sidebar (which assume company membership) has nothing to
  // show them — send them straight to Companies instead.
  if (session.isPlatformAdmin && !COMPANIES_ONLY_PAGES.some((p) => pathname.startsWith(p)) && pathname !== "/login") {
    const url = req.nextUrl.clone();
    url.pathname = "/developer-super-admin";
    return applySecurityHeaders(NextResponse.redirect(url));
  }

  // ============================================================================
  // STEP 7: ALLOW THROUGH (request is valid and authorized)
  // ============================================================================
  return applySecurityHeaders(res);
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
